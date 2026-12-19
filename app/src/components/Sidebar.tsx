import { useMemo, useState } from "react";
import type { DatabaseInfo, View } from "../types";
import {
  IconDatabase,
  IconPlus,
  IconRefresh,
  IconSearch,
  IconSql,
  IconTable,
  IconView,
} from "../icons";

interface SidebarProps {
  db: DatabaseInfo | null;
  view: View;
  onSelect: (view: View) => void;
  onNewTable: () => void;
  onRefresh: () => void;
  onClose: () => void;
}

export function Sidebar({ db, view, onSelect, onNewTable, onRefresh, onClose }: SidebarProps) {
  const [filter, setFilter] = useState("");
  const tables = useMemo(() => {
    if (!db) return [];
    const f = filter.trim().toLowerCase();
    return db.tables.filter((t) => !f || t.name.toLowerCase().includes(f));
  }, [db, filter]);

  const tableCount = db?.tables.filter((t) => t.kind === "table").length ?? 0;
  const viewCount = db?.tables.filter((t) => t.kind === "view").length ?? 0;

  return (
    <aside className="sidebar">
      {!db ? (
        <div className="sidebar-empty">
          <p>Sin base de datos abierta.</p>
        </div>
      ) : (
        <>
          <div className="sidebar-tools">
            <button
              className={`side-item ${view.kind === "sql" ? "active" : ""}`}
              onClick={() => onSelect({ kind: "sql" })}
            >
              <IconSql className="side-icon" />
              <span>Consultas SQL</span>
            </button>
          </div>

          <div className="sidebar-head">
            <span>Esquema</span>
            <button className="icon-btn icon-btn-sm" onClick={onRefresh} title="Recargar">
              <IconRefresh />
            </button>
          </div>

          <div className="search-box">
            <IconSearch />
            <input
              placeholder="Filtrar tablas…"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
          </div>

          <nav className="table-list">
            {tables.length === 0 && (
              <p className="sidebar-hint">
                {db.tables.length === 0 ? "La base de datos está vacía." : "Sin resultados."}
              </p>
            )}
            {tables.map((t) => (
              <button
                key={t.name}
                className={`side-item ${
                  view.kind === "table" && view.name === t.name ? "active" : ""
                }`}
                onClick={() => onSelect({ kind: "table", name: t.name, tab: "data" })}
                title={t.name}
              >
                {t.kind === "view" ? (
                  <IconView className="side-icon" />
                ) : (
                  <IconTable className="side-icon" />
                )}
                <span className="side-label">{t.name}</span>
                <span className="side-count">
                  {t.kind === "view" ? "vista" : t.rowCount.toLocaleString("es-ES")}
                </span>
              </button>
            ))}
          </nav>

          <div className="sidebar-footer">
            <button className="btn btn-primary btn-block" onClick={onNewTable}>
              <IconPlus />
              Nueva tabla
            </button>
            <button className="btn btn-block" onClick={onClose}>
              <IconDatabase />
              Cerrar base de datos
            </button>
            <div className="sidebar-stats">
              {tableCount} tablas · {viewCount} vistas · SQLite {db.sqliteVersion}
            </div>
          </div>
        </>
      )}
    </aside>
  );
}
