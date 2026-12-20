#!/usr/bin/env bash
set -eu
umask 077
base="$(cd -- "$(dirname -- "$0")" && pwd -P)"
if [ "$#" -eq 0 ]; then set -- open; fi
exec python3 -IB "$base/app/devdesk.py" "$@"
