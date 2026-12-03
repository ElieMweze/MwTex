#!/usr/bin/env bash
# MwTex installer for Ubuntu (22.04, 24.04 and newer) and Debian-based systems.
#
#   git clone https://github.com/ElieMweze/MwTex.git
#   cd MwTex
#   sudo ./install.sh
#
# Installation downloads packages once (apt, npm). After that MwTex runs fully
# offline: slides are compiled to PDF with the local pdflatex.
#
# Options:
#   --no-latex     do not install TeX Live (use a LaTeX you already have)
#   --skip-tests   do not run the test suite before installing
#
# Created by Elie Mweze - MIT License.
set -euo pipefail

PREFIX=/opt/mwtex
NODE_VERSION=20.18.1
INSTALL_LATEX=1
RUN_TESTS=1
for a in "$@"; do
  case "$a" in
    --no-latex) INSTALL_LATEX=0 ;;
    --skip-tests) RUN_TESTS=0 ;;
    -h|--help) sed -n '2,15p' "$0"; exit 0 ;;
    *) echo "Unknown option: $a" >&2; exit 1 ;;
  esac
done

step() { printf '\n\033[1;34m==> %s\033[0m\n' "$*"; }
die() { printf '\033[1;31mError: %s\033[0m\n' "$*" >&2; exit 1; }

[ "$(id -u)" -eq 0 ] || die "please run with sudo:  sudo ./install.sh"
command -v apt-get >/dev/null || die "this installer needs an Ubuntu/Debian system (apt-get)."

SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
[ -f "$SRC/package.json" ] && [ -d "$SRC/electron" ] || die "run this script from the MwTex source folder."

# Build as the normal user (not root) when started with sudo.
BUILD_USER="${SUDO_USER:-root}"
as_user() {
  if [ "$BUILD_USER" != root ]; then sudo -u "$BUILD_USER" -H env PATH="$PATH" "$@"; else "$@"; fi
}

# ---------------------------------------------------------------- 1. packages
step "Installing system packages (apt)"
export DEBIAN_FRONTEND=noninteractive
apt-get update

# pick the first package name that exists (Ubuntu 24.04 renamed some to *t64)
pick() { for p in "$@"; do apt-cache show "$p" >/dev/null 2>&1 && { echo "$p"; return; }; done; }

PKGS=(curl ca-certificates xz-utils xdg-utils desktop-file-utils shared-mime-info)
# libraries needed by the Electron window
for alts in "libgtk-3-0t64 libgtk-3-0" "libnss3" "libxss1" "libasound2t64 libasound2" \
            "libgbm1" "libatk-bridge2.0-0t64 libatk-bridge2.0-0" "libdrm2" "libxkbcommon0" \
            "libxshmfence1" "libsecret-1-0" "libnotify4" "libuuid1" "libxtst6"; do
  p="$(pick $alts)"; [ -n "$p" ] && PKGS+=("$p")
done
if [ "$INSTALL_LATEX" = 1 ]; then
  # LaTeX + Beamer for the offline PDF preview / export
  PKGS+=(texlive-latex-base texlive-latex-recommended texlive-latex-extra
         texlive-fonts-recommended texlive-pictures lmodern)
fi
apt-get install -y --no-install-recommends "${PKGS[@]}"

# ---------------------------------------------------------------- 2. Node.js (build only)
step "Checking Node.js (needed only to build MwTex)"
node_ok() { command -v node >/dev/null && [ "$(node -p 'process.versions.node.split(".")[0]')" -ge 18 ] 2>/dev/null; }
TMP_NODE=""
if ! node_ok; then
  case "$(uname -m)" in
    x86_64) NARCH=x64 ;;
    aarch64|arm64) NARCH=arm64 ;;
    *) die "unsupported CPU $(uname -m); install Node.js 18+ yourself and re-run." ;;
  esac
  TMP_NODE="$(mktemp -d)"
  echo "Downloading Node.js $NODE_VERSION ($NARCH) into a temporary folder…"
  curl -fsSL "https://nodejs.org/dist/v$NODE_VERSION/node-v$NODE_VERSION-linux-$NARCH.tar.xz" \
    | tar -xJ -C "$TMP_NODE" --strip-components=1
  chmod -R a+rX "$TMP_NODE"
  export PATH="$TMP_NODE/bin:$PATH"
fi
echo "Using node $(node -v), npm $(npm -v)"

# ---------------------------------------------------------------- 3. build
step "Installing JavaScript dependencies (npm ci)"
cd "$SRC"
if [ "$BUILD_USER" != root ]; then chown -R "$BUILD_USER" "$SRC"; fi
as_user npm ci --no-audit --no-fund

if [ "$RUN_TESTS" = 1 ]; then
  step "Running tests"
  as_user npm test
fi

step "Building MwTex"
as_user npm run build
[ -x "$SRC/node_modules/electron/dist/electron" ] || die "Electron was not downloaded (node_modules/electron/dist missing)."

# ---------------------------------------------------------------- 4. install
step "Installing to $PREFIX"
rm -rf "$PREFIX"
mkdir -p "$PREFIX/app/build"
cp -r "$SRC/dist" "$SRC/electron" "$SRC/package.json" "$PREFIX/app/"
cp -r "$SRC/build/icons" "$PREFIX/app/build/"
cp -r "$SRC/node_modules/electron/dist" "$PREFIX/electron"
if [ -f "$SRC/LICENSE" ]; then cp "$SRC/LICENSE" "$PREFIX/"; fi
chown -R root:root "$PREFIX"
chmod -R a+rX "$PREFIX"
# Chromium sandbox helper must be setuid root
chmod 4755 "$PREFIX/electron/chrome-sandbox"

# Ubuntu 24.04+ restricts unprivileged user namespaces: allow them for MwTex
if [ -d /etc/apparmor.d ] && [ -f /etc/apparmor.d/abi/4.0 ]; then
  cat > /etc/apparmor.d/mwtex <<'EOF'
# AppArmor profile for MwTex (Electron needs user namespaces for its sandbox)
abi <abi/4.0>,
include <tunables/global>

profile mwtex /opt/mwtex/electron/electron flags=(unconfined) {
  userns,
  include if exists <local/mwtex>
}
EOF
  if command -v apparmor_parser >/dev/null; then apparmor_parser -r /etc/apparmor.d/mwtex || true; fi
fi

# launcher command
cat > /usr/bin/mwtex <<'EOF'
#!/bin/sh
# MwTex launcher
exec /opt/mwtex/electron/electron /opt/mwtex/app "$@"
EOF
chmod 755 /usr/bin/mwtex

# ---------------------------------------------------------------- 5. menu + icon
step "Adding MwTex to the applications menu"
for s in 16 24 32 48 64 128 256 512; do
  install -Dm644 "$SRC/build/icons/${s}x${s}.png" "/usr/share/icons/hicolor/${s}x${s}/apps/mwtex.png"
done
install -Dm644 "$SRC/build/mwtex.desktop" /usr/share/applications/mwtex.desktop
command -v desktop-file-validate >/dev/null && desktop-file-validate /usr/share/applications/mwtex.desktop || true
command -v update-desktop-database >/dev/null && update-desktop-database -q /usr/share/applications || true
command -v gtk-update-icon-cache >/dev/null && gtk-update-icon-cache -q -t -f /usr/share/icons/hicolor || true

if [ -n "$TMP_NODE" ]; then rm -rf "$TMP_NODE"; fi

# ---------------------------------------------------------------- done
step "Done"
if command -v pdflatex >/dev/null; then
  echo "pdflatex: $(command -v pdflatex)  (PDF preview works offline)"
else
  echo "Warning: pdflatex not found - the PDF preview needs it (sudo apt install texlive-latex-extra)."
fi
cat <<EOF

MwTex is installed.
  * Open it from the applications menu (search "MwTex"), or
  * run:  mwtex            or   mwtex my-slides.tex
  * Press F7 inside MwTex to compile and see the PDF.

Uninstall with:  sudo ./uninstall.sh
EOF
