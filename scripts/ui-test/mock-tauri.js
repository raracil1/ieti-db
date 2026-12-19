// Mock of Tauri's IPC bridge for browser-based UI tests (Playwright/Chromium).
// It emulates the backend commands with an in-memory sample database.
(function () {
  const cursors = [
    [1, "DAW1", "Desarrollo de Aplicaciones Web", "2025/2026", "Lucía Gómez"],
    [2, "ASIR1", "Administración de Sistemas", "2025/2026", "Marcos Ruiz"],
    [3, "BBDD", "Administración de Bases de Datos", "2025/2026", "Ana Torres"],
  ];
  const tipos = ["INTEGER", "TEXT", "TEXT", "TEXT", "TEXT"];
  const cols = ["id", "codigo", "nombre", "curso_escolar", "profesor"];

  const matriculas = [];
  const alumnos = [];
  let seq = 100;
  const nombres = ["Elena Martín", "Javier Fernández", "Marta Sanz", "Pablo Romero", "Lucía Ortega", "Hugo Navarro"];
  for (let i = 0; i < 24; i++) {
    const curso = (i % 3) + 1;
    alumnos.push([i + 1, nombres[i % 6].split(" ")[0], nombres[i % 6].split(" ")[1], `alumno${i + 1}@example.org`, curso]);
    matriculas.push([i + 1, (i % 6) + 1, curso, `2025-09-${String(10 + (i % 18)).padStart(2, "0")}`, Math.round((5 + ((i * 7) % 50) / 10) * 100) / 100, i % 4 === 0 ? null : i % 3 === 0 ? "Trabajo final entregado" : null]);
  }

  const tables = {
    cursos: { kind: "table", columns: cols, types: tipos, rows: cursors, sql: 'CREATE TABLE cursos (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  codigo TEXT NOT NULL UNIQUE,\n  nombre TEXT NOT NULL,\n  curso_escolar TEXT NOT NULL,\n  profesor TEXT\n)' },
    alumnos: { kind: "table", columns: ["id", "nombre", "apellidos", "email", "curso_id"], types: ["INTEGER", "TEXT", "TEXT", "TEXT", "INTEGER"], rows: alumnos, sql: 'CREATE TABLE alumnos (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  nombre TEXT NOT NULL,\n  apellidos TEXT NOT NULL,\n  email TEXT UNIQUE,\n  curso_id INTEGER REFERENCES cursos(id)\n)' },
    matriculas: { kind: "table", columns: ["id", "alumno_id", "curso_id", "fecha", "nota", "observaciones"], types: ["INTEGER", "INTEGER", "INTEGER", "TEXT", "REAL", "TEXT"], rows: matriculas, sql: 'CREATE TABLE matriculas (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  alumno_id INTEGER NOT NULL REFERENCES alumnos(id),\n  curso_id INTEGER NOT NULL REFERENCES cursos(id),\n  fecha TEXT NOT NULL DEFAULT (date(\'now\')),\n  nota REAL CHECK (nota BETWEEN 0 AND 10),\n  observaciones TEXT\n)' },
    materiales: { kind: "table", columns: ["id", "titulo", "contenido", "ruta_local"], types: ["INTEGER", "TEXT", "BLOB", "TEXT"], rows: [[1, "Ficha de ejemplo", { $blob: true, length: 52, preview: "4d6174657269616c206465206d756573" }, null]], sql: "CREATE TABLE materiales (id INTEGER PRIMARY KEY, titulo TEXT, contenido BLOB, ruta_local TEXT)" },
    resumen_cursos: { kind: "view", columns: ["codigo", "nombre", "matriculas", "nota_media"], types: ["TEXT", "TEXT", "", "REAL"], rows: [["DAW1", "Desarrollo de Aplicaciones Web", 8, 7.53], ["ASIR1", "Administración de Sistemas", 8, 7.25], ["BBDD", "Administración de Bases de Datos", 8, 7.03]], sql: "CREATE VIEW resumen_cursos AS SELECT ..." },
  };
  const metadata = new Map();
  const extraForeignKeys = [];
  const calls = [];
  const learningFiles = new Map();
  let practiceActive = false;
  let teacherConfigured = false;
  let teacherUnlocked = false;

  const dbInfo = () => ({
    path: "/home/usuario/Documentos/ieti-ejemplo.db",
    fileName: "ieti-ejemplo.db",
    sizeBytes: 48128,
    sqliteVersion: "3.51.0",
    journalMode: "wal",
    isNew: false,
    tables: Object.entries(tables).map(([name, t]) => ({ name, kind: t.kind, sql: t.sql, rowCount: t.rows.length, hasRowid: t.kind === "table" })),
  });

  const handlers = {
    open_database: () => { teacherUnlocked = false; return dbInfo(); },
    create_sample_database: () => { teacherUnlocked = false; return dbInfo(); },
    refresh_database: dbInfo,
    close_database: () => { teacherUnlocked = false; return null; },
    teacher_access_configured: () => teacherConfigured,
    unlock_teacher_mode: (a) => {
      if (!teacherConfigured) throw "El acceso docente no está configurado";
      if (a.password !== "Docente-2026-seguro") throw "Contraseña docente incorrecta";
      teacherUnlocked = true;
      return null;
    },
    lock_teacher_mode: () => { teacherUnlocked = false; return null; },
    start_practice: () => { practiceActive = true; return null; },
    reset_practice: () => { if (!practiceActive) throw "La práctica ya no está activa"; return null; },
    stop_practice: () => { practiceActive = false; return null; },
    run_practice_query: (a) => {
      if (!practiceActive) throw "Inicia primero la práctica guiada";
      const sql = String(a.sql || "").trim();
      if (!/^(SELECT|WITH)\b/i.test(sql)) throw "Esta práctica solo admite consultas SELECT";
      const columnsOk = /^SELECT\s+nombre\s*,\s*nota\b/i.test(sql);
      const hasCycle = /ciclo\s*=\s*(['"])SMX\1/i.test(sql);
      const hasGrade = /nota\s*>=\s*8\b/i.test(sql);
      let rows = hasCycle && hasGrade ? [["Hugo", 8.5], ["Marcos", 9.2]] : [];
      if (/ORDER\s+BY\s+nota\s+DESC/i.test(sql)) rows = rows.slice().reverse();
      else if (!/ORDER\s+BY\s+nota\s+ASC/i.test(sql) && rows.length) rows = [["Marcos", 9.2], ["Hugo", 8.5]];
      const filterOk = hasCycle && hasGrade && /ORDER\s+BY\s+nota\s+ASC/i.test(sql);
      return {
        result: { columns: columnsOk ? ["nombre", "nota"] : ["nota", "nombre"], columnTypes: ["TEXT", "REAL"], rows, rowIds: null, changes: 0, lastInsertRowid: 0, isSelect: true, elapsedMs: 0.3, truncated: false },
        criteria: [
          { id: "columns", label: "Devuelve nombre y nota, en ese orden", passed: columnsOk, detail: columnsOk ? "Las columnas son correctas." : "Comprueba las columnas." },
          { id: "filter-order", label: "Filtra SMX con nota ≥ 8 y ordena de menor a mayor", passed: filterOk, detail: filterOk ? "Resultado correcto." : "Revisa el filtro y el orden." },
        ],
        complete: columnsOk && filterOk,
      };
    },
    save_learning_file: (a) => { learningFiles.set(a.path, a.contents); return null; },
    read_learning_file: (a) => learningFiles.get(a.path) || JSON.stringify({ format: "ieti-db-activity", version: 1, id: "importada", title: "Actividad importada", objective: "Practicar consultas SQL", instructions: "Completa la consulta de ejemplo.", rubric: "Resultado correcto", createdAt: "2026-01-01T00:00:00.000Z" }),
    get_metadata: (a) => {
      if (a.key.startsWith("teacher.") && a.key !== "teacher.activity.current.v1" && !teacherUnlocked) throw "El contenido docente está bloqueado";
      return metadata.get(a.key) ?? null;
    },
    set_metadata: (a) => {
      if (a.key.startsWith("teacher.") && !teacherUnlocked) throw "El contenido docente está bloqueado";
      metadata.set(a.key, a.value);
      return null;
    },
    create_relation: (a) => {
      tables[a.childTable].columns.push(a.childColumn);
      tables[a.childTable].types.push(tables[a.parentTable].types[tables[a.parentTable].columns.indexOf(a.parentColumn)] || "INTEGER");
      extraForeignKeys.push({ id: extraForeignKeys.length + 10, from: a.childColumn, table: a.parentTable, to: a.parentColumn });
      return null;
    },
    fetch_rows: (a) => {
      const t = tables[a.table];
      let rows = t.rows;
      if (a.whereClause && a.whereClause.includes("nota >= 8")) rows = matriculas.filter((r) => r[4] >= 8);
      if (a.orderBy) {
        const i = t.columns.indexOf(a.orderBy);
        rows = [...rows].sort((x, y) => (x[i] > y[i] ? 1 : -1) * (a.orderDir === "desc" ? -1 : 1));
      }
      const slice = rows.slice(a.offset, a.offset + a.limit);
      return { columns: t.columns, columnTypes: t.types, rows: slice, rowIds: t.kind === "table" ? slice.map((r) => r[0]) : null, changes: 0, lastInsertRowid: 0, isSelect: true, elapsedMs: 1.2, truncated: false };
    },
    count_rows: (a) => tables[a.table].rows.length,
    list_table_columns: (a) => tables[a.table].columns.map((name, i) => ({ cid: i, name, type: tables[a.table].types[i], notnull: (a.table === "cursos" && ["codigo", "nombre", "curso_escolar"].includes(name)) || (a.table === "alumnos" && name === "nombre") || (a.table === "matriculas" && ["alumno_id", "curso_id", "fecha"].includes(name)), defaultValue: null, pk: name === "id" ? 1 : 0 })),
    list_table_indexes: (a) => [{ name: `sqlite_autoindex_${a.table}_1`, unique: true, origin: "u", columns: [tables[a.table].columns[1]] }],
    list_foreign_keys: (a) => [...(a.table === "matriculas" ? [{ id: 0, from: "alumno_id", table: "alumnos", to: "id" }, { id: 1, from: "curso_id", table: "cursos", to: "id" }] : []), ...extraForeignKeys.filter((key) => tables[a.table]?.columns.includes(key.from))],
    run_query: (a) => {
      const sql = a.sql || "";
      if (/COUNT\(\*\)/i.test(sql) && /GROUP BY/i.test(sql)) {
        return { columns: ["Grupo", "Resultado"], columnTypes: ["", ""], rows: [[1, 8], [2, 8], [3, 8]], rowIds: null, changes: 0, lastInsertRowid: 0, isSelect: true, elapsedMs: 0.4, truncated: false };
      }
      if (/COUNT\(\*\)/i.test(sql)) {
        return { columns: ["Resultado"], columnTypes: [""], rows: [[24]], rowIds: null, changes: 0, lastInsertRowid: 0, isSelect: true, elapsedMs: 0.4, truncated: false };
      }
      return { columns: ["name", "type"], columnTypes: ["TEXT", "TEXT"], rows: [["alumnos", "table"], ["cursos", "table"], ["matriculas", "table"], ["resumen_cursos", "view"]], rowIds: null, changes: 0, lastInsertRowid: 0, isSelect: true, elapsedMs: 0.4, truncated: false };
    },
    insert_row: () => 99,
    update_cell: (a) => {
      const t = tables[a.table];
      const row = t?.rows.find((r) => r[0] === a.rowid);
      if (row) row[t.columns.indexOf(a.column)] = a.value;
      return null;
    },
    undo_cell_edit: (a) => {
      const t = tables[a.table];
      const row = t?.rows.find((r) => r[0] === a.rowid);
      const index = t?.columns.indexOf(a.column) ?? -1;
      if (!row || index < 0 || JSON.stringify(row[index]) !== JSON.stringify(a.expectedCurrent)) throw "La celda cambió desde la edición; no se aplicó el deshacer";
      row[index] = a.restoreValue;
      return null;
    },
    import_blob: (a) => {
      const t = tables[a.table];
      const row = t?.rows.find((r) => r[0] === a.rowid);
      if (row) row[t.columns.indexOf(a.column)] = { $blob: true, length: 38, preview: "4d6f636b2061646a756e746f20696d70" };
      return 38;
    },
    export_blob: () => 52,
    open_file_reference: () => null,
    delete_rows: () => 1,
    export_table_csv: () => 3,
    import_csv: () => 2,
    backup_database: () => null,
    "plugin:dialog|save": () => "/home/usuario/Documentos/ieti-ejemplo.db",
    "plugin:dialog|open": () => "/tmp/ieti-import.csv",
    "plugin:dialog|message": () => null,
  };

  window.__TAURI_INTERNALS__ = {
    metadata: { currentWindow: { label: "main" }, currentWebview: { windowLabel: "main", label: "main" } },
    invoke: (cmd, args) => {
      calls.push({ cmd, args: args || {} });
      const h = handlers[cmd];
      if (!h) return Promise.reject(`mock: comando no implementado ${cmd}`);
      return new Promise((res, rej) => setTimeout(() => {
        try { res(h(args || {})); } catch (error) { rej(error); }
      }, 60));
    },
    transformCallback: (cb) => {
      const id = Math.floor(Math.random() * 1e9);
      window[`_${id}`] = cb;
      return id;
    },
    convertFileSrc: (p) => p,
  };
  window.__ietiMock = {
    calls,
    setTeacherConfigured: (configured) => { teacherConfigured = Boolean(configured); },
    isTeacherUnlocked: () => teacherUnlocked,
  };
  window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener: () => {} };
})();
