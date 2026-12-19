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
      const path = await open({ title: `Adjuntar archivo a «${column.name}»`, multiple: false, directory: false });
      if (typeof path !== "string") return;
      setBusy(true);
      const bytes = await api.importBlob(table, column.name, rowId, path);
      notify(`Adjunto guardado (${formatNumber(bytes)} bytes)`, "success");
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
        title: `Guardar adjunto de «${column.name}»`,
        defaultPath: `${safeName(table)}-${safeName(column.name)}-${String(rowId)}.bin`,
      });
      if (!path) return;
      setBusy(true);
      const bytes = await api.exportBlob(table, column.name, rowId, path);
      notify(`Adjunto exportado (${formatNumber(bytes)} bytes)`, "success");
    } catch (error) {
      notify(errorText(error), "error");
    } finally {
      setBusy(false);
    }
  };

  const saveReference = async () => {
    try {
      const path = await open({ title: `Vincular fichero en «${column.name}»`, multiple: false, directory: false });
      if (typeof path !== "string") return;
      setBusy(true);
      await api.updateCell(table, rowId, column.name, path);
      notify("Ruta local guardada en la celda", "success");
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
      title="Adjuntos y referencias"
      onClose={busy ? () => undefined : onClose}
      footer={
        <>
          <button className="btn" onClick={onClose} disabled={busy}>Cerrar</button>
          {blobColumn ? (
            <>
              <button className="btn" onClick={exportFile} disabled={busy || !hasBlob}>Guardar como…</button>
              <button className="btn btn-primary" onClick={importFile} disabled={busy}>
                {hasBlob ? "Reemplazar con archivo…" : "Adjuntar archivo…"}
              </button>
            </>
          ) : (
            <>
              <button className="btn" onClick={openReference} disabled={busy || !referencePath}>Abrir vínculo</button>
              <button className="btn btn-primary" onClick={saveReference} disabled={busy}>Elegir fichero…</button>
            </>
          )}
        </>
      }
    >
      <label className="field">
        <span>Campo</span>
        <select className="input" value={column.name} onChange={(event) => setColumnName(event.target.value)} disabled={busy}>
          {columns.map((candidate) => (
            <option key={candidate.name} value={candidate.name}>
              {candidate.name} · {candidate.type || (candidate.type.toUpperCase().includes("BLOB") ? "BLOB" : "texto")}
            </option>
          ))}
        </select>
      </label>
      <div className="attachment-status">
        <strong>Registro seleccionado:</strong> {String(rowId)}
        <br />
        <strong>Contenido:</strong>{" "}
        {blobColumn
          ? hasBlob
            ? `BLOB · ${formatNumber(blobValue.length)} bytes`
            : "sin adjunto (NULL)"
          : referencePath || "sin ruta guardada"}
      </div>
      <p className="modal-text">
        {blobColumn
          ? `El archivo se copia dentro de la base de datos SQLite. Límite: 100 MiB por archivo.${hasBlob ? " Al adjuntar otro, se reemplazará el contenido actual." : ""}`
          : "La ruta absoluta se guarda en este campo de texto; el archivo permanece fuera de la base de datos y no se incluirá en sus copias de seguridad."}
      </p>
      {busy && <p className="modal-text">Procesando…</p>}
    </Modal>
  );
}
