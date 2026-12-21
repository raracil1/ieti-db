import { numberLocale, t } from "../i18n";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api, errorText } from "../api";
import { notify } from "../toast";
import type { CellValue, ColumnInfo, DatabaseInfo, ForeignKeyInfo, QueryResult } from "../types";
import { isBlob } from "../types";
import {
  IconChevronLeft,
  IconChevronRight,
  IconEdit,
  IconPlus,
  IconRefresh,
  IconSpinner,
} from "../icons";

const METADATA_KEY = "forms.v1";
const ROW_LIMIT = 500;

interface FormFieldConfig {
  name: string;
  label: string;
  enabled: boolean;
}

interface FormConfig {
  id: string;
  table: string;
  title: string;
  fields: FormFieldConfig[];
}

interface FormsViewProps {
  db: DatabaseInfo;
}

// Estas operaciones forman parte del contrato de metadata que comparte api.ts.
const formsApi = api as typeof api & {
  getMetadata: (key: string) => Promise<unknown>;
  setMetadata: (key: string, value: unknown) => Promise<void>;
};

function newFormId() {
  return `form-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function readForms(value: unknown): FormConfig[] {
  if (!Array.isArray(value)) return [];
  const parsed: FormConfig[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const raw = item as Partial<FormConfig>;
    if (typeof raw.id !== "string" || typeof raw.table !== "string") continue;
    const fields = Array.isArray(raw.fields)
      ? raw.fields.flatMap((field) => {
          if (!field || typeof field !== "object") return [];
          const f = field as Partial<FormFieldConfig>;
          if (typeof f.name !== "string") return [];
          return [{
            name: f.name,
            label: typeof f.label === "string" ? f.label : f.name,
            enabled: f.enabled !== false,
          }];
        })
      : [];
    parsed.push({
      id: raw.id,
      table: raw.table,
      title: typeof raw.title === "string" && raw.title.trim() ? raw.title : "Formulario",
      fields,
    });
  }
  return parsed;
}

function displayValue(value: CellValue | undefined): string {
  if (value == null) return "";
  if (isBlob(value)) return value.preview;
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function numericType(type: string) {
  return /INT|REAL|FLOA|DOUB|NUM|DEC/i.test(type);
}

function booleanType(type: string) {
  return /BOOL/i.test(type);
}

function moveItem<T>(items: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) return items;
  const next = items.slice();
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

export function FormsView({ db }: FormsViewProps) {
  const tables = useMemo(() => db.tables.filter((table) => table.kind === "table"), [db.tables]);
  const [forms, setForms] = useState<FormConfig[]>([]);
  const [selectedTable, setSelectedTable] = useState(tables[0]?.name ?? "");
  const [selectedFormId, setSelectedFormId] = useState("");
  const [columns, setColumns] = useState<ColumnInfo[]>([]);
  const [foreignKeys, setForeignKeys] = useState<ForeignKeyInfo[]>([]);
  const [relationOptions, setRelationOptions] = useState<Record<string, Array<{ value: string; label: string }>>>({});
  const [rowsResult, setRowsResult] = useState<QueryResult | null>(null);
  const [currentIndex, setCurrentIndex] = useState(-1);
  const [values, setValues] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [savingConfig, setSavingConfig] = useState(false);
  const [savingRecord, setSavingRecord] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  const activeTable = tables.find((table) => table.name === selectedTable) ?? null;
  const tableForms = forms.filter((form) => form.table === selectedTable);
  const activeForm = tableForms.find((form) => form.id === selectedFormId) ?? tableForms[0] ?? null;
  const activeFields = activeForm?.fields ?? [];
  const rowIdsAvailable = Boolean(activeTable?.hasRowid && rowsResult?.rowIds);
  const isNew = currentIndex < 0;
  const currentRow = !isNew ? rowsResult?.rows[currentIndex] : undefined;
  const totalLoaded = rowsResult?.rows.length ?? 0;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setForms([]);
    setDirty(false);
    setSelectedTable((current) => tables.some((table) => table.name === current) ? current : tables[0]?.name ?? "");
    setSelectedFormId("");
    setColumns([]);
    setForeignKeys([]);
    setRelationOptions({});
    setRowsResult(null);
    setCurrentIndex(-1);
    setValues({});

    void (async () => {
      try {
        const metadata = await formsApi.getMetadata(METADATA_KEY);
        if (cancelled) return;
        const knownTables = new Set(tables.map((table) => table.name));
        const saved = readForms(metadata).filter((form) => knownTables.has(form.table));
        const next = saved.slice();
        for (const table of tables) {
          if (!next.some((form) => form.table === table.name)) {
            next.push({
              id: newFormId(),
              table: table.name,
              title: `Formulario de ${table.name}`,
              fields: [],
            });
          }
        }
        setForms(next);
        setDirty(next.length !== saved.length);
        const initial = next.find((form) => form.table === (tables[0]?.name ?? ""));
        setSelectedFormId(initial?.id ?? "");
      } catch (error) {
        if (!cancelled) notify(`No se pudieron cargar los formularios: ${errorText(error)}`, "error");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [db.path, tables]);

  const loadRows = useCallback(async () => {
    if (!selectedTable) {
      setRowsResult(null);
      return null;
    }
    const result = await api.fetchRows(selectedTable, ROW_LIMIT, 0, null, null, "asc");
    setRowsResult(result);
    return result;
  }, [selectedTable]);

  useEffect(() => {
    let cancelled = false;
    setColumns([]);
    setForeignKeys([]);
    setRelationOptions({});
    setRowsResult(null);
    setCurrentIndex(-1);
    setValues({});
    if (!selectedTable) return () => { cancelled = true; };

    setLoading(true);
    void Promise.all([
      api.listTableColumns(selectedTable),
      api.fetchRows(selectedTable, ROW_LIMIT, 0, null, null, "asc"),
      api.listForeignKeys(selectedTable),
    ])
      .then(([tableColumns, result, keys]) => {
        if (cancelled) return;
        setColumns(tableColumns);
        setRowsResult(result);
        setForeignKeys(keys);
      })
      .catch((error: unknown) => {
        if (!cancelled) notify(errorText(error), "error");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
    });
    return () => { cancelled = true; };
  }, [selectedTable]);

  useEffect(() => {
    let cancelled = false;
    if (foreignKeys.length === 0) {
      setRelationOptions({});
      return () => { cancelled = true; };
    }
    void Promise.all(foreignKeys.map(async (foreignKey) => {
      const [parentColumns, result] = await Promise.all([
        api.listTableColumns(foreignKey.table),
        api.fetchRows(foreignKey.table, ROW_LIMIT, 0, null, null, "asc"),
      ]);
      const target = foreignKey.to ?? parentColumns.find((column) => column.pk > 0)?.name ?? "";
      const displayColumn = parentColumns.find((column) => column.name !== target && /nombre|name|titulo|title|codigo|code/i.test(column.name))
        ?? parentColumns.find((column) => column.name !== target)
        ?? parentColumns.find((column) => column.name === target);
      const targetIndex = result.columns.indexOf(target);
      const displayIndex = displayColumn ? result.columns.indexOf(displayColumn.name) : targetIndex;
      const options = result.rows.flatMap((row) => {
        const key = row[targetIndex];
        if (key == null || targetIndex < 0) return [];
        const value = displayValue(key);
        const label = displayIndex >= 0 ? displayValue(row[displayIndex]) : value;
        return [{ value, label: label && label !== value ? `${label} · ${value}` : value }];
      });
      return [foreignKey.from, options] as const;
    })).then((entries) => {
      if (!cancelled) setRelationOptions(Object.fromEntries(entries));
    }).catch((error: unknown) => {
      if (!cancelled) notify(`No se pudieron cargar las opciones relacionadas: ${errorText(error)}`, "error");
    });
    return () => { cancelled = true; };
  }, [foreignKeys]);

  useEffect(() => {
    if (!selectedTable || columns.length === 0) return;
    let changed = false;
    const nextForms = forms.map((form) => {
      if (form.table !== selectedTable) return form;
      const current = new Map(form.fields.map((field) => [field.name, field]));
      const nextFields = columns.map((column) => current.get(column.name) ?? {
        name: column.name,
        label: column.name,
        enabled: true,
      });
      const needsUpdate = nextFields.length !== form.fields.length || nextFields.some((field, index) => field.name !== form.fields[index]?.name);
      if (!needsUpdate) return form;
      changed = true;
      return { ...form, fields: nextFields };
    });
    if (changed) {
      setForms(nextForms);
      setDirty(true);
    }
  }, [columns, forms, selectedTable]);

  useEffect(() => {
    if (!tableForms.length) {
      setSelectedFormId("");
      return;
    }
    if (!tableForms.some((form) => form.id === selectedFormId)) setSelectedFormId(tableForms[0].id);
  }, [selectedTable, tableForms, selectedFormId]);

  const updateActiveForm = (update: (form: FormConfig) => FormConfig) => {
    if (!activeForm) return;
    setForms((previous) => previous.map((form) => form.id === activeForm.id ? update(form) : form));
    setDirty(true);
  };

  const saveMetadata = async () => {
    setSavingConfig(true);
    try {
      await formsApi.setMetadata(METADATA_KEY, forms);
      setDirty(false);
      notify(t("Configuración de formularios guardada"), "success");
    } catch (error) {
      notify(`No se pudo guardar la configuración: ${errorText(error)}`, "error");
    } finally {
      setSavingConfig(false);
    }
  };

  const createForm = () => {
    if (!selectedTable) return;
    const form: FormConfig = {
      id: newFormId(),
      table: selectedTable,
      title: `Formulario ${tableForms.length + 1} de ${selectedTable}`,
      fields: columns.map((column) => ({ name: column.name, label: column.name, enabled: true })),
    };
    setForms((previous) => [...previous, form]);
    setSelectedFormId(form.id);
    setCurrentIndex(-1);
    setValues({});
    setDirty(true);
    notify(t("Formulario creado"), "success");
  };

  const beginRecord = (index: number) => {
    if (!rowsResult || index < 0 || index >= rowsResult.rows.length) return;
    const row = rowsResult.rows[index];
    const nextValues: Record<string, string> = {};
    rowsResult.columns.forEach((name, columnIndex) => {
      nextValues[name] = displayValue(row[columnIndex]);
    });
    setValues(nextValues);
    setCurrentIndex(index);
  };

  const startNew = () => {
    const nextValues: Record<string, string> = {};
    for (const column of columns) nextValues[column.name] = "";
    setValues(nextValues);
    setCurrentIndex(-1);
  };

  const columnByName = useMemo(() => new Map(columns.map((column) => [column.name, column])), [columns]);
  const primaryKeyCount = columns.filter((column) => column.pk > 0).length;
  const generatedPrimaryKey = (column: ColumnInfo) =>
    Boolean(activeTable?.hasRowid) &&
    primaryKeyCount === 1 &&
    column.pk > 0 &&
    column.type.trim().toUpperCase() === "INTEGER";

  const parseFieldValue = (column: ColumnInfo, raw: string): CellValue => {
    if (raw.trim() === "") return column.notnull ? "" : null;
    if (booleanType(column.type)) return raw === "true" || raw === "1";
    if (numericType(column.type)) {
      const normalized = raw.trim().replace(",", ".");
      const number = Number(normalized);
      if (!Number.isFinite(number)) throw new Error(`«${column.name}» debe ser un número válido.`);
      if (/INT/i.test(column.type) && !Number.isInteger(number)) {
        throw new Error(`«${column.name}» debe ser un número entero.`);
      }
      return number;
    }
    return raw;
  };

  const saveRecord = async () => {
    if (!activeTable || !activeForm || savingRecord) return;
    setSavingRecord(true);
    try {
      const writableFields = activeFields.filter((field) => {
        if (!field.enabled) return false;
        const column = columnByName.get(field.name);
        return Boolean(column) && (column!.pk === 0 || (isNew && !generatedPrimaryKey(column!)));
      });
      const submitted: Record<string, CellValue> = {};
      for (const field of writableFields) {
        const column = columnByName.get(field.name);
        if (!column) continue;
        const raw = values[field.name] ?? "";
        if ((column.notnull || (isNew && column.pk > 0 && !generatedPrimaryKey(column))) && raw.trim() === "") {
          throw new Error(`Completa «${field.label}»: este campo es obligatorio.`);
        }
        submitted[field.name] = parseFieldValue(column, raw);
      }

      if (isNew) {
        const insertedRowId = await api.insertRow(selectedTable, submitted);
        const refreshed = await loadRows();
        if (refreshed?.rowIds) {
          const insertedIndex = refreshed.rowIds.findIndex((id) => id === insertedRowId);
          if (insertedIndex >= 0) beginRecord(insertedIndex);
          else if (refreshed.rows.length) beginRecord(0);
        }
        notify(t("Registro guardado"), "success");
      } else {
        const rowId = rowsResult?.rowIds?.[currentIndex];
        if (rowId == null || !rowIdsAvailable) {
          throw new Error("Esta tabla no permite localizar el registro para actualizarlo. Puedes crear registros, pero no editar los existentes.");
        }
        for (const field of writableFields) {
          if (Object.prototype.hasOwnProperty.call(submitted, field.name)) {
            await api.updateCell(selectedTable, rowId, field.name, submitted[field.name]);
          }
        }
        const selected = currentIndex;
        const refreshed = await loadRows();
        if (refreshed?.rows[selected]) beginRecord(selected);
        notify(t("Cambios guardados"), "success");
      }
    } catch (error) {
      notify(errorText(error), "error");
    } finally {
      setSavingRecord(false);
    }
  };

  const renameForm = (title: string) => updateActiveForm((form) => ({ ...form, title }));

  return (
    <div className="structure">
      <div className="content-head">
        <div className="content-title">
          <IconEdit />
          <span className="content-name">{t("Formularios")}</span>
          <span className="badge">{t("para aprender")}</span>
        </div>
        <div className="tabs">
          <button className="tab tab-active" type="button">{t("Diseñar y rellenar")}</button>
        </div>
      </div>

      {tables.length === 0 ? (
        <div className="loading">
          <strong>{t("No hay tablas todavía")}</strong>
          <span className="muted">{t("Crea una tabla para empezar a diseñar formularios.")}</span>
        </div>
      ) : (
        <div className="structure-scroll" style={{ gap: 14 }}>
          <div className="panel" style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <label className="field" style={{ margin: 0, minWidth: 190, flex: "0 1 240px" }}>
              <span>{t("1. Elige una tabla")}</span>
              <select className="select" value={selectedTable} onChange={(event) => setSelectedTable(event.target.value)}>
                {tables.map((table) => <option key={table.name} value={table.name}>{table.name}</option>)}
              </select>
            </label>
            <label className="field" style={{ margin: 0, minWidth: 190, flex: "0 1 260px" }}>
              <span>{t("Formulario")}</span>
              <select
                className="select"
                value={activeForm?.id ?? ""}
                onChange={(event) => {
                  setSelectedFormId(event.target.value);
                  setCurrentIndex(-1);
                  setValues({});
                }}
              >
                {tableForms.map((form) => <option key={form.id} value={form.id}>{form.title}</option>)}
              </select>
            </label>
            <div style={{ display: "flex", gap: 8, marginLeft: "auto", alignItems: "center" }}>
              <button className="btn btn-sm" type="button" onClick={createForm}><IconPlus /> {t("Crear formulario")}</button>
              <button className="btn btn-sm btn-primary" type="button" disabled={!dirty || savingConfig} onClick={saveMetadata}>
                {savingConfig ? <IconSpinner /> : null} {savingConfig ? t("Guardando…") : t("Guardar diseño")}
              </button>
            </div>
          </div>

          {!activeForm ? (
            <div className="panel muted">{t("Cargando la configuración del formulario…")}</div>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "minmax(280px, 0.95fr) minmax(320px, 1.05fr)", gap: 14, alignItems: "start" }}>
              <section className="panel" style={{ minWidth: 0 }}>
                <div className="panel-head">
                  <h3>{t("2. Diseña el formulario")}</h3>
                  <span className="badge">{activeFields.filter((field) => field.enabled).length} {t("campos")}</span>
                </div>
                <p className="hint" style={{ marginTop: -4, marginBottom: 12 }}>
                  {t("Cambia el nombre y arrastra los campos para ordenarlos. Desmarca los que no quieras mostrar.")}
                </p>
                <label className="field">
                  <span>{t("Nombre del formulario")}</span>
                  <input className="input" value={activeForm.title} onChange={(event) => renameForm(event.target.value)} placeholder={t("p. ej. Ficha del alumno")} />
                </label>
                <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
                  {activeFields.map((field, index) => {
                    const column = columnByName.get(field.name);
                    const primaryKey = (column?.pk ?? 0) > 0;
                    const generatedKey = column ? generatedPrimaryKey(column) : false;
                    return (
                      <div
                        key={field.name}
                        draggable
                        onDragStart={() => setDragIndex(index)}
                        onDragOver={(event) => event.preventDefault()}
                        onDrop={(event) => {
                          event.preventDefault();
                          if (dragIndex === null) return;
                          updateActiveForm((form) => ({ ...form, fields: moveItem(form.fields, dragIndex, index) }));
                          setDragIndex(null);
                        }}
                        onDragEnd={() => setDragIndex(null)}
                        style={{
                          display: "grid", gridTemplateColumns: "22px 24px minmax(80px, 1fr) minmax(90px, 1fr) auto",
                          gap: 8, alignItems: "center", padding: "8px 9px", border: "1px solid var(--border)",
                          borderRadius: "var(--radius-sm)", background: dragIndex === index ? "var(--accent-soft)" : "var(--bg)",
                          opacity: dragIndex === index ? 0.65 : 1,
                        }}
                      >
                        <span aria-label={t("Arrastrar para ordenar")} title={t("Arrastra para cambiar el orden")} style={{ cursor: "grab", color: "var(--faint)", userSelect: "none" }}>⠿</span>
                        <input type="checkbox" checked={field.enabled} disabled={Boolean(primaryKey && !generatedKey)} aria-label={t("Show {field}", { field: field.name })} onChange={(event) => updateActiveForm((form) => ({
                          ...form,
                          fields: form.fields.map((item) => item.name === field.name ? { ...item, enabled: event.target.checked } : item),
                        }))} />
                        <span className="mono" title={field.name} style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{field.name}</span>
                        <input
                          className="input"
                          aria-label={t("Label for {field}", { field: field.name })}
                          value={field.label}
                          onChange={(event) => updateActiveForm((form) => ({
                            ...form,
                            fields: form.fields.map((item) => item.name === field.name ? { ...item, label: event.target.value } : item),
                          }))}
                          placeholder={t("Etiqueta")}
                        />
                        {primaryKey ? <span className="badge badge-accent" title={generatedKey ? t("The database assigns this key automatically") : t("Enter this key when creating a record")}>{generatedKey ? t("PK · automática") : t("PK · obligatoria")}</span> : <span className="badge">{column?.type || "ANY"}</span>}
                      </div>
                    );
                  })}
                  {activeFields.length === 0 && <p className="hint">{t("Esta tabla no tiene campos. Actualiza la vista o revisa su estructura.")}</p>}
                </div>
              </section>

              <section className="panel" style={{ minWidth: 0 }}>
                <div className="panel-head" style={{ gap: 8, flexWrap: "wrap" }}>
                  <h3>{t("3. Prueba el formulario")}</h3>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, marginLeft: "auto" }}>
                    <button className="icon-btn icon-btn-sm" type="button" title={t("Registro anterior")} disabled={isNew || currentIndex <= 0} onClick={() => beginRecord(currentIndex - 1)}><IconChevronLeft /></button>
                    <span className="pager-page" style={{ minWidth: 82, fontSize: 12 }}>
                      {isNew ? t("Nuevo") : `${(currentIndex + 1).toLocaleString(numberLocale())} / ${totalLoaded.toLocaleString(numberLocale())}`}
                    </span>
                    <button className="icon-btn icon-btn-sm" type="button" title={t("Registro siguiente")} disabled={isNew || currentIndex >= totalLoaded - 1} onClick={() => beginRecord(currentIndex + 1)}><IconChevronRight /></button>
                  </div>
                </div>
                <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 12, flexWrap: "wrap" }}>
                  <button className={`btn btn-sm ${isNew ? "btn-primary" : ""}`} type="button" onClick={startNew}><IconPlus /> {t("Nuevo registro")}</button>
                  {isNew && totalLoaded > 0 && (
                    <button className="btn btn-sm" type="button" onClick={() => beginRecord(0)}>{t("Cargar primer registro")}</button>
                  )}
                  <button className="icon-btn icon-btn-sm" type="button" title={t("Volver a cargar registros")} disabled={loading} onClick={() => {
                    setLoading(true);
                    void loadRows().catch((error: unknown) => notify(errorText(error), "error")).finally(() => setLoading(false));
                  }}>{loading ? <IconSpinner /> : <IconRefresh />}</button>
                  <span className="hint" style={{ margin: 0 }}>{totalLoaded.toLocaleString(numberLocale())} {t("registro(s) cargados")}{rowsResult?.truncated ? t(" · showing up to {limit}", { limit: ROW_LIMIT.toLocaleString(numberLocale()) }) : ""}</span>
                </div>

                {!rowIdsAvailable && !isNew && (
                  <div className="badge badge-warn" style={{ display: "flex", whiteSpace: "normal", padding: "8px 10px", marginBottom: 12 }}>
                    {t("Esta tabla no ofrece un identificador de fila. Puedes recorrer los datos, pero no guardar cambios en registros existentes.")}
                  </div>
                )}

                {loading && !rowsResult ? (
                  <div className="loading" style={{ minHeight: 180 }}><IconSpinner /><span style={{ fontSize: 13 }}>{t("Cargando registros…")}</span></div>
                ) : (
                  <form onSubmit={(event) => { event.preventDefault(); void saveRecord(); }}>
                    <div style={{ display: "flex", flexDirection: "column", gap: 11 }}>
                      {activeFields.filter((field) => field.enabled).map((field) => {
                        const column = columnByName.get(field.name);
                        if (!column) return null;
                        const primaryKey = column.pk > 0;
                        const generatedKey = generatedPrimaryKey(column);
                        const readOnly = (!isNew && primaryKey) || (isNew && generatedKey) || (!isNew && !rowIdsAvailable);
                        const foreignKey = foreignKeys.find((key) => key.from === field.name);
                        const options = foreignKey ? relationOptions[field.name] ?? [] : [];
                        const currentValue = values[field.name] ?? "";
                        const blob = currentRow?.[rowsResult?.columns.indexOf(field.name) ?? -1];
                        const isBlobField = blob !== undefined && isBlob(blob);
                        return (
                          <label className="field" key={field.name} style={{ marginBottom: 0 }}>
                            <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                              {field.label || field.name}{column.notnull ? <b style={{ color: "var(--danger)" }} title={t("Obligatorio")}>*</b> : null}
                              <span className="hint" style={{ margin: 0 }}>{column.type || "ANY"}{primaryKey ? generatedKey ? t(" · clave automática") : t(" · clave primaria requerida") : ""}</span>
                              {foreignKey && <span className="badge" title={t("Este campo enlaza con otra tabla")}>→ {foreignKey.table}</span>}
                            </span>
                            {foreignKey ? (
                              <select
                                className="select"
                                value={currentValue}
                                disabled={readOnly}
                                required={column.notnull}
                                onChange={(event) => setValues((previous) => ({ ...previous, [field.name]: event.target.value }))}
                              >
                                <option value="">{column.notnull ? t("Selecciona un registro…") : t("Sin relación (NULL)")}</option>
                                {currentValue && !options.some((option) => option.value === currentValue) && (
                                  <option value={currentValue}>{currentValue} {t("· registro no encontrado")}</option>
                                )}
                                {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                              </select>
                            ) : booleanType(column.type) ? (
                              <select
                                className="select"
                                value={values[field.name] ?? ""}
                                disabled={readOnly}
                                onChange={(event) => setValues((previous) => ({ ...previous, [field.name]: event.target.value }))}
                              >
                                {!column.notnull && <option value="">{t("Sin valor (NULL)")}</option>}
                                <option value="true">{t("Sí")}</option>
                                <option value="false">{t("No")}</option>
                              </select>
                            ) : (
                              <input
                                className="input"
                                type="text"
                                inputMode={numericType(column.type) ? "decimal" : undefined}
                                value={values[field.name] ?? ""}
                                readOnly={readOnly || isBlobField}
                                disabled={readOnly}
                                placeholder={generatedKey && isNew ? t("Lo asigna la base de datos") : isBlobField ? t("Contenido binario; solo lectura") : column.defaultValue ? t("Por defecto: {value}", { value: column.defaultValue }) : t("Escribe aquí…")}
                                onChange={(event) => setValues((previous) => ({ ...previous, [field.name]: event.target.value }))}
                              />
                            )}
                          </label>
                        );
                      })}
                      {activeFields.every((field) => !field.enabled) && <p className="hint">{t("Activa al menos un campo para ver el formulario.")}</p>}
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 16, paddingTop: 12, borderTop: "1px solid var(--border)" }}>
                      <button className="btn btn-primary" type="submit" disabled={savingRecord || (!isNew && !rowIdsAvailable)}>
                        {savingRecord ? <IconSpinner /> : null}{savingRecord ? t("Guardando…") : isNew ? t("Guardar registro") : t("Guardar cambios")}
                      </button>
                      {!isNew && !rowIdsAvailable && <span className="hint" style={{ margin: 0 }}>{t("No se puede editar este registro.")}</span>}
                    </div>
                  </form>
                )}

                {!loading && rowsResult?.rows.length === 0 && !isNew && (
                  <p className="hint" style={{ marginTop: 12 }}>{t("Aún no hay registros. Pulsa «Nuevo registro» para añadir el primero.")}</p>
                )}
              </section>
            </div>
          )}
          <p className="hint" style={{ textAlign: "center" }}>
            {t("Consejo: el diseño se guarda en la metadata de esta base de datos. Los campos marcados PK se completan con la base de datos y no se pueden cambiar aquí.")}
          </p>
        </div>
      )}
    </div>
  );
}
