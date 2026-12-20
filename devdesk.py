#!/usr/bin/env python3
"""Devdesk local service manager. All paths are relative to the installed app."""
import argparse
from contextlib import contextmanager
import datetime
import errno
import fcntl
import http.client
import json
import logging
import os
from pathlib import Path
import secrets
import shutil
import signal
import sqlite3
import subprocess
import sys
import threading
import time

sys.path.insert(0, str(Path(__file__).resolve().parent))
from storage import (APP, DATA, DB, HOME, VERSION, Problem, audit, check_files,
                     connect, initialize, require, snapshot)
from service import Server

STATE = DATA / "running.json"
LOG = DATA / "service.log"
LOCK = DATA / "service.lock"
LAUNCHER = HOME / "devdesk.sh"


@contextmanager
def lock(path):
    with path.open("a") as fd:
        try:
            fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            raise Problem("Another Devdesk process is active. Run devdesk.sh status.")
        yield


def server_locked():
    try:
        with lock(LOCK):
            return False
    except Problem:
        return True


def call(state, stop=False):
    conn = http.client.HTTPConnection("127.0.0.1", state["port"], timeout=2)
    try:
        if stop:
            conn.request("POST", "/_stop", body=b"", headers={"Authorization": "Bearer " + state["admin"]})
        else:
            conn.request("GET", "/health")
        response = conn.getresponse()
        require(response.status == 200, "Unexpected local response.")
        return json.loads(response.read(2048))
    finally:
        conn.close()


def running():
    if not server_locked():
        return None
    try:
        s = json.loads(STATE.read_bytes())
        if call(s).get("instance") == s["instance"]:
            return s
    except (OSError, ValueError, KeyError, Problem, http.client.HTTPException):
        pass
    raise Problem("Devdesk is starting or busy. Check status and logs.")


def serve(port):
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    with lock(LOCK):
        initialize()
        for candidate in range(port, min(65536, port + 21)):
            try:
                srv = Server(candidate)
                break
            except OSError as err:
                if err.errno != errno.EADDRINUSE:
                    raise
        else:
            raise Problem("No free port here. Run devdesk.sh start --port 9088.")
        with srv:
            state = dict(port=srv.server_port, key=srv.key, admin=srv.admin,
                         instance=srv.instance, pid=os.getpid())
            tmp = STATE.with_suffix(".new")
            tmp.write_text(json.dumps(state), encoding="ascii")
            os.replace(tmp, STATE)
            def finish(*_):
                threading.Thread(target=srv.shutdown, daemon=True).start()
            signal.signal(signal.SIGTERM, finish)
            signal.signal(signal.SIGINT, finish)
            logging.info("Devdesk %s listening on 127.0.0.1:%d", VERSION, srv.server_port)
            try:
                srv.serve_forever(poll_interval=0.15)
            finally:
                STATE.unlink(missing_ok=True)
                logging.info("Server stopped")


def stop():
    state = running()
    if not state:
        print("Devdesk is already stopped.")
        return
    require(call(state, stop=True).get("ok"), "Could not request shutdown.")
    for _ in range(340):
        if not server_locked():
            print("Devdesk stopped.")
            return
        time.sleep(.1)
    raise Problem("Still finishing an active request. Check status before restarting.")


def start(port, launch):
    state = running()
    if not state:
        if LOG.exists() and LOG.stat().st_size > 2_000_000:
            os.replace(LOG, DATA / "service.previous.log")
        with LOG.open("ab") as output:
            proc = subprocess.Popen([sys.executable, "-IB", str(APP / "devdesk.py"),
                                     "_serve", "--port", str(port)], cwd=HOME,
                                    stdin=subprocess.DEVNULL, stdout=output, stderr=output,
                                    start_new_session=True, close_fds=True)
        for _ in range(150):
            if proc.poll() is not None:
                break
            if STATE.exists():
                try:
                    state = running()
                    if state and state["pid"] == proc.pid:
                        break
                    state = None
                except Problem:
                    pass
            time.sleep(.1)
        require(state, f"Startup failed. See {LOG} or run bash \"{LAUNCHER}\" logs.")
    url = "http://127.0.0.1:{port}/#unlock={key}".format(**state)
    print(f"Devdesk {VERSION} running on port {state['port']}.")
    print("Open this private link on this device. Keep it secret until you stop the server.")
    print(url, flush=True)
    if launch:
        opener = shutil.which("termux-open-url")
        if not opener and (os.environ.get("DISPLAY") or os.environ.get("WAYLAND_DISPLAY")):
            opener = shutil.which("xdg-open")
        if opener:
            try:
                subprocess.Popen([opener, url], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                                 stdin=subprocess.DEVNULL, start_new_session=True)
            except OSError:
                print("Open the link above in your browser.")


def backup():
    stamp = datetime.datetime.now().strftime("%Y%m%d-%H%M%S")
    path = HOME / "backups" / f"Devdesk-{stamp}-{secrets.token_hex(3)}.sqlite3"
    print("Backup saved to", snapshot(DB, path), flush=True)


def main():
    os.umask(0o077)
    parser = argparse.ArgumentParser(description="Devdesk Local " + VERSION)
    parser.add_argument("command", choices=["start", "open", "stop", "status", "restart",
                        "logs", "backup", "restore", "check", "_serve"])
    parser.add_argument("source", nargs="?", help="Devdesk SQLite backup for restore")
    parser.add_argument("--port", type=int, default=8786)
    args = parser.parse_args()
    c = args.command
    require((c == "restore") == bool(args.source), "Use restore with one Devdesk .sqlite3 backup.")
    require(1024 <= args.port <= 65535, "Choose a port between 1024 and 65535.")
    require((HOME / ".devdesk-local").is_file(), "Run bash install.sh first.")
    DATA.mkdir(mode=0o700, exist_ok=True)
    if c == "_serve":
        return serve(args.port)
    if c == "logs":
        if LOG.exists():
            print("\n".join(LOG.read_text(errors="replace").splitlines()[-70:]))
        else:
            print("No log entries yet.")
        return
    with lock(DATA / "manager.lock"):
        if c in ("stop", "restart"):
            stop()
        if c in ("start", "open", "restart"):
            start(args.port, c == "open")
        if c == "status":
            s = running()
            print(f"Devdesk running on 127.0.0.1:{s['port']} (PID {s['pid']})." if s else "Devdesk stopped.")
        if c == "check":
            count = check_files()
            if not DB.exists() and not server_locked():
                initialize()
            with connect() as con:
                print(f"OK · {count} installation files, 39 bundled artifacts")
                print("OK · SQLite ·", audit(con))
        if c == "backup":
            backup()
        if c == "restore":
            require(not server_locked(), "Stop Devdesk before restoring.")
            src = Path(args.source).expanduser().resolve()
            require(src.is_file() and src != DB, "Select a separate, trusted backup file.")
            if DB.exists():
                backup()
            snapshot(src, DB, replace=True)
            print("Restored. Run devdesk.sh open.")


if __name__ == "__main__":
    try:
        main()
    except (Problem, OSError, sqlite3.Error, ValueError, KeyError, http.client.HTTPException) as err:
        sys.exit("Devdesk: " + str(err))
