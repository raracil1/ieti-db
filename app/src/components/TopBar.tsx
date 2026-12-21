import { t } from "../i18n";
import { useI18n } from "../i18n";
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
  const { language, setLanguage } = useI18n();

  return (
    <header className="topbar">
      <div className="brand">
        <img src="/logo.svg" alt="" className="brand-logo" />
        <div className="brand-text">
          <span className="brand-name">{t("Ieti-db")}</span>
          <span className="brand-sub">{t("SQLite · local")}</span>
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
        <button className="btn" onClick={onOpen} title={t("Abrir una base de datos existente (Ctrl+O)")}>
          <IconFolder />
          {t("Abrir")}
        </button>
        <button className="btn" onClick={onNew} title={t("Crear una base de datos nueva (Ctrl+N)")}>
          <IconFileNew />
          {t("Nueva")}
        </button>
        <button className="btn" onClick={onBackup} disabled={!db} title={t("Guardar una copia de seguridad")}>
          <IconShield />
          {t("Copia")}
        </button>
        <label className="language-picker" title={t("Idioma")}>
          <span className="language-picker-label">{t("Idioma")}</span>
          <select
            className="select language-select"
            value={language}
            onChange={(event) => setLanguage(event.target.value as "es" | "en" | "ca")}
            aria-label={t("Idioma")}
          >
            <option value="es">Castellano</option>
            <option value="en">English</option>
            <option value="ca">Català</option>
          </select>
        </label>
        <button
          className="icon-btn"
          onClick={onToggleTheme}
          title={theme === "dark" ? t("Modo claro") : t("Modo oscuro")}
        >
          {theme === "dark" ? <IconSun /> : <IconMoon />}
        </button>
      </div>
    </header>
  );
}
