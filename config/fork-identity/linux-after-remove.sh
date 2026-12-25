#!/bin/bash
# FORK-ONLY: remove only F-Orca's own /usr/bin/f-orca link.
set -e

# RPM passes an instance count; dpkg passes the package lifecycle action.
case "${1-}" in
  0 | remove | purge) ;;
  *) exit 0 ;;
esac

link="/usr/bin/f-orca"
if [ -L "$link" ] && [ "$(readlink "$link" || true)" = "/opt/F-Orca/resources/bin/orca-ide" ]; then
  rm -f "$link"
fi

exit 0
