import { t } from "../i18n";
import { useState } from "react";
import { api, errorText } from "../api";
import { SQL_TYPES } from "../format";
import { notify } from "../toast";
import { IconPlus, IconTrash } from "../icons";
import { Modal } from "./Modal";

interface DraftColumn {
  name: string;
  type: string;
  primaryKey: boolean;
  autoincrement: boolean;
  notnull: boolean;
  unique: boolean;
  def: string;
}

function emptyColumn(name = ""): DraftColumn {
  return {
    name,
    type: "TEXT",
    primaryKey: false,
    autoincrement: false,
    notnull: false,
    unique: false,
    def: "",
  };
}

function toDef(c: DraftColumn) {
  return {
    name: c.name.trim(),
    type: c.type,
    notnull: c.notnull,
    primaryKey: c.primaryKey,
    autoincrement: c.autoincrement && c.type === "INTEGER" && c.primaryKey,
    unique: c.unique,
    default: c.def.trim() ? c.def.trim() : null,
  };
}

function ColumnFields({
  c,
  onChange,
  singlePk,
}: {
  c: DraftColumn;
  onChange: (patch: Partial<DraftColumn>) => void;
  singlePk: boolean;
}) {
  return (
    <>
      <input
        className="input col-name"
        placeholder={t("nombre")}
        value={c.name}
        onChange={(e) => onChange({ name: e.target.value })}
      />
      <select
        className="select col-type"
        value={c.type}
        onChange={(e) => onChange({ type: e.target.value })}
      >
        {SQL_TYPES.map((t) => (
          <option key={t} value={t}>
            {t}
          </option>
        ))}
        <option value="">{t("ANY")}</option>
      </select>
      {singlePk && (
        <label className="check" title={t("Clave primaria")}>
          <input
            type="checkbox"
            checked={c.primaryKey}
            onChange={(e) =>
              onChange({ primaryKey: e.target.checked, autoincrement: c.autoincrement && e.target.checked })
            }
          />
          {t("PK")}
        </label>
      )}
      {c.primaryKey && c.type === "INTEGER" && (
        <label className="check" title={t("AUTOINCREMENT")}>
          <input
            type="checkbox"
            checked={c.autoincrement}
            onChange={(e) => onChange({ autoincrement: e.target.checked })}
          />
          {t("AUTOINC")}
        </label>
      )}
      <label className="check" title={t("NOT NULL")}>
        <input
          type="checkbox"
          checked={c.notnull}
          onChange={(e) => onChange({ notnull: e.target.checked })}
        />
        {t("NN")}
      </label>
      <label className="check" title={t("UNIQUE")}>
        <input
          type="checkbox"
          checked={c.unique}
          onChange={(e) => onChange({ unique: e.target.checked })}
        />
        {t("UQ")}
      </label>
      <input
        className="input col-def"
        placeholder={t("DEFAULT expr (opc.)")}
        value={c.def}
        title={t("Expresión SQL opcional, p. ej. 0, 'x', CURRENT_TIMESTAMP, (date('now'))")}
        onChange={(e) => onChange({ def: e.target.value })}
      />
    </>
  );
}

interface NewTableDialogProps {
  onClose: () => void;
  onDone: (tableName: string) => Promise<void> | void;
}

export function NewTableDialog({ onClose, onDone }: NewTableDialogProps) {
  const [name, setName] = useState("");
  const [cols, setCols] = useState<DraftColumn[]>([
    { ...emptyColumn("id"), type: "INTEGER", primaryKey: true, autoincrement: true },
    emptyColumn("nombre"),
  ]);
  const [busy, setBusy] = useState(false);
  const pkCount = cols.filter((c) => c.primaryKey).length;

  const update = (i: number, patch: Partial<DraftColumn>) =>
    setCols((cs) => cs.map((c, j) => (j === i ? { ...c, ...patch } : c)));

  const submit = async () => {
    setBusy(true);
    try {
      await api.createTable({ name: name.trim(), columns: cols.map(toDef) });
      notify(`Tabla «${name.trim()}» creada`, "success");
      await onDone(name.trim());
    } catch (e) {
      notify(errorText(e), "error");
      setBusy(false);
    }
  };

  const valid =
    name.trim() && cols.length > 0 && cols.every((c) => c.name.trim()) && !busy;

  return (
    <Modal
      wide
      title={t("Nueva tabla")}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            {t("Cancelar")}
          </button>
          <button className="btn btn-primary" disabled={!valid} onClick={submit}>
            {t("Crear tabla")}
          </button>
        </>
      }
    >
      <label className="field">
        <span>{t("Nombre de la tabla")}</span>
        <input
          className="input"
          autoFocus
          placeholder={t("p. ej. clientes")}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>

      <div className="columns-editor">
        <div className="columns-head">
          <span>{t("Columnas")}</span>
          <button className="btn btn-sm" onClick={() => setCols((cs) => [...cs, emptyColumn()])}>
            <IconPlus />
            {t("Añadir columna")}
          </button>
        </div>
        {cols.map((c, i) => (
          <div className="columns-row" key={i}>
            <ColumnFields c={c} onChange={(p) => update(i, p)} singlePk={true} />
            <button
              className="icon-btn"
              title={t("Quitar columna")}
              disabled={cols.length === 1}
              onClick={() => setCols((cs) => cs.filter((_, j) => j !== i))}
            >
              <IconTrash />
            </button>
          </div>
        ))}
        <p className="hint">
          {pkCount > 1
            ? t("Varias columnas PK: se creará una clave primaria compuesta.")
            : t("PK = clave primaria · NN = NOT NULL · UQ = UNIQUE · AUTOINC solo con INTEGER PK.")}
        </p>
      </div>
    </Modal>
  );
}

interface AddColumnDialogProps {
  table: string;
  onClose: () => void;
  onDone: () => Promise<void> | void;
}

export function AddColumnDialog({ table, onClose, onDone }: AddColumnDialogProps) {
  const [c, setC] = useState<DraftColumn>(emptyColumn());
  const submit = async () => {
    try {
      await api.addColumn(table, toDef(c));
      notify(t("Columna añadida"), "success");
      await onDone();
    } catch (e) {
      notify(errorText(e), "error");
    }
  };
  return (
    <Modal
      title={`Añadir columna a «${table}»`}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            {t("Cancelar")}
          </button>
          <button className="btn btn-primary" disabled={!c.name.trim()} onClick={submit}>
            {t("Añadir columna")}
          </button>
        </>
      }
    >
      <div className="columns-row columns-row-modal">
        <ColumnFields c={c} onChange={(p) => setC((x) => ({ ...x, ...p }))} singlePk={false} />
      </div>
      <p className="hint">
        {t("Las columnas NOT NULL necesitan un DEFAULT para tablas con datos. No se pueden añadir\n        columnas PK a una tabla existente.")}
      </p>
    </Modal>
  );
}

interface CreateIndexDialogProps {
  table: string;
  columns: string[];
  onClose: () => void;
  onDone: () => Promise<void> | void;
}

export function CreateIndexDialog({ table, columns, onClose, onDone }: CreateIndexDialogProps) {
  const [name, setName] = useState("");
  const [unique, setUnique] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);

  const toggle = (col: string) =>
    setPicked((p) => (p.includes(col) ? p.filter((x) => x !== col) : [...p, col]));

  const submit = async () => {
    try {
      await api.createIndex(table, name.trim(), picked, unique);
      notify(t("Índice creado"), "success");
      await onDone();
    } catch (e) {
      notify(errorText(e), "error");
    }
  };

  return (
    <Modal
      title={`Nuevo índice en «${table}»`}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            {t("Cancelar")}
          </button>
          <button className="btn btn-primary" disabled={picked.length === 0} onClick={submit}>
            {t("Crear índice")}
          </button>
        </>
      }
    >
      <label className="field">
        <span>{t("Nombre (opcional, se genera automáticamente)")}</span>
        <input
          className="input"
          placeholder={t("idx_...")}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <label className="check check-block">
        <input type="checkbox" checked={unique} onChange={(e) => setUnique(e.target.checked)} />
        {t("Índice UNIQUE")}
      </label>
      <div className="field">
        <span>{t("Columnas (en orden de selección)")}</span>
        <div className="chip-list">
          {columns.map((col) => {
            const pos = picked.indexOf(col);
            return (
              <button
                key={col}
                className={`chip ${pos >= 0 ? "chip-on" : ""}`}
                onClick={() => toggle(col)}
              >
                {pos >= 0 && <span className="chip-pos">{pos + 1}</span>}
                {col}
              </button>
            );
          })}
        </div>
      </div>
    </Modal>
  );
}
