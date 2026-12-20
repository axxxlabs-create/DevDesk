"""Install a verified copy, preserving previous data and refusing foreign targets."""
import argparse
import fcntl
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

BASE = Path(__file__).resolve().parent
sys.path.insert(0, str(BASE))
from storage import VERSION, Problem, check_files, require


def install():
    os.umask(0o077)
    p = argparse.ArgumentParser(description="Install Devdesk Local " + VERSION)
    p.add_argument("--prefix", type=Path, default=Path.home() / "Devdesk")
    p.add_argument("--port", type=int, default=8786)
    p.add_argument("--no-start", action="store_true")
    p.add_argument("--open", action="store_true", help="Ask the OS to open the private URL")
    opt = p.parse_args()
    require(1024 <= opt.port <= 65535, "Choose a port from 1024 through 65535.")
    dest = opt.prefix.expanduser().absolute()
    require(not dest.is_symlink(), "Choose a private folder rather than a symbolic link.")
    dest = dest.resolve()
    require(dest != BASE and BASE not in dest.parents and dest not in BASE.parents,
            "Choose an installation folder separate from the unpacked release.")
    check_files()
    print("Verified the package and all 39 bundled artifacts.", flush=True)
    dest.mkdir(mode=0o700, parents=True, exist_ok=True)
    marker = dest / ".devdesk-local"
    if any(dest.iterdir()):
        require(marker.is_file() and marker.read_text().strip() == "Devdesk-Local-v1",
                f"{dest} contains other files. Choose another location with --prefix.")
    for name in ("data", "backups", "app", "devdesk.sh", ".devdesk-local"):
        require(not (dest / name).is_symlink(), "Unexpected symbolic link in the install folder.")
    dest.chmod(0o700)
    marker.write_text("Devdesk-Local-v1\n")
    data = dest / "data"
    data.mkdir(mode=0o700, exist_ok=True)
    data.chmod(0o700)
    cmd = ["bash", str(dest / "devdesk.sh")]
    with (data / "manager.lock").open("a") as manager, (data / "service.lock").open("a") as service:
        for handle in (manager, service):
            try:
                fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError:
                raise Problem(f'Devdesk is active. Run bash "{dest}/devdesk.sh" stop and retry.')
        with tempfile.TemporaryDirectory(dir=dest) as temp:
            stage = Path(temp) / "app"
            stage.mkdir()
            listing = (BASE / "SHA256SUMS").read_text(encoding="utf-8").splitlines()
            for name in ["SHA256SUMS"] + [line.split("  ", 1)[1] for line in listing]:
                path = stage / name
                path.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(BASE / name, path)
                path.chmod(0o700 if path.suffix == ".sh" else 0o600)
            check_files(stage)
            previous = Path(temp) / "old-app"
            app = dest / "app"
            if app.exists():
                app.rename(previous)
            try:
                stage.rename(app)
                shutil.copyfile(app / "devdesk.sh", Path(temp) / "launcher")
                (Path(temp) / "launcher").chmod(0o700)
                os.replace(Path(temp) / "launcher", dest / "devdesk.sh")
            except BaseException:
                if app.exists():
                    app.rename(stage)
                if previous.exists():
                    previous.rename(app)
                raise
    print(f"Installed Devdesk {VERSION} in {dest}", flush=True)
    subprocess.run(cmd + ["check"], check=True)
    print(f'Launcher: bash "{dest}/devdesk.sh" open', flush=True)
    if not opt.no_start:
        subprocess.run(cmd + ["open" if opt.open else "start", "--port", str(opt.port)], check=True)


if __name__ == "__main__":
    try:
        install()
    except (OSError, ValueError, Problem, subprocess.CalledProcessError) as err:
        sys.exit("Installer: " + str(err))
