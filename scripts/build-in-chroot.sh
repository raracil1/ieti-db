#!/usr/bin/env bash
# Reproducible build in a clean chroot with devtools (recommended before
# uploading to the AUR). The PKGBUILD must point to a published tarball whose
# sha256sum is filled in, e.g. a GitHub release archive:
#
#   https://github.com/raracil1/ieti-db/releases/download/v0.1.0/ieti-db-0.1.0.tar.gz
#
# Usage: ./scripts/build-in-chroot.sh [ruta-chroot]
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CHROOT="${1:-$HOME/chroot}"
PKGDIR="$ROOT/arch/aur-ieti-db"

if ! command -v makechrootpkg >/dev/null; then
  echo "error: instala devtools: sudo pacman -S --needed devtools" >&2
  exit 1
fi

if grep -q '__SHA256__' "$ROOT/PKGBUILD"; then
  echo "error: rellena sha256sums en PKGBUILD (publica antes el tag en GitHub)." >&2
  echo "       Para pruebas locales usa scripts/build-arch-package.sh" >&2
  exit 1
fi

rm -rf "$PKGDIR"
mkdir -p "$PKGDIR"
cp "$ROOT/PKGBUILD" "$PKGDIR/PKGBUILD"
( cd "$PKGDIR" && makepkg --printsrcinfo > .SRCINFO )

sudo mkdir -p "$CHROOT"
[ -f "$CHROOT/root/.arch-chroot" ] || sudo mkarchroot "$CHROOT/root" base-devel
makechrootpkg -c -r "$CHROOT" -D "$PKGDIR"
cp -v "$PKGDIR"/*.pkg.tar.* "$ROOT/dist/pkg/" 2>/dev/null || true
