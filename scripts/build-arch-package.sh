#!/usr/bin/env bash
# Builds an installable Arch Linux package (ieti-db-<ver>-<rel>-<arch>.pkg.tar.zst)
# from the current working tree, using makepkg.
#
#   ./scripts/build-arch-package.sh          # build only
#   ./scripts/build-arch-package.sh -i       # build and install with pacman
#
# Extra arguments are passed to makepkg.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VERSION="$(grep -m1 '^version' "$ROOT/app/src-tauri/Cargo.toml" | sed -E 's/.*"([^"]+)".*/\1/')"
NAME="ieti-db-$VERSION"
BUILD="$ROOT/dist/arch-build"

if ! command -v makepkg >/dev/null; then
  echo "error: makepkg no está disponible. Este script debe ejecutarse en Arch Linux con base-devel." >&2
  exit 1
fi

echo "==> Creando tarball fuente $NAME"
rm -rf "$BUILD"
mkdir -p "$BUILD"
"$ROOT/scripts/make-source-tarball.sh" "$BUILD" >/dev/null

SHA="$(cut -d' ' -f1 "$BUILD/$NAME.tar.gz.sha256")"
sed -e "s|__PKGVER__|$VERSION|" \
    -e "s|__SOURCE_FILE__|$NAME.tar.gz|" \
    -e "s|__SHA256__|$SHA|" \
    "$ROOT/PKGBUILD.local.in" > "$BUILD/PKGBUILD"
cp "$ROOT/ieti-db.install" "$BUILD/ieti-db.install"

echo "==> Ejecutando makepkg"
cd "$BUILD"
makepkg -fs --noconfirm "$@"

mkdir -p "$ROOT/dist/pkg"
cp -v ./*.pkg.tar.zst "$ROOT/dist/pkg/"
( cd "$ROOT/dist/pkg" && sha256sum ./*.pkg.tar.zst > SHA256SUMS )
echo "==> Paquete listo en $ROOT/dist/pkg/"
