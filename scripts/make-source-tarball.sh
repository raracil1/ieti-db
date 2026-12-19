#!/usr/bin/env bash
# Creates a reproducible source tarball (ieti-db-<version>.tar.gz) from the
# working tree. Package recipes remain outside the source asset to avoid a
# checksum that depends on itself; the release archive contains app, packaging,
# docs, arch development metadata, scripts, LICENSE and README.md.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VERSION="$(grep -m1 '^version' "$ROOT/app/src-tauri/Cargo.toml" | sed -E 's/.*"([^"]+)".*/\1/')"
OUT="${1:-$ROOT/dist}"
NAME="ieti-db-$VERSION"

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
mkdir -p "$TMP/$NAME"

rsync -a \
  --exclude 'node_modules' \
  --exclude 'src-tauri/target' \
  --exclude 'src-tauri/gen' \
  --exclude 'dist' \
  --exclude '*.log' \
  "$ROOT/app" "$TMP/$NAME/"
cp -a "$ROOT/packaging" "$TMP/$NAME/"
cp -a "$ROOT/LICENSE" "$TMP/$NAME/"
[ -f "$ROOT/README.md" ] && cp -a "$ROOT/README.md" "$TMP/$NAME/"
[ -d "$ROOT/docs" ] && cp -a "$ROOT/docs" "$TMP/$NAME/"
cp -a "$ROOT/PKGBUILD.local.in" "$ROOT/.gitignore" "$ROOT/ieti-db.install" "$TMP/$NAME/"
cp -a "$ROOT/arch" "$ROOT/scripts" "$TMP/$NAME/"
rm -rf "$TMP/$NAME/arch/aur-ieti-db"

# Verify the lockfile is committed/present, makepkg builds with --locked.
[ -f "$TMP/$NAME/app/src-tauri/Cargo.lock" ] || {
  echo "error: falta app/src-tauri/Cargo.lock" >&2
  exit 1
}
[ -f "$TMP/$NAME/app/package-lock.json" ] || {
  echo "error: falta app/package-lock.json" >&2
  exit 1
}

mkdir -p "$OUT"
rm -f "$OUT/$NAME.tar.gz"
tar -C "$TMP" --sort=name --mtime="@${SOURCE_DATE_EPOCH:-0}" \
  --owner=0 --group=0 --numeric-owner \
  -czf "$OUT/$NAME.tar.gz" "$NAME"
( cd "$OUT" && sha256sum "$NAME.tar.gz" > "$NAME.tar.gz.sha256" )

echo "Creado: $OUT/$NAME.tar.gz"
cat "$OUT/$NAME.tar.gz.sha256"
