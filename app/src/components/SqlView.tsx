import { numberLocale, t } from "../i18n";
import { useState } from "react";
import { api, errorText } from "../api";
import type { DatabaseInfo, QueryResult } from "../types";
import { IconSpinner, IconSql } from "../icons";
import { ValueCell } from "./DataView";
import { ConfirmDialog } from "./Modal";
import { QueryBuilder } from "./QueryBuilder";

interface SqlViewProps {
  db: DatabaseInfo;
  onMutated: () => Promise<void>;
}

const EXAMPLES: Array<{ label: string; sql: string }> = [
  { label: "Esquema", sql: "SELECT type, name, sql FROM sqlite_master ORDER BY type, name;" },
  {
    label: "Tamaño de tablas",
    sql: "SELECT name, SUM(pgsize) AS bytes FROM dbstat GROUP BY name ORDER BY bytes DESC;",
  },
  { label: "PRAGMA", sql: "PRAGMA table_info('tabla');" },
  { label: "Transacción", sql: "BEGIN;\nUPDATE tabla SET col = 'x' WHERE id = 1;\nCOMMIT;" },
];

function educationalSqlError(message: string): string {
  const lower = message.toLowerCase();
  let hint = "Comprueba la consulta, los nombres de campos y el tipo de dato; SQLite señala el motivo técnico arriba.";
  if (lower.includes("no such table")) hint = "No existe esa tabla o vista. Comprueba su nombre en el panel lateral.";
  else if (lower.includes("no such column")) hint = "No existe ese campo en la tabla indicada. Abre Estructura para consultar los nombres.";
  else if (lower.includes("unique constraint")) hint = "El valor ya está usado en un campo UNIQUE o en una clave primaria; utiliza otro valor.";
  else if (lower.includes("foreign key constraint")) hint = "La referencia no apunta a una clave existente. Primero crea el registro relacionado.";
  else if (lower.includes("not null constraint")) hint = "Falta un valor obligatorio. Completa el campo o define un valor DEFAULT.";
  else if (lower.includes("syntax error") || lower.includes("near ")) hint = "Revisa el orden SELECT → FROM → WHERE → GROUP BY → ORDER BY y las comas o comillas.";
  else if (lower.includes("ambiguous column")) hint = "El campo existe en varias tablas; antepón el nombre o alias de la tabla, por ejemplo alumnos.nombre.";
  else if (lower.includes("datatype mismatch")) hint = "El valor no es compatible con el tipo de campo. Revisa TEXT, INTEGER, REAL o BLOB.";
  else if (lower.includes("database is locked")) hint = "Otra operación mantiene la base ocupada. Espera un momento y vuelve a intentarlo.";
  return `${message}\n\n${t("Pista")}: ${t(hint)}`;
}

function mayBeDestructive(sql: string): boolean {
  return /\b(DROP|DELETE|ALTER|VACUUM|UPDATE|REPLACE)\b/i.test(sql);
}

export function SqlView({ db, onMutated }: SqlViewProps) {
  const [sql, setSql] = useState(
    "SELECT name, type FROM sqlite_master\nWHERE type IN ('table','view')\nORDER BY name;",
  );
  const [result, setResult] = useState<QueryResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showBuilder, setShowBuilder] = useState(false);
  const [pendingSql, setPendingSql] = useState<string | null>(null);

  const execute = async (query: string) => {
    if (!query.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api.runQuery(query);
      setResult(r);
      if (!r.isSelect) await onMutated();
    } catch (e) {
      setError(educationalSqlError(errorText(e)));
      setResult(null);
    } finally {
      setBusy(false);
    }
  };

  const run = () => {
    if (!sql.trim() || busy) return;
    setError(null);
    if (mayBeDestructive(sql)) {
      setPendingSql(sql);
      return;
    }
    void execute(sql);
  };

  return (
    <div className="sql-view">
      <div className="sql-toolbar">
        <IconSql className="muted" />
        <span className="sql-title">{t("Editor SQL")}</span>
        <span className="sql-hint">{t("Ctrl+Enter para ejecutar")}</span>
        <div className="toolbar-right">
          <button className={`btn btn-sm ${showBuilder ? "btn-primary" : ""}`} onClick={() => setShowBuilder((shown) => !shown)} aria-expanded={showBuilder}>{t("Constructor visual")}</button>
          {EXAMPLES.map((ex) => (
            <button key={ex.label} className="btn btn-sm" onClick={() => setSql(ex.sql)}>
              {t(ex.label)}
            </button>
          ))}
          <button className="btn btn-primary btn-sm" onClick={run} disabled={busy || !sql.trim()}>
            {busy ? <IconSpinner /> : null}
            {t("Ejecutar")}
          </button>
        </div>
      </div>

      {showBuilder && <QueryBuilder db={db} onUseSql={(generated) => { setSql(generated); setResult(null); setError(null); setShowBuilder(false); }} />}

      <textarea
        className="sql-editor"
        spellCheck={false}
        value={sql}
        onChange={(e) => setSql(e.target.value)}
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
            e.preventDefault();
            run();
          }
        }}
      />

      <div className="sql-status">
        {error && <span className="sql-error">{error}</span>}
        {!error && result && (
          <span>
            {result.isSelect ? (
              <>
                {result.rows.length.toLocaleString(numberLocale())} {t("fila(s)")}
                {result.truncated && t(" (row limit reached)")}
              </>
            ) : (
              <>
                {result.changes.toLocaleString(numberLocale())} {t("fila(s) afectadas · último id")} {" "}
                {result.lastInsertRowid}
              </>
            )}{" "}
            · {result.elapsedMs.toFixed(1)} {t("ms")}
          </span>
        )}
        {!error && !result && <span className="muted">{t("Escribe una consulta y pulsa Ejecutar.")}</span>}
      </div>

      {result?.isSelect && (
        <div className="grid-wrap sql-results">
          <table className="grid">
            <thead>
              <tr>
                {result.columns.map((col, ci) => (
                  <th key={ci}>
                    <div className="th-inner">
                      <span className="th-name">{col}</span>
                      <span className="th-type">{result.columnTypes[ci] || "ANY"}</span>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {result.rows.map((row, ri) => (
                <tr key={ri}>
                  {row.map((v, ci) => (
                    <td key={ci}>
                      <ValueCell value={v} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {pendingSql && (
        <ConfirmDialog
          title={t("Confirmar cambio SQL")}
          message={<>{t("La consulta contiene una operación que puede modificar o eliminar datos o estructura. Revisa el SQL antes de continuar:")}<pre className="sql-block">{pendingSql.length > 1200 ? `${pendingSql.slice(0, 1200)}…` : pendingSql}</pre><strong>{t("Esta acción no tiene deshacer automático.")}</strong> {t("Si es una base importante, guarda antes una copia desde «Copia».")}</>}
          confirmLabel="Ejecutar SQL"
          danger
          onCancel={() => setPendingSql(null)}
          onConfirm={() => { const query = pendingSql; setPendingSql(null); void execute(query); }}
        />
      )}
    </div>
  );
}
