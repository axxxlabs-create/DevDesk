"""Authenticated loopback HTTP interface for the local dashboard."""
import json
import logging
import secrets
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, quote, unquote, urlsplit

from storage import APP, LIMIT, Problem, connect, parts, read, require, save, upload

STATIC = {
    "/": ("index.html", "text/html; charset=utf-8"),
    "/app.js": ("app.js", "text/javascript; charset=utf-8"),
    "/app.css": ("app.css", "text/css; charset=utf-8"),
    "/favicon.svg": ("favicon.svg", "image/svg+xml"),
    "/geist.woff2": ("geist.woff2", "font/woff2"),
}


class Server(ThreadingHTTPServer):
    daemon_threads = False
    allow_reuse_address = True

    def __init__(self, port):
        self.key = secrets.token_urlsafe(32)
        self.admin = secrets.token_urlsafe(32)
        self.instance = secrets.token_hex(16)
        super().__init__(("127.0.0.1", port), Handler)


class Handler(BaseHTTPRequestHandler):
    server_version = "Devdesk"
    sys_version = ""
    timeout = 30

    def log_message(self, fmt, *args):
        # Never log link parameters, file names or credentials.
        pass

    def begin(self, status, mime, size, name=None):
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(size))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.send_header("Content-Security-Policy", "default-src 'self'; frame-ancestors 'none'; "
                         "style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; "
                         "form-action 'self'; connect-src 'self'")
        if name:
            self.send_header("Content-Disposition", "attachment; filename*=UTF-8''" + quote(name, safe=""))
        self.end_headers()

    def reply(self, data, status=200):
        raw = json.dumps(data, separators=(",", ":")).encode()
        self.begin(status, "application/json; charset=utf-8", len(raw))
        self.wfile.write(raw)

    def dispatch(self):
        host = self.headers.get("Host")
        port = self.server.server_port
        require(host in (f"127.0.0.1:{port}", f"localhost:{port}"), "Use the local launcher URL.", 403)
        require(self.headers.get("Origin", "http://" + host) == "http://" + host, "Local use only.", 403)
        u = urlsplit(self.path)
        require(not u.netloc and not u.scheme)
        post = self.command == "POST"
        path = u.path
        if not post and path in STATIC:
            file, mime = STATIC[path]
            raw = (APP / "web" / file).read_bytes()
            self.begin(200, mime, len(raw))
            self.wfile.write(raw)
            return
        if not post and path == "/health":
            return self.reply({"instance": self.server.instance})
        control = post and path == "/_stop"
        token = self.server.admin if control else self.server.key
        supplied = self.headers.get("Authorization", "")
        require(supplied.isascii() and secrets.compare_digest(supplied, "Bearer " + token),
                "Use the current private launcher link.", 401)
        if control:
            self.reply({"ok": True})
            threading.Thread(target=self.server.shutdown, daemon=True).start()
            return
        args = {k: v[0] for k, v in parse_qs(u.query, max_num_fields=8).items()}
        with connect() as con:
            if post:
                require(self.headers.get("x-devdesk") == "save" and
                        self.headers.get("Sec-Fetch-Site", "same-origin") == "same-origin",
                        "Local requests only.", 403)
                require(not self.headers.get("Transfer-Encoding") and
                        len(self.headers.get_all("Content-Length", [])) == 1)
                n = int(self.headers["Content-Length"])
                require(0 < n <= (LIMIT if path == "/api/files" else 1024*1024),
                        "Check the request size.", 413)
                if path == "/api/desk":
                    require(self.headers.get_content_type() == "application/json")
                    return self.reply(save(con, json.loads(self.rfile.read(n))))
                if path == "/api/files":
                    require(self.headers.get_content_type() == "application/octet-stream")
                    return self.reply(upload(con, args.get("project", ""), args.get("name", ""),
                                             self.rfile, n))
            elif path == "/api/desk":
                return self.reply(read(con))
            elif path == "/api/files" or path.startswith("/artifacts/"):
                key = args.get("id") if path == "/api/files" else None
                name = unquote(path[len("/artifacts/"):]) if path.startswith("/artifacts/") else None
                match = next((f for e in read(con)["entries"] for f in e["files"]
                              if (key and f.get("key") == key)
                              or (name and "key" not in f and f["name"] == name)), None)
                require(match, "File unavailable.", 404)
                if key:
                    require(con.execute("SELECT 1 FROM uploads WHERE id=?", (key,)).fetchone(),
                            "Missing upload.", 404)
                    source = parts(con, key)
                else:
                    # Only use the bundled file name after an exact catalog match.
                    require("/" not in name and "\\" not in name and name not in (".", ".."))
                    source = [(APP / "artifacts" / name).read_bytes()]
                self.begin(200, "application/octet-stream", match["size"], match["name"])
                for chunk in source:
                    self.wfile.write(chunk)
                return
        raise Problem("Unknown address.", 404)

    def do_GET(self):
        try:
            self.dispatch()
        except Problem as err:
            self.reply({"error": str(err)}, err.code)
        except (ValueError, RecursionError):
            self.reply({"error": "Check the date, file name and field values."}, 400)
        except (BrokenPipeError, ConnectionResetError, TimeoutError):
            return
        except Exception:
            logging.exception("Request failed")
            self.reply({"error": "Local storage error. Check free space and devdesk.sh logs."}, 500)

    do_POST = do_GET
