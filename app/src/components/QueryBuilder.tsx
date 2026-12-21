import { t } from "../i18n";
import { useEffect, useMemo, useState } from "react";
import { api, errorText } from "../api";
import { notify } from "../toast";
import type { ColumnInfo, DatabaseInfo } from "../types";

type Operator = "=" | "LIKE" | ">" | "<";

function quoteIdent(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

function quoteLiteral(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

function buildFilter(column: string, operator: Operator, value: string): string {
  const identifier = `t0.${quoteIdent(column)}`;
  if (operator === "LIKE") {
    const pattern = `%${value.replace(/[\\%_]/g, "\\$&")}%`;
    return `${identifier} LIKE ${quoteLiteral(pattern)} ESCAPE '\\'`;
  }
  return `${identifier} ${operator} ${quoteLiteral(value)}`;
}

export function QueryBuilder({ db, onUseSql }: { db: DatabaseInfo; onUseSql: (sql: string) => void }) {
  const tables = useMemo(() => db.tables.filter((item) => item.kind === "table").map((item) => item.name), [db.tables]);
  const [table, setTable] = useState(tables[0] ?? "");
  const [columns, setColumns] = useState<ColumnInfo[]>([]);
  const [selectedColumns, setSelectedColumns] = useState<string[]>([]);
  const [joinTable, setJoinTable] = useState("");
  const [joinColumns, setJoinColumns] = useState<ColumnInfo[]>([]);
  const [selectedJoinColumns, setSelectedJoinColumns] = useState<string[]>([]);
  const [baseJoinColumn, setBaseJoinColumn] = useState("");
  const [otherJoinColumn, setOtherJoinColumn] = useState("");
  const [relationNote, setRelationNote] = useState("");
  const [filterColumn, setFilterColumn] = useState("");
  const [operator, setOperator] = useState<Operator>("=");
  const [filterValue, setFilterValue] = useState("");
  const [orderColumn, setOrderColumn] = useState("");
  const [orderDirection, setOrderDirection] = useState<"ASC" | "DESC">("ASC");
  const [limit, setLimit] = useState("100");

  useEffect(() => {
    if (!tables.includes(table)) setTable(tables[0] ?? "");
  }, [tables, table]);

  useEffect(() => {
    if (!table) { setColumns([]); setSelectedColumns([]); return; }
    let cancelled = false;
    api.listTableColumns(table).then((result) => {
      if (cancelled) return;
      setColumns(result);
      setSelectedColumns(result.map((column) => column.name));
      setFilterColumn("");
      setOrderColumn("");
    }).catch((error) => { if (!cancelled) notify(errorText(error), "error"); });
    return () => { cancelled = true; };
  }, [table]);

  useEffect(() => {
    if (!joinTable) {
      setJoinColumns([]);
      setSelectedJoinColumns([]);
      setBaseJoinColumn("");
      setOtherJoinColumn("");
      setRelationNote("");
      return;
    }
    let cancelled = false;
    Promise.all([api.listTableColumns(joinTable), api.listForeignKeys(table), api.listForeignKeys(joinTable)])
      .then(([otherCols, sourceFks, targetFks]) => {
        if (cancelled) return;
        setJoinColumns(otherCols);
        setSelectedJoinColumns([]);
        const sourceFk = sourceFks.find((fk) => fk.table === joinTable && fk.to);
        const targetFk = targetFks.find((fk) => fk.table === table && fk.to);
        if (sourceFk?.to) {
          setBaseJoinColumn(sourceFk.from);
          setOtherJoinColumn(sourceFk.to);
          setRelationNote(`Relación detectada: ${table}.${sourceFk.from} → ${joinTable}.${sourceFk.to}`);
        } else if (targetFk?.to) {
          setBaseJoinColumn(targetFk.to);
          setOtherJoinColumn(targetFk.from);
          setRelationNote(`Relación detectada: ${joinTable}.${targetFk.from} → ${table}.${targetFk.to}`);
        } else {
          setBaseJoinColumn("");
          setOtherJoinColumn("");
          setRelationNote("No se detectó una clave foránea entre estas tablas; elige las columnas que quieras relacionar.");
        }
      })
      .catch((error) => { if (!cancelled) notify(errorText(error), "error"); });
    return () => { cancelled = true; };
  }, [table, joinTable]);

  const sql = useMemo(() => {
    if (!table) return "";
    if (joinTable && (!baseJoinColumn || !otherJoinColumn)) return "";
    const select: string[] = [];
    for (const name of selectedColumns) {
      select.push(`t0.${quoteIdent(name)}${joinTable ? ` AS ${quoteIdent(`${table}.${name}`)}` : ""}`);
    }
    if (joinTable) {
      for (const name of selectedJoinColumns) {
        select.push(`t1.${quoteIdent(name)} AS ${quoteIdent(`${joinTable}.${name}`)}`);
      }
    }
    if (select.length === 0) return "";
    const lines = [`SELECT ${select.join(", ")}`, `FROM ${quoteIdent(table)} AS t0`];
    if (joinTable && baseJoinColumn && otherJoinColumn) {
      lines.push(`LEFT JOIN ${quoteIdent(joinTable)} AS t1 ON t0.${quoteIdent(baseJoinColumn)} = t1.${quoteIdent(otherJoinColumn)}`);
    }
    if (filterColumn && filterValue.trim()) lines.push(`WHERE ${buildFilter(filterColumn, operator, filterValue.trim())}`);
    if (orderColumn) lines.push(`ORDER BY t0.${quoteIdent(orderColumn)} ${orderDirection}`);
    const safeLimit = Math.min(5000, Math.max(1, Math.floor(Number(limit) || 100)));
    lines.push(`LIMIT ${safeLimit};`);
    return lines.join("\n");
  }, [table, selectedColumns, joinTable, selectedJoinColumns, baseJoinColumn, otherJoinColumn, filterColumn, operator, filterValue, orderColumn, orderDirection, limit]);

  const toggle = (name: string, selected: string[], setSelected: (next: string[]) => void) => {
    setSelected(selected.includes(name) ? selected.filter((item) => item !== name) : [...selected, name]);
  };

  return (
    <section className="query-builder" aria-label={t("Constructor visual de consultas")}>
      <style>{`
        .query-builder { padding: 14px; border: 1px solid var(--border); border-radius: var(--radius); background: var(--bg-panel); margin: 10px 12px; }
        .query-builder-grid { display: grid; grid-template-columns: repeat(2, minmax(0,1fr)); gap: 12px; }
        .query-builder-field { display: grid; gap: 5px; min-width: 0; }
        .query-builder-field > span { color: var(--muted); font-size: 12px; font-weight: 600; }
        .query-builder-columns { display: grid; grid-template-columns: repeat(auto-fit, minmax(155px,1fr)); gap: 5px 10px; max-height: 150px; overflow: auto; padding: 8px; border: 1px solid var(--border); border-radius: var(--radius-sm); }
        .query-builder-check { display: flex; align-items: center; gap: 7px; min-width: 0; font-size: 12.5px; }
        .query-builder-section { margin-top: 12px; }
        .query-builder-preview { overflow: auto; max-height: 140px; margin: 10px 0 0; padding: 10px; border-radius: var(--radius-sm); background: var(--bg); color: var(--text); font: 12px/1.5 var(--font-mono, monospace); }
        .query-builder-note { margin: 6px 0; color: var(--muted); font-size: 12px; }
        .query-builder-actions { display: flex; justify-content: flex-end; margin-top: 9px; }
        @media(max-width:700px) { .query-builder-grid { grid-template-columns: 1fr; } .query-builder { margin: 8px; } }
      `}</style>
      <div className="query-builder-grid">
        <label className="query-builder-field"><span>{t("Tabla de origen")}</span>
          <select className="select" value={table} onChange={(event) => { setTable(event.target.value); setJoinTable(""); }}>
            {tables.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
        </label>
        <label className="query-builder-field"><span>{t("Unir con otra tabla (opcional)")}</span>
          <select className="select" value={joinTable} onChange={(event) => setJoinTable(event.target.value)}>
            <option value="">{t("No unir")}</option>
            {tables.filter((name) => name !== table).map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
        </label>
      </div>
      <div className="query-builder-section">
        <div className="query-builder-field"><span>{t("Campos de")} {table || "origen"}</span>
          <div className="query-builder-columns">
            {columns.map((column) => <label className="query-builder-check" key={column.name}><input type="checkbox" checked={selectedColumns.includes(column.name)} onChange={() => toggle(column.name, selectedColumns, setSelectedColumns)} />{column.name} <span className="muted">{column.type || "ANY"}</span></label>)}
          </div>
        </div>
      </div>
      {joinTable && <div className="query-builder-section">
        <div className="query-builder-field"><span>{t("Campos de")} {joinTable}</span>
          <div className="query-builder-columns">
            {joinColumns.map((column) => <label className="query-builder-check" key={column.name}><input type="checkbox" checked={selectedJoinColumns.includes(column.name)} onChange={() => toggle(column.name, selectedJoinColumns, setSelectedJoinColumns)} />{column.name} <span className="muted">{column.type || "ANY"}</span></label>)}
          </div>
        </div>
        <p className="query-builder-note">{relationNote}</p>
        <div className="query-builder-grid">
          <label className="query-builder-field"><span>{t("Columna de")} {table}</span><select className="select" value={baseJoinColumn} onChange={(event) => setBaseJoinColumn(event.target.value)}><option value="">{t("Elige columna")}</option>{columns.map((column) => <option key={column.name} value={column.name}>{column.name}</option>)}</select></label>
          <label className="query-builder-field"><span>{t("Columna de")} {joinTable}</span><select className="select" value={otherJoinColumn} onChange={(event) => setOtherJoinColumn(event.target.value)}><option value="">{t("Elige columna")}</option>{joinColumns.map((column) => <option key={column.name} value={column.name}>{column.name}</option>)}</select></label>
        </div>
      </div>}
      <div className="query-builder-section query-builder-grid">
        <label className="query-builder-field"><span>{t("Filtrar por campo (opcional)")}</span><select className="select" value={filterColumn} onChange={(event) => setFilterColumn(event.target.value)}><option value="">{t("Sin filtro")}</option>{columns.map((column) => <option key={column.name} value={column.name}>{column.name}</option>)}</select></label>
        <label className="query-builder-field"><span>{t("Operador")}</span><select className="select" value={operator} onChange={(event) => setOperator(event.target.value as Operator)}><option value="=">{t("igual a")}</option><option value="LIKE">{t("contiene")}</option><option value=">">{t("mayor que")}</option><option value="<">{t("menor que")}</option></select></label>
        <label className="query-builder-field"><span>{t("Valor")}</span><input className="input" value={filterValue} onChange={(event) => setFilterValue(event.target.value)} placeholder={t("valor del filtro")} /></label>
        <label className="query-builder-field"><span>{t("Ordenar por")}</span><select className="select" value={orderColumn} onChange={(event) => setOrderColumn(event.target.value)}><option value="">{t("Sin ordenación")}</option>{columns.map((column) => <option key={column.name} value={column.name}>{column.name}</option>)}</select></label>
        <label className="query-builder-field"><span>{t("Dirección")}</span><select className="select" value={orderDirection} onChange={(event) => setOrderDirection(event.target.value as "ASC" | "DESC")}><option value="ASC">{t("Ascendente")}</option><option value="DESC">{t("Descendente")}</option></select></label>
        <label className="query-builder-field"><span>{t("Límite de filas (1–5000)")}</span><input className="input" type="number" min={1} max={5000} value={limit} onChange={(event) => setLimit(event.target.value)} /></label>
      </div>
      <pre className="query-builder-preview">{sql || "Selecciona al menos un campo para generar SQL."}</pre>
      <div className="query-builder-actions"><button className="btn btn-primary btn-sm" disabled={!sql} onClick={() => onUseSql(sql)}>{t("Usar SQL en el editor")}</button></div>
    </section>
  );
}
