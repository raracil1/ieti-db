import { t } from "../i18n";
import { useEffect, useMemo, useState } from "react";
import { save } from "@tauri-apps/plugin-dialog";
import { api, errorText } from "../api";
import { notify } from "../toast";
import type { DatabaseInfo, View } from "../types";
import type { PracticeRun } from "../types";
import { TeacherMode } from "./TeacherMode";
import { Modal } from "./Modal";

const LEARNING_KEY = "learning.progress.v1";
const PRACTICE_ID = "filter-students";
const PRACTICE_COMPLETION_ID = "practice-filter-students";
const PRACTICE_STARTER_SQL = "SELECT nombre, nota\nFROM alumnos\nWHERE ciclo = 'SMX' AND nota >= 8;";

interface Lesson {
  id: string;
  number: number;
  title: string;
  topic: string;
  explanation: string;
  question: string;
  options: { value: string; label: string }[];
  answer: string;
  success: string;
  target: "table" | "diagram" | "forms" | "reports" | "sql";
  targetTab?: "data" | "structure";
  targetLabel: string;
}

interface LearningProgress {
  version: 1;
  completed: string[];
}

const LESSONS: Lesson[] = [
  {
    id: "fields-records",
    number: 1,
    title: "Tablas, campos y registros",
    topic: "Organizar la información",
    explanation: "Una tabla agrupa datos del mismo tipo; cada columna es un campo y cada fila representa un registro.",
    question: "En una tabla de alumnado, ¿qué representa una fila?",
    options: [
      { value: "field", label: "Un campo, como el correo electrónico" },
      { value: "record", label: "Un registro: los datos de una persona" },
      { value: "database", label: "Toda la base de datos" },
    ],
    answer: "record",
    success: "¡Correcto! Una fila reúne los valores de los campos para un registro.",
    target: "table",
    targetTab: "structure",
    targetLabel: "Explorar estructura de tabla",
  },
  {
    id: "primary-key",
    number: 2,
    title: "La clave primaria",
    topic: "Identificar cada registro",
    explanation: "Una clave primaria distingue una fila de todas las demás. Suele ser un número id y no debe repetirse.",
    question: "¿Para qué sirve principalmente la clave primaria?",
    options: [
      { value: "unique", label: "Identificar cada registro de forma única" },
      { value: "format", label: "Dar formato de impresión a la tabla" },
      { value: "backup", label: "Crear una copia de seguridad" },
    ],
    answer: "unique",
    success: "¡Exacto! La clave primaria permite localizar una fila sin confundirla con otra.",
    target: "table",
    targetTab: "structure",
    targetLabel: "Ver una estructura",
  },
  {
    id: "foreign-key",
    number: 3,
    title: "Relaciones entre tablas",
    topic: "Clave foránea y diagrama",
    explanation: "La clave foránea guarda una referencia a una clave primaria de otra tabla. Así se conectan datos sin duplicar toda la información.",
    question: "Si una matrícula contiene alumno_id, ¿qué debería identificar ese valor?",
    options: [
      { value: "email", label: "El nombre de la columna email" },
      { value: "pk", label: "La clave primaria de una fila de alumnos" },
      { value: "file", label: "La ruta de un archivo CSV" },
    ],
    answer: "pk",
    success: "¡Bien! alumno_id es una clave foránea cuando referencia el id de un alumno.",
    target: "diagram",
    targetLabel: "Abrir el diagrama relacional",
  },
  {
    id: "forms",
    number: 4,
    title: "Formularios de captura",
    topic: "Introducir datos con claridad",
    explanation: "Un formulario presenta etiquetas comprensibles y controles adecuados. Para una clave foránea, un selector legible ayuda a elegir el registro relacionado.",
    question: "¿Qué ventaja ofrece un selector para elegir un curso relacionado?",
    options: [
      { value: "readable", label: "Muestra opciones comprensibles en vez de pedir memorizar el id" },
      { value: "duplicate", label: "Duplica automáticamente todas las tablas" },
      { value: "sql", label: "Evita que la base de datos tenga claves primarias" },
    ],
    answer: "readable",
    success: "Correcto. La persona elige un valor legible y el formulario guarda la referencia correspondiente.",
    target: "forms",
    targetLabel: "Diseñar un formulario",
  },
  {
    id: "reports",
    number: 5,
    title: "Informes y totales",
    topic: "Resumir datos para Ofimática",
    explanation: "Los informes permiten filtrar, ordenar y agrupar filas. COUNT cuenta registros; SUM suma los valores de un campo numérico.",
    question: "Para obtener el total de ventas de un campo importe, ¿qué cálculo corresponde?",
    options: [
      { value: "count", label: "Recuento de filas (COUNT)" },
      { value: "sum", label: "Suma (SUM) sobre importe" },
      { value: "min", label: "Mínimo (MIN) sobre importe" },
    ],
    answer: "sum",
    success: "¡Sí! SUM(importe) calcula el total; COUNT solo contaría cuántas filas hay.",
    target: "reports",
    targetLabel: "Preparar un informe agrupado",
  },
  {
    id: "csv",
    number: 6,
    title: "Intercambio con CSV",
    topic: "Importar y exportar desde hojas de cálculo",
    explanation: "CSV permite intercambiar datos con programas de hojas de cálculo. La primera fila suele contener encabezados que deben corresponder a las columnas.",
    question: "Al importar un CSV en Ieti-db, ¿qué contiene la primera fila?",
    options: [
      { value: "headers", label: "Los nombres de las columnas de destino" },
      { value: "image", label: "Una imagen de la hoja de cálculo" },
      { value: "sql", label: "Una consulta SQL obligatoria" },
    ],
    answer: "headers",
    success: "Correcto. Ieti-db usa los encabezados para asignar cada dato a su columna.",
    target: "table",
    targetTab: "data",
    targetLabel: "Abrir una tabla para importar CSV",
  },
];

interface LearningViewProps {
  db: DatabaseInfo;
  onSelect: (view: View) => void;
  practiceActive?: boolean;
  onStartPractice?: () => Promise<void> | void;
  onStopPractice?: () => Promise<void> | void;
}

function parseProgress(value: unknown): string[] {
  if (typeof value !== "object" || value === null) return [];
  const completed = (value as Partial<LearningProgress>).completed;
  return Array.isArray(completed)
    ? completed.filter((id): id is string => typeof id === "string" && (id === PRACTICE_COMPLETION_ID || LESSONS.some((lesson) => lesson.id === id)))
    : [];
}

function sqlHint(error: string): string {
  const message = error.toLowerCase();
  if (message.includes("no such table")) return "Comprueba el nombre de la tabla que aparece en el enunciado: alumnos.";
  if (message.includes("no such column")) return "Comprueba los nombres de los campos: nombre, ciclo y nota.";
  if (message.includes("syntax error") || message.includes("near")) return "Revisa SELECT, FROM, WHERE, comas y comillas. SQL no distingue mayúsculas, pero sí requiere el orden correcto de las cláusulas.";
  return "Revisa la consulta y vuelve a intentarlo. La base de ejercicios se mantiene aislada de la base abierta.";
}

function cellText(value: unknown): string {
  if (value === null || value === undefined) return "NULL";
  return typeof value === "object" ? JSON.stringify(value) : String(value);
}

export function LearningView({ db, onSelect, practiceActive = false, onStartPractice, onStopPractice }: LearningViewProps) {
  const [completed, setCompleted] = useState<string[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<Record<string, "correct" | "wrong">>({});
  const [savingLesson, setSavingLesson] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [practiceSql, setPracticeSql] = useState(PRACTICE_STARTER_SQL);
  const [practiceRun, setPracticeRun] = useState<PracticeRun | null>(null);
  const [practiceError, setPracticeError] = useState<string | null>(null);
  const [practiceBusy, setPracticeBusy] = useState(false);
  const [hintLevel, setHintLevel] = useState(0);
  const [teacherMode, setTeacherMode] = useState(false);
  const [teacherAccessConfigured, setTeacherAccessConfigured] = useState(false);
  const [teacherUnlocked, setTeacherUnlocked] = useState(false);
  const [teacherLoginOpen, setTeacherLoginOpen] = useState(false);
  const [teacherPassword, setTeacherPassword] = useState("");
  const [teacherLoginError, setTeacherLoginError] = useState<string | null>(null);
  const [teacherLoginBusy, setTeacherLoginBusy] = useState(false);
  const [activity, setActivity] = useState<{ title: string; objective: string; instructions: string } | null>(null);
  const firstTable = useMemo(() => db.tables.find((table) => table.kind === "table"), [db.tables]);

  useEffect(() => {
    let cancelled = false;
    setTeacherMode(false);
    setTeacherUnlocked(false);
    setTeacherLoginOpen(false);
    setTeacherPassword("");
    void api.lockTeacherMode().catch(() => {});
    api.teacherAccessConfigured()
      .then((configured) => { if (!cancelled) setTeacherAccessConfigured(configured); })
      .catch((error: unknown) => { if (!cancelled) notify(errorText(error), "error"); });
    setLoading(true);
    setCompleted([]);
    setAnswers({});
    setFeedback({});
    setPracticeRun(null);
    setPracticeError(null);
    api.getMetadata(LEARNING_KEY)
      .then((value: unknown) => {
        if (!cancelled) setCompleted(parseProgress(value));
      })
      .catch((error: unknown) => {
        if (!cancelled) notify(errorText(error), "error");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
      void api.lockTeacherMode().catch(() => {});
    };
  }, [db.path]);

  useEffect(() => () => {
    void api.lockTeacherMode().catch(() => {});
  }, []);

  useEffect(() => {
    let cancelled = false;
    api.getMetadata("teacher.activity.current.v1")
      .then((value: unknown) => {
        if (cancelled || typeof value !== "object" || value === null) return;
        const item = value as { title?: unknown; objective?: unknown; instructions?: unknown };
        if (typeof item.title === "string" && typeof item.objective === "string" && typeof item.instructions === "string") {
          setActivity({ title: item.title, objective: item.objective, instructions: item.instructions });
        }
      })
      .catch((error: unknown) => { if (!cancelled) notify(errorText(error), "error"); });
    return () => { cancelled = true; };
  }, [db.path]);

  const navigate = (lesson: Lesson) => {
    const target = lesson.target;
    if (target === "diagram") onSelect({ kind: "diagram" });
    else if (target === "forms") onSelect({ kind: "forms" });
    else if (target === "reports") onSelect({ kind: "reports" });
    else if (target === "sql") onSelect({ kind: "sql" });
    else if (firstTable) onSelect({ kind: "table", name: firstTable.name, tab: lesson.targetTab ?? "data" });
    else notify(t("Crea o abre una tabla para practicar este paso."), "error");
  };

  const checkAnswer = async (lesson: Lesson) => {
    const answer = answers[lesson.id];
    if (!answer) {
      notify(t("Selecciona una respuesta antes de comprobar."), "error");
      return;
    }
    if (answer !== lesson.answer) {
      setFeedback((current) => ({ ...current, [lesson.id]: "wrong" }));
      return;
    }
    setFeedback((current) => ({ ...current, [lesson.id]: "correct" }));
    if (completed.includes(lesson.id)) return;
    const next = [...completed, lesson.id];
    setSavingLesson(lesson.id);
    try {
      await api.setMetadata(LEARNING_KEY, { version: 1, completed: next } satisfies LearningProgress);
      setCompleted(next);
    } catch (error) {
      notify(errorText(error), "error");
    } finally {
      setSavingLesson(null);
    }
  };

  const runPractice = async () => {
    setPracticeBusy(true);
    setPracticeError(null);
    setPracticeRun(null);
    try {
      const run = await api.runPracticeQuery(practiceSql);
      setPracticeRun(run);
      if (run.complete && !completed.includes(PRACTICE_COMPLETION_ID)) {
        const next = [...completed, PRACTICE_COMPLETION_ID];
        await api.setMetadata(LEARNING_KEY, { version: 1, completed: next } satisfies LearningProgress);
        setCompleted(next);
      }
    } catch (error) {
      const message = errorText(error);
      setPracticeError(`${message} ${sqlHint(message)}`);
    } finally {
      setPracticeBusy(false);
    }
  };

  const resetPractice = async () => {
    setPracticeBusy(true);
    try {
      await api.resetPractice(PRACTICE_ID);
      setPracticeSql(PRACTICE_STARTER_SQL);
      setPracticeRun(null);
      setPracticeError(null);
      setHintLevel(0);
      notify(t("La base temporal de ejercicios se ha reiniciado."), "success");
    } catch (error) {
      notify(errorText(error), "error");
    } finally {
      setPracticeBusy(false);
    }
  };

  const exportEvidence = async () => {
    const evidence = {
      format: "ieti-db-evidence",
      version: 1,
      createdAt: new Date().toISOString(),
      quizzesCompleted: completed.filter((id) => LESSONS.some((lesson) => lesson.id === id)).length,
      quizzesTotal: LESSONS.length,
      practiceCompleted: completed.includes(PRACTICE_COMPLETION_ID),
    };
    try {
      const path = await save({
        title: t("Exportar evidencia de aprendizaje"),
        defaultPath: "ieti-db-evidencia.json",
        filters: [{ name: "Evidencia educativa Ieti-db", extensions: ["json"] }],
      });
      if (typeof path !== "string") return;
      await api.saveLearningFile(path, JSON.stringify(evidence, null, 2));
      notify(t("Evidencia exportada. No incluye nombre, consultas, rutas ni filas de la base."), "success");
    } catch (error) { notify(errorText(error), "error"); }
  };

  const unlockTeacher = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setTeacherLoginBusy(true);
    setTeacherLoginError(null);
    try {
      await api.unlockTeacherMode(teacherPassword);
      setTeacherUnlocked(true);
      setTeacherMode(true);
      setTeacherLoginOpen(false);
      setTeacherPassword("");
    } catch (error) {
      setTeacherLoginError(errorText(error));
    } finally {
      setTeacherLoginBusy(false);
    }
  };

  const lockTeacher = async () => {
    setTeacherMode(false);
    setTeacherUnlocked(false);
    setTeacherLoginOpen(false);
    setTeacherPassword("");
    try {
      await api.lockTeacherMode();
    } catch (error) {
      notify(errorText(error), "error");
    }
  };

  const percentage = Math.round((completed.length / (LESSONS.length + 1)) * 100);

  if (teacherMode && teacherUnlocked && !practiceActive) {
    return <TeacherMode onClose={() => void lockTeacher()} onActivityChanged={setActivity} />;
  }

  return (
    <div className="learning-view">
      <style>{`
        .learning-view { flex: 1; min-height: 0; overflow-y: auto; padding: 22px; color: var(--text); }
        .learning-wrap { width: min(100%, 1020px); margin: 0 auto; }
        .learning-hero { padding: 22px; border: 1px solid var(--border); border-radius: var(--radius); background: linear-gradient(120deg, var(--accent-soft), var(--bg-panel) 64%); }
        .learning-hero h1 { margin: 0; font-size: 23px; }
        .learning-hero p { margin: 8px 0 0; color: var(--muted); max-width: 700px; }
        .learning-progress { display: grid; grid-template-columns: 1fr auto; gap: 10px; align-items: center; margin-top: 18px; }
        .learning-track { height: 9px; overflow: hidden; border-radius: 999px; background: var(--bg-elev); }
        .learning-track > span { display: block; height: 100%; border-radius: inherit; background: var(--accent); transition: width .2s ease; }
        .learning-progress-count { color: var(--muted); font-size: 12px; white-space: nowrap; }
        .learning-list { display: grid; gap: 12px; margin-top: 16px; }
        .learning-card { padding: 18px; border: 1px solid var(--border); border-radius: var(--radius); background: var(--bg-panel); }
        .learning-card.done { border-color: var(--success); }
        .learning-card-head { display: flex; align-items: flex-start; gap: 12px; }
        .learning-number { display: grid; width: 32px; height: 32px; flex: 0 0 32px; place-items: center; border-radius: 50%; color: var(--accent); background: var(--accent-soft); font-weight: 700; }
        .learning-card h2 { margin: 0; font-size: 16px; }
        .learning-topic { margin-top: 2px; color: var(--accent); font-size: 12px; font-weight: 600; }
        .learning-explanation { margin: 12px 0; color: var(--muted); line-height: 1.55; }
        .learning-question { margin: 12px 0 8px; font-weight: 650; }
        .learning-options { display: grid; gap: 6px; }
        .learning-option { display: flex; align-items: flex-start; gap: 9px; padding: 8px 10px; border: 1px solid var(--border); border-radius: var(--radius-sm); cursor: pointer; }
        .learning-option:has(input:checked) { border-color: var(--accent); background: var(--accent-soft); }
        .learning-actions { display: flex; align-items: center; gap: 9px; flex-wrap: wrap; margin-top: 12px; }
        .learning-feedback { font-size: 12px; font-weight: 600; }
        .learning-feedback.correct { color: var(--success); }
        .learning-feedback.wrong { color: var(--danger); }
        .learning-note { margin: 14px 0 0; color: var(--muted); font-size: 12px; }
        .learning-hero-row { display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; }
        .learning-tools { display: flex; gap: 7px; flex-wrap: wrap; justify-content: flex-end; }
        .learning-practice { margin-top: 14px; padding: 18px; border: 1px solid var(--border); border-radius: var(--radius); background: var(--bg-panel); }
        .learning-practice h2 { margin: 0; font-size: 17px; }
        .learning-practice p { color: var(--muted); line-height: 1.5; }
        .practice-steps { margin: 12px 0; padding-left: 22px; color: var(--text); line-height: 1.65; }
        .practice-sql { width: 100%; min-height: 130px; margin-top: 10px; resize: vertical; font: 13px/1.5 var(--font-mono, monospace); }
        .practice-criteria { display: grid; gap: 6px; margin: 12px 0; }
        .practice-criterion { padding: 8px 10px; border-radius: var(--radius-sm); background: var(--bg-elev); }
        .practice-criterion.pass { border-left: 3px solid var(--success); }
        .practice-criterion.fail { border-left: 3px solid var(--danger); }
        .practice-result { overflow: auto; margin-top: 12px; }
        .practice-result table { border-collapse: collapse; width: 100%; }
        .practice-result th, .practice-result td { border: 1px solid var(--border); padding: 7px 9px; text-align: left; }
        .practice-result th { background: var(--bg-elev); }
        .practice-error { padding: 10px; color: var(--danger); border: 1px solid var(--danger); border-radius: var(--radius-sm); margin-top: 10px; }
        .practice-hint { padding: 10px 12px; border-radius: var(--radius-sm); background: var(--accent-soft); margin-top: 10px; }
        .learning-assignment { margin-top: 12px; padding: 14px 16px; border: 1px solid var(--accent); border-radius: var(--radius); background: var(--accent-soft); }
        .learning-assignment h2 { margin: 0; font-size: 15px; }
        .learning-assignment p { margin: 6px 0 0; }
        @media (max-width: 700px) { .learning-view { padding: 12px; } .learning-card { padding: 14px; } }
      `}</style>
      <div className="learning-wrap">
        <header className="learning-hero">
          <div className="learning-hero-row">
            <div>
              <h1>{t("Aprender bases de datos")}</h1>
              <p>{t("Ruta para practicar conceptos de bases de datos, relaciones, formularios, informes y CSV en Ofimática de SMX. Combina retos de conceptos con una consulta SQL evaluada sobre datos ficticios.")}</p>
            </div>
            <div className="learning-tools">
              <button className="btn btn-sm" onClick={exportEvidence}>{t("Exportar evidencia")}</button>
              {!practiceActive && (teacherUnlocked
                ? <button className="btn btn-sm" onClick={() => setTeacherMode(true)}>{t("Abrir modo docente")}</button>
                : teacherAccessConfigured
                  ? <button className="btn btn-sm" onClick={() => { setTeacherLoginError(null); setTeacherLoginOpen(true); }}>{t("Acceso docente")}</button>
                  : <span className="learning-note" role="status">{t("Modo docente bloqueado · solo el administrador puede habilitarlo")}</span>)}
            </div>
          </div>
          <div className="learning-progress" aria-label={t("Progreso {completed} de {total}", { completed: completed.length, total: LESSONS.length + 1 })}>
            <div className="learning-track"><span style={{ width: `${percentage}%` }} /></div>
            <span className="learning-progress-count">{loading ? t("Cargando progreso…") : t("{completed} de {total} objetivos · {percentage}%", { completed: completed.length, total: LESSONS.length + 1, percentage })}</span>
          </div>
        </header>
        {activity && !practiceActive && (
          <section className="learning-assignment">
            <h2>{t("Actividad asignada:")} {activity.title}</h2>
            <p><strong>{t("Objetivo:")}</strong> {activity.objective}</p>
            <p>{activity.instructions}</p>
          </section>
        )}
        {!practiceActive ? (
          <section className="learning-practice">
            <h2>{t("Práctica guiada: filtrar y ordenar alumnado")}</h2>
            <p>{t("Inicia un ejercicio SQL con una base en memoria y datos ficticios. La conexión es independiente de la base de datos abierta; las consultas se revierten al evaluarse y puedes cerrar o reiniciar el ejercicio sin afectar tus tablas.")}</p>
            <ol className="practice-steps">
              <li>{t("Selecciona las columnas")} <code>{t("nombre")}</code> {t("y")} <code>{t("nota")}</code> {t("de")} <code>{t("alumnos")}</code>.</li>
              <li>{t("Filtra el ciclo SMX y las notas iguales o superiores a 8.")}</li>
              <li>{t("Ordena la nota de menor a mayor; comprueba que aparecen Hugo y Marcos.")}</li>
            </ol>
            <div className="learning-actions">
              <button className="btn btn-primary" disabled={loading || !onStartPractice} onClick={() => void onStartPractice?.()}>{t("Iniciar práctica aislada")}</button>
              {completed.includes(PRACTICE_COMPLETION_ID) && <span className="learning-feedback correct">{t("Práctica superada anteriormente.")}</span>}
            </div>
          </section>
        ) : (
          <section className="learning-practice">
            <div className="learning-hero-row">
              <div><h2>{t("Práctica activa: filtrar y ordenar alumnado")}</h2><p>{t("Base SQLite temporal en memoria · únicamente se ejecutan consultas SELECT/CTE en este entorno.")}</p></div>
              <button className="btn btn-sm" disabled={practiceBusy} onClick={() => void onStopPractice?.()}>{t("Terminar práctica")}</button>
            </div>
            <ol className="practice-steps">
              <li>{t("Tabla")} <code>{t("alumnos(id, nombre, ciclo, nota)")}</code>{t(", con 5 registros ficticios.")}</li>
              <li>{t("Devuelve exactamente")} <code>{t("nombre")}</code> {t("y")} <code>{t("nota")}</code>.</li>
              <li>{t("Aplica los dos filtros del enunciado y ordena por nota ascendente.")}</li>
            </ol>
            <label className="field"><span>{t("Consulta SQL")}</span>
              <textarea className="input practice-sql" spellCheck={false} value={practiceSql} onChange={(event) => setPracticeSql(event.target.value)} aria-label={t("Consulta SQL de la práctica")} />
            </label>
            <div className="learning-actions">
              <button className="btn btn-primary" disabled={practiceBusy || !practiceSql.trim()} onClick={() => void runPractice()}>{practiceBusy ? t("Evaluando…") : t("Ejecutar y comprobar")}</button>
              <button className="btn" disabled={practiceBusy} onClick={() => setHintLevel((level) => Math.min(3, level + 1))}>{t("Pista")} {hintLevel < 3 ? t("siguiente") : t("(solución)")}</button>
              <button className="btn" disabled={practiceBusy} onClick={() => void resetPractice()}>{t("Reiniciar práctica")}</button>
            </div>
            {hintLevel > 0 && <div className="practice-hint" role="note"><strong>{t("Pista")} {hintLevel}:</strong> {hintLevel === 1 ? t("WHERE combina condiciones; usa AND para exigir las dos a la vez.") : hintLevel === 2 ? t("Para ordenar de menor a mayor, añade ORDER BY nota ASC al final.") : t("Consulta completa: SELECT nombre, nota FROM alumnos WHERE ciclo = 'SMX' AND nota >= 8 ORDER BY nota ASC;")}</div>}
            {practiceError && <div className="practice-error" role="alert">{practiceError}</div>}
            {practiceRun && (
              <>
                <div className="practice-criteria" aria-live="polite">
                  {practiceRun.criteria.map((criterion) => <div key={criterion.id} className={`practice-criterion ${criterion.passed ? "pass" : "fail"}`}><strong>{criterion.passed ? "✓" : "○"} {criterion.label}</strong><div className="learning-note">{criterion.detail}</div></div>)}
                </div>
                {practiceRun.complete && <p className="learning-feedback correct">{t("¡Objetivo superado! El evaluador compara columnas y filas obtenidas, no el texto exacto de la consulta.")}</p>}
                {practiceRun.result.isSelect && <div className="practice-result"><table><thead><tr>{practiceRun.result.columns.map((column, index) => <th key={`${column}-${index}`}>{column}</th>)}</tr></thead><tbody>{practiceRun.result.rows.map((row, rowIndex) => <tr key={rowIndex}>{row.map((value, columnIndex) => <td key={columnIndex}>{cellText(value)}</td>)}</tr>)}</tbody></table></div>}
              </>
            )}
            <p className="learning-note">{t("Al ejecutar se revierte cualquier cambio de la consulta. Al terminar, la conexión temporal desaparece y sigue intacta la base de datos que tenías abierta.")}</p>
          </section>
        )}
        <div className="learning-list">
          {LESSONS.map((lesson) => {
            const isDone = completed.includes(lesson.id);
            const result = feedback[lesson.id];
            return (
              <article className={`learning-card ${isDone ? "done" : ""}`} key={lesson.id}>
                <div className="learning-card-head">
                  <span className="learning-number">{isDone ? "✓" : lesson.number}</span>
                  <div><h2>{t(lesson.title)}</h2><div className="learning-topic">{t(lesson.topic)}</div></div>
                </div>
                <p className="learning-explanation">{t(lesson.explanation)}</p>
                <p className="learning-question">{t(lesson.question)}</p>
                <div className="learning-options">
                  {lesson.options.map((option) => (
                    <label className="learning-option" key={option.value}>
                      <input type="radio" name={`answer-${lesson.id}`} value={option.value} checked={answers[lesson.id] === option.value} onChange={() => { setAnswers((current) => ({ ...current, [lesson.id]: option.value })); setFeedback((current) => { const next = { ...current }; delete next[lesson.id]; return next; }); }} />
                      <span>{t(option.label)}</span>
                    </label>
                  ))}
                </div>
                <div className="learning-actions">
                  <button className="btn btn-primary" disabled={loading || savingLesson === lesson.id} onClick={() => checkAnswer(lesson)}>
                    {savingLesson === lesson.id ? t("Guardando…") : isDone ? t("Comprobar de nuevo") : t("Comprobar respuesta")}
                  </button>
                  <button className="btn" onClick={() => navigate(lesson)}>{t(lesson.targetLabel)}</button>
                  {result === "correct" && <span className="learning-feedback correct">{t(lesson.success)}</span>}
                  {result === "wrong" && <span className="learning-feedback wrong">{t("No todavía. Revisa la explicación y vuelve a intentarlo.")}</span>}
                  {isDone && result !== "correct" && <span className="learning-feedback correct">{t("Reto superado y guardado.")}</span>}
                </div>
              </article>
            );
          })}
        </div>
        <p className="learning-note">{t("El progreso se guarda localmente en la metadata SQLite de esta base (no está cifrada). La evidencia exportada no incluye datos personales ni filas de la base.")}</p>
      </div>
      {teacherLoginOpen && (
        <Modal
          title={t("Acceso docente")}
          onClose={() => { if (!teacherLoginBusy) setTeacherLoginOpen(false); }}
          footer={
            <>
              <button className="btn" type="button" disabled={teacherLoginBusy} onClick={() => setTeacherLoginOpen(false)}>{t("Cancelar")}</button>
              <button className="btn btn-primary" type="submit" form="teacher-login-form" disabled={teacherLoginBusy || !teacherPassword}>{t("Desbloquear")}</button>
            </>
          }
        >
          <form id="teacher-login-form" onSubmit={(event) => void unlockTeacher(event)}>
            <label className="field">
              <span>{t("Contraseña docente")}</span>
              <input className="input" type="password" autoComplete="current-password" autoFocus value={teacherPassword} onChange={(event) => setTeacherPassword(event.target.value)} aria-label={t("Contraseña docente")} />
            </label>
            {teacherLoginError && <p className="practice-error" role="alert">{teacherLoginError}</p>}
          </form>
        </Modal>
      )}
    </div>
  );
}
