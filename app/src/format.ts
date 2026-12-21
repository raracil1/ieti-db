import { numberLocale } from "./i18n";

export const SQL_TYPES = [
  "INTEGER",
  "TEXT",
  "REAL",
  "NUMERIC",
  "BLOB",
  "BOOLEAN",
  "DATE",
  "DATETIME",
  "JSON",
] as const;

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let v = n / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(v < 10 ? 1 : 0)} ${units[i]}`;
}

export function formatNumber(n: number): string {
  if (Number.isInteger(n)) return n.toLocaleString(numberLocale());
  return String(n);
}

export function nowStamp(): string {
  const d = new Date();
  const p = (x: number) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(
    d.getHours(),
  )}${p(d.getMinutes())}`;
}

/** Convert raw text typed by the user into a value for the given column type. */
export function parseCellInput(raw: string, type: string): unknown {
  const t = type.toUpperCase();
  if (raw === "") return "";
  if (/(INT|REAL|FLOA|DOUB|NUM|DEC|BOOL)/.test(t)) {
    const n = Number(raw.trim().replace(",", "."));
    if (!Number.isNaN(n) && raw.trim() !== "") return n;
  }
  if (t === "JSON") {
    try {
      return JSON.parse(raw);
    } catch {
      return raw;
    }
  }
  return raw;
}

export function valueToInput(v: unknown): string {
  if (v === null) return "";
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  return JSON.stringify(v);
}
