"""SQLite persistence, validation, and local file handling for Devdesk."""
import datetime
import hashlib
import json
import os
from pathlib import Path
import re
import sqlite3
import tempfile
import time
import uuid
from contextlib import closing, contextmanager

APP = Path(__file__).resolve().parent
HOME = APP.parent
DATA = HOME / "data"
DB = DATA / "devdesk.sqlite3"
VERSION = "1.0.0"
SCHEMA = 1
LIMIT = 64 * 1024 * 1024
BLOCK = 512 * 1024
OPTIONS = {
    "kind": ["Feature", "Task", "Bug", "Test", "Release", "Log", "Install note"],
    "area": ["CMS", "Dashboard", "Gallery", "Core", "Installation", "Other"],
    "status": ["Planned", "In progress", "In review", "Verified", "Open",
               "Incomplete", "Failed", "Resolved", "Recorded"],
    "priority": ["P1", "P2", "P3", "P4", "None"],
    "platform": ["Termux", "Ubuntu", "Both", "Linux", "General"],
}


class Problem(Exception):
    def __init__(self, message, code=400):
        super().__init__(message)
        self.code = code


def require(ok, text="Check the required fields, dates and file names.", code=400):
    if not ok:
        raise Problem(text, code)


def check_files(base=APP):
    listing = (base / "SHA256SUMS").read_text(encoding="utf-8").splitlines()
    for line in listing:
        digest, name = line.split("  ", 1)
        target = base / name
        require(not Path(name).is_absolute() and ".." not in Path(name).parts
                and not target.is_symlink() and target.is_file(), "Missing file: " + name)
        require(hashlib.sha256(target.read_bytes()).hexdigest() == digest,
                "File check failed: " + name)
    seed = json.loads((base / "seed.json").read_bytes())
    files = [f for entry in seed["entries"] for f in entry["files"]]
    require(len(files) == 39 and len(seed["entries"]) == 98 and len(seed["projects"]) == 9,
            "Incomplete initial workspace.")
    for f in files:
        content = (base / "artifacts" / f["name"]).read_bytes()
        require(len(content) == f["size"] and hashlib.sha256(content).hexdigest() == f["sha"],
                "Artifact check failed: " + f["name"])
    return len(listing)


@contextmanager
def connect(path=DB):
    with closing(sqlite3.connect(path.as_uri() + "?mode=rw", uri=True, timeout=15)) as con:
        con.execute("PRAGMA foreign_keys=ON")
        con.execute("PRAGMA trusted_schema=OFF")
        with con:
            yield con


def initialize():
    DATA.mkdir(mode=0o700, exist_ok=True)
    if DB.exists():
        with connect() as con:
            check_schema(con)
        return
    seed = json.loads((APP / "seed.json").read_bytes())
    with tempfile.TemporaryDirectory(dir=DATA) as temp:
        dest = Path(temp) / "new.db"
        with closing(sqlite3.connect(dest)) as con, con:
            con.executescript("""
              PRAGMA application_id = 1146504267;
              PRAGMA user_version = 1;
              CREATE TABLE records(
                id TEXT UNIQUE NOT NULL, kind TEXT NOT NULL, rev INTEGER NOT NULL,
                payload TEXT NOT NULL, hidden INTEGER NOT NULL DEFAULT 0);
              CREATE TABLE uploads(
                id TEXT PRIMARY KEY, project TEXT NOT NULL, name TEXT NOT NULL,
                size INTEGER NOT NULL, sha TEXT NOT NULL, created INTEGER NOT NULL);
              CREATE TABLE parts(
                id TEXT REFERENCES uploads(id) ON DELETE CASCADE, n INTEGER,
                body BLOB NOT NULL, PRIMARY KEY(id,n));
            """)
            for kind, rows in (("project", seed["projects"]), ("entry", seed["entries"])):
                con.executemany("INSERT INTO records(id,kind,rev,payload) VALUES(?,?,0,?)",
                                [(r["id"], kind, json.dumps(r)) for r in rows])
        dest.chmod(0o600)
        os.replace(dest, DB)


def check_schema(con):
    require(con.execute("PRAGMA application_id").fetchone()[0] == 1146504267
            and con.execute("PRAGMA user_version").fetchone()[0] == SCHEMA,
            "Expected a Devdesk Local v1 database.")


def read(con):
    data = {"projects": [], "entries": []}
    for kind, raw in con.execute("SELECT kind,payload FROM records WHERE hidden=0 ORDER BY rowid"):
        data["projects" if kind == "project" else "entries"].append(json.loads(raw))
    return data


def valid_name(name):
    return (isinstance(name, str) and name not in (".", "..") and name.strip()
            and len(name) <= 220 and not re.search(r"[/\\\x00-\x1f\x7f]", name))


def save(con, body):
    require(isinstance(body, dict))
    kind, value = body.get("type"), body.get("value")
    require(kind in ("project", "entry") and isinstance(value, dict))
    uid, rev = value.get("id"), value.get("rev")
    require(isinstance(uid, str) and re.fullmatch("[a-z0-9-]{1,60}", uid)
            and uid != "constructor" and type(rev) is int and 0 <= rev < 2**52)
    con.execute("BEGIN IMMEDIATE")
    row = con.execute("SELECT kind,rev,payload,hidden FROM records WHERE id=?", (uid,)).fetchone()
    if row:
        require(row[0] == kind and row[1] == rev and not row[3],
                "Another change was saved. Refresh the workspace before retrying.", 409)
    else:
        require(rev == 0, "Refresh the workspace before retrying.", 409)
    old = json.loads(row[2]) if row else {}
    projects = {p["id"]: p for p in (json.loads(r[0]) for r in
                con.execute("SELECT payload FROM records WHERE kind='project'"))}
    result = {"id": uid, "rev": rev + 1}

    def string(field, limit, required=False, trim=False):
        v = value.get(field)
        require(isinstance(v, str))
        v.encode("utf-8")
        if trim:
            v = v.strip()
        require(len(v) <= limit and (not required or v.strip()))
        result[field] = v

    if kind == "project":
        string("name", 80, True, True)
        string("about", 400)
        links = value.get("links")
        require(type(value.get("utility")) is bool and isinstance(links, list) and len(links) <= 100
                and all(isinstance(x, str) and x in projects and x != uid for x in links))
        require(all(p["name"].casefold() != result["name"].casefold()
                    for key, p in projects.items() if key != uid), "Project name already in use.", 409)
        result.update(utility=value["utility"], links=list(dict.fromkeys(links)))
    else:
        project = value.get("project")
        require(isinstance(project, str) and project in projects and
                (not row or project == old["project"]), "Check the selected project.")
        string("title", 180, True, True)
        string("version", 60, False, True)
        string("date", 10, True)
        require(re.fullmatch(r"\d{4}-\d\d-\d\d", result["date"]))
        datetime.date.fromisoformat(result["date"])
        string("notes", 32000)
        string("code", 62000)
        for field, options in OPTIONS.items():
            require(value.get(field) in options, "Invalid " + field)
            result[field] = value[field]
        deleted = value.get("deleted", False)
        require(type(deleted) is bool and (not deleted or row))
        files = value.get("files")
        require(isinstance(files, list) and len(files) <= 10)
        checked = []
        for item in files:
            require(isinstance(item, dict) and valid_name(item.get("name"))
                    and type(item.get("size")) is int and item["size"] > 0)
            if "key" not in item:
                require(item in old.get("files", []), "Unknown bundled attachment.")
                checked.append(item)
            else:
                key = item["key"]
                require(isinstance(key, str) and re.fullmatch("[a-f0-9-]{36}", key))
                rowfile = con.execute("SELECT name,size,sha FROM uploads WHERE id=? AND project=?",
                                      (key, project)).fetchone()
                require(rowfile and rowfile[:2] == (item["name"], item["size"]),
                        "Attachment unavailable in this project.")
                checked.append(dict(key=key, name=rowfile[0], size=rowfile[1], sha=rowfile[2]))
        if not deleted and result["status"] in ("Verified", "Resolved"):
            require(result["notes"].strip() or result["code"].strip() or checked,
                    "Add evidence for this result.")
        result.update(project=project, modified=int(time.time()*1000), files=checked, deleted=deleted)
    con.execute("""INSERT INTO records(id,kind,rev,payload,hidden) VALUES(?,?,?,?,?)
                   ON CONFLICT(id) DO UPDATE SET rev=excluded.rev,payload=excluded.payload,
                   hidden=excluded.hidden""", (uid, kind, rev+1, json.dumps(result),
                                              int(result.get("deleted", False))))
    con.commit()
    return result


def upload(con, project, name, stream, size):
    require(valid_name(name) and con.execute("SELECT 1 FROM records WHERE kind='project' AND id=?",
                                             (project,)).fetchone(), "Check the file name and project.")
    require(0 < size <= LIMIT, "Choose a nonempty file up to 64 MB.", 413)
    digest = hashlib.sha256()
    key = str(uuid.uuid4())
    with tempfile.SpooledTemporaryFile(max_size=BLOCK, dir=DATA) as temp:
        remaining = size
        while remaining:
            buf = stream.read(min(BLOCK, remaining))
            require(buf, "Incomplete upload.")
            temp.write(buf)
            digest.update(buf)
            remaining -= len(buf)
        sha = digest.hexdigest()
        temp.seek(0)
        con.execute("INSERT INTO uploads VALUES(?,?,?,?,?,?)",
                    (key, project, name, size, sha, int(time.time())))
        con.executemany("INSERT INTO parts VALUES(?,?,?)", (
            (key, i, chunk) for i, chunk in enumerate(iter(lambda: temp.read(BLOCK), b""))))
        con.commit()
    return dict(key=key, name=name, size=size, sha=sha)


def parts(con, key):
    for part, in con.execute("SELECT body FROM parts WHERE id=? ORDER BY n", (key,)):
        yield part


def audit(con):
    check_schema(con)
    require(con.execute("PRAGMA integrity_check").fetchone() == ("ok",), "SQLite integrity failure.")
    require(not con.execute("PRAGMA foreign_key_check").fetchone(), "Orphaned file segment.")
    data = read(con)
    projects = {p["id"] for p in data["projects"]}
    require(projects and all(set(p["links"]) <= projects for p in data["projects"]),
            "Project references are incomplete.")
    files = {}
    for key, project, name, size, sha in con.execute("SELECT id,project,name,size,sha FROM uploads"):
        digest, total = hashlib.sha256(), 0
        for part in parts(con, key):
            digest.update(part)
            total += len(part)
        require(digest.hexdigest() == sha and total == size and project in projects,
                "Upload integrity failure: " + key)
        files[key] = (project, name, size, sha)
    for item in data["entries"]:
        require(item["project"] in projects, "Missing project.")
        for f in item["files"]:
            require(valid_name(f["name"]), "Invalid attachment name.")
            if "key" in f:
                require(files.get(f["key"]) == (item["project"], f["name"], f["size"], f["sha"]),
                        "Attachment reference missing.")
            else:
                path = APP / "artifacts" / f["name"]
                require(path.is_file() and path.stat().st_size == f["size"]
                        and hashlib.sha256(path.read_bytes()).hexdigest() == f["sha"],
                        "Bundled file does not match: " + f["name"])
    return "{} projects, {} updates, {} uploaded files".format(
        len(projects), len(data["entries"]), len(files))


def snapshot(source, dest, replace=False):
    require(source.is_file() and source.resolve() != dest.resolve(), "Choose another database path.")
    require(replace or not dest.exists(), "The backup destination already exists.")
    dest.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=dest.parent) as temp:
        tmp = Path(temp) / "copy.db"
        with closing(sqlite3.connect(source.resolve().as_uri()+"?mode=ro", uri=True, timeout=15)) as src:
            check_schema(src)
            with closing(sqlite3.connect(tmp)) as out:
                src.backup(out, pages=256)
        with connect(tmp) as check:
            audit(check)
        tmp.chmod(0o600)
        os.replace(tmp, dest)
    return dest
