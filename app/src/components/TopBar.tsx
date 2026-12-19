import type { DatabaseInfo } from "../types";
import { formatBytes } from "../format";
import {
  IconDatabase,
  IconFileNew,
  IconFolder,
  IconMoon,
  IconShield,
  IconSun,
} from "../icons";

interface TopBarProps {
  db: DatabaseInfo | null;
  theme: "dark" | "light";
  onOpen: () => void;
  onNew: () => void;
  onBackup: () => void;
  onToggleTheme: () => void;
}

export function TopBar({ db, theme, onOpen, onNew, onBackup, onToggleTheme }: TopBarProps) {
  return (
    <header className="topbar">
      <div className="brand">
        <img src="/logo.svg" alt="" className="brand-logo" />
        <div className="brand-text">
          <span className="brand-name">Ieti-db</span>
          <span className="brand-sub">SQLite · local</span>
        </div>
      </div>

      {db && (
        <div className="db-chip" title={db.path}>
          <IconDatabase className="db-chip-icon" />
          <span className="db-name">{db.fileName}</span>
          <span className="db-meta">{formatBytes(db.sizeBytes)}</span>
        </div>
      )}

      <div className="topbar-actions">
        <button className="btn" onClick={onOpen} title="Abrir una base de datos existente (Ctrl+O)">
          <IconFolder />
          Abrir
        </button>
        <button className="btn" onClick={onNew} title="Crear una base de datos nueva (Ctrl+N)">
          <IconFileNew />
          Nueva
        </button>
        <button className="btn" onClick={onBackup} disabled={!db} title="Guardar una copia de seguridad">
          <IconShield />
          Copia
        </button>
        <button
          className="icon-btn"
          onClick={onToggleTheme}
          title={theme === "dark" ? "Modo claro" : "Modo oscuro"}
        >
          {theme === "dark" ? <IconSun /> : <IconMoon />}
        </button>
      </div>
    </header>
  );
}
