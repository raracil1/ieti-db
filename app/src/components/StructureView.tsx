import { t } from "../i18n";
import { useCallback, useEffect, useState } from "react";
import { api, errorText } from "../api";
import { notify } from "../toast";
import type { ColumnInfo, ForeignKeyInfo, IndexInfo, TableInfo } from "../types";
import { IconCopy, IconKey, IconPlus, IconSpinner, IconTrash } from "../icons";
import { ConfirmDialog, PromptDialog } from "./Modal";
import { AddColumnDialog, CreateIndexDialog } from "./Dialogs";

interface StructureViewProps {
  table: TableInfo;
  onChanged: () => Promise<void>;
  onRenamed: (newName: string) => void;
  onDropped: () => void;
}

type Pending =
  | { kind: "rename-table" }
  | { kind: "drop-table" }
  | { kind: "rename-col"; col: string }
  | { kind: "drop-col"; col: string }
  | { kind: "drop-index"; name: string }
  | null;

export function StructureView({ table, onChanged, onRenamed, onDropped }: StructureViewProps) {
  const [cols, setCols] = useState<ColumnInfo[]>([]);
  const [indexes, setIndexes] = useState<IndexInfo[]>([]);
  const [fks, setFks] = useState<ForeignKeyInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [pending, setPending] = useState<Pending>(null);
  const [showAddCol, setShowAddCol] = useState(false);
  const [showIndex, setShowIndex] = useState(false);
  const isView = table.kind === "view";

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [c, i, f] = await Promise.all([
        api.listTableColumns(table.name),
        api.listTableIndexes(table.name),
        api.listForeignKeys(table.name),
      ]);
      setCols(c);
      setIndexes(i);
      setFks(f);
    } catch (e) {
      notify(errorText(e), "error");
    } finally {
      setLoading(false);
    }
  }, [table.name]);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (fn: () => Promise<unknown>, okMsg: string) => {
    try {
      await fn();
      notify(okMsg, "success");
      await load();
      await onChanged();
    } catch (e) {
      notify(errorText(e), "error");
    }
  };

  const pkCols = cols.filter((c) => c.pk > 0);

  return (
    <div className="structure">
      <div className="toolbar">
        <span className="section-chip">{isView ? t("Vista (solo lectura)") : t("Tabla")}</span>
        {!isView && (
          <>
            <button className="btn btn-sm" onClick={() => setShowAddCol(true)}>
              <IconPlus />
              {t("Columna")}
            </button>
            <button className="btn btn-sm" onClick={() => setShowIndex(true)}>
              <IconKey />
              {t("Índice")}
            </button>
            <button className="btn btn-sm" onClick={() => setPending({ kind: "rename-table" })}>
              {t("Renombrar tabla")}
            </button>
          </>
        )}
        <div className="toolbar-right">
          {loading && <IconSpinner className="muted" />}
          {!isView && (
            <button className="btn btn-sm btn-danger-ghost" onClick={() => setPending({ kind: "drop-table" })}>
              <IconTrash />
              {t("Eliminar tabla")}
            </button>
          )}
        </div>
      </div>

      <div className="structure-scroll">
        <section className="panel">
          <h3>{t("Columnas")}</h3>
          <table className="mini-table">
            <thead>
              <tr>
                <th style={{ width: 40 }}>#</th>
                <th>{t("Nombre")}</th>
                <th>{t("Tipo")}</th>
                <th>{t("Restricciones")}</th>
                {!isView && <th style={{ width: 120 }}></th>}
              </tr>
            </thead>
            <tbody>
              {cols.map((c) => (
                <tr key={c.cid}>
                  <td className="muted">{c.cid}</td>
                  <td className="mono">{c.name}</td>
                  <td className="mono">{c.type || <span className="muted">{t("ANY")}</span>}</td>
                  <td>
                    <div className="badges">
                      {c.pk > 0 && (
                        <span className="badge badge-accent">
                          <IconKey /> {t("PK")}{pkCols.length > 1 ? c.pk : ""}
                        </span>
                      )}
                      {c.notnull && <span className="badge badge-warn">{t("NOT NULL")}</span>}
                      {c.defaultValue !== null && (
                        <span className="badge" title={t("Valor por defecto")}>
                          {t("DEFAULT")} {c.defaultValue}
                        </span>
                      )}
                      {!c.notnull && c.pk === 0 && c.defaultValue === null && (
                        <span className="muted">—</span>
                      )}
                    </div>
                  </td>
                  {!isView && (
                    <td className="row-actions">
                      <button
                        className="link-btn"
                        onClick={() => setPending({ kind: "rename-col", col: c.name })}
                      >
                        {t("Renombrar")}
                      </button>
                      <button
                        className="link-btn danger"
                        onClick={() => setPending({ kind: "drop-col", col: c.name })}
                      >
                        {t("Borrar")}
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="panel">
          <h3>{t("Índices")}</h3>
          {indexes.length === 0 ? (
            <p className="muted">{t("Sin índices definidos.")}</p>
          ) : (
            <ul className="kv-list">
              {indexes.map((i) => (
                <li key={i.name}>
                  <span className="mono">{i.name}</span>
                  <span className="muted">({i.columns.join(", ")})</span>
                  <span className="badge">{i.unique ? t("UNIQUE") : t("Índice")}</span>
                  {i.origin === "c" && !isView && (
                    <button
                      className="link-btn danger"
                      onClick={() => setPending({ kind: "drop-index", name: i.name })}
                    >
                      {t("Borrar")}
                    </button>
                  )}
                  {i.origin === "pk" && <span className="badge badge-accent">{t("clave primaria")}</span>}
                  {i.origin === "u" && <span className="badge">{t("automático")}</span>}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="panel">
          <h3>{t("Claves foráneas")}</h3>
          {fks.length === 0 ? (
            <p className="muted">{t("Sin claves foráneas.")}</p>
          ) : (
            <ul className="kv-list">
              {fks.map((f) => (
                <li key={f.id}>
                  <span className="mono">{f.from}</span>
                  <span className="muted">→</span>
                  <span className="mono">
                    {f.table}
                    {f.to ? `.${f.to}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {table.sql && (
          <section className="panel">
            <div className="panel-head">
              <h3>{t("Definición SQL")}</h3>
              <button
                className="btn btn-sm"
                onClick={async () => {
                  await navigator.clipboard.writeText(table.sql ?? "");
                  notify(t("SQL copiado al portapapeles"), "success");
                }}
              >
                <IconCopy />
                {t("Copiar")}
              </button>
            </div>
            <pre className="sql-block">{table.sql};</pre>
          </section>
        )}
      </div>

      {showAddCol && (
        <AddColumnDialog
          table={table.name}
          onClose={() => setShowAddCol(false)}
          onDone={async () => {
            setShowAddCol(false);
            await load();
          }}
        />
      )}
      {showIndex && (
        <CreateIndexDialog
          table={table.name}
          columns={cols.map((c) => c.name)}
          onClose={() => setShowIndex(false)}
          onDone={async () => {
            setShowIndex(false);
            await load();
          }}
        />
      )}

      {pending?.kind === "rename-table" && (
        <PromptDialog
          title={t("Renombrar tabla")}
          label={t("Nuevo nombre")}
          initial={table.name}
          onSubmit={async (v) => {
            setPending(null);
            try {
              await api.renameTable(table.name, v);
              notify(t("Tabla renombrada"), "success");
              onRenamed(v);
            } catch (e) {
              notify(errorText(e), "error");
            }
          }}
          onCancel={() => setPending(null)}
        />
      )}
      {pending?.kind === "drop-table" && (
        <ConfirmDialog
          title={t("Eliminar tabla")}
          message={
            <>
              {t("¿Eliminar la tabla")} <b>{table.name}</b> {t("con todos sus datos? Esta acción no se puede\n              deshacer.")}
            </>
          }
          confirmLabel={t("Eliminar tabla")}
          danger
          onCancel={() => setPending(null)}
          onConfirm={async () => {
            setPending(null);
            try {
              await api.dropTable(table.name, false);
              notify(t("Tabla eliminada"), "success");
              onDropped();
            } catch (e) {
              notify(errorText(e), "error");
            }
          }}
        />
      )}
      {pending?.kind === "rename-col" && (
        <PromptDialog
          title={t("Renombrar columna")}
          label={t("Nuevo nombre")}
          initial={pending.col}
          onSubmit={async (v) => {
            const old = pending.col;
            setPending(null);
            await run(() => api.renameColumn(table.name, old, v), "Columna renombrada");
          }}
          onCancel={() => setPending(null)}
        />
      )}
      {pending?.kind === "drop-col" && (
        <ConfirmDialog
          title={t("Eliminar columna")}
          message={
            <>
              {t("¿Eliminar la columna")} <b>{pending.col}</b> {t("y sus datos? Esta acción no se puede\n              deshacer.")}
            </>
          }
          confirmLabel={t("Eliminar columna")}
          danger
          onCancel={() => setPending(null)}
          onConfirm={async () => {
            const col = pending.col;
            setPending(null);
            await run(() => api.dropColumn(table.name, col), "Columna eliminada");
          }}
        />
      )}
      {pending?.kind === "drop-index" && (
        <ConfirmDialog
          title={t("Eliminar índice")}
          message={
            <>
              {t("¿Eliminar el índice")} <b>{pending.name}</b>?
            </>
          }
          confirmLabel="Eliminar índice"
          danger
          onCancel={() => setPending(null)}
          onConfirm={async () => {
            const name = pending.name;
            setPending(null);
            await run(() => api.dropIndex(name), "Índice eliminado");
          }}
        />
      )}
    </div>
  );
}
