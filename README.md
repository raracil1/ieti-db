# Ieti-db

Gestor de bases de datos SQLite nativo para Arch Linux (y otras distribuciones), construido con
**Tauri 2 + Rust + React**. SQLite va compilado dentro del ejecutable: no necesita servidores,
motores externos ni un navegador instalado.

## Funcionalidades disponibles

- Abrir y crear bases de datos `.db`, `.sqlite`, `.sqlite3`, y cerrarlas de forma limpia.
- Diseñador visual de tablas: tipos, clave primaria (simple o compuesta), `AUTOINCREMENT`,
  `NOT NULL`, `UNIQUE` y expresiones `DEFAULT`.
- Rejilla de datos editable: doble clic para editar, asignación de `NULL`, inserción y borrado de
  filas, ordenación por columnas, filtro `WHERE` en vivo y paginación. El botón «Adjuntos» permite
  gestionar los campos binarios y las referencias de la fila seleccionada.
- Editor SQL con resultados tabulares, `Ctrl+Enter` para ejecutar y temporización.
- Gestión de estructura: añadir, renombrar y eliminar columnas, índices (`UNIQUE` incluidos),
  renombrar y eliminar tablas, visualización de claves foráneas y del `CREATE` original.
- Diagrama entidad–relación: cajas movibles, flechas entre tablas, zoom y posiciones guardadas
  dentro de SQLite. Arrastrar desde «1» hasta «N» crea una clave foránea real; permite relaciones
  1:N y 1:1, aplica `ON UPDATE CASCADE` y `ON DELETE SET NULL` y explica los conceptos en pantalla.
- Formularios CRUD personalizados: etiquetas, orden de campos, campos ocultables, alta y edición de
  registros, navegación y selectores legibles para claves foráneas. Las claves `INTEGER PRIMARY KEY`
  se autogeneran y las claves manuales se solicitan correctamente.
- Diseñador de informes imprimibles: elegir y ordenar columnas, filtros sencillos y vista previa;
  agrupar por un campo, contar registros y calcular suma, media, mínimo o máximo. Los agregados se
  ejecutan en SQLite sobre todos los registros que cumplen el filtro; el límite afecta a las filas o
  grupos mostrados, no al cálculo. «Imprimir / Guardar PDF» usa el diálogo de impresión del escritorio.
- Importación CSV transaccional con encabezados, comillas, saltos de línea y detección de coma o
  punto y coma. Si un registro falla, se revierte toda la importación. También exporta tablas o
  vistas filtradas a CSV.
- Gestor visual de archivos para columnas `BLOB`: importar, reemplazar y exportar adjuntos de hasta
  100 MiB. En campos `TEXT` se puede guardar una ruta local y abrir el fichero con la aplicación del
  escritorio. El adjunto BLOB queda dentro de SQLite; una ruta es solo una referencia y el archivo
  externo debe conservarse por separado.
- Ruta «Aprender» para Ofimática de SMX: seis retos autocorregibles y una práctica evaluable de SQL.
  La práctica usa una conexión SQLite independiente, en memoria y con datos ficticios; solo admite
  SELECT/CTE, revierte cada ejecución y puede reiniciarse o cerrarse sin tocar la base activa.
- Constructor visual de consultas SELECT con selección de campos, filtros, orden y límite. Permite
  preparar un LEFT JOIN entre tablas y no habilita su SQL hasta que estén seleccionadas ambas columnas
  de relación.
- Modo docente con acceso bloqueado por defecto: el administrador puede configurar una contraseña
  postinstalación; el backend la verifica y exige sesión para consultar o modificar las fichas privadas.
  Permite redactar actividades, importar/exportar paquetes JSON y revisar evidencia educativa mínima.
  El alumnado solo puede leer la actividad que le ha sido asignada. La evidencia no incluye nombre,
  SQL, rutas ni filas.
- Apoyo didáctico integrado: explicaciones de errores SQL, confirmación previa a operaciones
  potencialmente destructivas y deshacer seguro de la última edición de una celda si su valor no cambió.
- Copia de seguridad en caliente (SQLite Online Backup API) a cualquier ruta.
- Base de datos de ejemplo para empezar a explorar.
- La base de ejemplo incluye `materiales`, con una columna BLOB y otra ruta de fichero para practicar.
- Modo claro/oscuro, interfaz en español.
- `journal_mode=WAL`, claves foráneas activas y `busy_timeout` configurados automáticamente.
- Los diseños de diagramas, formularios e informes y el progreso de «Aprender» se conservan en una
  tabla privada de metadata dentro del archivo SQLite y se copian junto con la base de datos.

## Capturas

![Bienvenida](docs/screenshots/01-bienvenida.png)

![Tabla de datos](docs/screenshots/02-tabla-cursos.png)

![Editor SQL](docs/screenshots/05-editor-sql.png)

![Diseñador de tablas](docs/screenshots/06-nueva-tabla.png)

![Diagrama entidad-relación](docs/screenshots/08-diagrama-relacional.png)

![Creación gráfica de una relación](docs/screenshots/11-crear-relacion.png)

![Diseñador de formularios](docs/screenshots/09-formularios.png)

![Diseñador de informes](docs/screenshots/10-informes.png)

![Informe agrupado con recuentos por curso](docs/screenshots/13-informe-agrupado.png)

![Ruta de aprendizaje de Ofimática](docs/screenshots/14-ruta-aprendizaje.png)

![Práctica SQL aislada y evaluable](docs/screenshots/17-practica-evaluable.png)

![Modo docente y diseño de actividades](docs/screenshots/18-modo-docente.png)

![Gestor visual de adjuntos BLOB y referencias](docs/screenshots/15-gestor-adjuntos.png)

![Referencia local guardada en un campo de texto](docs/screenshots/16-referencia-fichero.png)

## Arquitectura

```
app/
  src/               Interfaz React + TypeScript (sin framework CSS)
  src-tauri/         Backend Rust (comandos Tauri + rusqlite con SQLite embebido)
packaging/           .desktop, AppStream metainfo, iconos hicolor
PKGBUILD             Paquete Arch desde release (listo para AUR)
PKGBUILD.local.in    Plantilla para compilar desde el árbol de trabajo
arch/aur-ieti-db/    Copia AUR de PKGBUILD + .SRCINFO (paquete ieti-db)
arch/ieti-db-git/    Paquete Arch que sigue la rama git
scripts/             Utilidades de empaquetado
scripts/ui-test/     Prueba visual en Chromium con IPC de Tauri simulado
docs/screenshots/    Capturas de la interfaz
```

## Requisitos para desarrollar

En Arch: `sudo pacman -S --needed base-devel cargo-tauri rust nodejs npm webkit2gtk-4.1 gtk3 xdg-utils`

```bash
cd app
npm ci
npm run build          # genera app/dist (solo frontend)
cargo tauri dev        # modo desarrollo con recarga en caliente
```

## Compilar e instalar el paquete en Arch Linux

### Opción 1: desde el árbol de trabajo (inmediata)

En un Arch Linux con `base-devel` y `cargo-tauri`:

```bash
./scripts/build-arch-package.sh        # genera dist/pkg/ieti-db-0.1.0-6-x86_64.pkg.tar.zst
./scripts/build-arch-package.sh -i     # además lo instala con makepkg -i (pacman -U)
```

El script crea `ieti-db-<ver>.tar.gz` (con suma SHA-256), rellena `PKGBUILD` en
`dist/arch-build/` y ejecuta `makepkg`.

Para el backend hay pruebas unitarias del motor SQLite:

```bash
cd app/src-tauri && cargo test
```

La interfaz se comprueba con el mock de IPC y Chromium: `python3 scripts/ui-test/screenshots.py app/dist docs/screenshots`.

> Nota: `arch=('x86_64' 'aarch64')`. El paquete antiguo que ya pueda existir en `dist/pkg/` no contiene
> esta fase. Para compilar la versión actual hace falta ejecutar el script en Arch Linux con
> `makepkg` instalado; el sandbox de desarrollo no dispone de esa herramienta.

Instalación manual del paquete generado:

```bash
sudo pacman -U dist/pkg/ieti-db-0.1.0-6-x86_64.pkg.tar.zst
sudo ieti-db-teacher-setup  # opcional; contraseña vacía mantiene bloqueada la vista docente
ieti-db                     # o desde el menú de aplicaciones
sudo pacman -Rns ieti-db    # desinstalar por completo
```

La instalación de pacman no solicita una contraseña ni habilita el modo docente automáticamente.
Tras instalar, ejecuta `sudo ieti-db-teacher-setup` desde la cuenta Linux del profesor para establecer
una contraseña (mínimo 12 caracteres) o pulsa Intro con la entrada vacía para dejar el modo bloqueado.
El configurador no muestra la contraseña, pide confirmación y deja esa cuenta como único miembro
suplementario del grupo `ieti-db-teacher` (si se configura desde otra cuenta docente, reemplaza la
pertenencia suplementaria anterior). Guarda un hash Argon2id salado, no la contraseña, en `/etc/ieti-db/`:
directorio `root:ieti-db-teacher` con permisos `0750` y archivo `root:ieti-db-teacher` con permisos
`0640`. Una cuenta de alumno separada no puede leer el verificador. Después de configurarlo, cierra la
sesión de escritorio y vuelve a entrar
para que Linux active la pertenencia al grupo. Para cambiarla, ejecuta de nuevo el configurador; para
desactivarla, déjala vacía.

Después de actualizar desde una versión anterior que ya tuviera contraseña, ejecuta el configurador
otra vez desde la cuenta del profesor: el verificador antiguo no se acepta mientras conserve permisos
amplios, así que la vista docente permanecerá bloqueada hasta aplicar la nueva configuración. La
configuración se conserva al sustituir `ieti-db` por `ieti-db-git` y viceversa. Antes de desinstalar
definitivamente y revocar el acceso, deja vacía la contraseña con el configurador; después elimina
manualmente la configuración y el grupo si ya no se utilizarán, por ejemplo:

```bash
sudo gpasswd -d NOMBRE_USUARIO ieti-db-teacher
sudo groupdel ieti-db-teacher
sudo rm -r /etc/ieti-db
```

**Importante en aulas compartidas:** utiliza cuentas Linux distintas para alumnado y profesor, no
incluyas al alumnado en `ieti-db-teacher` y protege con permisos la carpeta y los archivos SQLite del
profesor. Si todos usan la misma cuenta Linux, el sistema operativo no puede distinguirlos y esta
protección no basta: cualquier persona que use esa cuenta podría iniciar la vista docente o inspeccionar
los archivos accesibles a ella. Una cuenta con `root` o acceso administrativo también puede saltarse
la protección. Elige además una frase larga y única para reducir el riesgo de adivinación offline por
parte de quienes sí puedan leer el archivo.

El control protege la interfaz y los comandos internos de Ieti-db y restringe el verificador a la cuenta
docente configurada. No es una frontera de seguridad frente a `root`, frente a quienes compartan esa
misma cuenta Linux ni frente a quien tenga acceso al archivo SQLite del profesor. Usa cuentas separadas,
permisos del sistema de archivos y no dejes abierta la sesión docente.

En sistemas Unix, Ieti-db crea las bases nuevas y las copias de seguridad con modo `0600`; SQLite mantiene
ese modo también en los sidecars WAL/SHM. Al abrir una base ya existente no cambia sus permisos, porque
podría ser un archivo compartido intencionadamente. Si la base o un sidecar permite acceso a grupo u otros,
la barra inferior muestra una advertencia. Para una base docente, cierra Ieti-db y restringe los archivos
desde su cuenta propietaria, por ejemplo `chmod 600 /ruta/base.db /ruta/base.db-wal /ruta/base.db-shm`;
protege también la carpeta que los contiene. El modo `0600` solo ayuda frente a cuentas Linux distintas y
no cifra los datos; cualquier usuario que pueda usar la misma cuenta propietaria puede leerlos.

### Opción 2: desde un release publicado en GitHub

```bash
cd arch/aur-ieti-db
makepkg -si
```

El paquete estable descarga el tarball adjunto al release `v0.1.0` de
`https://github.com/raracil1/ieti-db` y comprueba su SHA-256 fijado en el `PKGBUILD`.

### Opción 3: versión de desarrollo (-git)

```bash
cd arch/ieti-db-git
makepkg -si
```

`ieti-db-git` entra en conflicto con `ieti-db` y lo sustituye (`provides`/`conflicts`).

## Qué instala el paquete

| Ruta | Contenido |
|---|---|
| `/usr/bin/ieti-db` | Ejecutable (SQLite y WebKitGTK enlazados dinámicamente al sistema) |
| `/usr/bin/ieti-db-teacher-setup` | Configurador administrativo de contraseña docente |
| `/usr/share/applications/ieti-db.desktop` | Entrada del menú, apertura de archivos `.db` |
| `/usr/share/icons/hicolor/{32..512,scalable}/apps/ieti-db.*` | Iconos |
| `/usr/share/metainfo/ieti-db.metainfo.xml` | Metadatos AppStream (GNOME Software, Discover) |
| `/usr/share/licenses/ieti-db/LICENSE` | Licencia |

Las bases de datos del usuario se guardan donde el usuario elija; el paquete no toca el directorio
personal. `pacman -Rns ieti-db` elimina los archivos de la aplicación, pero deja intencionadamente
`/etc/ieti-db` y el grupo docente para conservar la configuración al cambiar entre las variantes estable
y git. Para una retirada definitiva, sigue los pasos de revocación indicados arriba.

## Publicar en el AUR

1. Publica el repositorio y el tag `v0.1.0` en GitHub y rellena `sha256sums`.
2. Genera `.SRCINFO`: `makepkg --printsrcinfo > .SRCINFO`.
3. Sube `PKGBUILD` + `.SRCINFO` a un repositorio git llamado `ieti-db` (y el del paquete
   `ieti-db-git` a otro llamado `ieti-db-git`).
4. Los usuarios lo instalan con `yay -S ieti-db` o `paru -S ieti-db`.

Para validar antes de publicar: `namcap PKGBUILD` y
`./scripts/build-in-chroot.sh` (compilación reproducible con `devtools`).

## Próximas fases

1. Búsqueda de texto completo con FTS5 y más herramientas didácticas para practicar consultas.
2. Macros y automatizaciones locales para operaciones repetitivas.
3. Evaluar una opción de cifrado de base de datos mediante SQLCipher.

## Licencia

MIT. Consulta [LICENSE](LICENSE).
