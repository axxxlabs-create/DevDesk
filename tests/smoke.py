"""Exercise the installed app against a new temporary HOME without using personal data."""
import hashlib
import http.client
import json
import os
from pathlib import Path
import socket
import subprocess
import sys
import tempfile
from urllib.parse import quote, urlencode, urlparse

ROOT = Path(__file__).resolve().parents[1]
ARCHIVE = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else None


def exercise(tmp):
    home = Path(tmp)
    path = home / "Devdesk"
    env = dict(os.environ, HOME=str(home))
    launch = ["bash", str(path / "devdesk.sh")]
    install = [sys.executable, str(ARCHIVE)] if ARCHIVE else ["bash", str(ROOT / "install.sh")]

    def run(cmd, ok=True):
        proc = subprocess.run(cmd, cwd=home, env=env, capture_output=True, text=True, timeout=45)
        if (proc.returncode == 0) != ok:
            raise AssertionError((cmd, proc.returncode, proc.stderr))
        return proc.stdout

    def manage(*args):
        return run(launch + list(args))

    def unlock(text):
        link = urlparse(next(line for line in text.splitlines() if line.startswith("http://127.0.0.1")))
        return link.port, link.fragment.split("=", 1)[1]

    def req(url, value=None, expected=200, extra=None):
        headers = {"Authorization": "Bearer " + token}
        if value is not None:
            headers["x-devdesk"] = "save"
            headers["Content-Type"] = "application/octet-stream"
            if not isinstance(value, bytes):
                value = json.dumps(value).encode()
                headers["Content-Type"] = "application/json"
        headers.update(extra or {})
        conn = http.client.HTTPConnection("127.0.0.1", port, timeout=15)
        try:
            conn.request("POST" if value is not None else "GET", url, value, headers)
            res = conn.getresponse()
            raw = res.read()
            assert res.status == expected, (url, res.status, raw[:120])
            if "application/json" in res.getheader("Content-Type"):
                return json.loads(raw)
            return raw
        finally:
            conn.close()

    def save(value, expected=200, t="entry"):
        return req("/api/desk", {"type": t, "value": value}, expected)

    run(install + ["--no-start"])
    assert "stopped" in manage("status")
    with socket.socket() as busy:
        busy.bind(("127.0.0.1", 0))
        busy.listen()
        occupied = busy.getsockname()[1]
        port, token = unlock(manage("start", "--port", str(occupied)))
        assert port != occupied
    try:
        assert (port, token) == unlock(manage("start"))
        assert b"app.js" in req("/")
        assert len(req("/app.js")) > 100000 and len(req("/app.css")) > 10000
        assert req("/geist.woff2")[:4] == b"wOF2"
        req("/api/desk", expected=401, extra={"Authorization": ""})
        req("/api/desk", expected=403, extra={"Host": "invalid.example"})
        req("/api/desk", {}, 403, {"Origin": "https://invalid.example"})
        req("/api/desk", {}, 403, {"x-devdesk": ""})
        req("/_stop", {}, 401)
        req("/artifacts/..%2Fseed.json", expected=404)
        req("/data/running.json", expected=404)
        print("PASS  Clean install, occupied port, repeat start, UI assets and access checks")
        data = req("/api/desk")
        assert len(data["entries"]) == 98 and len(data["projects"]) == 9
        assert all(not p["links"] for p in data["projects"])
        files = [f for e in data["entries"] for f in e["files"]]
        assert len(files) == 39
        for file in files:
            raw = req("/artifacts/" + quote(file["name"]))
            assert file["size"] == len(raw) and file["sha"] == hashlib.sha256(raw).hexdigest()
        print("PASS  All 39 bundled artifacts downloaded and verified")
        project = dict(id="tmp", rev=0, name="Test project", links=[], utility=True, about="")
        p = save(project, t="project")
        save(dict(p, links=["missing"]), 400, "project")
        p = save(dict(p, links=["po"]), t="project")
        assert p["links"] == ["po"]
        old = data["entries"][0]
        save(dict(old, title="First"), 200)
        save(dict(old, title="Stale"), 409)
        save(dict(old, project="po", rev=1), 400)
        update = dict(old, id="test-1", project="tmp", title="Proof", notes="", code="", files=[],
                      platform="Termux", status="Verified")
        save(update, 400)
        save(dict(update, notes="ok", date="2026-02-30"), 400)
        upload = os.urandom(1130955)
        name = "test résumé #1.bin"
        file = req("/api/files?" + urlencode({"project": "tmp", "name": name}), upload)
        access = "/api/files?id=" + file["key"]
        req(access, expected=404)
        req("/api/files?project=tmp&name=..%2Funsafe", b"text", 400)
        save(dict(update, project="mm", files=[file]), 400)
        item = save(dict(update, files=[file]))
        assert item["files"][0]["sha"] == hashlib.sha256(upload).hexdigest()
        assert req(access) == upload
        assert "99 updates" in manage("check")
        assert "Backup saved" in manage("backup")
        backup = next((path / "backups").glob("*.sqlite3"))
        print("PASS  Projects, links, evidence, invalid dates, conflicts, uploads and isolation")
        prev = token
        port, token = unlock(manage("restart", "--port", str(port)))
        assert token != prev and req(access) == upload
        req("/api/desk", expected=401, extra={"Authorization": "Bearer " + prev})
        save(dict(item, deleted=True))
        req(access, expected=404)
        assert len(req("/api/desk")["entries"]) == 98
        run(launch + ["restore", str(backup)], ok=False)
        run(install + ["--no-start"], ok=False)
        manage("stop")
        run(launch + ["restore", str(path / "app" / "seed.json")], ok=False)
        manage("restore", str(backup))
        run(install + ["--no-start"])
        port, token = unlock(manage("start", "--port", str(port)))
        assert req(access) == upload
        data = req("/api/desk")
        assert len(data["entries"]) == 99 and len(data["projects"]) == 10
        assert data["entries"][0]["title"] == "First"
        assert "1 uploaded files" in manage("check")
        print("PASS  Restart, deletion, backup, restore and reinstall with edits intact")
    finally:
        manage("stop")
    other = home / "unrelated"
    other.mkdir()
    (other / "keep").write_text("original")
    run(install + ["--prefix", str(other), "--no-start"], ok=False)
    assert (other / "keep").read_text() == "original"
    assert "stopped" in manage("status")
    print("PASS  Safe stop and preservation of unrelated directories")


if __name__ == "__main__":
    with tempfile.TemporaryDirectory(prefix="devdesk test ", dir=Path.home()) as temp:
        exercise(temp)
