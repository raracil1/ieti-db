import { t } from "../i18n";
import { useState } from "react";
import { open, save } from "@tauri-apps/plugin-dialog";
import { api, errorText } from "../api";
import { formatNumber } from "../format";
import { notify } from "../toast";
import type { CellValue } from "../types";
import { isBlob } from "../types";
import { Modal } from "./Modal";

export interface AttachmentColumn {
  name: string;
  type: string;
  value: CellValue;
}

interface AttachmentDialogProps {
  table: string;
  rowId: CellValue;
  columns: AttachmentColumn[];
  onClose: () => void;
  onChanged: () => Promise<void>;
}

function safeName(value: string) {
  return value.replace(/[^\p{L}\p{N}._-]+/gu, "_").replace(/^_+|_+$/g, "") || "archivo";
}

export function AttachmentDialog({ table, rowId, columns, onClose, onChanged }: AttachmentDialogProps) {
  const [columnName, setColumnName] = useState(columns[0]?.name ?? "");
  const [busy, setBusy] = useState(false);
  const column = columns.find((candidate) => candidate.name === columnName) ?? columns[0];
  if (!column) return null;

  const blobColumn = column.type.toUpperCase().includes("BLOB");
  const blobValue = isBlob(column.value) ? column.value : null;
  const hasBlob = blobValue !== null;
  const referencePath = typeof column.value === "string" ? column.value.trim() : "";

  const importFile = async () => {
    try {
      const path = await open({ title: t("Attach file to “{column}”", { column: column.name }), multiple: false, directory: false });
      if (typeof path !== "string") return;
      setBusy(true);
      const bytes = await api.importBlob(table, column.name, rowId, path);
      notify(t("Attachment saved ({bytes} bytes)", { bytes: formatNumber(bytes) }), "success");
      await onChanged();
      onClose();
    } catch (error) {
      notify(errorText(error), "error");
    } finally {
      setBusy(false);
    }
  };

  const exportFile = async () => {
    try {
      const path = await save({
        title: t("Save attachment from “{column}”", { column: column.name }),
        defaultPath: `${safeName(table)}-${safeName(column.name)}-${String(rowId)}.bin`,
      });
      if (!path) return;
      setBusy(true);
      const bytes = await api.exportBlob(table, column.name, rowId, path);
      notify(t("Attachment exported ({bytes} bytes)", { bytes: formatNumber(bytes) }), "success");
    } catch (error) {
      notify(errorText(error), "error");
    } finally {
      setBusy(false);
    }
  };

  const saveReference = async () => {
    try {
      const path = await open({ title: t("Link file in “{column}”", { column: column.name }), multiple: false, directory: false });
      if (typeof path !== "string") return;
      setBusy(true);
      await api.updateCell(table, rowId, column.name, path);
      notify(t("Ruta local guardada en la celda"), "success");
      await onChanged();
      onClose();
    } catch (error) {
      notify(errorText(error), "error");
    } finally {
      setBusy(false);
    }
  };

  const openReference = async () => {
    if (!referencePath) return;
    try {
      setBusy(true);
      await api.openFileReference(referencePath);
    } catch (error) {
      notify(errorText(error), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title={t("Adjuntos y referencias")}
      onClose={busy ? () => undefined : onClose}
      footer={
        <>
          <button className="btn" onClick={onClose} disabled={busy}>{t("Cerrar")}</button>
          {blobColumn ? (
            <>
              <button className="btn" onClick={exportFile} disabled={busy || !hasBlob}>{t("Guardar como…")}</button>
              <button className="btn btn-primary" onClick={importFile} disabled={busy}>
                {hasBlob ? t("Replace with file…") : t("Attach file…")}
              </button>
            </>
          ) : (
            <>
              <button className="btn" onClick={openReference} disabled={busy || !referencePath}>{t("Abrir vínculo")}</button>
              <button className="btn btn-primary" onClick={saveReference} disabled={busy}>{t("Elegir fichero…")}</button>
            </>
          )}
        </>
      }
    >
      <label className="field">
        <span>{t("Campo")}</span>
        <select className="input" value={column.name} onChange={(event) => setColumnName(event.target.value)} disabled={busy}>
          {columns.map((candidate) => (
            <option key={candidate.name} value={candidate.name}>
              {candidate.name} · {candidate.type || (candidate.type.toUpperCase().includes("BLOB") ? "BLOB" : t("text"))}
            </option>
          ))}
        </select>
      </label>
      <div className="attachment-status">
        <strong>{t("Registro seleccionado:")}</strong> {String(rowId)}
        <br />
        <strong>{t("Contenido:")}</strong>{" "}
        {blobColumn
          ? hasBlob
            ? t("BLOB · {bytes} bytes", { bytes: formatNumber(blobValue.length) })
            : t("no attachment (NULL)")
          : referencePath || t("no saved path")}
      </div>
      <p className="modal-text">
        {blobColumn
          ? hasBlob
            ? t("The file is copied into the SQLite database. Limit: 100 MiB per file. Attaching another file will replace the current content.")
            : t("The file is copied into the SQLite database. Limit: 100 MiB per file.")
          : t("The absolute path is saved in this text field; the file stays outside the database and will not be included in its backups.")}
      </p>
      {busy && <p className="modal-text">{t("Procesando…")}</p>}
    </Modal>
  );
}
