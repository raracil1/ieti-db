import { invoke } from "@tauri-apps/api/core";
import type {
  CellValue,
  ColumnDef,
  ColumnInfo,
  DatabaseInfo,
  ForeignKeyInfo,
  IndexInfo,
  PracticeRun,
  QueryResult,
  TableSpec,
} from "./types";

export const api = {
  openDatabase: (path: string, create = false) =>
    invoke<DatabaseInfo>("open_database", { path, create }),
  closeDatabase: () => invoke<void>("close_database"),
  refreshDatabase: () => invoke<DatabaseInfo>("refresh_database"),
  createSampleDatabase: (path: string) =>
    invoke<DatabaseInfo>("create_sample_database", { path }),

  listTableColumns: (table: string) =>
    invoke<ColumnInfo[]>("list_table_columns", { table }),
  listTableIndexes: (table: string) =>
    invoke<IndexInfo[]>("list_table_indexes", { table }),
  listForeignKeys: (table: string) =>
    invoke<ForeignKeyInfo[]>("list_foreign_keys", { table }),
  getMetadata: (key: string) => invoke<unknown>("get_metadata", { key }),
  setMetadata: (key: string, value: unknown) =>
    invoke<void>("set_metadata", { key, value }),
  teacherAccessConfigured: () => invoke<boolean>("teacher_access_configured"),
  unlockTeacherMode: (password: string) =>
    invoke<void>("unlock_teacher_mode", { password }),
  lockTeacherMode: () => invoke<void>("lock_teacher_mode"),
  startPractice: (exerciseId: string) => invoke<void>("start_practice", { exerciseId }),
  resetPractice: (exerciseId: string) => invoke<void>("reset_practice", { exerciseId }),
  stopPractice: () => invoke<void>("stop_practice"),
  runPracticeQuery: (sql: string) => invoke<PracticeRun>("run_practice_query", { sql }),
  saveLearningFile: (path: string, contents: string) =>
    invoke<void>("save_learning_file", { path, contents }),
  readLearningFile: (path: string) => invoke<string>("read_learning_file", { path }),
  createRelation: (
    parentTable: string,
    parentColumn: string,
    childTable: string,
    childColumn: string,
    unique: boolean,
  ) => invoke<void>("create_relation", {
    parentTable,
    parentColumn,
    childTable,
    childColumn,
    unique,
  }),

  fetchRows: (
    table: string,
    limit: number,
    offset: number,
    whereClause: string | null,
    orderBy: string | null,
    orderDir: "asc" | "desc",
  ) =>
    invoke<QueryResult>("fetch_rows", {
      table,
      limit,
      offset,
      whereClause,
      orderBy,
      orderDir,
    }),
  countRows: (table: string, whereClause: string | null) =>
    invoke<number>("count_rows", { table, whereClause }),
  runQuery: (sql: string) => invoke<QueryResult>("run_query", { sql }),

  createTable: (spec: TableSpec) => invoke<void>("create_table", { spec }),
  dropTable: (name: string, isView: boolean) =>
    invoke<void>("drop_table", { name, isView }),
  renameTable: (oldName: string, newName: string) =>
    invoke<void>("rename_table", { oldName, newName }),
  addColumn: (table: string, column: ColumnDef) =>
    invoke<void>("add_column", { table, column }),
  renameColumn: (table: string, oldName: string, newName: string) =>
    invoke<void>("rename_column", { table, oldName, newName }),
  dropColumn: (table: string, column: string) =>
    invoke<void>("drop_column", { table, column }),
  createIndex: (
    table: string,
    name: string,
    columns: string[],
    unique: boolean,
  ) => invoke<void>("create_index", { table, name, columns, unique }),
  dropIndex: (name: string) => invoke<void>("drop_index", { name }),

  insertRow: (table: string, values: Record<string, CellValue>) =>
    invoke<CellValue>("insert_row", { table, values }),
  updateCell: (
    table: string,
    rowid: CellValue,
    column: string,
    value: CellValue,
  ) => invoke<void>("update_cell", { table, rowid, column, value }),
  undoCellEdit: (table: string, rowid: CellValue, column: string, expectedCurrent: CellValue, restoreValue: CellValue) =>
    invoke<void>("undo_cell_edit", { table, rowid, column, expectedCurrent, restoreValue }),
  importBlob: (table: string, column: string, rowid: CellValue, path: string) =>
    invoke<number>("import_blob", { table, column, rowid, path }),
  exportBlob: (table: string, column: string, rowid: CellValue, path: string) =>
    invoke<number>("export_blob", { table, column, rowid, path }),
  openFileReference: (path: string) =>
    invoke<void>("open_file_reference", { path }),
  deleteRows: (table: string, rowids: CellValue[]) =>
    invoke<number>("delete_rows", { table, rowids }),

  exportTableCsv: (table: string, path: string, whereClause: string | null) =>
    invoke<number>("export_table_csv", { table, path, whereClause }),
  importCsv: (table: string, path: string) =>
    invoke<number>("import_csv", { table, path }),
  backupDatabase: (path: string) => invoke<void>("backup_database", { path }),
  integrityCheck: () => invoke<string>("integrity_check"),
  vacuumDatabase: () => invoke<void>("vacuum_database"),
};

export function errorText(e: unknown): string {
  if (typeof e === "string") return e;
  if (e instanceof Error) return e.message;
  return String(e);
}
