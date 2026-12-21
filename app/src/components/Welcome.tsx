import { t } from "../i18n";
import { IconDatabase, IconFileNew, IconFolder, IconSql, IconTable } from "../icons";

interface WelcomeProps {
  onOpen: () => void;
  onNew: () => void;
  onSample: () => void;
}

export function Welcome({ onOpen, onNew, onSample }: WelcomeProps) {
  return (
    <div className="welcome">
      <img src="/logo.svg" alt="" className="welcome-logo" />
      <h1>{t("Ieti-db")}</h1>
      <p className="welcome-tag">
        {t("Gestiona tus datos en local con SQLite: diseña tablas, edita registros, ejecuta consultas y\n        crea copias de seguridad. Sin servidores y sin dependencias externas.")}
      </p>

      <div className="welcome-cards">
        <button className="welcome-card" onClick={onOpen}>
          <IconFolder className="welcome-card-icon" />
          <h3>{t("Abrir base de datos")}</h3>
          <p>{t("Continúa trabajando con un archivo .db, .sqlite o .sqlite3 existente.")}</p>
        </button>
        <button className="welcome-card" onClick={onNew}>
          <IconFileNew className="welcome-card-icon" />
          <h3>{t("Crear base de datos")}</h3>
          <p>{t("Empieza desde cero con un archivo SQLite nuevo y vacío.")}</p>
        </button>
        <button className="welcome-card welcome-card-accent" onClick={onSample}>
          <IconDatabase className="welcome-card-icon" />
          <h3>{t("Base de ejemplo")}</h3>
          <p>{t("Genera una base de demostración con cursos, alumnos y matrículas.")}</p>
        </button>
      </div>

      <div className="welcome-features">
        <div className="feature">
          <IconTable />
          <span>{t("Diseñador de tablas con PK, NOT NULL, UNIQUE, DEFAULT e índices")}</span>
        </div>
        <div className="feature">
          <IconSql />
          <span>{t("Editor SQL con resultados, Ctrl+Enter para ejecutar y CSV exportable")}</span>
        </div>
        <div className="feature">
          <IconFileNew />
          <span>{t("Edición inline de celdas, filtros WHERE y paginación")}</span>
        </div>
      </div>
    </div>
  );
}
