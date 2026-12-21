import { t } from "./i18n";
import { useCallback, useEffect, useState } from "react";
import { open, save } from "@tauri-apps/plugin-dialog";
import { api, errorText } from "./api";
import { nowStamp } from "./format";
import { notify } from "./toast";
import type { DatabaseInfo, View } from "./types";
import { TopBar } from "./components/TopBar";
import { Sidebar } from "./components/Sidebar";
import { Welcome } from "./components/Welcome";
import { DataView } from "./components/DataView";
import { StructureView } from "./components/StructureView";
import { SqlView } from "./components/SqlView";
import { RelationsView } from "./components/RelationsView";
import { FormsView } from "./components/FormsView";
import { ReportsView } from "./components/ReportsView";
import { LearningView } from "./components/LearningView";
import { NewTableDialog } from "./components/Dialogs";
import { Toasts } from "./components/Toasts";
import { IconSpinner, IconTable, IconView } from "./icons";

const DB_FILTERS = [
  {
    name: "Bases de datos SQLite",
    extensions: ["db", "sqlite", "sqlite3", "db3", "s3db", "sl3"],
  },
];

function getInitialTheme(): "dark" | "light" {
  const saved = localStorage.getItem("ieti-theme");
  if (saved === "dark" || saved === "light") return saved;
  return window.matchMedia?.("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

function pickDefaultView(info: DatabaseInfo): View {
  const first = info.tables.find((t) => t.kind === "table") ?? info.tables[0];
  return first ? { kind: "table", name: first.name, tab: "data" } : { kind: "sql" };
}

export default function App() {
  const [db, setDb] = useState<DatabaseInfo | null>(null);
  const [view, setView] = useState<View>({ kind: "none" });
  const [theme, setTheme] = useState<"dark" | "light">(getInitialTheme);
  const [showNewTable, setShowNewTable] = useState(false);
  const [opening, setOpening] = useState(false);
  const [practiceActive, setPracticeActive] = useState(false);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("ieti-theme", theme);
  }, [theme]);

  const refresh = useCallback(async () => {
    try {
      const info = await api.refreshDatabase();
      setDb(info);
      return info;
    } catch (e) {
      notify(errorText(e), "error");
      return null;
    }
  }, []);

  const openExisting = useCallback(async () => {
    try {
      const path = await open({
        title: t("Abrir base de datos SQLite"),
        multiple: false,
        directory: false,
        filters: DB_FILTERS,
      });
      if (typeof path !== "string") return;
      setOpening(true);
      const info = await api.openDatabase(path);
      setDb(info);
      setView(pickDefaultView(info));
      notify(`Abierta «${info.fileName}»`, "success");
    } catch (e) {
      notify(errorText(e), "error");
    } finally {
      setOpening(false);
    }
  }, []);

  const newDatabase = useCallback(async () => {
    try {
      const path = await save({
        title: t("Crear base de datos SQLite"),
        defaultPath: "nueva_base.db",
        filters: [{ name: "SQLite", extensions: ["db", "sqlite", "sqlite3"] }],
      });
      if (!path) return;
      const info = await api.openDatabase(path, true);
      setDb(info);
      setView({ kind: "sql" });
      notify(`Base de datos creada: ${info.fileName}`, "success");
    } catch (e) {
      notify(errorText(e), "error");
    }
  }, []);

  const sampleDatabase = useCallback(async () => {
    try {
      const path = await save({
        title: t("Crear base de datos de ejemplo"),
        defaultPath: `ieti-ejemplo-${nowStamp()}.db`,
        filters: [{ name: "SQLite", extensions: ["db"] }],
      });
      if (!path) return;
      const info = await api.createSampleDatabase(path);
      setDb(info);
      setView(pickDefaultView(info));
      notify(t("Base de datos de ejemplo creada"), "success");
    } catch (e) {
      notify(errorText(e), "error");
    }
  }, []);

  const backup = useCallback(async () => {
    if (!db) return;
    try {
      const base = db.fileName.replace(/\.(db|sqlite3?)$/i, "");
      const path = await save({
        title: t("Guardar copia de seguridad"),
        defaultPath: `${base}-copia-${nowStamp()}.db`,
        filters: [{ name: "SQLite", extensions: ["db"] }],
      });
      if (!path) return;
      await api.backupDatabase(path);
      notify(t("Copia de seguridad guardada"), "success");
    } catch (e) {
      notify(errorText(e), "error");
    }
  }, [db]);

  const closeDatabase = useCallback(async () => {
    try {
      if (practiceActive) {
        await api.stopPractice();
        setPracticeActive(false);
      }
      await api.closeDatabase();
    } catch (e) {
      notify(errorText(e), "error");
    }
    setDb(null);
    setView({ kind: "none" });
  }, [practiceActive]);

  const startPractice = useCallback(async () => {
    try {
      await api.startPractice("filter-students");
      setPracticeActive(true);
      notify(t("Práctica aislada iniciada. La base abierta permanece intacta."), "success");
    } catch (error) {
      notify(errorText(error), "error");
    }
  }, []);

  const stopPractice = useCallback(async () => {
    try {
      await api.stopPractice();
      setPracticeActive(false);
      notify(t("Práctica terminada; se ha descartado su base temporal."), "success");
    } catch (error) {
      notify(errorText(error), "error");
    }
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      if (e.key === "o") {
        e.preventDefault();
        openExisting();
      } else if (e.key === "n") {
        e.preventDefault();
        newDatabase();
      } else if (e.key === "t" && db) {
        e.preventDefault();
        setShowNewTable(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openExisting, newDatabase, db]);

  const activeTable =
    db && view.kind === "table"
      ? (db.tables.find((t) => t.name === view.name) ?? null)
      : null;

  let content;
  if (!db) {
    content = opening ? (
      <div className="loading">
        <IconSpinner />
      </div>
    ) : (
      <Welcome onOpen={openExisting} onNew={newDatabase} onSample={sampleDatabase} />
    );
  } else if (view.kind === "sql") {
    content = (
      <SqlView
        db={db}
        onMutated={async () => {
          await refresh();
        }}
      />
    );
  } else if (view.kind === "diagram") {
    content = (
      <RelationsView
        db={db}
        onChanged={async () => {
          await refresh();
        }}
      />
    );
  } else if (view.kind === "forms") {
    content = <FormsView db={db} />;
  } else if (view.kind === "reports") {
    content = <ReportsView db={db} />;
  } else if (view.kind === "learning") {
    content = <LearningView db={db} onSelect={setView} practiceActive={practiceActive} onStartPractice={startPractice} onStopPractice={stopPractice} />;
  } else if (view.kind === "table" && activeTable) {
    const table = activeTable;
    content = (
      <div className="table-view">
        <div className="content-head">
          <div className="content-title">
            {table.kind === "view" ? <IconView /> : <IconTable />}
            <span className="content-name">{table.name}</span>
            <span className="badge">{table.kind === "view" ? "vista" : "tabla"}</span>
          </div>
          {table.kind === "table" && (
            <div className="tabs">
              <button
                className={`tab ${view.tab === "data" ? "tab-active" : ""}`}
                onClick={() => setView({ kind: "table", name: table.name, tab: "data" })}
              >
                {t("Datos")}
              </button>
              <button
                className={`tab ${view.tab === "structure" ? "tab-active" : ""}`}
                onClick={() => setView({ kind: "table", name: table.name, tab: "structure" })}
              >
                {t("Estructura")}
              </button>
            </div>
          )}
        </div>
        {view.tab === "data" ? (
          <DataView
            table={table}
            onChanged={async () => {
              await refresh();
            }}
            onStructure={() => setView({ kind: "table", name: table.name, tab: "structure" })}
          />
        ) : (
          <StructureView
            table={table}
            onChanged={async () => {
              await refresh();
            }}
            onRenamed={async (newName) => {
              await refresh();
              setView({ kind: "table", name: newName, tab: "structure" });
            }}
            onDropped={async () => {
              await refresh();
              setView({ kind: "sql" });
            }}
          />
        )}
      </div>
    );
  } else if (view.kind === "table") {
    content = (
      <div className="loading">
        <p className="muted">{t("El objeto «")}{view.name}{t("» ya no existe.")}</p>
        <button className="btn" onClick={() => setView({ kind: "sql" })}>
          {t("Ir al editor SQL")}
        </button>
      </div>
    );
  }

  return (
    <div className="app">
      <TopBar
        db={db}
        theme={theme}
        onOpen={openExisting}
        onNew={newDatabase}
        onBackup={backup}
        onToggleTheme={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
      />
      <div className="main">
        <Sidebar
          db={db}
          view={view}
          onSelect={setView}
          onNewTable={() => setShowNewTable(true)}
          onRefresh={async () => {
            await refresh();
          }}
          onClose={closeDatabase}
        />
        <main className="content">
          {db && (
            <nav className="workspace-nav" aria-label={t("Áreas de trabajo")}>
              <button className={`workspace-tab ${view.kind === "diagram" ? "active" : ""}`} onClick={() => setView({ kind: "diagram" })}>{t("Diagrama")}</button>
              <button className={`workspace-tab ${view.kind === "forms" ? "active" : ""}`} onClick={() => setView({ kind: "forms" })}>{t("Formularios")}</button>
              <button className={`workspace-tab ${view.kind === "reports" ? "active" : ""}`} onClick={() => setView({ kind: "reports" })}>{t("Informes")}</button>
              <button className={`workspace-tab ${view.kind === "learning" ? "active" : ""}`} onClick={() => setView({ kind: "learning" })}>{t("Aprender")}</button>
            </nav>
          )}
          {content}
        </main>
      </div>
      <footer className="statusbar">
        <span className="status-left" title={db?.path}>
          {db ? `${practiceActive ? "Práctica aislada en memoria activa · " : ""}${db.path}  ·  journal_mode=${db.journalMode}` : "Sin base de datos abierta"}
        </span>
        {db?.permissionsPrivate === false && (
          <span className="status-warning" role="status" title={t("El archivo SQLite o uno de sus sidecars permite acceso a grupo/otros usuarios. Ajusta sus permisos si contiene datos del alumnado.")}>
            {t("Permisos de archivo amplios")}
          </span>
        )}
        <span className="status-right">
          {db ? `${db.tables.length} objetos  ·  SQLite ${db.sqliteVersion}` : ""}
        </span>
      </footer>

      {showNewTable && db && (
        <NewTableDialog
          onClose={() => setShowNewTable(false)}
          onDone={async (name) => {
            setShowNewTable(false);
            await refresh();
            setView({ kind: "table", name, tab: "data" });
          }}
        />
      )}
      <Toasts />
    </div>
  );
}
