export interface BlobValue {
  $blob: true;
  length: number;
  preview: string;
}

export type CellValue = null | boolean | number | string | BlobValue | Record<string, unknown>;

export interface ColumnInfo {
  cid: number;
  name: string;
  type: string;
  notnull: boolean;
  defaultValue: string | null;
  pk: number;
}

export interface IndexInfo {
  name: string;
  unique: boolean;
  origin: string;
  columns: string[];
}

export interface ForeignKeyInfo {
  id: number;
  from: string;
  table: string;
  to: string | null;
}

export interface TableInfo {
  name: string;
  kind: "table" | "view";
  sql: string | null;
  rowCount: number;
  hasRowid: boolean;
}

export interface QueryResult {
  columns: string[];
  columnTypes: string[];
  rows: CellValue[][];
  rowIds: CellValue[] | null;
  changes: number;
  lastInsertRowid: number;
  isSelect: boolean;
  elapsedMs: number;
  truncated: boolean;
}

export interface PracticeCriterion {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
}

export interface PracticeRun {
  result: QueryResult;
  criteria: PracticeCriterion[];
  complete: boolean;
}

export interface DatabaseInfo {
  path: string;
  fileName: string;
  sizeBytes: number;
  sqliteVersion: string;
  journalMode: string;
  tables: TableInfo[];
  isNew: boolean;
  permissionsPrivate: boolean | null;
}

export interface ColumnDef {
  name: string;
  type: string;
  notnull: boolean;
  primaryKey: boolean;
  autoincrement: boolean;
  unique: boolean;
  default: string | null;
}

export interface TableSpec {
  name: string;
  columns: ColumnDef[];
}

export type View =
  | { kind: "none" }
  | { kind: "sql" }
  | { kind: "diagram" }
  | { kind: "forms" }
  | { kind: "reports" }
  | { kind: "learning" }
  | { kind: "table"; name: string; tab: "data" | "structure" };

export function isBlob(v: unknown): v is BlobValue {
  return typeof v === "object" && v !== null && (v as BlobValue).$blob === true;
}
