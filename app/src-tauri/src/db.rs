//! SQLite engine layer: connection state, identifier quoting, value
//! conversion and the generic query helpers used by the Tauri commands.

use rusqlite::types::Value as SqlValue;
use rusqlite::Connection;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value as Json};
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::Instant;

pub const MAX_QUERY_ROWS: usize = 5000;

pub struct AppState {
    pub conn: Mutex<Option<Connection>>,
    pub path: Mutex<Option<PathBuf>>,
    pub practice_conn: Mutex<Option<Connection>>,
    pub practice_id: Mutex<Option<String>>,
    pub teacher_unlocked: Mutex<bool>,
}

impl AppState {
    pub fn new() -> Self {
        Self {
            conn: Mutex::new(None),
            path: Mutex::new(None),
            practice_conn: Mutex::new(None),
            practice_id: Mutex::new(None),
            teacher_unlocked: Mutex::new(false),
        }
    }
}

/// Quote an SQL identifier (table, column, index name) safely.
pub fn quote_ident(name: &str) -> String {
    format!("\"{}\"", name.replace('"', "\"\""))
}

#[derive(Debug, Serialize)]
pub struct ColumnInfo {
    pub cid: i64,
    pub name: String,
    #[serde(rename = "type")]
    pub type_: String,
    pub notnull: bool,
    #[serde(rename = "defaultValue")]
    pub default_value: Option<String>,
    pub pk: i64,
}

#[derive(Debug, Serialize)]
pub struct IndexInfo {
    pub name: String,
    pub unique: bool,
    pub origin: String,
    pub columns: Vec<String>,
}

#[derive(Debug, Serialize)]
pub struct ForeignKeyInfo {
    pub id: i64,
    pub from: String,
    pub table: String,
    pub to: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct TableInfo {
    pub name: String,
    pub kind: String, // "table" | "view"
    pub sql: Option<String>,
    #[serde(rename = "rowCount")]
    pub row_count: i64,
    #[serde(rename = "hasRowid")]
    pub has_rowid: bool,
}

#[derive(Debug, Serialize, Default)]
pub struct QueryResult {
    pub columns: Vec<String>,
    #[serde(rename = "columnTypes")]
    pub column_types: Vec<String>,
    pub rows: Vec<Vec<Json>>,
    #[serde(rename = "rowIds")]
    pub row_ids: Option<Vec<Json>>,
    pub changes: i64,
    #[serde(rename = "lastInsertRowid")]
    pub last_insert_rowid: i64,
    #[serde(rename = "isSelect")]
    pub is_select: bool,
    #[serde(rename = "elapsedMs")]
    pub elapsed_ms: f64,
    pub truncated: bool,
}

#[derive(Debug, Deserialize)]
pub struct ColumnDef {
    pub name: String,
    #[serde(default, rename = "type")]
    pub type_: String,
    #[serde(default)]
    pub notnull: bool,
    #[serde(default, rename = "primaryKey")]
    pub primary_key: bool,
    #[serde(default)]
    pub autoincrement: bool,
    #[serde(default)]
    pub unique: bool,
    #[serde(default)]
    pub default: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct TableSpec {
    pub name: String,
    #[serde(default)]
    pub columns: Vec<ColumnDef>,
}

/// Convert a SQLite value into JSON for the frontend.
pub fn sql_to_json(v: SqlValue) -> Json {
    match v {
        SqlValue::Null => Json::Null,
        SqlValue::Integer(i) => Json::from(i),
        SqlValue::Real(f) => serde_json::Number::from_f64(f)
            .map(Json::Number)
            .unwrap_or(Json::Null),
        SqlValue::Text(t) => Json::String(t),
        SqlValue::Blob(b) => {
            let preview: String = b
                .iter()
                .take(16)
                .map(|x| format!("{x:02x}"))
                .collect::<Vec<_>>()
                .join("");
            json!({ "$blob": true, "length": b.len(), "preview": preview })
        }
    }
}

/// Convert a JSON value coming from the frontend into a SQLite value.
/// SQLite applies column affinity itself, so strings are passed as-is.
pub fn json_to_sql(v: &Json) -> SqlValue {
    match v {
        Json::Null => SqlValue::Null,
        Json::Bool(b) => SqlValue::Integer(if *b { 1 } else { 0 }),
        Json::Number(n) => {
            if let Some(i) = n.as_i64() {
                SqlValue::Integer(i)
            } else if let Some(u) = n.as_u64() {
                SqlValue::Integer(u as i64)
            } else {
                SqlValue::Real(n.as_f64().unwrap_or(0.0))
            }
        }
        Json::String(s) => SqlValue::Text(s.clone()),
        other => SqlValue::Text(other.to_string()),
    }
}

pub fn list_tables(conn: &Connection) -> rusqlite::Result<Vec<TableInfo>> {
    let mut stmt = conn.prepare(
        "SELECT name, type, sql FROM sqlite_master \
         WHERE type IN ('table','view') AND name NOT LIKE 'sqlite_%' \
           AND name != 'ieti_db__metadata' \
         ORDER BY type DESC, name COLLATE NOCASE",
    )?;
    let raw: Vec<(String, String, Option<String>)> = stmt
        .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))?
        .collect::<Result<_, _>>()?;

    let mut out = Vec::with_capacity(raw.len());
    for (name, kind, sql) in raw {
        let row_count: i64 = conn
            .query_row(
                &format!("SELECT COUNT(*) FROM {}", quote_ident(&name)),
                [],
                |r| r.get(0),
            )
            .unwrap_or(-1);
        let has_rowid = conn
            .prepare(&format!("SELECT rowid FROM {} LIMIT 0", quote_ident(&name)))
            .is_ok();
        out.push(TableInfo {
            name,
            kind,
            sql,
            row_count,
            has_rowid,
        });
    }
    Ok(out)
}

pub fn table_columns(conn: &Connection, table: &str) -> rusqlite::Result<Vec<ColumnInfo>> {
    let mut stmt = conn.prepare(&format!("PRAGMA table_info({})", quote_ident(table)))?;
    let cols = stmt
        .query_map([], |r| {
            Ok(ColumnInfo {
                cid: r.get(0)?,
                name: r.get(1)?,
                type_: r.get::<_, Option<String>>(2)?.unwrap_or_default(),
                notnull: r.get::<_, i64>(3)? != 0,
                default_value: r.get(4)?,
                pk: r.get(5)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(cols)
}

pub fn table_indexes(conn: &Connection, table: &str) -> rusqlite::Result<Vec<IndexInfo>> {
    let mut stmt = conn.prepare(&format!("PRAGMA index_list({})", quote_ident(table)))?;
    let base: Vec<(String, i64, String)> = stmt
        .query_map([], |r| Ok((r.get(1)?, r.get(2)?, r.get(3)?)))?
        .collect::<Result<_, _>>()?;
    let mut out = Vec::new();
    for (name, unique, origin) in base {
        let mut is = conn.prepare(&format!("PRAGMA index_info({})", quote_ident(&name)))?;
        let columns = is
            .query_map([], |r| r.get::<_, Option<String>>(2))?
            .collect::<Result<Vec<_>, _>>()?
            .into_iter()
            .flatten()
            .collect();
        out.push(IndexInfo {
            name,
            unique: unique != 0,
            origin,
            columns,
        });
    }
    Ok(out)
}

pub fn table_foreign_keys(conn: &Connection, table: &str) -> rusqlite::Result<Vec<ForeignKeyInfo>> {
    let mut stmt = conn.prepare(&format!("PRAGMA foreign_key_list({})", quote_ident(table)))?;
    let fks = stmt
        .query_map([], |r| {
            Ok(ForeignKeyInfo {
                id: r.get(0)?,
                table: r.get(2)?,
                from: r.get(3)?,
                to: r.get(4)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(fks)
}

pub fn count_rows(
    conn: &Connection,
    table: &str,
    where_clause: Option<&str>,
) -> Result<i64, String> {
    let mut sql = format!("SELECT COUNT(*) FROM {}", quote_ident(table));
    if let Some(w) = where_clause {
        let w = w.trim();
        if !w.is_empty() {
            sql.push_str(" WHERE ");
            sql.push_str(w);
        }
    }
    conn.query_row(&sql, [], |r| r.get(0))
        .map_err(|e| e.to_string())
}

/// Read the current statement into a QueryResult.
pub fn collect_rows(
    conn: &Connection,
    sql: &str,
    params: &[SqlValue],
    with_rowid: bool,
) -> Result<QueryResult, String> {
    let started = Instant::now();
    let mut stmt = conn.prepare(sql).map_err(|e| e.to_string())?;
    let column_types: Vec<String> = stmt
        .columns()
        .iter()
        .map(|c| c.decl_type().unwrap_or("").to_string())
        .collect();
    let mut columns: Vec<String> = stmt
        .column_names()
        .into_iter()
        .map(|s| s.to_string())
        .collect();
    if with_rowid {
        columns.remove(0);
    }
    let ncols = stmt.column_count();
    let mut rows_out: Vec<Vec<Json>> = Vec::new();
    let mut row_ids: Vec<Json> = Vec::new();
    let mut truncated = false;

    let mut rows = stmt
        .query(rusqlite::params_from_iter(params.iter().cloned()))
        .map_err(|e| e.to_string())?;
    while let Some(row) = rows.next().map_err(|e| e.to_string())? {
        if rows_out.len() >= MAX_QUERY_ROWS {
            truncated = true;
            break;
        }
        let mut vals = Vec::with_capacity(ncols);
        for i in 0..ncols {
            vals.push(sql_to_json(
                row.get::<_, SqlValue>(i).map_err(|e| e.to_string())?,
            ));
        }
        if with_rowid {
            row_ids.push(vals.remove(0));
        }
        rows_out.push(vals);
    }
    let column_types = if with_rowid {
        column_types.into_iter().skip(1).collect()
    } else {
        column_types
    };
    Ok(QueryResult {
        columns,
        column_types,
        rows: rows_out,
        row_ids: if with_rowid { Some(row_ids) } else { None },
        is_select: true,
        elapsed_ms: started.elapsed().as_secs_f64() * 1000.0,
        truncated,
        ..Default::default()
    })
}

/// Fetch a page of rows of a table, with rowid so the UI can edit them.
pub fn fetch_rows(
    conn: &Connection,
    table: &str,
    limit: u32,
    offset: u32,
    where_clause: Option<&str>,
    order_by: Option<&str>,
    order_dir: &str,
) -> Result<QueryResult, String> {
    let has_rowid = conn
        .prepare(&format!("SELECT rowid FROM {} LIMIT 0", quote_ident(table)))
        .is_ok();
    let mut sql = String::from("SELECT ");
    if has_rowid {
        sql.push_str("rowid AS __rid, ");
    }
    sql.push('*');
    sql.push_str(" FROM ");
    sql.push_str(&quote_ident(table));
    if let Some(w) = where_clause {
        let w = w.trim();
        if !w.is_empty() {
            sql.push_str(" WHERE ");
            sql.push_str(w);
        }
    }
    if let Some(col) = order_by {
        if !col.is_empty() {
            sql.push_str(" ORDER BY ");
            sql.push_str(&quote_ident(col));
            sql.push_str(if order_dir.eq_ignore_ascii_case("desc") {
                " DESC"
            } else {
                " ASC"
            });
        }
    }
    if !has_rowid && order_by.is_none() {
        // Stable order for pagination on WITHOUT ROWID tables
        let cols = table_columns(conn, table).map_err(|e| e.to_string())?;
        if let Some(c) = cols.first() {
            sql.push_str(" ORDER BY ");
            sql.push_str(&quote_ident(&c.name));
        }
    }
    sql.push_str(" LIMIT ?1 OFFSET ?2");
    let params = vec![
        SqlValue::Integer(limit as i64),
        SqlValue::Integer(offset as i64),
    ];
    collect_rows(conn, &sql, &params, has_rowid)
}

/// Execute one SQL statement. Returns rows for SELECT-like statements,
/// or the number of affected rows for writes.
pub fn run_sql(conn: &Connection, sql: &str) -> Result<QueryResult, String> {
    let started = Instant::now();
    let mut stmt = conn.prepare(sql).map_err(|e| e.to_string())?;
    if stmt.column_count() > 0 {
        return collect_rows(conn, sql, &[], false);
    }
    let changes = stmt.execute([]).map_err(|e| e.to_string())?;
    Ok(QueryResult {
        changes: changes as i64,
        last_insert_rowid: conn.last_insert_rowid(),
        is_select: false,
        elapsed_ms: started.elapsed().as_secs_f64() * 1000.0,
        ..Default::default()
    })
}

/// Build a CREATE TABLE statement from a structured definition.
pub fn build_create_table(spec: &TableSpec) -> Result<String, String> {
    let name = spec.name.trim();
    if name.is_empty() {
        return Err("El nombre de la tabla no puede estar vacío".into());
    }
    if spec.columns.is_empty() {
        return Err("La tabla necesita al menos una columna".into());
    }
    let mut seen = std::collections::HashSet::new();
    for c in &spec.columns {
        let n = c.name.trim();
        if n.is_empty() {
            return Err("Todas las columnas necesitan un nombre".into());
        }
        if !seen.insert(n.to_lowercase()) {
            return Err(format!("Columna duplicada: {n}"));
        }
    }
    let pk_count = spec.columns.iter().filter(|c| c.primary_key).count();
    let mut defs: Vec<String> = Vec::new();
    for c in &spec.columns {
        let ty = c.type_.trim().to_uppercase();
        let mut d = quote_ident(c.name.trim());
        let is_integer = ty.is_empty() || ty.starts_with("INT");
        if c.autoincrement && c.primary_key && pk_count == 1 && is_integer {
            d.push_str(" INTEGER PRIMARY KEY AUTOINCREMENT");
        } else {
            if !ty.is_empty() {
                d.push(' ');
                d.push_str(&ty);
            }
            if pk_count == 1 && c.primary_key {
                d.push_str(" PRIMARY KEY");
            }
            if c.notnull {
                d.push_str(" NOT NULL");
            }
            if c.unique {
                d.push_str(" UNIQUE");
            }
            if let Some(def) = &c.default {
                if !def.trim().is_empty() {
                    d.push_str(" DEFAULT (");
                    d.push_str(def);
                    d.push(')');
                }
            }
        }
        defs.push(d);
    }
    if pk_count > 1 {
        let cols: Vec<String> = spec
            .columns
            .iter()
            .filter(|c| c.primary_key)
            .map(|c| quote_ident(c.name.trim()))
            .collect();
        defs.push(format!("PRIMARY KEY ({})", cols.join(", ")));
    }
    Ok(format!(
        "CREATE TABLE {} (\n  {}\n)",
        quote_ident(name),
        defs.join(",\n  ")
    ))
}

/// Build the ADD COLUMN clause for an existing table.
pub fn build_add_column(def: &ColumnDef) -> Result<String, String> {
    let n = def.name.trim();
    if n.is_empty() {
        return Err("El nombre de la columna no puede estar vacío".into());
    }
    if def.primary_key || def.autoincrement {
        return Err("SQLite no permite añadir columnas PRIMARY KEY o AUTOINCREMENT".into());
    }
    let ty = def.type_.trim().to_uppercase();
    let mut d = quote_ident(n);
    if !ty.is_empty() {
        d.push(' ');
        d.push_str(&ty);
    }
    if def.notnull {
        let has_default = def
            .default
            .as_deref()
            .map(|s| !s.trim().is_empty())
            .unwrap_or(false);
        if !has_default {
            return Err("Una columna NOT NULL añadida necesita un valor por defecto".into());
        }
        d.push_str(" NOT NULL");
    }
    if def.unique {
        d.push_str(" UNIQUE");
    }
    if let Some(def) = &def.default {
        if !def.trim().is_empty() {
            d.push_str(" DEFAULT (");
            d.push_str(def);
            d.push(')');
        }
    }
    Ok(format!("ALTER TABLE {{t}} ADD COLUMN {d}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn mem() -> Connection {
        let c = Connection::open_in_memory().unwrap();
        c.execute_batch(
            "CREATE TABLE personas (id INTEGER PRIMARY KEY AUTOINCREMENT, nombre TEXT NOT NULL, edad INTEGER);
             INSERT INTO personas (nombre, edad) VALUES ('Ana', 30), ('Luis', NULL);",
        )
        .unwrap();
        c
    }

    #[test]
    fn quotes_identifiers() {
        assert_eq!(quote_ident("tabla"), "\"tabla\"");
        assert_eq!(quote_ident("a\"b"), "\"a\"\"b\"");
    }

    #[test]
    fn builds_create_table_with_pk_and_defaults() {
        let spec = TableSpec {
            name: "clientes".into(),
            columns: vec![
                ColumnDef {
                    name: "id".into(),
                    type_: "INTEGER".into(),
                    notnull: false,
                    primary_key: true,
                    autoincrement: true,
                    unique: false,
                    default: None,
                },
                ColumnDef {
                    name: "alta".into(),
                    type_: "TEXT".into(),
                    notnull: true,
                    primary_key: false,
                    autoincrement: false,
                    unique: true,
                    default: Some("date('now')".into()),
                },
            ],
        };
        let ddl = build_create_table(&spec).unwrap();
        assert!(ddl.contains("\"id\" INTEGER PRIMARY KEY AUTOINCREMENT"));
        assert!(ddl.contains("\"alta\" TEXT NOT NULL UNIQUE DEFAULT (date('now'))"));
    }

    #[test]
    fn fetch_rows_includes_rowids_and_columns() {
        let c = mem();
        let r = fetch_rows(&c, "personas", 50, 0, None, Some("edad"), "desc").unwrap();
        assert_eq!(r.columns, vec!["id", "nombre", "edad"]);
        assert_eq!(r.rows.len(), 2);
        assert_eq!(r.row_ids.as_ref().unwrap().len(), 2);
        assert_eq!(r.rows[0][1], Json::String("Ana".into()));
    }

    #[test]
    fn where_filter_and_count() {
        let c = mem();
        let r = fetch_rows(&c, "personas", 50, 0, Some("edad IS NULL"), None, "asc").unwrap();
        assert_eq!(r.rows.len(), 1);
        assert_eq!(count_rows(&c, "personas", Some("edad > 10")).unwrap(), 1);
    }

    #[test]
    fn run_sql_select_and_write() {
        let c = mem();
        let sel = run_sql(&c, "SELECT COUNT(*) FROM personas").unwrap();
        assert!(sel.is_select);
        assert_eq!(sel.rows[0][0], Json::from(2));
        let upd = run_sql(&c, "UPDATE personas SET edad = 31 WHERE nombre = 'Ana'").unwrap();
        assert!(!upd.is_select);
        assert_eq!(upd.changes, 1);
    }

    #[test]
    fn run_sql_grouped_report_and_sum() {
        let c = mem();
        c.execute_batch("CREATE TABLE notas (grupo TEXT, nota REAL); INSERT INTO notas VALUES ('A', 7.0), ('A', 9.0), ('B', 6.0);").unwrap();
        let grouped = run_sql(&c, "SELECT \"grupo\" AS \"Grupo\", COUNT(*) AS \"Resultado\" FROM \"notas\" GROUP BY \"grupo\" ORDER BY \"Resultado\" DESC LIMIT 501").unwrap();
        assert_eq!(grouped.columns, vec!["Grupo", "Resultado"]);
        assert_eq!(
            grouped.rows,
            vec![
                vec![Json::from("A"), Json::from(2)],
                vec![Json::from("B"), Json::from(1)]
            ]
        );
        let total = run_sql(&c, "SELECT SUM(\"nota\") AS \"Resultado\" FROM \"notas\"").unwrap();
        assert_eq!(total.rows[0][0], Json::from(22.0));
    }

    #[test]
    fn value_roundtrip() {
        assert_eq!(sql_to_json(SqlValue::Integer(5)), Json::from(5));
        assert_eq!(json_to_sql(&Json::from("x")), SqlValue::Text("x".into()));
        assert_eq!(json_to_sql(&Json::Null), SqlValue::Null);
        assert!(matches!(
            sql_to_json(SqlValue::Blob(vec![1, 2])),
            Json::Object(_)
        ));
    }

    #[test]
    fn add_column_rules() {
        let def = ColumnDef {
            name: "nota".into(),
            type_: "REAL".into(),
            notnull: true,
            primary_key: false,
            autoincrement: false,
            unique: false,
            default: None,
        };
        assert!(build_add_column(&def).is_err());
        let ok = ColumnDef {
            default: Some("0".into()),
            ..def
        };
        assert!(build_add_column(&ok)
            .unwrap()
            .contains("NOT NULL DEFAULT (0)"));
    }
}
