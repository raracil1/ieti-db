import { numberLocale, t } from "../i18n";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, errorText } from "../api";
import { notify } from "../toast";
import type { CellValue, ColumnInfo, DatabaseInfo, QueryResult } from "../types";
import { isBlob } from "../types";

const METADATA_KEY = "reports.v1";
const MAX_REPORT_ROWS = 5000;

type FilterOperator = "=" | "contains" | ">" | "<";
type AggregateOperation = "none" | "count" | "sum" | "avg" | "min" | "max";

interface ReportFilter {
  column: string;
  operator: FilterOperator;
  value: string;
}

interface ReportDesign {
  id: string;
  name: string;
  table: string;
  title: string;
  subtitle: string;
  columns: string[];
  labels: string[];
  filter: ReportFilter;
  groupColumn: string;
  aggregateFunction: AggregateOperation;
  aggregateColumn: string;
  sortColumn: string;
  sortDirection: "asc" | "desc";
  limit: number;
}

interface ReportsMetadata {
  version: 1;
  reports: ReportDesign[];
}

interface ReportsViewProps {
  db: DatabaseInfo;
}

const OPERATORS: { value: FilterOperator; label: string }[] = [
  { value: "=", label: "es igual a" },
  { value: "contains", label: "contiene" },
  { value: ">", label: "es mayor que" },
  { value: "<", label: "menor que" },
];

function makeId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

function emptyReport(table = ""): ReportDesign {
  return {
    id: makeId(),
    name: t("Nuevo informe"),
    table,
    title: t("Informe"),
    subtitle: "",
    columns: [],
    labels: [],
    filter: { column: "", operator: "=", value: "" },
    groupColumn: "",
    aggregateFunction: "none",
    aggregateColumn: "",
    sortColumn: "",
    sortDirection: "asc",
    limit: 100,
  };
}

function isReportDesign(value: unknown): value is ReportDesign {
  if (typeof value !== "object" || value === null) return false;
  const report = value as Partial<ReportDesign>;
  return (
    typeof report.id === "string" &&
    typeof report.name === "string" &&
    typeof report.table === "string" &&
    typeof report.title === "string" &&
    typeof report.subtitle === "string" &&
    Array.isArray(report.columns) && report.columns.every((column) => typeof column === "string") &&
    Array.isArray(report.labels) && report.labels.every((label) => typeof label === "string") &&
    typeof report.filter === "object" && report.filter !== null &&
    typeof report.filter.column === "string" &&
    (report.filter.operator === "=" || report.filter.operator === "contains" || report.filter.operator === ">" || report.filter.operator === "<") &&
    typeof report.filter.value === "string" &&
    (report.groupColumn === undefined || typeof report.groupColumn === "string") &&
    (report.aggregateColumn === undefined || typeof report.aggregateColumn === "string") &&
    (report.aggregateFunction === undefined || ["none", "count", "sum", "avg", "min", "max"].includes(report.aggregateFunction)) &&
    typeof report.sortColumn === "string" &&
    (report.sortDirection === "asc" || report.sortDirection === "desc") &&
    typeof report.limit === "number"
  );
}

function parseReportsMetadata(value: unknown): ReportDesign[] {
  const normalize = (reports: unknown[]): ReportDesign[] => reports.filter(isReportDesign).map((report) => ({
    ...report,
    groupColumn: report.groupColumn ?? "",
    aggregateFunction: report.aggregateFunction ?? "none",
    aggregateColumn: report.aggregateColumn ?? "",
  }));
  if (Array.isArray(value)) return normalize(value);
  if (typeof value !== "object" || value === null) return [];
  const reports = (value as Partial<ReportsMetadata>).reports;
  return Array.isArray(reports) ? normalize(reports) : [];
}

function quoteIdentifier(identifier: string): string {
  return `"${identifier.replace(/"/g, '""')}"`;
}

function quoteLiteral(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

function buildWhereClause(filter: ReportFilter): string | null {
  if (!filter.column || !filter.value.trim()) return null;
  const column = quoteIdentifier(filter.column);
  if (filter.operator === "contains") {
    const escaped = filter.value.replace(/[\\%_]/g, "\\$&");
    return `${column} LIKE ${quoteLiteral(`%${escaped}%`)} ESCAPE '\\'`;
  }
  return `${column} ${filter.operator} ${quoteLiteral(filter.value)}`;
}

function buildAggregateQuery(
  table: string,
  groupColumn: string,
  operation: AggregateOperation,
  aggregateColumn: string,
  filter: ReportFilter,
  direction: "asc" | "desc",
  limit: number,
): string | null {
  const actualOperation = operation === "none" && groupColumn ? "count" : operation;
  if (actualOperation === "none") return null;
  const expression = actualOperation === "count"
    ? "COUNT(*)"
    : `${actualOperation.toUpperCase()}(${quoteIdentifier(aggregateColumn)})`;
  const selectedGroup = groupColumn ? `${quoteIdentifier(groupColumn)} AS ${quoteIdentifier("Grupo")}, ` : "";
  const groupBy = groupColumn ? ` GROUP BY ${quoteIdentifier(groupColumn)}` : "";
  const where = buildWhereClause(filter);
  return `SELECT ${selectedGroup}${expression} AS ${quoteIdentifier("Resultado")} FROM ${quoteIdentifier(table)}${where ? ` WHERE ${where}` : ""}${groupBy} ORDER BY ${quoteIdentifier("Resultado")} ${direction.toUpperCase()} LIMIT ${limit + 1}`;
}

function cellText(value: CellValue): string {
  if (value === null) return "—";
  if (isBlob(value)) return t("BLOB · {bytes} bytes", { bytes: value.length.toLocaleString(numberLocale()) });
  if (typeof value === "boolean") return value ? t("Sí") : t("No");
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function reorder<T>(values: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= values.length || to >= values.length) return values;
  const next = values.slice();
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

export function ReportsView({ db }: ReportsViewProps) {
  const tables = useMemo(() => db.tables.map((table) => table.name), [db.tables]);
  const [reports, setReports] = useState<ReportDesign[]>([]);
  const [draft, setDraft] = useState<ReportDesign>(() => emptyReport(tables[0] ?? ""));
  const [columns, setColumns] = useState<ColumnInfo[]>([]);
  const [preview, setPreview] = useState<QueryResult | null>(null);
  const [previewIsSummary, setPreviewIsSummary] = useState(false);
  const [previewDate, setPreviewDate] = useState<Date | null>(null);
  const [loadingMetadata, setLoadingMetadata] = useState(true);
  const [loadingColumns, setLoadingColumns] = useState(false);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draggedColumn, setDraggedColumn] = useState<string | null>(null);
  const metadataRequest = useRef(0);
  const columnRequest = useRef(0);

  useEffect(() => {
    const requestId = ++metadataRequest.current;
    let cancelled = false;
    setLoadingMetadata(true);
    setReports([]);
    setDraft(emptyReport(tables[0] ?? ""));
    setPreview(null);
    setPreviewIsSummary(false);
    setPreviewDate(null);
    api.getMetadata(METADATA_KEY)
      .then((value: unknown) => {
        if (cancelled || requestId !== metadataRequest.current) return;
        const saved = parseReportsMetadata(value);
        setReports(saved);
        setDraft(saved[0] ?? emptyReport(tables[0] ?? ""));
      })
      .catch((error: unknown) => {
        if (!cancelled && requestId === metadataRequest.current) notify(errorText(error), "error");
      })
      .finally(() => {
        if (!cancelled && requestId === metadataRequest.current) setLoadingMetadata(false);
      });
    return () => {
      cancelled = true;
    };
  }, [db.path, tables]);

  useEffect(() => {
    const requestId = ++columnRequest.current;
    setColumns([]);
    setPreview(null);
    setPreviewIsSummary(false);
    setPreviewDate(null);
    if (!draft.table || !tables.includes(draft.table)) return;
    let cancelled = false;
    setLoadingColumns(true);
    api.listTableColumns(draft.table)
      .then((result) => {
        if (cancelled || requestId !== columnRequest.current) return;
        setColumns(result);
        setDraft((current) => {
          if (current.table !== draft.table) return current;
          const names = result.map((column) => column.name);
          const validSelected = current.columns.filter((name) => names.includes(name));
          return {
            ...current,
            columns: validSelected.length ? validSelected : names,
            filter: {
              ...current.filter,
              column: names.includes(current.filter.column) ? current.filter.column : "",
            },
            sortColumn: names.includes(current.sortColumn) ? current.sortColumn : "",
            groupColumn: current.groupColumn && names.includes(current.groupColumn) ? current.groupColumn : "",
            aggregateColumn: current.aggregateColumn && names.includes(current.aggregateColumn) ? current.aggregateColumn : "",
          };
        });
      })
      .catch((error: unknown) => {
        if (!cancelled && requestId === columnRequest.current) notify(errorText(error), "error");
      })
      .finally(() => {
        if (!cancelled && requestId === columnRequest.current) setLoadingColumns(false);
      });
    return () => {
      cancelled = true;
    };
  }, [draft.table, tables]);

  const updateDraft = useCallback((patch: Partial<ReportDesign>) => {
    setDraft((current) => ({ ...current, ...patch }));
  }, []);

  const toggleColumn = (name: string) => {
    setDraft((current) => {
      const selected = current.columns.includes(name);
      return {
        ...current,
        columns: selected ? current.columns.filter((column) => column !== name) : [...current.columns, name],
      };
    });
  };

  const saveReport = async () => {
    if (!draft.name.trim()) {
      notify(t("Escribe un nombre para el informe."), "error");
      return;
    }
    if (!draft.table || !tables.includes(draft.table)) {
      notify(t("Elige una tabla de origen válida."), "error");
      return;
    }
    if (draft.columns.length === 0 && !draft.groupColumn && draft.aggregateFunction === "none") {
      notify(t("Selecciona al menos una columna."), "error");
      return;
    }
    const next = reports.some((report) => report.id === draft.id)
      ? reports.map((report) => report.id === draft.id ? { ...draft, name: draft.name.trim() } : report)
      : [...reports, { ...draft, name: draft.name.trim() }];
    setSaving(true);
    try {
      await api.setMetadata(METADATA_KEY, { version: 1, reports: next } satisfies ReportsMetadata);
      setReports(next);
      setDraft({ ...draft, name: draft.name.trim() });
      notify(t("Diseño del informe guardado."), "success");
    } catch (error) {
      notify(errorText(error), "error");
    } finally {
      setSaving(false);
    }
  };

  const deleteReport = async () => {
    if (!reports.some((report) => report.id === draft.id)) return;
    const next = reports.filter((report) => report.id !== draft.id);
    setSaving(true);
    try {
      await api.setMetadata(METADATA_KEY, { version: 1, reports: next } satisfies ReportsMetadata);
      setReports(next);
      setDraft(next[0] ?? emptyReport(tables[0] ?? ""));
      setPreview(null);
      setPreviewIsSummary(false);
      setPreviewDate(null);
      notify(t("Informe eliminado."), "success");
    } catch (error) {
      notify(errorText(error), "error");
    } finally {
      setSaving(false);
    }
  };

  const runPreview = async () => {
    if (!draft.table || !tables.includes(draft.table)) {
      notify(t("Elige una tabla de origen válida."), "error");
      return;
    }
    const summaryMode = Boolean(draft.groupColumn || draft.aggregateFunction !== "none");
    const chosenColumns = draft.columns.filter((name) => columns.some((column) => column.name === name));
    if (!summaryMode && chosenColumns.length === 0) {
      notify(t("Selecciona al menos una columna para la vista previa."), "error");
      return;
    }
    if (draft.groupColumn && !columns.some((column) => column.name === draft.groupColumn)) {
      notify(t("Elige una columna válida para agrupar."), "error");
      return;
    }
    if (["sum", "avg", "min", "max"].includes(draft.aggregateFunction) && !columns.some((column) => column.name === draft.aggregateColumn)) {
      notify(t("Elige una columna válida para calcular el resumen."), "error");
      return;
    }
    if (["sum", "avg"].includes(draft.aggregateFunction)) {
      const metric = columns.find((column) => column.name === draft.aggregateColumn);
      if (!metric || !/(INT|REAL|NUM|DEC|FLOAT|DOUBLE)/.test(metric.type.toUpperCase())) {
        notify(t("Suma y media solo están disponibles para columnas de tipo numérico."), "error");
        return;
      }
    }
    const limit = Math.max(1, Math.min(MAX_REPORT_ROWS, Math.floor(Number(draft.limit) || 100)));
    setLoadingPreview(true);
    try {
      const aggregateQuery = buildAggregateQuery(
        draft.table,
        draft.groupColumn,
        draft.aggregateFunction,
        draft.aggregateColumn,
        draft.filter,
        draft.sortDirection,
        limit,
      );
      if (aggregateQuery) {
        const result = await api.runQuery(aggregateQuery);
        setPreview({
          ...result,
          rows: result.rows.slice(0, limit),
          truncated: result.truncated || result.rows.length > limit,
        });
        setPreviewIsSummary(true);
        setPreviewDate(new Date());
        return;
      }
      const result = await api.fetchRows(
        draft.table,
        limit,
        0,
        buildWhereClause(draft.filter),
        draft.sortColumn && chosenColumns.includes(draft.sortColumn) ? draft.sortColumn : null,
        draft.sortDirection,
      );
      setPreview({ ...result, columns: chosenColumns, rows: result.rows.map((row) => chosenColumns.map((name) => {
        const index = result.columns.indexOf(name);
        return index < 0 ? null : (row[index] ?? null);
      })) });
      setPreviewIsSummary(false);
      setPreviewDate(new Date());
    } catch (error) {
      setPreview(null);
      setPreviewIsSummary(false);
      setPreviewDate(null);
      notify(errorText(error), "error");
    } finally {
      setLoadingPreview(false);
    }
  };

  const changeSource = (table: string) => {
    const tableColumns = table === draft.table ? columns.map((column) => column.name) : [];
    setPreview(null);
    setPreviewIsSummary(false);
    setPreviewDate(null);
    setDraft((current) => ({
      ...current,
      table,
      columns: tableColumns,
      filter: { ...current.filter, column: "" },
      groupColumn: "",
      aggregateColumn: "",
      sortColumn: "",
    }));
  };

  const changeLabels = (value: string) => updateDraft({ labels: value.split(",").map((label) => label.trim()).filter(Boolean) });

  return (
    <div className="reports-view" style={{ display: "flex", flexDirection: "column", minHeight: 0, flex: 1, overflowY: "auto", padding: 20, gap: 16 }}>
      <style>{`
        .reports-view { --report-line: var(--border); }
        .reports-view button, .reports-view input, .reports-view select { font: inherit; }
        .report-layout { display: grid; grid-template-columns: minmax(270px, 0.78fr) minmax(420px, 1.4fr); gap: 16px; align-items: start; }
        .report-panel { min-width: 0; padding: 16px; border: 1px solid var(--border); border-radius: var(--radius); background: var(--bg-panel); }
        .report-panel h2, .report-panel h3 { margin: 0; }
        .report-field { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
        .report-field label, .report-label { color: var(--muted); font-size: 12px; font-weight: 600; }
        .report-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
        .report-wide { grid-column: 1 / -1; }
        .report-input { width: 100%; min-width: 0; }
        .report-list { display: flex; flex-direction: column; gap: 6px; margin-top: 12px; max-height: 210px; overflow: auto; }
        .report-list-item { display: flex; width: 100%; align-items: center; gap: 8px; border: 1px solid transparent; border-radius: var(--radius-sm); background: transparent; text-align: left; padding: 8px 10px; cursor: pointer; color: var(--text); }
        .report-list-item:hover { background: var(--bg-hover); }
        .report-list-item.active { background: var(--accent-soft); border-color: var(--accent); }
        .report-column-list { display: flex; flex-direction: column; gap: 6px; max-height: 220px; overflow: auto; padding: 2px; }
        .report-column-option { display: flex; align-items: center; gap: 8px; min-height: 30px; }
        .report-order-card { display: flex; align-items: center; gap: 9px; padding: 8px 10px; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--bg-elev); cursor: grab; }
        .report-order-card:active { cursor: grabbing; }
        .report-drag-handle { color: var(--faint); font-size: 16px; }
        .report-chip { display: inline-flex; padding: 3px 8px; border-radius: 999px; background: var(--accent-soft); color: var(--accent); font-size: 11px; font-weight: 600; }
        .report-preview-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; margin-bottom: 16px; }
        .report-preview-title { margin: 0; font-size: 22px; line-height: 1.25; }
        .report-preview-subtitle { margin: 5px 0 0; color: var(--muted); }
        .report-meta-line { color: var(--muted); font-size: 12px; margin-top: 10px; }
        .report-table-wrap { overflow: auto; border: 1px solid var(--border); border-radius: var(--radius-sm); }
        .report-table { width: 100%; border-collapse: collapse; text-align: left; font-size: 12px; }
        .report-table th { padding: 9px 11px; background: var(--bg-elev); color: var(--muted); border-bottom: 1px solid var(--border); font-weight: 650; }
        .report-table td { padding: 8px 11px; border-bottom: 1px solid var(--border); overflow-wrap: anywhere; }
        .report-table tbody tr:nth-child(even) { background: var(--row-alt); }
        .report-table tbody tr:last-child td { border-bottom: 0; }
        .report-empty { padding: 24px; color: var(--muted); text-align: center; }
        .report-toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
        .report-hint { color: var(--muted); font-size: 12px; line-height: 1.5; }
        @media (max-width: 960px) { .report-layout { grid-template-columns: minmax(0, 1fr); } }
        @media print {
          @page { size: auto; margin: 14mm; }
          html, body, #root { height: auto !important; overflow: visible !important; background: #fff !important; color: #111 !important; }
          body * { visibility: hidden !important; }
          .ieti-reports-print, .ieti-reports-print * { visibility: visible !important; }
          .ieti-reports-print { position: absolute !important; inset: 0 auto auto 0 !important; width: 100% !important; padding: 0 !important; margin: 0 !important; color: #111 !important; background: #fff !important; border: 0 !important; box-shadow: none !important; }
          .ieti-reports-print .report-chip { color: #333 !important; background: #eee !important; }
          .ieti-reports-print .report-meta-line, .ieti-reports-print .report-preview-subtitle { color: #555 !important; }
          .ieti-reports-print .report-table-wrap { overflow: visible !important; border-color: #bbb !important; }
          .ieti-reports-print .report-table { font-size: 9pt !important; }
          .ieti-reports-print .report-table th { background: #eee !important; color: #111 !important; }
          .ieti-reports-print .report-table th, .ieti-reports-print .report-table td { border-color: #bbb !important; }
          .ieti-reports-print thead { display: table-header-group !important; }
          .ieti-reports-print tfoot { display: table-footer-group !important; }
          .ieti-reports-print tr { break-inside: avoid; page-break-inside: avoid; }
        }
      `}</style>

      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 20 }}>{t("Informes")}</h1>
          <div className="report-hint">{t("Diseña un resumen imprimible a partir de una tabla de esta base de datos.")}</div>
        </div>
        <div className="report-toolbar">
          <button className="btn" onClick={() => { setDraft(emptyReport(tables[0] ?? "")); setPreview(null); setPreviewIsSummary(false); setPreviewDate(null); }}>
            {t("+ Nuevo informe")}
          </button>
          <button className="btn btn-primary" disabled={saving || loadingMetadata} onClick={saveReport}>
            {saving ? t("Guardando…") : t("Guardar diseño")}
          </button>
          {reports.some((report) => report.id === draft.id) && (
            <button className="btn btn-danger-ghost" disabled={saving} onClick={deleteReport}>{t("Eliminar")}</button>
          )}
        </div>
      </header>

      <div className="report-layout">
        <aside className="report-panel">
          <h2 style={{ fontSize: 15 }}>{t("Mis informes")}</h2>
          {loadingMetadata ? <p className="report-hint">{t("Cargando diseños guardados…")}</p> : reports.length === 0 ? (
            <p className="report-hint">{t("Todavía no hay informes guardados. Configura uno y pulsa «Guardar diseño» para conservarlo en esta base de datos.")}</p>
          ) : (
            <div className="report-list">
              {reports.map((report) => (
                <button key={report.id} className={`report-list-item ${report.id === draft.id ? "active" : ""}`} onClick={() => { setDraft(report); setPreview(null); setPreviewIsSummary(false); setPreviewDate(null); }}>
                  <span aria-hidden="true">▤</span><span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{report.name}</span>
                </button>
              ))}
            </div>
          )}
          <hr style={{ border: 0, borderTop: "1px solid var(--border)", margin: "16px 0" }} />
          <div className="report-fields">
            <div className="report-field report-wide">
              <label htmlFor="report-name">{t("Nombre del diseño")}</label>
              <input id="report-name" className="input report-input" value={draft.name} maxLength={100} onChange={(event) => updateDraft({ name: event.target.value })} placeholder={t("p. ej. Inventario por almacén")} />
            </div>
            <div className="report-field report-wide">
              <label htmlFor="report-table">{t("Tabla de origen")}</label>
              <select id="report-table" className="select report-input" value={draft.table} onChange={(event) => changeSource(event.target.value)} disabled={tables.length === 0}>
                {tables.length === 0 ? <option value="">{t("No hay tablas disponibles")}</option> : tables.map((table) => <option key={table} value={table}>{table}</option>)}
              </select>
            </div>
            <div className="report-field report-wide">
              <label htmlFor="report-title">{t("Título del informe")}</label>
              <input id="report-title" className="input report-input" value={draft.title} maxLength={160} onChange={(event) => updateDraft({ title: event.target.value })} />
            </div>
            <div className="report-field report-wide">
              <label htmlFor="report-subtitle">{t("Subtítulo (opcional)")}</label>
              <input id="report-subtitle" className="input report-input" value={draft.subtitle} maxLength={240} onChange={(event) => updateDraft({ subtitle: event.target.value })} placeholder={t("Contexto, periodo o notas")} />
            </div>
            <div className="report-field report-wide">
              <label htmlFor="report-labels">{t("Etiquetas (separadas por comas)")}</label>
              <input id="report-labels" className="input report-input" value={draft.labels.join(", ")} onChange={(event) => changeLabels(event.target.value)} placeholder={t("p. ej. Ventas, Trimestre 2")} />
            </div>
          </div>
        </aside>

        <section style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
          <div className="report-panel">
            <h2 style={{ fontSize: 15, marginBottom: 12 }}>{t("Preparar los datos")}</h2>
            <div className="report-fields">
              <div className="report-field report-wide">
                <span className="report-label">{t("Columnas del informe")}</span>
                {loadingColumns ? <p className="report-hint">{t("Leyendo columnas…")}</p> : columns.length === 0 ? <p className="report-hint">{t("Selecciona una tabla con columnas.")}</p> : (
                  <div className="report-column-list">
                    {columns.map((column) => (
                      <label className="report-column-option" key={column.name}>
                        <input type="checkbox" checked={draft.columns.includes(column.name)} onChange={() => toggleColumn(column.name)} />
                        <span>{column.name}</span><span className="report-hint">{column.type || "ANY"}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
              <div className="report-field report-wide">
                <span className="report-label">{t("Orden de las columnas")} <span style={{ fontWeight: 400 }}>{t("(arrastra las tarjetas para reorganizar)")}</span></span>
                <div className="report-column-list" onDragOver={(event) => event.preventDefault()}>
                  {draft.columns.map((name, index) => (
                    <div key={name} className="report-order-card" draggable onDragStart={() => setDraggedColumn(name)} onDragEnd={() => setDraggedColumn(null)} onDrop={(event) => {
                      event.preventDefault();
                      const from = draft.columns.indexOf(draggedColumn ?? "");
                      if (from >= 0) updateDraft({ columns: reorder(draft.columns, from, index) });
                      setDraggedColumn(null);
                    }} style={{ opacity: draggedColumn === name ? 0.45 : 1 }}>
                      <span className="report-drag-handle" aria-hidden="true">⠿</span><span>{index + 1}.</span><strong style={{ fontWeight: 550 }}>{name}</strong>
                    </div>
                  ))}
                  {draft.columns.length === 0 && <span className="report-hint">{t("Marca una o más columnas; aquí podrás cambiar su orden.")}</span>}
                </div>
              </div>
              <div className="report-field">
                <label htmlFor="report-filter-column">{t("Filtrar registros")}</label>
                <select id="report-filter-column" className="select report-input" value={draft.filter.column} onChange={(event) => updateDraft({ filter: { ...draft.filter, column: event.target.value } })}>
                  <option value="">{t("Sin filtro")}</option>{columns.map((column) => <option key={column.name} value={column.name}>{column.name}</option>)}
                </select>
              </div>
              <div className="report-field">
                <label htmlFor="report-filter-operator">{t("Condición")}</label>
                <select id="report-filter-operator" className="select report-input" value={draft.filter.operator} onChange={(event) => updateDraft({ filter: { ...draft.filter, operator: event.target.value as FilterOperator } })}>
                  {OPERATORS.map((operator) => <option key={operator.value} value={operator.value}>{t(operator.label)}</option>)}
                </select>
              </div>
              <div className="report-field report-wide">
                <label htmlFor="report-filter-value">{t("Valor a buscar")}</label>
                <input id="report-filter-value" className="input report-input" value={draft.filter.value} disabled={!draft.filter.column} onChange={(event) => updateDraft({ filter: { ...draft.filter, value: event.target.value } })} placeholder={t("Escribe el valor; no hace falta conocer SQL")} />
              </div>
              <div className="report-field">
                <label htmlFor="report-group-column">{t("Agrupar por")}</label>
                <select id="report-group-column" className="select report-input" value={draft.groupColumn} onChange={(event) => updateDraft({ groupColumn: event.target.value })}>
                  <option value="">{t("Sin agrupación")}</option>{columns.map((column) => <option key={column.name} value={column.name}>{column.name}</option>)}
                </select>
              </div>
              <div className="report-field">
                <label htmlFor="report-aggregate-function">{t("Cálculo")}</label>
                <select id="report-aggregate-function" className="select report-input" value={draft.aggregateFunction} onChange={(event) => updateDraft({ aggregateFunction: event.target.value as AggregateOperation })}>
                  <option value="none">{t("Ninguno (detalle)")}</option><option value="count">{t("Recuento de filas")}</option><option value="sum">{t("Suma")}</option><option value="avg">{t("Media")}</option><option value="min">{t("Mínimo")}</option><option value="max">{t("Máximo")}</option>
                </select>
              </div>
              <div className="report-field report-wide">
                <label htmlFor="report-aggregate-column">{t("Campo para el cálculo")}</label>
                <select id="report-aggregate-column" className="select report-input" value={draft.aggregateColumn} disabled={["none", "count"].includes(draft.aggregateFunction)} onChange={(event) => updateDraft({ aggregateColumn: event.target.value })}>
                  <option value="">{t("Elige un campo")}</option>{columns.map((column) => <option key={column.name} value={column.name}>{column.name} · {column.type || "ANY"}</option>)}
                </select>
              </div>
              <div className="report-field">
                <label htmlFor="report-sort-column">{draft.groupColumn || draft.aggregateFunction !== "none" ? t("Ordenar detalle por (solo informes sin cálculo)") : t("Ordenar filas por")}</label>
                <select id="report-sort-column" className="select report-input" disabled={Boolean(draft.groupColumn || draft.aggregateFunction !== "none")} value={draft.sortColumn} onChange={(event) => updateDraft({ sortColumn: event.target.value })}>
                  <option value="">{t("Orden original")}</option>{columns.map((column) => <option key={column.name} value={column.name}>{column.name}</option>)}
                </select>
              </div>
              <div className="report-field">
                <label htmlFor="report-sort-direction">{draft.groupColumn || draft.aggregateFunction !== "none" ? t("Orden del resultado") : t("Dirección")}</label>
                <select id="report-sort-direction" className="select report-input" value={draft.sortDirection} onChange={(event) => updateDraft({ sortDirection: event.target.value as "asc" | "desc" })}>
                  <option value="asc">{draft.groupColumn || draft.aggregateFunction !== "none" ? t("Menor a mayor") : t("Ascendente (A → Z)")}</option><option value="desc">{draft.groupColumn || draft.aggregateFunction !== "none" ? t("Mayor a menor") : t("Descendente (Z → A)")}</option>
                </select>
              </div>
              <div className="report-field">
                <label htmlFor="report-limit">{t("Máximo de registros")}</label>
                <input id="report-limit" className="input report-input" type="number" min={1} max={MAX_REPORT_ROWS} value={draft.limit} onChange={(event) => updateDraft({ limit: Math.max(1, Math.min(MAX_REPORT_ROWS, Number(event.target.value) || 1)) })} />
              </div>
              <div className="report-field" style={{ justifyContent: "end" }}>
                <button className="btn btn-primary" disabled={loadingPreview || loadingColumns || (!draft.columns.length && !draft.groupColumn && draft.aggregateFunction === "none")} onClick={runPreview}>
                  {loadingPreview ? t("Preparando…") : t("Actualizar vista previa")}
                </button>
              </div>
            </div>
            <p className="report-hint" style={{ margin: "12px 0 0" }}>{t("El filtro trata el valor como texto literal; no se ejecuta SQL escrito por el usuario. Puedes agrupar por un campo y contar filas o calcular suma, media, mínimo y máximo sobre otro. Suma y media requieren valores numéricos. El límite es")} {MAX_REPORT_ROWS.toLocaleString(numberLocale())} {t("filas o grupos.")}</p>
          </div>

          <section className={`report-panel ${preview ? "ieti-reports-print" : ""}`} aria-label={t("Vista previa del informe")}>
            <div className="report-preview-head">
              <div>
                <h2 className="report-preview-title">{draft.title.trim() || t("Informe")}</h2>
                {draft.subtitle.trim() && <p className="report-preview-subtitle">{draft.subtitle}</p>}
                <div className="report-meta-line">{draft.table || t("Sin tabla")}{previewDate ? ` · ${previewDate.toLocaleString(numberLocale())}` : ` · ${t("La vista previa aún no se ha generado")}`}{preview ? ` · ${preview.rows.length.toLocaleString(numberLocale())} ${previewIsSummary ? draft.groupColumn ? t("grupos") : t("resumen") : t("registros")}` : ""}</div>
                {draft.labels.length > 0 && <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 10 }}>{draft.labels.map((label, index) => <span className="report-chip" key={`${label}-${index}`}>{label}</span>)}</div>}
              </div>
              <button className="btn" disabled={!preview || loadingPreview} onClick={() => window.print()}>{t("Imprimir / Guardar PDF")}</button>
            </div>
            {!preview ? (
              <div className="report-empty">{t("Ajusta las opciones y pulsa «Actualizar vista previa» para revisar el informe antes de imprimirlo.")}</div>
            ) : (
              <div className="report-table-wrap">
                <table className="report-table">
                  <thead><tr>{preview.columns.map((name) => <th key={name}>{name}</th>)}</tr></thead>
                  <tbody>
                    {preview.rows.map((row, rowIndex) => <tr key={rowIndex}>{preview.columns.map((name, columnIndex) => <td key={`${name}-${columnIndex}`}>{cellText(row[columnIndex] ?? null)}</td>)}</tr>)}
                    {preview.rows.length === 0 && <tr><td className="report-empty" colSpan={Math.max(1, preview.columns.length)}>{t("No hay registros que coincidan con este criterio.")}</td></tr>}
                  </tbody>
                </table>
              </div>
            )}
            {preview?.truncated && <p className="report-hint" style={{ marginBottom: 0 }}>{t("Se alcanzó el límite configurado; puede haber más registros.")}</p>}
          </section>
        </section>
      </div>
    </div>
  );
}
