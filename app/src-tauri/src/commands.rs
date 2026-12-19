//! Tauri commands: the public API the React frontend talks to.

use crate::db::*;
use crate::db::{count_rows as db_count_rows, fetch_rows as db_fetch_rows};
use crate::teacher_auth;
use rusqlite::{Connection, OptionalExtension};
use serde::Serialize;
use serde_json::{Map, Value as Json};
use std::fs;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::Duration;
use tauri::State;

type R<T> = Result<T, String>;

#[derive(Debug, Serialize)]
pub struct DatabaseInfo {
    pub path: String,
    #[serde(rename = "fileName")]
    pub file_name: String,
    #[serde(rename = "sizeBytes")]
    pub size_bytes: u64,
    #[serde(rename = "sqliteVersion")]
    pub sqlite_version: String,
    #[serde(rename = "journalMode")]
    pub journal_mode: String,
    pub tables: Vec<TableInfo>,
    #[serde(rename = "isNew")]
    pub is_new: bool,
    #[serde(rename = "permissionsPrivate")]
    pub permissions_private: Option<bool>,
}

fn with_conn<T>(state: &State<AppState>, f: impl FnOnce(&Connection) -> R<T>) -> R<T> {
    let guard = state
        .conn
        .lock()
        .map_err(|_| "Bloqueo de base de datos envenenado".to_string())?;
    match guard.as_ref() {
        Some(c) => f(c),
        None => Err("No hay ninguna base de datos abierta".into()),
    }
}

fn configure(conn: &Connection) {
    let _ = conn.busy_timeout(Duration::from_secs(5));
    let _ = conn.pragma_update(None, "foreign_keys", "ON");
    // WAL is the best default; fall back silently on read-only locations.
    let _ = conn.query_row("PRAGMA journal_mode=WAL", [], |r| r.get::<_, String>(0));
    let _ = conn.pragma_update(None, "synchronous", "NORMAL");
}

/// Create a file exclusively with owner-only permissions on Unix systems.
/// Existing files are never chmodded implicitly; callers use this only for new targets.
fn create_private_database_file(path: &Path) -> R<()> {
    let mut options = fs::OpenOptions::new();
    options.write(true).create_new(true);
    #[cfg(unix)]
    use std::os::unix::fs::{OpenOptionsExt, PermissionsExt};
    #[cfg(unix)]
    options.mode(0o600);
    let file = options
        .open(path)
        .map_err(|error| format!("No se pudo crear el archivo SQLite: {error}"))?;
    drop(file);

    #[cfg(unix)]
    if let Err(error) = fs::set_permissions(path, fs::Permissions::from_mode(0o600)) {
        let _ = fs::remove_file(path);
        return Err(format!(
            "No se pudieron proteger los permisos del archivo SQLite: {error}"
        ));
    }
    Ok(())
}

fn database_permissions_private(path: &Path) -> Option<bool> {
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let mut files = vec![path.to_path_buf()];
        for suffix in ["-wal", "-shm", "-journal"] {
            let mut sidecar = path.as_os_str().to_os_string();
            sidecar.push(suffix);
            files.push(PathBuf::from(sidecar));
        }
        Some(files.iter().filter(|file| file.exists()).all(|file| {
            fs::metadata(file)
                .map(|metadata| metadata.permissions().mode() & 0o077 == 0)
                .unwrap_or(false)
        }))
    }
    #[cfg(not(unix))]
    {
        let _ = path;
        None
    }
}

fn database_info(conn: &Connection, path: &Path, is_new: bool) -> R<DatabaseInfo> {
    let sqlite_version = rusqlite::version().to_string();
    let journal_mode: String = conn
        .query_row("PRAGMA journal_mode", [], |r| r.get(0))
        .unwrap_or_else(|_| "unknown".into());
    let size_bytes = fs::metadata(path).map(|m| m.len()).unwrap_or(0);
    Ok(DatabaseInfo {
        path: path.display().to_string(),
        file_name: path
            .file_name()
            .map(|s| s.to_string_lossy().to_string())
            .unwrap_or_default(),
        size_bytes,
        sqlite_version,
        journal_mode,
        tables: list_tables(conn).map_err(|e| e.to_string())?,
        is_new,
        permissions_private: database_permissions_private(path),
    })
}

#[tauri::command]
pub fn open_database(
    state: State<AppState>,
    path: String,
    create: Option<bool>,
) -> R<DatabaseInfo> {
    let p = PathBuf::from(&path);
    let exists = p.exists();
    if !exists && create != Some(true) {
        return Err(format!("El archivo no existe: {path}"));
    }
    if let Some(parent) = p.parent() {
        if !parent.as_os_str().is_empty() && !parent.exists() {
            fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
    }
    if !exists {
        create_private_database_file(&p)?;
    }
    let conn = match Connection::open(&p) {
        Ok(conn) => conn,
        Err(error) => {
            if !exists {
                let _ = fs::remove_file(&p);
            }
            return Err(error.to_string());
        }
    };
    configure(&conn);
    let info = database_info(&conn, &p, !exists)?;
    *state.teacher_unlocked.lock().map_err(|e| e.to_string())? = false;
    *state.conn.lock().map_err(|e| e.to_string())? = Some(conn);
    *state.path.lock().map_err(|e| e.to_string())? = Some(p);
    Ok(info)
}

#[tauri::command]
pub fn close_database(state: State<AppState>) -> R<()> {
    *state.teacher_unlocked.lock().map_err(|e| e.to_string())? = false;
    if let Some(conn) = state.conn.lock().map_err(|e| e.to_string())?.take() {
        let _ = conn.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);");
    }
    *state.path.lock().map_err(|e| e.to_string())? = None;
    Ok(())
}

#[tauri::command]
pub fn refresh_database(state: State<AppState>) -> R<DatabaseInfo> {
    let path = state
        .path
        .lock()
        .map_err(|e| e.to_string())?
        .clone()
        .ok_or_else(|| "No hay ninguna base de datos abierta".to_string())?;
    with_conn(&state, |c| database_info(c, &path, false))
}

#[tauri::command]
pub fn list_table_columns(state: State<AppState>, table: String) -> R<Vec<ColumnInfo>> {
    if table.eq_ignore_ascii_case("ieti_db__metadata") {
        ensure_metadata_access(&state, "teacher.activities.v1", false)?;
    }
    with_conn(&state, |c| {
        table_columns(c, &table).map_err(|e| e.to_string())
    })
}

#[tauri::command]
pub fn list_table_indexes(state: State<AppState>, table: String) -> R<Vec<IndexInfo>> {
    if table.eq_ignore_ascii_case("ieti_db__metadata") {
        ensure_metadata_access(&state, "teacher.activities.v1", false)?;
    }
    with_conn(&state, |c| {
        table_indexes(c, &table).map_err(|e| e.to_string())
    })
}

#[tauri::command]
pub fn list_foreign_keys(state: State<AppState>, table: String) -> R<Vec<ForeignKeyInfo>> {
    if table.eq_ignore_ascii_case("ieti_db__metadata") {
        ensure_metadata_access(&state, "teacher.activities.v1", false)?;
    }
    with_conn(&state, |c| {
        table_foreign_keys(c, &table).map_err(|e| e.to_string())
    })
}

fn ensure_metadata_table(conn: &Connection) -> R<()> {
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS ieti_db__metadata (\
           key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL\
         )",
    )
    .map_err(|e| format!("No se pudo preparar la metadata de Ieti-db: {e}"))
}

fn metadata_requires_teacher_access(key: &str, is_write: bool) -> bool {
    key.starts_with("teacher.") && (is_write || key != "teacher.activity.current.v1")
}

fn ensure_metadata_access(state: &State<AppState>, key: &str, is_write: bool) -> R<()> {
    if !metadata_requires_teacher_access(key, is_write) {
        return Ok(());
    }
    if *state.teacher_unlocked.lock().map_err(|e| e.to_string())? {
        Ok(())
    } else {
        Err("El contenido docente está bloqueado. Desbloquéalo con la contraseña docente.".into())
    }
}

#[tauri::command]
pub fn teacher_access_configured() -> bool {
    teacher_auth::is_configured()
}

#[tauri::command]
pub fn unlock_teacher_mode(state: State<AppState>, password: String) -> R<()> {
    if password.is_empty() || password.len() > 4096 {
        return Err("La contraseña docente no es válida".into());
    }
    if !teacher_auth::is_configured() {
        return Err("El acceso docente no está configurado por el administrador".into());
    }
    if !teacher_auth::verify(&password) {
        return Err("Contraseña docente incorrecta".into());
    }
    *state.teacher_unlocked.lock().map_err(|e| e.to_string())? = true;
    Ok(())
}

#[tauri::command]
pub fn lock_teacher_mode(state: State<AppState>) -> R<()> {
    *state.teacher_unlocked.lock().map_err(|e| e.to_string())? = false;
    Ok(())
}

#[tauri::command]
pub fn get_metadata(state: State<AppState>, key: String) -> R<Json> {
    ensure_metadata_access(&state, &key, false)?;
    with_conn(&state, |c| {
        ensure_metadata_table(c)?;
        let stored: Option<String> = c
            .query_row(
                "SELECT value FROM ieti_db__metadata WHERE key = ?1",
                [&key],
                |row| row.get(0),
            )
            .optional()
            .map_err(|e| e.to_string())?;
        match stored {
            Some(serialized) => serde_json::from_str(&serialized)
                .map_err(|e| format!("La configuración guardada «{key}» no es válida: {e}")),
            None => Ok(Json::Null),
        }
    })
}

#[tauri::command]
pub fn set_metadata(state: State<AppState>, key: String, value: Json) -> R<()> {
    if key.trim().is_empty() || key.len() > 128 {
        return Err("La clave de configuración debe tener entre 1 y 128 caracteres".into());
    }
    ensure_metadata_access(&state, &key, true)?;
    let serialized = serde_json::to_string(&value).map_err(|e| e.to_string())?;
    if serialized.len() > 4 * 1024 * 1024 {
        return Err("La configuración supera el límite de 4 MiB".into());
    }
    with_conn(&state, |c| {
        ensure_metadata_table(c)?;
        c.execute(
            "INSERT INTO ieti_db__metadata (key, value) VALUES (?1, ?2)\
             ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            rusqlite::params![key, serialized],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    })
}

#[tauri::command]
pub fn create_relation(
    state: State<AppState>,
    parent_table: String,
    parent_column: String,
    child_table: String,
    child_column: String,
    unique: bool,
) -> R<()> {
    let parent_table = parent_table.trim().to_string();
    let child_table = child_table.trim().to_string();
    let parent_column = parent_column.trim().to_string();
    let child_column = child_column.trim().to_string();
    if parent_table.eq_ignore_ascii_case(&child_table) {
        return Err("No se admiten relaciones de una tabla consigo misma".into());
    }
    if [
        parent_table.as_str(),
        child_table.as_str(),
        parent_column.as_str(),
        child_column.as_str(),
    ]
    .iter()
    .any(|value| value.is_empty())
    {
        return Err("Las tablas y columnas de la relación no pueden estar vacías".into());
    }
    if child_column.len() > 128 {
        return Err("El nombre del nuevo campo no puede superar 128 caracteres".into());
    }

    with_conn(&state, |c| {
        let object_kind = |name: &str| -> R<Option<String>> {
            c.query_row(
                "SELECT type FROM sqlite_master WHERE name = ?1 AND type IN ('table','view')",
                [name],
                |row| row.get(0),
            )
            .optional()
            .map_err(|e| e.to_string())
        };
        if object_kind(&parent_table)?.as_deref() != Some("table") {
            return Err(format!("«{parent_table}» no es una tabla disponible"));
        }
        if object_kind(&child_table)?.as_deref() != Some("table") {
            return Err(format!("«{child_table}» no es una tabla disponible"));
        }

        let parent_columns = table_columns(c, &parent_table).map_err(|e| e.to_string())?;
        let target = parent_columns
            .iter()
            .find(|column| column.name == parent_column)
            .ok_or_else(|| format!("No existe «{parent_column}» en «{parent_table}»"))?;
        let primary_key_count = parent_columns.iter().filter(|column| column.pk > 0).count();
        if target.pk == 0 {
            return Err("El campo padre debe ser una clave primaria".into());
        }
        if primary_key_count != 1 {
            return Err("Por ahora se necesitan claves primarias de una sola columna".into());
        }

        let child_columns = table_columns(c, &child_table).map_err(|e| e.to_string())?;
        if child_columns
            .iter()
            .any(|column| column.name.eq_ignore_ascii_case(&child_column))
        {
            return Err(format!(
                "El campo «{child_column}» ya existe en «{child_table}»"
            ));
        }

        // SQLite exige que una FK añadida con ALTER TABLE sea nullable y sin DEFAULT;
        // las filas existentes quedan a NULL y los nuevos registros se validan normalmente.
        let declared = target.type_.to_ascii_uppercase();
        let affinity = if declared.contains("INT") {
            "INTEGER"
        } else if declared.contains("CHAR")
            || declared.contains("CLOB")
            || declared.contains("TEXT")
        {
            "TEXT"
        } else if declared.contains("REAL")
            || declared.contains("FLOA")
            || declared.contains("DOUB")
        {
            "REAL"
        } else if declared.contains("BLOB") || declared.is_empty() {
            "BLOB"
        } else {
            "NUMERIC"
        };

        let tx = c.unchecked_transaction().map_err(|e| e.to_string())?;
        tx.execute_batch(&format!(
            "ALTER TABLE {} ADD COLUMN {} {} REFERENCES {} ({}) ON UPDATE CASCADE ON DELETE SET NULL",
            quote_ident(&child_table),
            quote_ident(&child_column),
            affinity,
            quote_ident(&parent_table),
            quote_ident(&parent_column),
        ))
        .map_err(|e| format!("No se pudo crear el campo de relación: {e}"))?;

        if unique {
            let safe_name = |value: &str| {
                value
                    .chars()
                    .map(|ch| {
                        if ch.is_ascii_alphanumeric() || ch == '_' {
                            ch
                        } else {
                            '_'
                        }
                    })
                    .collect::<String>()
            };
            let base = format!(
                "ieti_rel_unique_{}_{}",
                safe_name(&child_table),
                safe_name(&child_column)
            );
            let mut index_name = base.clone();
            let mut suffix = 1usize;
            loop {
                let exists: bool = tx
                    .query_row(
                        "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='index' AND name=?1)",
                        [&index_name],
                        |row| row.get(0),
                    )
                    .map_err(|e| e.to_string())?;
                if !exists {
                    break;
                }
                index_name = format!("{base}_{suffix}");
                suffix += 1;
            }
            tx.execute_batch(&format!(
                "CREATE UNIQUE INDEX {} ON {} ({})",
                quote_ident(&index_name),
                quote_ident(&child_table),
                quote_ident(&child_column),
            ))
            .map_err(|e| format!("No se pudo crear la unicidad de la relación: {e}"))?;
        }

        tx.commit().map_err(|e| e.to_string())
    })
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub fn fetch_rows(
    state: State<AppState>,
    table: String,
    limit: u32,
    offset: u32,
    where_clause: Option<String>,
    order_by: Option<String>,
    order_dir: Option<String>,
) -> R<QueryResult> {
    if table.eq_ignore_ascii_case("ieti_db__metadata") {
        ensure_metadata_access(&state, "teacher.activities.v1", false)?;
    }
    with_conn(&state, |c| {
        db_fetch_rows(
            c,
            &table,
            limit,
            offset,
            where_clause.as_deref(),
            order_by.as_deref(),
            order_dir.as_deref().unwrap_or("asc"),
        )
    })
}

#[tauri::command]
pub fn count_rows(state: State<AppState>, table: String, where_clause: Option<String>) -> R<i64> {
    if table.eq_ignore_ascii_case("ieti_db__metadata") {
        ensure_metadata_access(&state, "teacher.activities.v1", false)?;
    }
    with_conn(&state, |c| {
        db_count_rows(c, &table, where_clause.as_deref())
    })
}

#[tauri::command]
pub fn run_query(state: State<AppState>, sql: String) -> R<QueryResult> {
    if sql.to_ascii_lowercase().contains("ieti_db__metadata") {
        ensure_metadata_access(&state, "teacher.activities.v1", false)?;
    }
    with_conn(&state, |c| run_sql(c, &sql))
}

#[tauri::command]
pub fn create_table(state: State<AppState>, spec: TableSpec) -> R<()> {
    let ddl = build_create_table(&spec)?;
    with_conn(&state, |c| {
        c.execute_batch(&ddl).map_err(|e| format!("{e}\n\n{ddl}"))
    })
}

#[tauri::command]
pub fn drop_table(state: State<AppState>, name: String, is_view: bool) -> R<()> {
    let kind = if is_view { "VIEW" } else { "TABLE" };
    with_conn(&state, |c| {
        c.execute_batch(&format!("DROP {kind} IF EXISTS {}", quote_ident(&name)))
            .map_err(|e| e.to_string())
    })
}

#[tauri::command]
pub fn rename_table(state: State<AppState>, old_name: String, new_name: String) -> R<()> {
    if new_name.trim().is_empty() {
        return Err("El nuevo nombre no puede estar vacío".into());
    }
    with_conn(&state, |c| {
        c.execute_batch(&format!(
            "ALTER TABLE {} RENAME TO {}",
            quote_ident(&old_name),
            quote_ident(new_name.trim())
        ))
        .map_err(|e| e.to_string())
    })
}

#[tauri::command]
pub fn add_column(state: State<AppState>, table: String, column: ColumnDef) -> R<()> {
    let sql = build_add_column(&column)?.replace("{t}", &quote_ident(&table));
    with_conn(&state, |c| c.execute_batch(&sql).map_err(|e| e.to_string()))
}

#[tauri::command]
pub fn rename_column(
    state: State<AppState>,
    table: String,
    old_name: String,
    new_name: String,
) -> R<()> {
    if new_name.trim().is_empty() {
        return Err("El nuevo nombre no puede estar vacío".into());
    }
    with_conn(&state, |c| {
        c.execute_batch(&format!(
            "ALTER TABLE {} RENAME COLUMN {} TO {}",
            quote_ident(&table),
            quote_ident(&old_name),
            quote_ident(new_name.trim())
        ))
        .map_err(|e| e.to_string())
    })
}

#[tauri::command]
pub fn drop_column(state: State<AppState>, table: String, column: String) -> R<()> {
    with_conn(&state, |c| {
        c.execute_batch(&format!(
            "ALTER TABLE {} DROP COLUMN {}",
            quote_ident(&table),
            quote_ident(&column)
        ))
        .map_err(|e| e.to_string())
    })
}

#[tauri::command]
pub fn create_index(
    state: State<AppState>,
    table: String,
    name: String,
    columns: Vec<String>,
    unique: bool,
) -> R<()> {
    if columns.is_empty() {
        return Err("Selecciona al menos una columna".into());
    }
    let index_name = if name.trim().is_empty() {
        format!(
            "idx_{}_{}",
            table.replace(|c: char| !c.is_alphanumeric(), "_"),
            columns
                .iter()
                .map(|c| c.replace(|ch: char| !ch.is_alphanumeric(), "_"))
                .collect::<Vec<_>>()
                .join("_")
        )
    } else {
        name.trim().to_string()
    };
    let cols: Vec<String> = columns.iter().map(|c| quote_ident(c)).collect();
    with_conn(&state, |c| {
        c.execute_batch(&format!(
            "CREATE {}INDEX {} ON {} ({})",
            if unique { "UNIQUE " } else { "" },
            quote_ident(&index_name),
            quote_ident(&table),
            cols.join(", ")
        ))
        .map_err(|e| e.to_string())
    })
}

#[tauri::command]
pub fn drop_index(state: State<AppState>, name: String) -> R<()> {
    with_conn(&state, |c| {
        c.execute_batch(&format!("DROP INDEX IF EXISTS {}", quote_ident(&name)))
            .map_err(|e| e.to_string())
    })
}

#[tauri::command]
pub fn insert_row(state: State<AppState>, table: String, values: Map<String, Json>) -> R<Json> {
    with_conn(&state, |c| {
        if values.is_empty() {
            c.execute(
                &format!("INSERT INTO {} DEFAULT VALUES", quote_ident(&table)),
                [],
            )
            .map_err(|e| e.to_string())?;
        } else {
            let cols: Vec<String> = values.keys().map(|k| quote_ident(k)).collect();
            let placeholders: Vec<String> = (1..=values.len()).map(|i| format!("?{i}")).collect();
            let sql = format!(
                "INSERT INTO {} ({}) VALUES ({})",
                quote_ident(&table),
                cols.join(", "),
                placeholders.join(", ")
            );
            let params: Vec<rusqlite::types::Value> = values.values().map(json_to_sql).collect();
            c.execute(&sql, rusqlite::params_from_iter(params))
                .map_err(|e| e.to_string())?;
        }
        Ok(Json::from(c.last_insert_rowid()))
    })
}

#[tauri::command]
pub fn update_cell(
    state: State<AppState>,
    table: String,
    rowid: Json,
    column: String,
    value: Json,
) -> R<()> {
    with_conn(&state, |c| {
        let sql = format!(
            "UPDATE {} SET {} = ?1 WHERE rowid = ?2",
            quote_ident(&table),
            quote_ident(&column)
        );
        let params = vec![json_to_sql(&value), json_to_sql(&rowid)];
        let n = c
            .execute(&sql, rusqlite::params_from_iter(params))
            .map_err(|e| e.to_string())?;
        if n == 0 {
            return Err("La fila ya no existe".into());
        }
        Ok(())
    })
}

fn undo_cell_edit_in_conn(
    conn: &Connection,
    table: &str,
    rowid: i64,
    column: &str,
    expected_current: &Json,
    restore_value: &Json,
) -> R<()> {
    let columns = table_columns(conn, table).map_err(|e| e.to_string())?;
    if !columns.iter().any(|item| item.name == column) {
        return Err(format!("No existe la columna «{column}» en «{table}»"));
    }
    let current: Option<rusqlite::types::Value> = conn
        .query_row(
            &format!(
                "SELECT {} FROM {} WHERE rowid=?1",
                quote_ident(column),
                quote_ident(table)
            ),
            [rowid],
            |row| row.get(0),
        )
        .optional()
        .map_err(|e| e.to_string())?;
    let Some(current) = current else {
        return Err("La fila ya no existe; no se ha deshecho ningún cambio".into());
    };
    if current != json_to_sql(expected_current) {
        return Err("La celda cambió desde la edición. No se ha aplicado el deshacer para evitar sobrescribir datos.".into());
    }
    let changed = conn
        .execute(
            &format!(
                "UPDATE {} SET {}=?1 WHERE rowid=?2",
                quote_ident(table),
                quote_ident(column)
            ),
            rusqlite::params![json_to_sql(restore_value), rowid],
        )
        .map_err(|e| e.to_string())?;
    if changed == 0 {
        return Err("La fila ya no existe".into());
    }
    Ok(())
}

#[tauri::command]
pub fn undo_cell_edit(
    state: State<AppState>,
    table: String,
    rowid: Json,
    column: String,
    expected_current: Json,
    restore_value: Json,
) -> R<()> {
    let rowid = rowid
        .as_i64()
        .ok_or_else(|| "No se pudo identificar la fila editada".to_string())?;
    with_conn(&state, |conn| {
        undo_cell_edit_in_conn(
            conn,
            &table,
            rowid,
            &column,
            &expected_current,
            &restore_value,
        )
    })
}

const MAX_ATTACHMENT_BYTES: u64 = 100 * 1024 * 1024;

fn validate_attachment_column(conn: &Connection, table: &str, column: &str, blob: bool) -> R<()> {
    let kind: Option<String> = conn
        .query_row(
            "SELECT type FROM sqlite_master WHERE name=?1 AND type IN ('table','view')",
            [table],
            |row| row.get(0),
        )
        .optional()
        .map_err(|e| e.to_string())?;
    if kind.as_deref() != Some("table") {
        return Err(format!("«{table}» no es una tabla disponible"));
    }
    let columns = table_columns(conn, table).map_err(|e| e.to_string())?;
    let info = columns
        .iter()
        .find(|info| info.name.eq_ignore_ascii_case(column))
        .ok_or_else(|| format!("No existe la columna «{column}» en «{table}»"))?;
    let declared = info.type_.to_ascii_uppercase();
    let valid = if blob {
        declared.contains("BLOB")
    } else {
        declared.contains("CHAR") || declared.contains("CLOB") || declared.contains("TEXT")
    };
    if !valid {
        return Err(if blob {
            format!("«{column}» debe ser una columna de tipo BLOB")
        } else {
            format!("«{column}» debe ser una columna de texto para guardar una ruta")
        });
    }
    Ok(())
}

fn store_blob_bytes(
    conn: &Connection,
    table: &str,
    column: &str,
    rowid: i64,
    bytes: &[u8],
) -> R<()> {
    if bytes.len() as u64 > MAX_ATTACHMENT_BYTES {
        return Err("El adjunto supera el límite de 100 MiB".into());
    }
    validate_attachment_column(conn, table, column, true)?;
    let changed = conn
        .execute(
            &format!(
                "UPDATE {} SET {}=?1 WHERE rowid=?2",
                quote_ident(table),
                quote_ident(column)
            ),
            rusqlite::params![bytes, rowid],
        )
        .map_err(|e| e.to_string())?;
    if changed == 0 {
        return Err("La fila ya no existe".into());
    }
    Ok(())
}

fn load_blob_bytes(conn: &Connection, table: &str, column: &str, rowid: i64) -> R<Vec<u8>> {
    validate_attachment_column(conn, table, column, true)?;
    let length: Option<Option<i64>> = conn
        .query_row(
            &format!(
                "SELECT length({}) FROM {} WHERE rowid=?1",
                quote_ident(column),
                quote_ident(table)
            ),
            [rowid],
            |row| row.get(0),
        )
        .optional()
        .map_err(|e| e.to_string())?;
    let length = match length {
        None => return Err("La fila ya no existe".into()),
        Some(None) => return Err("La celda BLOB está vacía (NULL)".into()),
        Some(Some(length)) => length,
    };
    if length < 0 || length as u64 > MAX_ATTACHMENT_BYTES {
        return Err("El adjunto supera el límite de exportación de 100 MiB".into());
    }
    conn.query_row(
        &format!(
            "SELECT {} FROM {} WHERE rowid=?1",
            quote_ident(column),
            quote_ident(table)
        ),
        [rowid],
        |row| row.get::<_, Vec<u8>>(0),
    )
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn import_blob(
    state: State<AppState>,
    table: String,
    column: String,
    rowid: Json,
    path: String,
) -> R<usize> {
    let rowid = rowid
        .as_i64()
        .ok_or_else(|| "No se pudo identificar la fila seleccionada".to_string())?;
    let source = fs::File::open(&path).map_err(|e| format!("No se pudo leer el archivo: {e}"))?;
    let size = source
        .metadata()
        .map_err(|e| format!("No se pudo leer el archivo: {e}"))?
        .len();
    if size > MAX_ATTACHMENT_BYTES {
        return Err("El adjunto supera el límite de importación de 100 MiB".into());
    }
    let mut bytes = Vec::with_capacity(size as usize);
    source
        .take(MAX_ATTACHMENT_BYTES + 1)
        .read_to_end(&mut bytes)
        .map_err(|e| format!("No se pudo leer el archivo: {e}"))?;
    if bytes.len() as u64 > MAX_ATTACHMENT_BYTES {
        return Err("El adjunto supera el límite de importación de 100 MiB".into());
    }
    let length = bytes.len();
    with_conn(&state, |conn| {
        store_blob_bytes(conn, &table, &column, rowid, &bytes)?;
        Ok(length)
    })
}

#[tauri::command]
pub fn export_blob(
    state: State<AppState>,
    table: String,
    column: String,
    rowid: Json,
    path: String,
) -> R<usize> {
    let rowid = rowid
        .as_i64()
        .ok_or_else(|| "No se pudo identificar la fila seleccionada".to_string())?;
    if path.trim().is_empty() {
        return Err("Selecciona una ruta de destino".into());
    }
    let active_db = state.path.lock().map_err(|e| e.to_string())?.clone();
    if let Some(active_db) = active_db {
        if let (Ok(active), Ok(target)) =
            (active_db.canonicalize(), Path::new(&path).canonicalize())
        {
            if active == target {
                return Err(
                    "No se puede exportar un adjunto encima de la base de datos abierta".into(),
                );
            }
        }
    }
    let bytes = with_conn(&state, |conn| load_blob_bytes(conn, &table, &column, rowid))?;
    fs::write(&path, &bytes).map_err(|e| format!("No se pudo guardar el adjunto: {e}"))?;
    Ok(bytes.len())
}

#[tauri::command]
pub fn open_file_reference(path: String) -> R<()> {
    let input = Path::new(&path);
    if !input.is_absolute() {
        return Err("La ruta guardada no es absoluta".into());
    }
    let canonical = input
        .canonicalize()
        .map_err(|e| format!("No se encuentra el archivo vinculado: {e}"))?;
    if !canonical.is_file() {
        return Err("La ruta vinculada no apunta a un archivo".into());
    }
    Command::new("xdg-open")
        .arg(canonical)
        .spawn()
        .map_err(|e| format!("No se pudo abrir el archivo con la aplicación del sistema: {e}"))?;
    Ok(())
}

#[tauri::command]
pub fn delete_rows(state: State<AppState>, table: String, rowids: Vec<Json>) -> R<i64> {
    with_conn(&state, |c| {
        let tx = c.unchecked_transaction().map_err(|e| e.to_string())?;
        let mut total = 0i64;
        {
            let mut stmt = tx
                .prepare(&format!(
                    "DELETE FROM {} WHERE rowid = ?1",
                    quote_ident(&table)
                ))
                .map_err(|e| e.to_string())?;
            for id in rowids {
                total += stmt
                    .execute([json_to_sql(&id)])
                    .map_err(|e| e.to_string())? as i64;
            }
        }
        tx.commit().map_err(|e| e.to_string())?;
        Ok(total)
    })
}

#[tauri::command]
pub fn export_table_csv(
    state: State<AppState>,
    table: String,
    path: String,
    where_clause: Option<String>,
) -> R<usize> {
    with_conn(&state, |c| {
        let result = crate::db::fetch_rows(
            c,
            &table,
            1_000_000,
            0,
            where_clause.as_deref(),
            None,
            "asc",
        )?;
        let mut out = String::new();
        out.push_str(
            &result
                .columns
                .iter()
                .map(|c| csv_field(c))
                .collect::<Vec<_>>()
                .join(","),
        );
        out.push('\n');
        for row in &result.rows {
            let line = row
                .iter()
                .map(|v| csv_field(&json_display(v)))
                .collect::<Vec<_>>()
                .join(",");
            out.push_str(&line);
            out.push('\n');
        }
        fs::write(&path, out).map_err(|e| e.to_string())?;
        Ok(result.rows.len())
    })
}

fn detect_csv_delimiter(input: &str) -> char {
    let mut comma = 0usize;
    let mut semicolon = 0usize;
    let mut quoted = false;
    let mut chars = input.chars().peekable();
    while let Some(ch) = chars.next() {
        match ch {
            '"' if quoted && chars.peek() == Some(&'"') => {
                chars.next();
            }
            '"' => quoted = !quoted,
            ',' if !quoted => comma += 1,
            ';' if !quoted => semicolon += 1,
            '\n' | '\r' if !quoted => break,
            _ => {}
        }
    }
    if semicolon > comma {
        ';'
    } else {
        ','
    }
}

fn parse_csv_document(input: &str) -> R<Vec<Vec<String>>> {
    let input = input.trim_start_matches('\u{feff}');
    let delimiter = detect_csv_delimiter(input);
    let mut rows = Vec::new();
    let mut row = Vec::new();
    let mut field = String::new();
    let mut quoted = false;
    let mut after_quote = false;
    let mut record_started = false;
    let mut chars = input.chars().peekable();

    while let Some(ch) = chars.next() {
        if quoted {
            if ch == '"' {
                if chars.peek() == Some(&'"') {
                    chars.next();
                    field.push('"');
                } else {
                    quoted = false;
                    after_quote = true;
                }
            } else {
                field.push(ch);
            }
            continue;
        }

        if after_quote {
            if ch.is_whitespace() && ch != '\n' && ch != '\r' {
                continue;
            }
            if ch != delimiter && ch != '\n' && ch != '\r' {
                return Err(
                    "El CSV contiene texto inesperado después de una comilla de cierre".into(),
                );
            }
            after_quote = false;
        }

        match ch {
            '"' if field.is_empty() => {
                quoted = true;
                record_started = true;
            }
            '"' => return Err("El CSV contiene una comilla en una posición no válida".into()),
            value if value == delimiter => {
                row.push(std::mem::take(&mut field));
                record_started = true;
            }
            '\n' | '\r' => {
                if ch == '\r' && chars.peek() == Some(&'\n') {
                    chars.next();
                }
                row.push(std::mem::take(&mut field));
                if record_started || row.iter().any(|value| !value.is_empty()) {
                    rows.push(std::mem::take(&mut row));
                } else {
                    row.clear();
                }
                record_started = false;
            }
            value => {
                field.push(value);
                record_started = true;
            }
        }
    }

    if quoted {
        return Err("El CSV termina dentro de un campo entrecomillado".into());
    }
    if record_started || !row.is_empty() || !field.is_empty() || after_quote {
        row.push(field);
        rows.push(row);
    }
    Ok(rows)
}

#[tauri::command]
pub fn import_csv(state: State<AppState>, table: String, path: String) -> R<usize> {
    const MAX_IMPORT_BYTES: u64 = 50 * 1024 * 1024;
    let size = fs::metadata(&path)
        .map_err(|e| format!("No se pudo leer el archivo: {e}"))?
        .len();
    if size > MAX_IMPORT_BYTES {
        return Err("El CSV supera el límite de importación de 50 MiB".into());
    }
    let contents = fs::read_to_string(&path)
        .map_err(|e| format!("El archivo debe ser un CSV de texto UTF-8: {e}"))?;
    let mut records = parse_csv_document(&contents)?;
    if records.is_empty() {
        return Err("El archivo CSV está vacío o no contiene encabezados".into());
    }
    let headers = records.remove(0);
    if headers.is_empty() || headers.iter().any(|header| header.trim().is_empty()) {
        return Err("La primera fila debe contener el nombre de cada columna".into());
    }
    for (index, record) in records.iter().enumerate() {
        if record.len() != headers.len() {
            return Err(format!(
                "La fila {} tiene {} campos y los encabezados tienen {}",
                index + 2,
                record.len(),
                headers.len()
            ));
        }
    }
    let headers: Vec<String> = headers
        .iter()
        .map(|header| header.trim().to_string())
        .collect();
    let mut seen = std::collections::HashSet::new();
    for header in &headers {
        if !seen.insert(header.to_lowercase()) {
            return Err(format!("El encabezado «{header}» aparece más de una vez"));
        }
    }

    with_conn(&state, |c| {
        let kind: Option<String> = c
            .query_row(
                "SELECT type FROM sqlite_master WHERE name=?1 AND type IN ('table','view')",
                [&table],
                |row| row.get(0),
            )
            .optional()
            .map_err(|e| e.to_string())?;
        if kind.as_deref() != Some("table") {
            return Err(format!("«{table}» no es una tabla importable"));
        }
        let columns = table_columns(c, &table).map_err(|e| e.to_string())?;
        let mut actual_headers = Vec::with_capacity(headers.len());
        for header in &headers {
            let actual = columns
                .iter()
                .find(|column| column.name.eq_ignore_ascii_case(header))
                .ok_or_else(|| format!("No existe la columna «{header}» en «{table}»"))?;
            actual_headers.push(actual.name.clone());
        }
        let sql = format!(
            "INSERT INTO {} ({}) VALUES ({})",
            quote_ident(&table),
            actual_headers
                .iter()
                .map(|column| quote_ident(column))
                .collect::<Vec<_>>()
                .join(", "),
            (1..=actual_headers.len())
                .map(|index| format!("?{index}"))
                .collect::<Vec<_>>()
                .join(", "),
        );
        let tx = c.unchecked_transaction().map_err(|e| e.to_string())?;
        let imported = {
            let mut statement = tx.prepare(&sql).map_err(|e| e.to_string())?;
            for (index, record) in records.iter().enumerate() {
                statement
                    .execute(rusqlite::params_from_iter(
                        record.iter().map(String::as_str),
                    ))
                    .map_err(|e| format!("Error al importar la fila {}: {e}", index + 2))?;
            }
            records.len()
        };
        tx.commit().map_err(|e| e.to_string())?;
        Ok(imported)
    })
}

fn csv_field(s: &str) -> String {
    if s.contains([',', '"', '\n', '\r']) {
        format!("\"{}\"", s.replace('"', "\"\""))
    } else {
        s.to_string()
    }
}

fn json_display(v: &Json) -> String {
    match v {
        Json::Null => String::new(),
        Json::String(s) => s.clone(),
        other => other.to_string(),
    }
}

#[cfg(test)]
mod csv_tests {
    use super::parse_csv_document;

    #[test]
    fn parses_quoted_commas_newlines_and_escaped_quotes() {
        let rows = parse_csv_document(
            "id,nombre,nota\r\n1,\"Ana, María\",9.5\r\n2,\"Línea 1\nLínea 2\",\"dijo \"\"hola\"\"\"\r\n",
        )
        .unwrap();
        assert_eq!(rows[1], ["1", "Ana, María", "9.5"]);
        assert_eq!(rows[2], ["2", "Línea 1\nLínea 2", "dijo \"hola\""]);
    }

    #[test]
    fn detects_semicolon_and_removes_utf8_bom() {
        let rows = parse_csv_document("\u{feff}id;nombre\n1;Ada\n").unwrap();
        assert_eq!(rows, vec![vec!["id", "nombre"], vec!["1", "Ada"]]);
    }

    #[test]
    fn rejects_unclosed_quoted_field() {
        assert!(parse_csv_document("id,nombre\n1,\"Ada").is_err());
    }
}

#[cfg(test)]
mod teacher_metadata_access_tests {
    use super::metadata_requires_teacher_access;

    #[test]
    fn students_can_read_only_the_current_assigned_activity() {
        assert!(!metadata_requires_teacher_access(
            "teacher.activity.current.v1",
            false
        ));
        assert!(metadata_requires_teacher_access(
            "teacher.activities.v1",
            false
        ));
        assert!(metadata_requires_teacher_access(
            "teacher.activity.draft.v1",
            false
        ));
    }

    #[test]
    fn all_teacher_metadata_writes_require_an_unlocked_session() {
        assert!(metadata_requires_teacher_access(
            "teacher.activity.current.v1",
            true
        ));
        assert!(metadata_requires_teacher_access(
            "teacher.activities.v1",
            true
        ));
        assert!(!metadata_requires_teacher_access(
            "learning.progress.v1",
            true
        ));
    }
}

#[cfg(test)]
mod attachment_tests {
    use super::{load_blob_bytes, store_blob_bytes, validate_attachment_column};
    use rusqlite::Connection;

    #[test]
    fn stores_and_reads_blob_and_validates_column_kinds() {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch(
            "CREATE TABLE materiales (id INTEGER PRIMARY KEY, contenido BLOB, ruta TEXT);
             INSERT INTO materiales (id) VALUES (7);",
        )
        .unwrap();

        validate_attachment_column(&conn, "materiales", "ruta", false).unwrap();
        store_blob_bytes(&conn, "materiales", "contenido", 7, b"ficha\0pdf").unwrap();
        assert_eq!(
            load_blob_bytes(&conn, "materiales", "contenido", 7).unwrap(),
            b"ficha\0pdf"
        );
        assert!(store_blob_bytes(&conn, "materiales", "ruta", 7, b"no es un BLOB").is_err());
        assert!(load_blob_bytes(&conn, "materiales", "contenido", 99).is_err());
    }

    #[test]
    fn sample_database_contains_an_exportable_blob_and_text_reference() {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch(super::SAMPLE_SQL).unwrap();
        validate_attachment_column(&conn, "materiales", "ruta_local", false).unwrap();
        let bytes = load_blob_bytes(&conn, "materiales", "contenido", 1).unwrap();
        assert!(String::from_utf8(bytes)
            .unwrap()
            .contains("Material de muestra"));
    }
}

#[tauri::command]
pub fn backup_database(state: State<AppState>, path: String) -> R<()> {
    with_conn(&state, |c| {
        let destination = Path::new(&path);
        if destination.exists() {
            fs::remove_file(destination).map_err(|e| e.to_string())?;
        }
        create_private_database_file(destination)?;
        if let Err(error) = c.backup("main", &path, None) {
            let _ = fs::remove_file(destination);
            return Err(error.to_string());
        }
        Ok(())
    })
}

#[tauri::command]
pub fn integrity_check(state: State<AppState>) -> R<String> {
    with_conn(&state, |c| {
        c.query_row("PRAGMA integrity_check", [], |r| r.get::<_, String>(0))
            .map_err(|e| e.to_string())
    })
}

#[tauri::command]
pub fn vacuum_database(state: State<AppState>) -> R<()> {
    with_conn(&state, |c| {
        c.execute_batch("VACUUM").map_err(|e| e.to_string())
    })
}

/// Create a demo database so new users can explore the app immediately.
#[tauri::command]
pub fn create_sample_database(state: State<AppState>, path: String) -> R<DatabaseInfo> {
    let p = PathBuf::from(&path);
    if p.exists() {
        return Err(format!("Ya existe un archivo en {path}"));
    }
    if let Some(parent) = p.parent() {
        if !parent.as_os_str().is_empty() && !parent.exists() {
            fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
    }
    create_private_database_file(&p)?;
    let conn = match Connection::open(&p) {
        Ok(conn) => conn,
        Err(error) => {
            let _ = fs::remove_file(&p);
            return Err(error.to_string());
        }
    };
    configure(&conn);
    conn.execute_batch(SAMPLE_SQL).map_err(|e| e.to_string())?;
    let info = database_info(&conn, &p, true)?;
    *state.teacher_unlocked.lock().map_err(|e| e.to_string())? = false;
    *state.conn.lock().map_err(|e| e.to_string())? = Some(conn);
    *state.path.lock().map_err(|e| e.to_string())? = Some(p);
    Ok(info)
}

const SAMPLE_SQL: &str = r#"
CREATE TABLE cursos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  codigo TEXT NOT NULL UNIQUE,
  nombre TEXT NOT NULL,
  curso_escolar TEXT NOT NULL,
  profesor TEXT
);
CREATE TABLE alumnos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL,
  apellidos TEXT NOT NULL,
  email TEXT UNIQUE,
  telefono TEXT,
  fecha_nacimiento TEXT,
  curso_id INTEGER REFERENCES cursos(id) ON DELETE SET NULL
);
CREATE TABLE matriculas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  alumno_id INTEGER NOT NULL REFERENCES alumnos(id) ON DELETE CASCADE,
  curso_id INTEGER NOT NULL REFERENCES cursos(id) ON DELETE CASCADE,
  fecha TEXT NOT NULL DEFAULT (date('now')),
  nota REAL CHECK (nota BETWEEN 0 AND 10),
  observaciones TEXT,
  UNIQUE (alumno_id, curso_id)
);
CREATE TABLE materiales (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  titulo TEXT NOT NULL,
  contenido BLOB,
  ruta_local TEXT
);
CREATE VIEW resumen_cursos AS
  SELECT c.codigo, c.nombre,
         COUNT(m.id) AS matriculas,
         ROUND(AVG(m.nota), 2) AS nota_media
  FROM cursos c LEFT JOIN matriculas m ON m.curso_id = c.id
  GROUP BY c.id;
INSERT INTO cursos (codigo, nombre, curso_escolar, profesor) VALUES
  ('DAW1','Desarrollo de Aplicaciones Web','2025/2026','Lucía Gómez'),
  ('ASIR1','Administración de Sistemas','2025/2026','Marcos Ruiz'),
  ('BBDD','Administración de Bases de Datos','2025/2026','Ana Torres');
INSERT INTO materiales (titulo, contenido) VALUES
  ('Ficha de ejemplo', CAST('Material de muestra guardado como BLOB dentro de SQLite' AS BLOB));
INSERT INTO alumnos (nombre, apellidos, email, telefono, fecha_nacimiento, curso_id) VALUES
  ('Elena','Martín López','elena@example.org','600111222','2005-04-12',1),
  ('Javier','Fernández Gil','javier@example.org','600333444','2004-11-03',1),
  ('Marta','Sanz Pérez','marta@example.org',NULL,'2005-02-27',2),
  ('Pablo','Romero Vidal','pablo@example.org','600555666','2005-07-19',3);
INSERT INTO matriculas (alumno_id, curso_id, fecha, nota, observaciones) VALUES
  (1,1,'2025-09-10',8.5,NULL),
  (2,1,'2025-09-11',7.25,'Muy buen trabajo práctico'),
  (3,2,'2025-09-12',9,NULL),
  (4,3,'2025-09-15',6.75,NULL),
  (1,3,'2025-09-15',8,NULL);
"#;

const PRACTICE_FILTER_ID: &str = "filter-students";
const PRACTICE_FILTER_SQL: &str = r#"
CREATE TABLE alumnos (
  id INTEGER PRIMARY KEY,
  nombre TEXT NOT NULL,
  ciclo TEXT NOT NULL,
  nota REAL NOT NULL
);
INSERT INTO alumnos (id, nombre, ciclo, nota) VALUES
  (1, 'Elena', 'SMX', 7.5),
  (2, 'Marcos', 'SMX', 9.2),
  (3, 'Hugo', 'SMX', 8.5),
  (4, 'Amina', 'ASIR', 9.8),
  (5, 'Lucas', 'ASIR', 7.0);
"#;

#[derive(Debug, Serialize)]
pub struct PracticeCriterion {
    pub id: String,
    pub label: String,
    pub passed: bool,
    pub detail: String,
}

#[derive(Debug, Serialize)]
pub struct PracticeRun {
    pub result: QueryResult,
    pub criteria: Vec<PracticeCriterion>,
    pub complete: bool,
}

fn new_practice_connection(exercise_id: &str) -> R<Connection> {
    if exercise_id != PRACTICE_FILTER_ID {
        return Err("Esta práctica no está disponible".into());
    }
    let conn = Connection::open_in_memory().map_err(|e| e.to_string())?;
    conn.execute_batch(PRACTICE_FILTER_SQL)
        .map_err(|e| format!("No se pudo preparar la base de prácticas: {e}"))?;
    Ok(conn)
}

#[tauri::command]
pub fn start_practice(state: State<AppState>, exercise_id: String) -> R<()> {
    let mut current_id = state.practice_id.lock().map_err(|e| e.to_string())?;
    if current_id.is_some() {
        return Err(
            "Ya hay una práctica abierta. Reiníciala o termínala antes de iniciar otra.".into(),
        );
    }
    let conn = new_practice_connection(&exercise_id)?;
    *state.practice_conn.lock().map_err(|e| e.to_string())? = Some(conn);
    *current_id = Some(exercise_id);
    Ok(())
}

#[tauri::command]
pub fn reset_practice(state: State<AppState>, exercise_id: String) -> R<()> {
    let current_id = state.practice_id.lock().map_err(|e| e.to_string())?;
    if current_id.as_deref() != Some(exercise_id.as_str()) {
        return Err("La práctica ya no está activa".into());
    }
    let conn = new_practice_connection(&exercise_id)?;
    *state.practice_conn.lock().map_err(|e| e.to_string())? = Some(conn);
    Ok(())
}

#[tauri::command]
pub fn stop_practice(state: State<AppState>) -> R<()> {
    *state.practice_id.lock().map_err(|e| e.to_string())? = None;
    *state.practice_conn.lock().map_err(|e| e.to_string())? = None;
    Ok(())
}

fn evaluate_practice_result(result: QueryResult) -> PracticeRun {
    let expected_columns = ["nombre", "nota"];
    let columns_ok = result.columns.len() == expected_columns.len()
        && result
            .columns
            .iter()
            .zip(expected_columns)
            .all(|(actual, expected)| actual.eq_ignore_ascii_case(expected));
    let rows_ok = !result.truncated
        && result.rows.len() == 2
        && result.rows[0].len() == 2
        && result.rows[1].len() == 2
        && result.rows[0][0] == Json::String("Hugo".into())
        && result.rows[1][0] == Json::String("Marcos".into())
        && json_number_matches(&result.rows[0][1], 8.5)
        && json_number_matches(&result.rows[1][1], 9.2);
    let criteria = vec![
        PracticeCriterion {
            id: "columns".into(),
            label: "Devuelve nombre y nota, en ese orden".into(),
            passed: columns_ok,
            detail: if columns_ok {
                "Las columnas son correctas.".into()
            } else {
                format!("Columnas obtenidas: {}.", result.columns.join(", "))
            },
        },
        PracticeCriterion {
            id: "filter-order".into(),
            label: "Filtra SMX con nota ≥ 8 y ordena de menor a mayor".into(),
            passed: rows_ok,
            detail: if rows_ok {
                "El resultado contiene las dos filas esperadas en el orden correcto.".into()
            } else if result.truncated {
                "El resultado está truncado y no se puede evaluar.".into()
            } else {
                "Revisa el filtro WHERE y el orden ascendente por nota.".into()
            },
        },
    ];
    let complete = criteria.iter().all(|criterion| criterion.passed);
    PracticeRun {
        result,
        criteria,
        complete,
    }
}

fn json_number_matches(value: &Json, expected: f64) -> bool {
    value
        .as_f64()
        .map(|actual| (actual - expected).abs() < 0.000_001)
        .unwrap_or(false)
}

fn run_practice_sql(conn: &Connection, sql: &str) -> R<PracticeRun> {
    if sql.trim().is_empty() {
        return Err("Escribe una consulta SELECT para empezar".into());
    }
    if sql.len() > 20_000 {
        return Err("La consulta supera el límite de 20.000 caracteres".into());
    }
    let first_word = sql
        .trim_start()
        .split(|ch: char| !ch.is_ascii_alphabetic())
        .next()
        .unwrap_or_default()
        .to_ascii_uppercase();
    if first_word != "SELECT" && first_word != "WITH" {
        return Err("Esta práctica solo admite consultas SELECT. La base de ejercicios es independiente y se reinicia al salir.".into());
    }

    // Ejecutar dentro de un savepoint y revertir siempre: incluso una CTE que
    // intente escribir no deja cambios persistentes en el entorno del ejercicio.
    conn.execute_batch("SAVEPOINT ieti_practice_query")
        .map_err(|e| e.to_string())?;
    let result = run_sql(conn, sql);
    let rollback =
        conn.execute_batch("ROLLBACK TO ieti_practice_query; RELEASE ieti_practice_query");
    rollback.map_err(|e| format!("No se pudo revertir la consulta de práctica: {e}"))?;
    let result = result?;
    if !result.is_select {
        return Err(
            "La práctica solo evalúa consultas que devuelven filas. Revisa el SELECT.".into(),
        );
    }
    Ok(evaluate_practice_result(result))
}

#[tauri::command]
pub fn run_practice_query(state: State<AppState>, sql: String) -> R<PracticeRun> {
    let active = state.practice_id.lock().map_err(|e| e.to_string())?;
    if active.as_deref() != Some(PRACTICE_FILTER_ID) {
        return Err("Inicia primero la práctica guiada".into());
    }
    let guard = state.practice_conn.lock().map_err(|e| e.to_string())?;
    let conn = guard
        .as_ref()
        .ok_or_else(|| "No hay una base de ejercicios activa".to_string())?;
    run_practice_sql(conn, &sql)
}

const MAX_LEARNING_FILE_BYTES: usize = 2 * 1024 * 1024;

#[tauri::command]
pub fn save_learning_file(path: String, contents: String) -> R<()> {
    if path.trim().is_empty() {
        return Err("Selecciona una ruta de destino".into());
    }
    if contents.len() > MAX_LEARNING_FILE_BYTES {
        return Err("El archivo educativo supera el límite de 2 MiB".into());
    }
    fs::write(&path, contents).map_err(|e| format!("No se pudo guardar el archivo: {e}"))
}

#[tauri::command]
pub fn read_learning_file(path: String) -> R<String> {
    let metadata = fs::metadata(&path).map_err(|e| format!("No se pudo abrir el archivo: {e}"))?;
    if metadata.len() as usize > MAX_LEARNING_FILE_BYTES {
        return Err("El archivo educativo supera el límite de 2 MiB".into());
    }
    fs::read_to_string(&path).map_err(|e| format!("El archivo debe ser texto UTF-8: {e}"))
}

#[cfg(test)]
mod practice_tests {
    use super::{new_practice_connection, run_practice_sql};

    #[test]
    fn evaluates_the_expected_filter_and_sort_result() {
        let conn = new_practice_connection("filter-students").unwrap();
        let run = run_practice_sql(
            &conn,
            "SELECT nombre, nota FROM alumnos WHERE ciclo='SMX' AND nota >= 8 ORDER BY nota ASC",
        )
        .unwrap();
        assert!(run.complete);
        assert_eq!(run.result.rows.len(), 2);
    }

    #[test]
    fn rejects_mutating_statements_in_the_practice_runner() {
        let conn = new_practice_connection("filter-students").unwrap();
        assert!(run_practice_sql(&conn, "DELETE FROM alumnos").is_err());
        let count: i64 = conn
            .query_row("SELECT COUNT(*) FROM alumnos", [], |row| row.get(0))
            .unwrap();
        assert_eq!(count, 5);
    }

    #[test]
    fn result_evaluation_fails_when_order_is_wrong() {
        let conn = new_practice_connection("filter-students").unwrap();
        let run = run_practice_sql(
            &conn,
            "SELECT nombre, nota FROM alumnos WHERE ciclo='SMX' AND nota >= 8 ORDER BY nota DESC",
        )
        .unwrap();
        assert!(!run.complete);
        assert!(run.criteria.iter().any(|criterion| !criterion.passed));
    }
}

#[cfg(test)]
mod undo_cell_edit_tests {
    use super::undo_cell_edit_in_conn;
    use rusqlite::Connection;
    use serde_json::json;

    fn connection_with_row() -> Connection {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch("CREATE TABLE items(id INTEGER PRIMARY KEY, name TEXT); INSERT INTO items VALUES (1, 'editada');")
            .unwrap();
        conn
    }

    #[test]
    fn restores_cell_when_current_value_matches_expected() {
        let conn = connection_with_row();
        undo_cell_edit_in_conn(
            &conn,
            "items",
            1,
            "name",
            &json!("editada"),
            &json!("original"),
        )
        .unwrap();
        let value: String = conn
            .query_row("SELECT name FROM items WHERE id=1", [], |row| row.get(0))
            .unwrap();
        assert_eq!(value, "original");
    }

    #[test]
    fn refuses_to_overwrite_cell_that_changed_after_edit() {
        let conn = connection_with_row();
        conn.execute("UPDATE items SET name='cambio externo' WHERE id=1", [])
            .unwrap();
        let error = undo_cell_edit_in_conn(
            &conn,
            "items",
            1,
            "name",
            &json!("editada"),
            &json!("original"),
        )
        .unwrap_err();
        assert!(error.contains("cambió desde la edición"));
        let value: String = conn
            .query_row("SELECT name FROM items WHERE id=1", [], |row| row.get(0))
            .unwrap();
        assert_eq!(value, "cambio externo");
    }
}

#[cfg(test)]
mod private_database_file_tests {
    use super::{create_private_database_file, database_permissions_private};
    use std::fs;
    use std::path::{Path, PathBuf};
    use std::sync::atomic::{AtomicUsize, Ordering};

    fn unique_path() -> PathBuf {
        static NEXT: AtomicUsize = AtomicUsize::new(0);
        std::env::temp_dir().join(format!(
            "ieti-db-private-{}-{}.sqlite",
            std::process::id(),
            NEXT.fetch_add(1, Ordering::Relaxed)
        ))
    }

    fn cleanup(path: &Path) {
        let _ = fs::remove_file(path);
        for suffix in ["-wal", "-shm", "-journal"] {
            let mut sidecar = path.as_os_str().to_os_string();
            sidecar.push(suffix);
            let _ = fs::remove_file(PathBuf::from(sidecar));
        }
    }

    #[test]
    fn creates_a_new_file_exclusively_and_private() {
        let path = unique_path();
        create_private_database_file(&path).unwrap();
        assert_eq!(database_permissions_private(&path), Some(true));
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            assert_eq!(
                fs::metadata(&path).unwrap().permissions().mode() & 0o777,
                0o600
            );
        }
        cleanup(&path);
    }

    #[test]
    fn refuses_to_replace_an_existing_file() {
        let path = unique_path();
        fs::write(&path, b"preservar").unwrap();
        assert!(create_private_database_file(&path).is_err());
        assert_eq!(fs::read(&path).unwrap(), b"preservar");
        cleanup(&path);
    }

    #[cfg(unix)]
    #[test]
    fn bundled_sqlite_wal_sidecars_stay_private() {
        use rusqlite::Connection;
        use std::os::unix::fs::PermissionsExt;

        let path = unique_path();
        create_private_database_file(&path).unwrap();
        let conn = Connection::open(&path).unwrap();
        conn.execute_batch(
            "PRAGMA journal_mode=WAL; CREATE TABLE datos(valor TEXT); INSERT INTO datos VALUES ('privado');",
        )
        .unwrap();
        for suffix in ["", "-wal", "-shm"] {
            let mut candidate = path.as_os_str().to_os_string();
            candidate.push(suffix);
            let candidate = PathBuf::from(candidate);
            assert_eq!(
                fs::metadata(&candidate).unwrap().permissions().mode() & 0o777,
                0o600,
                "permisos inesperados en {}",
                candidate.display()
            );
        }
        assert_eq!(database_permissions_private(&path), Some(true));
        drop(conn);
        cleanup(&path);
    }

    #[cfg(unix)]
    #[test]
    fn detects_existing_files_readable_by_group_or_others() {
        use std::os::unix::fs::PermissionsExt;

        let path = unique_path();
        create_private_database_file(&path).unwrap();
        fs::set_permissions(&path, fs::Permissions::from_mode(0o640)).unwrap();
        assert_eq!(database_permissions_private(&path), Some(false));
        cleanup(&path);
    }
}
