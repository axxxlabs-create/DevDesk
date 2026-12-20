#!/usr/bin/env bash
set -eu
umask 077
base="$(cd -- "$(dirname -- "$0")" && pwd -P)"
if ! command -v python3 >/dev/null 2>&1; then
    echo "Install Python first. Termux: pkg install python  |  Ubuntu: sudo apt install python3" >&2
    exit 1
fi
python3 -IB -c 'import sys,sqlite3,fcntl; assert sys.version_info >= (3,9)' || {
    echo 'Devdesk needs Python 3.9 or newer with sqlite3 and fcntl.' >&2
    exit 1
}
exec python3 -IB "$base/install.py" "$@"
