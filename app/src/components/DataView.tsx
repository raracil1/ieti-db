import { useCallback, useEffect, useRef, useState } from "react";
import { open, save } from "@tauri-apps/plugin-dialog";
import { api, errorText } from "../api";
import { formatNumber, nowStamp, parseCellInput, valueToInput } from "../format";
import { notify } from "../toast";
import type { CellValue, QueryResult, TableInfo } from "../types";
import { isBlob } from "../types";
import { AttachmentDialog, type AttachmentColumn } from "./AttachmentDialog";
import {
  IconChevronLeft,
  IconChevronRight,
  IconEdit,
  IconExport,
  IconPlus,
  IconRefresh,
  IconSpinner,
  IconTrash,
} from "../icons";
import { ConfirmDialog } from "./Modal";

interface DataViewProps {
  table: TableInfo;
  onChanged: () => Promise<void>;
  onStructure: () => void;
}

const PAGE_SIZES = [50, 100, 250, 500];

interface CellUndo {
  table: string;
  rowid: CellValue;
  column: string;
  previous: CellValue;
  current: CellValue;
}

export function ValueCell({ value }: { value: CellValue }) {
  if (value === null) return <span className="cell-null">NULL</span>;
  if (isBlob(value))
    return (
      <span className="cell-blob" title={value.preview}>
        BLOB · {formatBytesShort(value.length)}
      </span>
    );
  if (typeof value === "number") return <span className="cell-num">{formatNumber(value)}</span>;
  if (typeof value === "boolean")
    return <span className="cell-num">{value ? "true" : "false"}</span>;
  if (typeof value === "object")
    return <span className="cell-json">{JSON.stringify(value)}</span>;
  return <span className="cell-text">{value === "" ? <em className="cell-empty">vacío</em> : value}</span>;
}

function formatBytesShort(n: number) {
  if (n < 1024) return `${n} B`;
  return `${(n / 1024).toFixed(1)} KB`;
}

export function DataView({ table, onChanged, onStructure }: DataViewProps) {
  const [result, setResult] = useState<QueryResult | null>(null);
  const [total, setTotal] = useState(-1);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(100);
  const [where, setWhere] = useState("");
  const [appliedWhere, setAppliedWhere] = useState("");
  const [sort, setSort] = useState<{ col: string; dir: "asc" | "desc" } | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [editing, setEditing] = useState<{ r: number; c: number } | null>(null);
  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [attachmentIndex, setAttachmentIndex] = useState<number | null>(null);
  const [undoEdit, setUndoEdit] = useState<CellUndo | null>(null);
  const [undoing, setUndoing] = useState(false);
  const reqId = useRef(0);

  const isView = table.kind === "view";

  useEffect(() => {
    const t = window.setTimeout(() => setAppliedWhere(where), 350);
    return () => window.clearTimeout(t);
  }, [where]);

  useEffect(() => {
    setPage(0);
    setSort(null);
    setWhere("");
    setAppliedWhere("");
    setAttachmentIndex(null);
    setUndoEdit(null);
  }, [table.name]);

  const load = useCallback(async () => {
    const id = ++reqId.current;
    setLoading(true);
    try {
      const whereClause = appliedWhere.trim() ? appliedWhere.trim() : null;
      const [res, count] = await Promise.all([
        api.fetchRows(
          table.name,
          pageSize,
          page * pageSize,
          whereClause,
          sort?.col ?? null,
          sort?.dir ?? "asc",
        ),
        api.countRows(table.name, whereClause),
      ]);
      if (id !== reqId.current) return;
      setResult(res);
      setTotal(count);
      if (count >= 0 && page * pageSize >= count && page > 0) setPage(0);
    } catch (e) {
      if (id === reqId.current) notify(errorText(e), "error");
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, [table.name, page, pageSize, appliedWhere, sort]);

  useEffect(() => {
    load();
    setSelected(new Set());
    setEditing(null);
    setAttachmentIndex(null);
  }, [load]);

  const canEdit = !isView && !!result?.rowIds;
  const attachmentColumns: AttachmentColumn[] = result
    ? result.columns.flatMap((name, index) => {
        const type = result.columnTypes[index] ?? "";
        const normalized = type.toUpperCase();
        return normalized.includes("BLOB") || normalized.includes("TEXT") || normalized.includes("CHAR") || normalized.includes("CLOB")
          ? [{ name, type, value: result.rows[attachmentIndex ?? -1]?.[index] ?? null }]
          : [];
      })
    : [];
  const selectedRowIndex = selected.size === 1 ? [...selected][0] : null;
  const selectedRowId = selectedRowIndex === null ? null : (result?.rowIds?.[selectedRowIndex] ?? null);
  const attachmentRowId = attachmentIndex === null ? null : (result?.rowIds?.[attachmentIndex] ?? null);
  const attachmentRowColumns = attachmentIndex === null ? [] : attachmentColumns;

  const commitCell = async (r: number, c: number, raw: string | null) => {
    setEditing(null);
    if (!result || !result.rowIds) return;
    const old = result.rows[r][c];
    const value =
      raw === null ? null : (parseCellInput(raw, result.columnTypes[c] ?? "") as CellValue);
    if (raw !== null && value === old) return;
    if (raw === null && old === null) return;
    try {
      await api.updateCell(table.name, result.rowIds[r], result.columns[c], value);
      setUndoEdit({ table: table.name, rowid: result.rowIds[r], column: result.columns[c], previous: old, current: value });
      setResult((prev) => {
        if (!prev) return prev;
        const rows = prev.rows.map((row) => row.slice());
        rows[r][c] = value as CellValue;
        return { ...prev, rows };
      });
    } catch (e) {
      notify(errorText(e), "error");
    }
  };

  const undoLastCellEdit = async () => {
    if (!undoEdit || undoing || undoEdit.table !== table.name) return;
    setUndoing(true);
    try {
      await api.undoCellEdit(undoEdit.table, undoEdit.rowid, undoEdit.column, undoEdit.current, undoEdit.previous);
      setUndoEdit(null);
      notify("Última edición de celda deshecha.", "success");
      await load();
      await onChanged();
    } catch (error) {
      notify(errorText(error), "error");
    } finally {
      setUndoing(false);
    }
  };

  const addRow = async () => {
    try {
      await api.insertRow(table.name, {});
      setUndoEdit(null);
      notify("Fila añadida", "success");
      await load();
      await onChanged();
      setPage(0);
    } catch (e) {
      notify(errorText(e), "error");
    }
  };

  const deleteSelected = async () => {
    if (!result?.rowIds) return;
    try {
      const ids = [...selected].map((i) => result.rowIds![i]);
      const n = await api.deleteRows(table.name, ids);
      setUndoEdit(null);
      notify(`${n} fila(s) eliminada(s)`, "success");
      setSelected(new Set());
      await load();
      await onChanged();
    } catch (e) {
      notify(errorText(e), "error");
    }
  };

  const exportCsv = async () => {
    try {
      const path = await save({
        title: "Exportar a CSV",
        defaultPath: `${table.name}-${nowStamp()}.csv`,
        filters: [{ name: "CSV", extensions: ["csv"] }],
      });
      if (!path) return;
      const whereClause = appliedWhere.trim() ? appliedWhere.trim() : null;
      const n = await api.exportTableCsv(table.name, path, whereClause);
      notify(`${n} fila(s) exportadas a CSV`, "success");
    } catch (e) {
      notify(errorText(e), "error");
    }
  };

  const importCsv = async () => {
    try {
      const path = await open({
        title: `Importar CSV en «${table.name}»`,
        multiple: false,
        directory: false,
        filters: [{ name: "Archivos CSV", extensions: ["csv", "tsv", "txt"] }],
      });
      if (typeof path !== "string") return;
      setImporting(true);
      const count = await api.importCsv(table.name, path);
      setUndoEdit(null);
      notify(`${count} registro(s) importados correctamente`, "success");
      await load();
      await onChanged();
    } catch (e) {
      notify(errorText(e), "error");
    } finally {
      setImporting(false);
    }
  };

  const toggleSort = (col: string) => {
    setSort((s) => {
      if (!s || s.col !== col) return { col, dir: "asc" };
      if (s.dir === "asc") return { col, dir: "desc" };
      return null;
    });
  };

  const toggleSelectAll = () => {
    if (!result) return;
    if (selected.size === result.rows.length) setSelected(new Set());
    else setSelected(new Set(result.rows.map((_, i) => i)));
  };

  const pageCount = total >= 0 ? Math.max(1, Math.ceil(total / pageSize)) : 1;
  const start = total === 0 ? 0 : page * pageSize + 1;
  const end = result ? page * pageSize + result.rows.length : 0;

  return (
    <div className="data-view">
      <div className="toolbar">
        {!isView && (
          <>
            <button className="btn btn-sm" onClick={addRow} title="Insertar una fila vacía">
              <IconPlus />
              Fila
            </button>
            {undoEdit?.table === table.name && (
              <button className="btn btn-sm" onClick={() => void undoLastCellEdit()} disabled={undoing} title="Deshace solo la última edición de una celda; no revierte SQL, altas ni borrados">
                {undoing ? "Deshaciendo…" : "Deshacer celda"}
              </button>
            )}
            <button
              className="btn btn-sm btn-danger-ghost"
              disabled={selected.size === 0}
              onClick={() => setConfirmDelete(true)}
            >
              <IconTrash />
              Eliminar{selected.size ? ` (${selected.size})` : ""}
            </button>
            <div className="toolbar-sep" />
          </>
        )}
        <div className="where-box" title="Cláusula WHERE opcional, p. ej. nombre LIKE 'A%'">
          <span className="where-label">WHERE</span>
          <input
            className="input where-input"
            placeholder="filtro SQL, p. ej. nota &gt;= 5"
            value={where}
            onChange={(e) => setWhere(e.target.value)}
          />
        </div>
        <div className="toolbar-right">
          {canEdit && attachmentColumns.length > 0 && (
            <button
              className="btn btn-sm"
              onClick={() => selectedRowIndex !== null && setAttachmentIndex(selectedRowIndex)}
              disabled={selectedRowIndex === null || typeof selectedRowId !== "number"}
              title="Selecciona una sola fila para gestionar adjuntos BLOB y rutas a ficheros"
            >
              Adjuntos
            </button>
          )}
          {!isView && (
            <button className="btn btn-sm" onClick={importCsv} disabled={importing} title="Importar un CSV con encabezados de columna">
              {importing ? <IconSpinner /> : <IconPlus />}
              {importing ? "Importando…" : "Importar CSV"}
            </button>
          )}
          <button className="btn btn-sm" onClick={exportCsv} title="Exportar filas a CSV">
            <IconExport />
            CSV
          </button>
          {!isView && (
            <button className="btn btn-sm" onClick={onStructure} title="Ver y modificar la estructura">
              <IconEdit />
              Estructura
            </button>
          )}
          <button className="icon-btn" onClick={load} title="Recargar">
            {loading ? <IconSpinner /> : <IconRefresh />}
          </button>
        </div>
      </div>

      <div className="grid-wrap">
        <table className="grid">
          <thead>
            <tr>
              {canEdit && (
                <th className="grid-gutter">
                  <input
                    type="checkbox"
                    checked={!!result && result.rows.length > 0 && selected.size === result.rows.length}
                    onChange={toggleSelectAll}
                  />
                </th>
              )}
              {result?.columns.map((col, ci) => (
                <th
                  key={col}
                  onClick={() => toggleSort(col)}
                  className={sort?.col === col ? "sorted" : ""}
                >
                  <div className="th-inner">
                    <span className="th-name">
                      {col}
                      {sort?.col === col && (
                        <span className="sort-ind">{sort.dir === "asc" ? "▲" : "▼"}</span>
                      )}
                    </span>
                    <span className="th-type">{result.columnTypes[ci] || "ANY"}</span>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {result?.rows.map((row, ri) => (
              <tr key={ri} className={selected.has(ri) ? "selected" : ""}>
                {canEdit && (
                  <td className="grid-gutter">
                    <input
                      type="checkbox"
                      checked={selected.has(ri)}
                      onChange={() =>
                        setSelected((s) => {
                          const n = new Set(s);
                          if (n.has(ri)) n.delete(ri);
                          else n.add(ri);
                          return n;
                        })
                      }
                    />
                  </td>
                )}
                {row.map((val, ci) =>
                  editing && editing.r === ri && editing.c === ci ? (
                    <CellEditor
                      key={ci}
                      initial={valueToInput(val)}
                      wasNull={val === null}
                      onCommit={(raw) => commitCell(ri, ci, raw)}
                      onCancel={() => setEditing(null)}
                    />
                  ) : (
                    <td
                      key={ci}
                      className={canEdit && !isBlob(val) ? "editable" : ""}
                      onDoubleClick={() => canEdit && !isBlob(val) && setEditing({ r: ri, c: ci })}
                    >
                      <ValueCell value={val} />
                    </td>
                  ),
                )}
              </tr>
            ))}
            {result && result.rows.length === 0 && (
              <tr>
                <td
                  colSpan={Math.max(1, result.columns.length + (canEdit ? 1 : 0))}
                  className="grid-empty"
                >
                  {appliedWhere ? "Ningún registro coincide con el filtro." : "Tabla sin registros."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="pager">
        <span className="pager-info">
          {result ? (
            <>
              {start.toLocaleString("es-ES")}–{end.toLocaleString("es-ES")} de{" "}
              {total >= 0 ? total.toLocaleString("es-ES") : "?"}
              {result.truncated && " (límite de filas alcanzado)"}
            </>
          ) : (
            "Cargando…"
          )}
        </span>
        <div className="pager-controls">
          <select
            className="select select-sm"
            value={pageSize}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setPage(0);
            }}
          >
            {PAGE_SIZES.map((s) => (
              <option key={s} value={s}>
                {s} / página
              </option>
            ))}
          </select>
          <button className="icon-btn" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
            <IconChevronLeft />
          </button>
          <span className="pager-page">
            {page + 1} / {pageCount}
          </span>
          <button
            className="icon-btn"
            disabled={page + 1 >= pageCount}
            onClick={() => setPage((p) => p + 1)}
          >
            <IconChevronRight />
          </button>
        </div>
      </div>

      {confirmDelete && (
        <ConfirmDialog
          title="Eliminar registros"
          message={`¿Eliminar ${selected.size} fila(s) de «${table.name}»? Esta acción no se puede deshacer.`}
          confirmLabel="Eliminar"
          danger
          onCancel={() => setConfirmDelete(false)}
          onConfirm={() => {
            setConfirmDelete(false);
            deleteSelected();
          }}
        />
      )}
      {attachmentIndex !== null && attachmentRowId !== null && attachmentRowColumns.length > 0 && (
        <AttachmentDialog
          key={`${table.name}-${String(attachmentRowId)}`}
          table={table.name}
          rowId={attachmentRowId}
          columns={attachmentRowColumns}
          onClose={() => setAttachmentIndex(null)}
          onChanged={async () => {
            setUndoEdit(null);
            await load();
            await onChanged();
          }}
        />
      )}
    </div>
  );
}

interface CellEditorProps {
  initial: string;
  wasNull: boolean;
  onCommit: (raw: string | null) => void;
  onCancel: () => void;
}

function CellEditor({ initial, wasNull, onCommit, onCancel }: CellEditorProps) {
  const [value, setValue] = useState(wasNull ? "" : initial);
  const done = useRef(false);
  return (
    <td className="cell-editing">
      <div className="cell-editor">
        <input
          className="cell-input"
          autoFocus
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onFocus={(e) => e.target.select()}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              done.current = true;
              onCommit(value);
            } else if (e.key === "Escape") {
              done.current = true;
              onCancel();
            }
          }}
          onBlur={() => {
            if (!done.current) onCommit(value);
          }}
        />
        <button
          className="cell-null-btn"
          title="Asignar NULL"
          onMouseDown={(e) => {
            e.preventDefault();
            done.current = true;
            onCommit(null);
          }}
        >
          NULL
        </button>
      </div>
    </td>
  );
}
