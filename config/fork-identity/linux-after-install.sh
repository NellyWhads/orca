#!/bin/bash
# FORK-ONLY: F-Orca's deb/rpm postinst. It touches only /opt/F-Orca and /usr/bin/f-orca, never the
# official Orca's folder or /usr/bin/orca-ide. Hardening mirrors resources/linux/packaging/after-install.sh.
set -e

dir="/opt/F-Orca"
link="/usr/bin/f-orca"
shim="$dir/resources/bin/orca-ide"

# Never harden or link through a symlinked install root.
if [ ! -d "$dir" ] || [ -L "$dir" ]; then
  exit 0
fi

chmod go-w "$dir" || true
if command -v find >/dev/null 2>&1; then
  # One path per -exec: a parent is hardened before its children are read.
  find "$dir" -xdev \( -type d -o -type f \) \( -perm -020 -o -perm -002 \) -exec chmod go-w {} \; || true
fi

sandbox="$dir/chrome-sandbox"
if [ -f "$sandbox" ] && [ ! -L "$sandbox" ]; then
  chmod 4755 "$sandbox" || true
fi

if [ -d "$dir/resources/bin" ] && [ ! -L "$dir/resources" ] && [ ! -L "$dir/resources/bin" ] &&
  [ -f "$shim" ] && [ ! -L "$shim" ] && [ -x "$shim" ]; then
  # Replace only our own link; an unrelated f-orca stays.
  if { [ ! -e "$link" ] && [ ! -L "$link" ]; } ||
    { [ -L "$link" ] && [ "$(readlink "$link")" = "$shim" ]; }; then
    ln -sfn -- "$shim" "$link"
  fi
fi

exit 0
