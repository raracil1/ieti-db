import { numberLocale, t } from "../i18n";
import { useEffect, useState } from "react";
import { open, save } from "@tauri-apps/plugin-dialog";
import { api, errorText } from "../api";
import { notify } from "../toast";

const ACTIVITIES_KEY = "teacher.activities.v1";
const CURRENT_ACTIVITY_KEY = "teacher.activity.current.v1";

type ActivityPackage = {
  format: "ieti-db-activity";
  version: 1;
  id: string;
  title: string;
  objective: string;
  instructions: string;
  rubric: string;
  createdAt: string;
};

type EvidencePackage = {
  format: "ieti-db-evidence";
  version: 1;
  createdAt: string;
  quizzesCompleted: number;
  quizzesTotal: number;
  practiceCompleted: boolean;
};

function isActivity(value: unknown): value is ActivityPackage {
  if (typeof value !== "object" || value === null) return false;
  const item = value as Partial<ActivityPackage>;
  return item.format === "ieti-db-activity" && item.version === 1 &&
    typeof item.id === "string" && typeof item.title === "string" &&
    typeof item.objective === "string" && typeof item.instructions === "string" &&
    typeof item.rubric === "string" && typeof item.createdAt === "string";
}

function isEvidence(value: unknown): value is EvidencePackage {
  if (typeof value !== "object" || value === null) return false;
  const item = value as Partial<EvidencePackage>;
  return item.format === "ieti-db-evidence" && item.version === 1 &&
    typeof item.createdAt === "string" && typeof item.quizzesCompleted === "number" &&
    typeof item.quizzesTotal === "number" && typeof item.practiceCompleted === "boolean";
}

function parseActivities(value: unknown): ActivityPackage[] {
  if (typeof value !== "object" || value === null) return [];
  const items = (value as { activities?: unknown }).activities;
  return Array.isArray(items) ? items.filter(isActivity) : [];
}

export function TeacherMode({ onClose, onActivityChanged }: {
  onClose: () => void;
  onActivityChanged: (activity: { title: string; objective: string; instructions: string }) => void;
}) {
  const [activities, setActivities] = useState<ActivityPackage[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [objective, setObjective] = useState("");
  const [instructions, setInstructions] = useState("");
  const [rubric, setRubric] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [evidence, setEvidence] = useState<EvidencePackage | null>(null);

  useEffect(() => {
    let cancelled = false;
    api.getMetadata(ACTIVITIES_KEY)
      .then((value) => {
        if (cancelled) return;
        const saved = parseActivities(value);
        setActivities(saved);
        if (saved[0]) {
          setSelectedId(saved[0].id);
          setTitle(saved[0].title);
          setObjective(saved[0].objective);
          setInstructions(saved[0].instructions);
          setRubric(saved[0].rubric);
        }
      })
      .catch((error) => { if (!cancelled) notify(errorText(error), "error"); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  const saveActivity = async () => {
    if (!title.trim() || !objective.trim() || !instructions.trim()) {
      notify(t("Completa el título, el objetivo y las instrucciones."), "error");
      return;
    }
    const activity: ActivityPackage = {
      format: "ieti-db-activity",
      version: 1,
      id: selectedId ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      title: title.trim(),
      objective: objective.trim(),
      instructions: instructions.trim(),
      rubric: rubric.trim(),
      createdAt: new Date().toISOString(),
    };
    const next = activities.some((item) => item.id === activity.id)
      ? activities.map((item) => item.id === activity.id ? activity : item)
      : [...activities, activity];
    setBusy(true);
    try {
      await api.setMetadata(ACTIVITIES_KEY, { version: 1, activities: next });
      await api.setMetadata(CURRENT_ACTIVITY_KEY, activity);
      setActivities(next);
      setSelectedId(activity.id);
      onActivityChanged({ title: activity.title, objective: activity.objective, instructions: activity.instructions });
      notify(t("Actividad guardada en esta base de datos."), "success");
    } catch (error) {
      notify(errorText(error), "error");
    } finally {
      setBusy(false);
    }
  };

  const selectActivity = (activity: ActivityPackage) => {
    setSelectedId(activity.id);
    setTitle(activity.title);
    setObjective(activity.objective);
    setInstructions(activity.instructions);
    setRubric(activity.rubric);
  };

  const exportActivity = async () => {
    if (!title.trim() || !objective.trim() || !instructions.trim()) {
      notify(t("Guarda o completa una actividad antes de exportarla."), "error");
      return;
    }
    const item: ActivityPackage = {
      format: "ieti-db-activity", version: 1,
      id: selectedId ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      title: title.trim(), objective: objective.trim(), instructions: instructions.trim(),
      rubric: rubric.trim(), createdAt: new Date().toISOString(),
    };
    const path = await save({
      title: t("Exportar actividad didáctica"),
      defaultPath: `${item.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "actividad"}.ieti-actividad.json`,
      filters: [{ name: "Paquete Ieti-db", extensions: ["json"] }],
    });
    if (typeof path !== "string") return;
    try {
      await api.saveLearningFile(path, JSON.stringify(item, null, 2));
      notify(t("Paquete de actividad exportado. No contiene filas de la base de datos."), "success");
    } catch (error) { notify(errorText(error), "error"); }
  };

  const importFile = async () => {
    const path = await open({
      title: t("Importar actividad o evidencia de Ieti-db"),
      multiple: false,
      directory: false,
      filters: [{ name: "Archivos educativos Ieti-db", extensions: ["json"] }],
    });
    if (typeof path !== "string") return;
    setBusy(true);
    try {
      const parsed: unknown = JSON.parse(await api.readLearningFile(path));
      if (isActivity(parsed)) {
        const next = activities.some((item) => item.id === parsed.id)
          ? activities.map((item) => item.id === parsed.id ? parsed : item)
          : [...activities, parsed];
        await api.setMetadata(ACTIVITIES_KEY, { version: 1, activities: next });
        await api.setMetadata(CURRENT_ACTIVITY_KEY, parsed);
        setActivities(next);
        selectActivity(parsed);
        onActivityChanged({ title: parsed.title, objective: parsed.objective, instructions: parsed.instructions });
        setEvidence(null);
        notify(t("Actividad importada y guardada en esta base de datos."), "success");
      } else if (isEvidence(parsed)) {
        setEvidence(parsed);
        notify(t("Evidencia importada para revisión local."), "success");
      } else {
        throw new Error(t("El archivo no es un paquete de actividad ni una evidencia compatible de Ieti-db."));
      }
    } catch (error) {
      notify(errorText(error), "error");
    } finally {
      setBusy(false);
    }
  };

  const newActivity = () => {
    setSelectedId(null);
    setTitle("");
    setObjective("");
    setInstructions("");
    setRubric("");
  };

  return (
    <div className="teacher-mode">
      <style>{`
        .teacher-mode { padding: 20px; overflow-y: auto; flex: 1; min-height: 0; }
        .teacher-wrap { width: min(100%, 1040px); margin: 0 auto; }
        .teacher-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; margin-bottom: 14px; }
        .teacher-head h1 { margin: 0; font-size: 22px; }
        .teacher-head p { margin: 6px 0 0; color: var(--muted); }
        .teacher-layout { display: grid; grid-template-columns: minmax(230px, .65fr) minmax(340px, 1.35fr); gap: 14px; }
        .teacher-panel { min-width: 0; padding: 16px; border: 1px solid var(--border); border-radius: var(--radius); background: var(--bg-panel); }
        .teacher-panel h2 { margin: 0 0 12px; font-size: 16px; }
        .teacher-activities { display: grid; gap: 6px; max-height: 280px; overflow: auto; }
        .teacher-activity { width: 100%; padding: 9px 10px; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--bg-elev); color: var(--text); text-align: left; cursor: pointer; }
        .teacher-activity.active { border-color: var(--accent); background: var(--accent-soft); }
        .teacher-field { display: grid; gap: 5px; margin: 10px 0; }
        .teacher-field span { color: var(--muted); font-size: 12px; font-weight: 600; }
        .teacher-field textarea { min-height: 74px; resize: vertical; }
        .teacher-field textarea.teacher-tall { min-height: 120px; }
        .teacher-actions { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 12px; }
        .teacher-evidence { margin-top: 14px; padding: 12px; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--bg-elev); }
        .teacher-note { color: var(--muted); font-size: 12px; line-height: 1.5; }
        @media (max-width: 760px) { .teacher-mode { padding: 12px; } .teacher-layout { grid-template-columns: 1fr; } }
      `}</style>
      <div className="teacher-wrap">
        <header className="teacher-head">
          <div><h1>{t("Modo docente")}</h1><p>{t("Prepara fichas y revisa evidencias locales, sin enviar datos a ningún servicio.")}</p></div>
          <button className="btn" onClick={onClose}>{t("Volver a Aprender")}</button>
        </header>
        <div className="teacher-layout">
          <section className="teacher-panel">
            <h2>{t("Actividades guardadas")}</h2>
            {loading ? <p className="teacher-note">{t("Cargando…")}</p> : activities.length === 0 ? <p className="teacher-note">{t("Aún no hay actividades guardadas.")}</p> : (
              <div className="teacher-activities">
                {activities.map((activity) => (
                  <button key={activity.id} className={`teacher-activity ${selectedId === activity.id ? "active" : ""}`} onClick={() => selectActivity(activity)}>
                    <strong>{activity.title}</strong><br /><span className="teacher-note">{activity.objective}</span>
                  </button>
                ))}
              </div>
            )}
            <div className="teacher-actions">
              <button className="btn btn-sm" onClick={newActivity}>{t("Nueva actividad")}</button>
              <button className="btn btn-sm" onClick={importFile} disabled={busy}>{t("Importar JSON")}</button>
            </div>
            {evidence && (
              <div className="teacher-evidence" aria-live="polite">
                <strong>{t("Evidencia importada")}</strong>
                <p className="teacher-note">{t("Cuestionarios:")} {evidence.quizzesCompleted.toLocaleString(numberLocale())} {t("de")} {evidence.quizzesTotal.toLocaleString(numberLocale())}{t(". Práctica SQL:")} {evidence.practiceCompleted ? t("superada") : t("pendiente")}.</p>
                <p className="teacher-note">{t("Fecha de exportación:")} {new Date(evidence.createdAt).toLocaleString(numberLocale())}</p>
                <p className="teacher-note">{t("El archivo no incluye nombre, ruta de base de datos, respuestas ni filas.")}</p>
              </div>
            )}
          </section>
          <section className="teacher-panel">
            <h2>{t("Diseñar ficha didáctica")}</h2>
            <label className="teacher-field"><span>{t("Título")}</span><input className="input" value={title} onChange={(event) => setTitle(event.target.value)} placeholder={t("p. ej. Consulta de notas por ciclo")} /></label>
            <label className="teacher-field"><span>{t("Objetivo")}</span><input className="input" value={objective} onChange={(event) => setObjective(event.target.value)} placeholder={t("Qué debe aprender el grupo")} /></label>
            <label className="teacher-field"><span>{t("Instrucciones")}</span><textarea className="input teacher-tall" value={instructions} onChange={(event) => setInstructions(event.target.value)} placeholder={t("Pasos y recursos necesarios")} /></label>
            <label className="teacher-field"><span>{t("Criterios de evaluación (opcional)")}</span><textarea className="input" value={rubric} onChange={(event) => setRubric(event.target.value)} placeholder={t("Rúbrica, requisitos o criterios observables")} /></label>
            <p className="teacher-note">{t("La actividad se guarda como metadata de esta base. Al exportarla, solo se incluyen las instrucciones y la rúbrica; no se adjuntan tablas, filas ni datos personales.")}</p>
            <div className="teacher-actions">
              <button className="btn btn-primary" onClick={saveActivity} disabled={busy}>{busy ? t("Guardando…") : t("Guardar actividad")}</button>
              <button className="btn" onClick={exportActivity}>{t("Exportar ficha JSON")}</button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
