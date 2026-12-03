#!/usr/bin/env bash
# Removes MwTex installed by install.sh.  Usage:  sudo ./uninstall.sh
# (TeX Live and the other apt packages are kept; remove them with apt if you wish.)
set -euo pipefail
[ "$(id -u)" -eq 0 ] || { echo "Please run with sudo:  sudo ./uninstall.sh" >&2; exit 1; }

rm -rf /opt/mwtex
rm -f /usr/bin/mwtex /usr/share/applications/mwtex.desktop
for s in 16 24 32 48 64 128 256 512; do rm -f "/usr/share/icons/hicolor/${s}x${s}/apps/mwtex.png"; done
if [ -f /etc/apparmor.d/mwtex ]; then
  if command -v apparmor_parser >/dev/null; then apparmor_parser -R /etc/apparmor.d/mwtex 2>/dev/null || true; fi
  rm -f /etc/apparmor.d/mwtex
fi
if command -v update-desktop-database >/dev/null; then update-desktop-database -q /usr/share/applications || true; fi
if command -v gtk-update-icon-cache >/dev/null; then gtk-update-icon-cache -q -t -f /usr/share/icons/hicolor || true; fi
echo "MwTex has been removed. Your .tex files are untouched."
