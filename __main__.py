"""Run the complete ZIP directly with python3, including from Android Downloads."""
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import zipfile

if sys.version_info < (3, 9):
    sys.exit("Use Python 3.9 or newer.")
os.umask(0o077)
with tempfile.TemporaryDirectory(prefix=".devdesk-install-", dir=Path.home()) as tmp:
    with zipfile.ZipFile(sys.argv[0]) as archive:
        for member in archive.infolist():
            path = Path(member.filename)
            if path.is_absolute() or ".." in path.parts:
                sys.exit("Invalid archive path.")
            archive.extract(member, tmp)
    script = Path(tmp) / "Devdesk-1.0.0" / "install.sh"
    sys.exit(subprocess.call(["bash", str(script), *sys.argv[1:]]))
