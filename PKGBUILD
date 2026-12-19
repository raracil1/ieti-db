# Maintainer: Rafael Aracil <raracil1@xtec.cat>
# Ieti-db: gestor moderno de bases de datos SQLite (Tauri + Rust + SQLite embebido)

pkgname=ieti-db
pkgver=0.1.0
pkgrel=5
pkgdesc='Gestor moderno de bases de datos SQLite: diseñador de tablas, rejilla de datos y editor SQL'
arch=('x86_64' 'aarch64')
url="https://github.com/raracil1/ieti-db"
license=('MIT')
depends=(
  'gcc-libs'
  'glib2'
  'glibc'
  'gtk3'
  'hicolor-icon-theme'
  'shadow'
  'xdg-utils'
  'webkit2gtk-4.1'
)
makedepends=('cargo' 'nodejs' 'npm')
provides=("$pkgname")
conflicts=("$pkgname-git")
replaces=()
backup=()
options=('!lto' '!debug')
install=ieti-db.install
changelog=
source=("$pkgname-$pkgver.tar.gz::https://github.com/raracil1/ieti-db/releases/download/v$pkgver/$pkgname-$pkgver.tar.gz")
sha256sums=('1e2028c8247f3ea05693714a30f1acc868ebc8e071238bf6d2eed38e5265c36a')

prepare() {
  cd "$pkgname-$pkgver/app"
  export CARGO_HOME="$srcdir/cargo-home"
  (cd src-tauri && cargo fetch --locked)
  npm ci --ignore-scripts --no-audit --no-fund
}

build() {
  cd "$pkgname-$pkgver/app"
  export CARGO_HOME="$srcdir/cargo-home"
  export CARGO_TARGET_DIR="$srcdir/cargo-target"
  export RUSTFLAGS="${RUSTFLAGS:-} --remap-path-prefix=$srcdir=/usr/src/ieti-db"

  npm run build
  (cd src-tauri && cargo build --release --locked --offline)
}

check() {
  local bin="$srcdir/cargo-target/release/ieti-db"
  ldd "$bin" | grep -q 'not found' && {
    error 'Faltan bibliotecas compartidas en tiempo de enlace'
    exit 1
  }
  return 0
}

package() {
  cd "$pkgname-$pkgver"

  install -Dm755 "$srcdir/cargo-target/release/ieti-db" "$pkgdir/usr/bin/ieti-db"
  install -Dm755 "$srcdir/cargo-target/release/ieti-db-teacher-setup" "$pkgdir/usr/bin/ieti-db-teacher-setup"

  install -Dm644 packaging/ieti-db.desktop \
    "$pkgdir/usr/share/applications/ieti-db.desktop"
  install -Dm644 packaging/ieti-db.metainfo.xml \
    "$pkgdir/usr/share/metainfo/ieti-db.metainfo.xml"
  install -Dm644 packaging/ieti-db.svg \
    "$pkgdir/usr/share/icons/hicolor/scalable/apps/ieti-db.svg"

  local size
  for size in 32 48 64 128 256 512; do
    install -Dm644 "packaging/icons/${size}.png" \
      "$pkgdir/usr/share/icons/hicolor/${size}x${size}/apps/ieti-db.png"
  done

  install -Dm644 LICENSE "$pkgdir/usr/share/licenses/$pkgname/LICENSE"
}
