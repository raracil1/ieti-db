import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export type UiLanguage = "es" | "en" | "ca";

type Translation = { en: string; ca: string };
const messages: Record<string, Translation> = {
  "Cargando registros…": {
    "en": "Loading records…",
    "ca": "S'estan carregant els registres…"
  },
  "Cargando tablas y relaciones…": {
    "en": "Loading tables and relationships…",
    "ca": "S'estan carregant les taules i les relacions…"
  },
  "Cargando…": {
    "en": "Loading…",
    "ca": "S'està carregant…"
  },
  "Cargar primer registro": {
    "en": "Load first record",
    "ca": "Carrega el primer registre"
  },
  "Cerrar": {
    "en": "Close",
    "ca": "Tanca"
  },
  "Cerrar base de datos": {
    "en": "Close database",
    "ca": "Tanca la base de dades"
  },
  "Cerrar diálogo": {
    "en": "Close dialog",
    "ca": "Tanca el diàleg"
  },
  "Cláusula WHERE opcional, p. ej. nombre LIKE 'A%'": {
    "en": "Optional WHERE clause, e.g. nombre LIKE 'A%'",
    "ca": "Clàusula WHERE opcional, p. ex. nombre LIKE 'A%'"
  },
  "clave primaria": {
    "en": "primary key",
    "ca": "clau primària"
  },
  "Clave primaria": {
    "en": "Primary key",
    "ca": "Clau primària"
  },
  "Clave primaria de «": {
    "en": "Primary key of «",
    "ca": "Clau primària de «"
  },
  "Claves foráneas": {
    "en": "Foreign keys",
    "ca": "Claus foranes"
  },
  "Columna": {
    "en": "Column",
    "ca": "Columna"
  },
  "Columna añadida": {
    "en": "Column added",
    "ca": "Columna afegida"
  },
  "Columna de": {
    "en": "Column of",
    "ca": "Columna de"
  },
  "Columnas": {
    "en": "Columns",
    "ca": "Columnes"
  },
  "Columnas (en orden de selección)": {
    "en": "Columns (in selection order)",
    "ca": "Columnes (en ordre de selecció)"
  },
  "Columnas del informe": {
    "en": "Report columns",
    "ca": "Columnes de l'informe"
  },
  "Completa el título, el objetivo y las instrucciones.": {
    "en": "Complete the title, objective, and instructions.",
    "ca": "Completa el títol, l'objectiu i les instruccions."
  },
  "con todos sus datos? Esta acción no se puede\n              deshacer.": {
    "en": "with all its data? This action cannot be\n              undone.",
    "ca": "amb totes les seves dades? Aquesta acció no es pot\n              desfer."
  },
  "Condición": {
    "en": "Condition",
    "ca": "Condició"
  },
  "Configuración de formularios guardada": {
    "en": "Form settings saved",
    "ca": "Configuració dels formularis desada"
  },
  "Confirmar cambio SQL": {
    "en": "Confirm SQL change",
    "ca": "Confirma el canvi SQL"
  },
  "Consejo: el diseño se guarda en la metadata de esta base de datos. Los campos marcados PK se completan con la base de datos y no se pueden cambiar aquí.": {
    "en": "Tip: the design is saved in this database's metadata. Fields marked PK are populated by the database and cannot be changed here.",
    "ca": "Consell: el disseny es desa a les metadades d'aquesta base de dades. Els camps marcats PK els emplena la base de dades i no es poden canviar aquí."
  },
  "Constructor visual": {
    "en": "Visual builder",
    "ca": "Constructor visual"
  },
  "Constructor visual de consultas": {
    "en": "Visual query builder",
    "ca": "Constructor visual de consultes"
  },
  "Consulta SQL": {
    "en": "SQL query",
    "ca": "Consulta SQL"
  },
  "Consulta SQL de la práctica": {
    "en": "Practical exercise SQL query",
    "ca": "Consulta SQL de la pràctica"
  },
  "Consultas SQL": {
    "en": "SQL queries",
    "ca": "Consultes SQL"
  },
  "Contenido:": {
    "en": "Content:",
    "ca": "Contingut:"
  },
  "Contexto, periodo o notas": {
    "en": "Context, period, or notes",
    "ca": "Context, període o notes"
  },
  "contiene": {
    "en": "contains",
    "ca": "conté"
  },
  "Continúa trabajando con un archivo .db, .sqlite o .sqlite3 existente.": {
    "en": "Continue working with an existing .db, .sqlite, or .sqlite3 file.",
    "ca": "Continua treballant amb un fitxer .db, .sqlite o .sqlite3 existent."
  },
  "Contraseña docente": {
    "en": "Teacher password",
    "ca": "Contrasenya del docent"
  },
  "Copia": {
    "en": "Backup",
    "ca": "Còpia de seguretat"
  },
  "Al ejecutar se revierte cualquier cambio de la consulta. Al terminar, la conexión temporal desaparece y sigue intacta la base de datos que tenías abierta.": {
    "en": "When run, any changes made by the query are rolled back. When it finishes, the temporary connection disappears and the database you had open remains unchanged.",
    "ca": "En executar-la, es reverteix qualsevol canvi de la consulta. En acabar, la connexió temporal desapareix i la base de dades que tenies oberta queda intacta."
  },
  "Alejar": {
    "en": "Zoom out",
    "ca": "Allunya"
  },
  "alumnos": {
    "en": "alumnos",
    "ca": "alumnos"
  },
  "alumnos(id, nombre, ciclo, nota)": {
    "en": "alumnos(id, nombre, ciclo, nota)",
    "ca": "alumnos(id, nombre, ciclo, nota)"
  },
  "ANY": {
    "en": "ANY",
    "ca": "ANY"
  },
  "Añadir columna": {
    "en": "Add column",
    "ca": "Afegeix una columna"
  },
  "Aplica los dos filtros del enunciado y ordena por nota ascendente.": {
    "en": "Apply the two filters from the instructions and sort by nota in ascending order.",
    "ca": "Aplica els dos filtres de l'enunciat i ordena per nota en ordre ascendent."
  },
  "Aprender": {
    "en": "Learn",
    "ca": "Aprèn"
  },
  "Aprender bases de datos": {
    "en": "Learn databases",
    "ca": "Aprèn bases de dades"
  },
  "Áreas de trabajo": {
    "en": "Workspaces",
    "ca": "Àrees de treball"
  },
  "Arrastra el conector de una tabla al conector de otra para crear una relación": {
    "en": "Drag the connector from one table to the connector on another to create a relationship",
    "ca": "Arrossega el connector d'una taula fins al connector d'una altra per crear una relació"
  },
  "Arrastra para cambiar el orden": {
    "en": "Drag to change the order",
    "ca": "Arrossega per canviar l'ordre"
  },
  "Arrastrar para ordenar": {
    "en": "Drag to sort",
    "ca": "Arrossega per ordenar"
  },
  "Ascendente": {
    "en": "Ascending",
    "ca": "Ascendent"
  },
  "Asignar NULL": {
    "en": "Assign NULL",
    "ca": "Assigna NULL"
  },
  "Aún no hay actividades guardadas.": {
    "en": "No activities saved yet.",
    "ca": "Encara no hi ha activitats desades."
  },
  "Aún no hay registros. Pulsa «Nuevo registro» para añadir el primero.": {
    "en": "There are no records yet. Click «New record» to add the first one.",
    "ca": "Encara no hi ha registres. Fes clic a «Registre nou» per afegir el primer."
  },
  "AUTOINC": {
    "en": "AUTOINC",
    "ca": "AUTOINC"
  },
  "AUTOINCREMENT": {
    "en": "AUTOINCREMENT",
    "ca": "AUTOINCREMENT"
  },
  "automático": {
    "en": "automatic",
    "ca": "automàtic"
  },
  "Base de datos de ejemplo creada": {
    "en": "Sample database created",
    "ca": "Base de dades d'exemple creada"
  },
  "Base de ejemplo": {
    "en": "Sample database",
    "ca": "Base de dades d'exemple"
  },
  "Base SQLite temporal en memoria · únicamente se ejecutan consultas SELECT/CTE en este entorno.": {
    "en": "Temporary in-memory SQLite database · only SELECT/CTE queries are run in this environment.",
    "ca": "Base de dades SQLite temporal en memòria · en aquest entorn només s'executen consultes SELECT/CTE."
  },
  "BLOB ·": {
    "en": "BLOB ·",
    "ca": "BLOB ·"
  },
  "Borrar": {
    "en": "Delete",
    "ca": "Suprimeix"
  },
  "Cálculo": {
    "en": "Calculation",
    "ca": "Càlcul"
  },
  "Cambia el nombre y arrastra los campos para ordenarlos. Desmarca los que no quieras mostrar.": {
    "en": "Change the name and drag the fields to reorder them. Uncheck the ones you don't want to show.",
    "ca": "Canvia el nom i arrossega els camps per ordenar-los. Desmarca els que no vulguis mostrar."
  },
  "Cambios guardados": {
    "en": "Changes saved",
    "ca": "Canvis desats"
  },
  "Campo": {
    "en": "Field",
    "ca": "Camp"
  },
  "Campo para el cálculo": {
    "en": "Field for calculation",
    "ca": "Camp per al càlcul"
  },
  "campos": {
    "en": "fields",
    "ca": "camps"
  },
  "Campos de": {
    "en": "Fields of",
    "ca": "Camps de"
  },
  "Cancelar": {
    "en": "Cancel",
    "ca": "Cancel·la"
  },
  "Cargando diseños guardados…": {
    "en": "Loading saved layouts…",
    "ca": "S'estan carregant els dissenys desats…"
  },
  "Cargando la configuración del formulario…": {
    "en": "Loading form settings…",
    "ca": "S'està carregant la configuració del formulari…"
  },
  ", apuntando a la clave primaria de": {
    "en": ", pointing to the primary key of",
    "ca": ", que apunta a la clau primària de"
  },
  ", con 5 registros ficticios.": {
    "en": ", with 5 dummy records.",
    "ca": ", amb 5 registres ficticis."
  },
  "¡Objetivo superado! El evaluador compara columnas y filas obtenidas, no el texto exacto de la consulta.": {
    "en": "Goal achieved! The evaluator compares the columns and rows returned, not the exact query text.",
    "ca": "Objectiu assolit! L’avaluador compara les columnes i les files obtingudes, no el text exacte de la consulta."
  },
  "¿Eliminar el índice": {
    "en": "Delete the index",
    "ca": "Vols suprimir l’índex"
  },
  "¿Eliminar la columna": {
    "en": "Delete the column",
    "ca": "Vols suprimir la columna"
  },
  "¿Eliminar la tabla": {
    "en": "Delete the table",
    "ca": "Vols suprimir la taula"
  },
  ". Esta operación modifica el esquema de la base de datos.": {
    "en": ". This operation modifies the database schema.",
    "ca": ". Aquesta operació modifica l’esquema de la base de dades."
  },
  ". Práctica SQL:": {
    "en": ". SQL exercise:",
    "ca": ". Pràctica SQL:"
  },
  "· registro no encontrado": {
    "en": "· record not found",
    "ca": "· registre no trobat"
  },
  "» ya no existe.": {
    "en": "» no longer exists.",
    "ca": "» ja no existeix."
  },
  "(arrastra las tarjetas para reorganizar)": {
    "en": "(drag the cards to rearrange)",
    "ca": "(arrossega les targetes per reorganitzar-les)"
  },
  "/ página": {
    "en": "/ page",
    "ca": "/ pàgina"
  },
  "+ Nuevo informe": {
    "en": "+ New report",
    "ca": "+ Informe nou"
  },
  "1 · padre": {
    "en": "1 · parent",
    "ca": "1 · pare"
  },
  "1 → N": {
    "en": "1 → N",
    "ca": "1 → N"
  },
  "1. Elige una tabla": {
    "en": "1. Choose a table",
    "ca": "1. Tria una taula"
  },
  "2. Diseña el formulario": {
    "en": "2. Design the form",
    "ca": "2. Dissenya el formulari"
  },
  "3. Prueba el formulario": {
    "en": "3. Test the form",
    "ca": "3. Prova el formulari"
  },
  "Abrir": {
    "en": "Open",
    "ca": "Obre"
  },
  "Abrir base de datos": {
    "en": "Open database",
    "ca": "Obre la base de dades"
  },
  "Abrir base de datos SQLite": {
    "en": "Open SQLite database",
    "ca": "Obre una base de dades SQLite"
  },
  "Abrir modo docente": {
    "en": "Open teacher mode",
    "ca": "Obre el mode docent"
  },
  "Abrir una base de datos existente (Ctrl+O)": {
    "en": "Open an existing database (Ctrl+O)",
    "ca": "Obre una base de dades existent (Ctrl+O)"
  },
  "Abrir vínculo": {
    "en": "Open link",
    "ca": "Obre l’enllaç"
  },
  "Acceso docente": {
    "en": "Teacher access",
    "ca": "Accés docent"
  },
  "Acercar": {
    "en": "Zoom in",
    "ca": "Amplia"
  },
  "Activa al menos un campo para ver el formulario.": {
    "en": "Enable at least one field to see the form.",
    "ca": "Activa almenys un camp per veure el formulari."
  },
  "Actividad asignada:": {
    "en": "Assigned activity:",
    "ca": "Activitat assignada:"
  },
  "Actividad guardada en esta base de datos.": {
    "en": "Activity saved in this database.",
    "ca": "Activitat desada en aquesta base de dades."
  },
  "Actividad importada y guardada en esta base de datos.": {
    "en": "Activity imported and saved in this database.",
    "ca": "Activitat importada i desada en aquesta base de dades."
  },
  "Actividades guardadas": {
    "en": "Saved activities",
    "ca": "Activitats desades"
  },
  "Adjuntos": {
    "en": "Attachments",
    "ca": "Adjunts"
  },
  "Adjuntos y referencias": {
    "en": "Attachments and references",
    "ca": "Adjunts i referències"
  },
  "Agrupar por": {
    "en": "Group by",
    "ca": "Agrupa per"
  },
  "Ajusta las opciones y pulsa «Actualizar vista previa» para revisar el informe antes de imprimirlo.": {
    "en": "Adjust the options and click “Update preview” to review the report before printing it.",
    "ca": "Ajusta les opcions i fes clic a «Actualitza la previsualització» per revisar l’informe abans d’imprimir-lo."
  },
  "Copia de seguridad guardada": {
    "en": "Backup saved",
    "ca": "Còpia de seguretat desada"
  },
  "Copiar": {
    "en": "Copy",
    "ca": "Copia"
  },
  "Crea o abre una tabla para practicar este paso.": {
    "en": "Create or open a table to practise this step.",
    "ca": "Crea o obre una taula per practicar aquest pas."
  },
  "Crea una tabla para empezar a diseñar formularios.": {
    "en": "Create a table to start designing forms.",
    "ca": "Crea una taula per començar a dissenyar formularis."
  },
  "Crear base de datos": {
    "en": "Create database",
    "ca": "Crea una base de dades"
  },
  "Crear base de datos de ejemplo": {
    "en": "Create sample database",
    "ca": "Crea una base de dades d'exemple"
  },
  "Crear base de datos SQLite": {
    "en": "Create SQLite database",
    "ca": "Crea una base de dades SQLite"
  },
  "Crear formulario": {
    "en": "Create form",
    "ca": "Crea un formulari"
  },
  "Crear índice": {
    "en": "Create index",
    "ca": "Crea un índex"
  },
  "Crear relación entre tablas": {
    "en": "Create relationship between tables",
    "ca": "Crea una relació entre taules"
  },
  "Crear tabla": {
    "en": "Create table",
    "ca": "Crea una taula"
  },
  "Crear una base de datos nueva (Ctrl+N)": {
    "en": "Create a new database (Ctrl+N)",
    "ca": "Crea una base de dades nova (Ctrl+N)"
  },
  "Criterios de evaluación (opcional)": {
    "en": "Assessment criteria (optional)",
    "ca": "Criteris d'avaluació (opcional)"
  },
  "CSV": {
    "en": "CSV",
    "ca": "CSV"
  },
  "Ctrl+Enter para ejecutar": {
    "en": "Ctrl+Enter to run",
    "ca": "Ctrl+Enter per executar"
  },
  "Cuestionarios:": {
    "en": "Quizzes:",
    "ca": "Qüestionaris:"
  },
  "Datos": {
    "en": "Data",
    "ca": "Dades"
  },
  "de": {
    "en": "of",
    "ca": "de"
  },
  "DEFAULT": {
    "en": "DEFAULT",
    "ca": "DEFAULT"
  },
  "DEFAULT expr (opc.)": {
    "en": "DEFAULT expr (opt.)",
    "ca": "DEFAULT expr (opc.)"
  },
  "Definición SQL": {
    "en": "SQL definition",
    "ca": "Definició SQL"
  },
  "Desbloquear": {
    "en": "Unlock",
    "ca": "Desbloqueja"
  },
  "Descendente": {
    "en": "Descending",
    "ca": "Descendent"
  },
  "Deshace solo la última edición de una celda; no revierte SQL, altas ni borrados": {
    "en": "Undoes only the last cell edit; does not undo SQL, inserts or deletions",
    "ca": "Desfà només la darrera edició d'una cel·la; no desfà SQL, insercions ni supressions"
  },
  "Devuelve exactamente": {
    "en": "Returns exactly",
    "ca": "Retorna exactament"
  },
  "Diagrama": {
    "en": "Diagram",
    "ca": "Diagrama"
  },
  "Dirección": {
    "en": "Direction",
    "ca": "Adreça"
  },
  "Diseña un resumen imprimible a partir de una tabla de esta base de datos.": {
    "en": "Design a printable summary from a table in this database.",
    "ca": "Dissenya un resum imprimible a partir d'una taula d'aquesta base de dades."
  },
  "Diseñador de tablas con PK, NOT NULL, UNIQUE, DEFAULT e índices": {
    "en": "Table designer with PK, NOT NULL, UNIQUE, DEFAULT and indexes",
    "ca": "Dissenyador de taules amb PK, NOT NULL, UNIQUE, DEFAULT i índexs"
  },
  "Diseñar ficha didáctica": {
    "en": "Design learning sheet",
    "ca": "Dissenya una fitxa didàctica"
  },
  "Diseñar y rellenar": {
    "en": "Design and fill in",
    "ca": "Dissenya i emplena"
  },
  "Diseño del informe guardado.": {
    "en": "Report design saved.",
    "ca": "Disseny de l'informe desat."
  },
  "Edición inline de celdas, filtros WHERE y paginación": {
    "en": "Inline cell editing, WHERE filters and pagination",
    "ca": "Edició de cel·les en línia, filtres WHERE i paginació"
  },
  "Editor SQL": {
    "en": "SQL editor",
    "ca": "Editor SQL"
  },
  "Editor SQL con resultados, Ctrl+Enter para ejecutar y CSV exportable": {
    "en": "SQL editor with results, Ctrl+Enter to run and exportable CSV",
    "ca": "Editor SQL amb resultats, Ctrl+Enter per executar i CSV exportable"
  },
  "Exportar evidencia": {
    "en": "Export evidence",
    "ca": "Exporta evidència"
  },
  "Exportar evidencia de aprendizaje": {
    "en": "Export learning evidence",
    "ca": "Exporta evidència d’aprenentatge"
  },
  "Exportar ficha JSON": {
    "en": "Export JSON file",
    "ca": "Exporta fitxa JSON"
  },
  "Exportar filas a CSV": {
    "en": "Export rows to CSV",
    "ca": "Exporta files a CSV"
  },
  "Expresión SQL opcional, p. ej. 0, 'x', CURRENT_TIMESTAMP, (date('now'))": {
    "en": "Optional SQL expression, e.g. 0, 'x', CURRENT_TIMESTAMP, (date('now'))",
    "ca": "Expressió SQL opcional, p. ex. 0, 'x', CURRENT_TIMESTAMP, (date('now'))"
  },
  "Fecha de exportación:": {
    "en": "Export date:",
    "ca": "Data d’exportació:"
  },
  "Fila": {
    "en": "Row",
    "ca": "Fila"
  },
  "Fila añadida": {
    "en": "Row added",
    "ca": "Fila afegida"
  },
  "fila(s)": {
    "en": "row(s)",
    "ca": "fila(es)"
  },
  "fila(s) afectadas · último id": {
    "en": "row(s) affected · last ID",
    "ca": "fila(es) afectada(es) · darrer ID"
  },
  "filas o grupos.": {
    "en": "rows or groups.",
    "ca": "files o grups."
  },
  "Filtra el ciclo SMX y las notas iguales o superiores a 8.": {
    "en": "Filter for the SMX course and grades of 8 or higher.",
    "ca": "Filtra el cicle SMX i les notes iguals o superiors a 8."
  },
  "Filtrar por campo (opcional)": {
    "en": "Filter by field (optional)",
    "ca": "Filtra per camp (opcional)"
  },
  "Filtrar registros": {
    "en": "Filter records",
    "ca": "Filtra registres"
  },
  "Filtrar tablas…": {
    "en": "Filter tables…",
    "ca": "Filtra taules…"
  },
  "filtro SQL, p. ej. nota &gt;= 5": {
    "en": "SQL filter, e.g. nota &gt;= 5",
    "ca": "filtre SQL, p. ex. nota &gt;= 5"
  },
  "Formulario": {
    "en": "Form",
    "ca": "Formulari"
  },
  "Formulario creado": {
    "en": "Form created",
    "ca": "Formulari creat"
  },
  "Formularios": {
    "en": "Forms",
    "ca": "Formularis"
  },
  "Genera una base de demostración con cursos, alumnos y matrículas.": {
    "en": "Generate a demo database with courses, students, and enrolments.",
    "ca": "Genera una base de dades de demostració amb cursos, alumnes i matrícules."
  },
  "Gestiona tus datos en local con SQLite: diseña tablas, edita registros, ejecuta consultas y\n        crea copias de seguridad. Sin servidores y sin dependencias externas.": {
    "en": "Manage your data locally with SQLite: design tables, edit records, run queries, and\n        create backups. No servers or external dependencies.",
    "ca": "Gestiona les teves dades localment amb SQLite: dissenya taules, edita registres, executa consultes i\n        crea còpies de seguretat. Sense servidors ni dependències externes."
  },
  "Guarda o completa una actividad antes de exportarla.": {
    "en": "Save or complete an activity before exporting it.",
    "ca": "Desa o completa una activitat abans d’exportar-la."
  },
  "Guardar como…": {
    "en": "Save as…",
    "ca": "Anomena i desa…"
  },
  "Guardar copia de seguridad": {
    "en": "Save backup",
    "ca": "Desa una còpia de seguretat"
  },
  "Guardar una copia de seguridad": {
    "en": "Save a backup",
    "ca": "Desa una còpia de seguretat"
  },
  "idx_...": {
    "en": "idx_...",
    "ca": "idx_..."
  },
  "Ieti-db": {
    "en": "Ieti-db",
    "ca": "Ieti-db"
  },
  "igual a": {
    "en": "equal to",
    "ca": "igual a"
  },
  "Importar actividad o evidencia de Ieti-db": {
    "en": "Import Ieti-db activity or evidence",
    "ca": "Importa una activitat o evidència d’Ieti-db"
  },
  "Importar JSON": {
    "en": "Import JSON",
    "ca": "Importa JSON"
  },
  "Importar un CSV con encabezados de columna": {
    "en": "Import a CSV with column headers",
    "ca": "Importa un CSV amb capçaleres de columna"
  },
  "Imprimir / Guardar PDF": {
    "en": "Print / Save PDF",
    "ca": "Imprimeix / Desa PDF"
  },
  "Índice": {
    "en": "Index",
    "ca": "Índex"
  },
  "Índice creado": {
    "en": "Index created",
    "ca": "Índex creat"
  },
  "Índice UNIQUE": {
    "en": "UNIQUE index",
    "ca": "Índex UNIQUE"
  },
  "Ejecutar": {
    "en": "Run",
    "ca": "Executa"
  },
  "El archivo no incluye nombre, ruta de base de datos, respuestas ni filas.": {
    "en": "The file does not include a name, database path, answers or rows.",
    "ca": "El fitxer no inclou nom, ruta de la base de dades, respostes ni files."
  },
  "El archivo SQLite o uno de sus sidecars permite acceso a grupo/otros usuarios. Ajusta sus permisos si contiene datos del alumnado.": {
    "en": "The SQLite file or one of its sidecars allows group/other users to access it. Adjust its permissions if it contains student data.",
    "ca": "El fitxer SQLite o un dels seus fitxers auxiliars permet l'accés al grup o a altres usuaris. Ajusta'n els permisos si conté dades de l'alumnat."
  },
  "El filtro trata el valor como texto literal; no se ejecuta SQL escrito por el usuario. Puedes agrupar por un campo y contar filas o calcular suma, media, mínimo y máximo sobre otro. Suma y media requieren valores numéricos. El límite es": {
    "en": "The filter treats the value as literal text; user-written SQL is not executed. You can group by one field and count rows, or calculate the sum, average, minimum and maximum for another. Sum and average require numeric values. The limit is",
    "ca": "El filtre tracta el valor com a text literal; no s'executa l'SQL escrit per l'usuari. Pots agrupar per un camp i comptar files, o calcular la suma, la mitjana, el mínim i el màxim d'un altre. La suma i la mitjana requereixen valors numèrics. El límit és"
  },
  "El objeto «": {
    "en": "The object “",
    "ca": "L'objecte «"
  },
  "El progreso se guarda localmente en la metadata SQLite de esta base (no está cifrada). La evidencia exportada no incluye datos personales ni filas de la base.": {
    "en": "Progress is saved locally in this database's SQLite metadata (not encrypted). Exported evidence does not include personal data or database rows.",
    "ca": "El progrés es desa localment a les metadades SQLite d'aquesta base de dades (no estan xifrades). L'evidència exportada no inclou dades personals ni files de la base de dades."
  },
  "Elegir fichero…": {
    "en": "Choose file…",
    "ca": "Tria un fitxer…"
  },
  "Elige columna": {
    "en": "Choose column",
    "ca": "Tria una columna"
  },
  "Elige un campo": {
    "en": "Choose a field",
    "ca": "Tria un camp"
  },
  "Elige una columna válida para agrupar.": {
    "en": "Choose a valid column to group by.",
    "ca": "Tria una columna vàlida per agrupar."
  },
  "Elige una columna válida para calcular el resumen.": {
    "en": "Choose a valid column to calculate the summary.",
    "ca": "Tria una columna vàlida per calcular el resum."
  },
  "Elige una tabla de origen válida.": {
    "en": "Choose a valid source table.",
    "ca": "Tria una taula d'origen vàlida."
  },
  "Eliminar": {
    "en": "Delete",
    "ca": "Suprimeix"
  },
  "Eliminar columna": {
    "en": "Delete column",
    "ca": "Suprimeix la columna"
  },
  "Eliminar índice": {
    "en": "Delete index",
    "ca": "Suprimeix l'índex"
  },
  "Eliminar registros": {
    "en": "Delete records",
    "ca": "Suprimeix els registres"
  },
  "Eliminar tabla": {
    "en": "Delete table",
    "ca": "Suprimeix la taula"
  },
  "Empieza desde cero con un archivo SQLite nuevo y vacío.": {
    "en": "Start from scratch with a new, empty SQLite file.",
    "ca": "Comença de zero amb un fitxer SQLite nou i buit."
  },
  "Escribe el valor; no hace falta conocer SQL": {
    "en": "Enter the value; you don't need to know SQL",
    "ca": "Escriu el valor; no cal que sàpigues SQL"
  },
  "Escribe un nombre para el informe.": {
    "en": "Enter a name for the report.",
    "ca": "Escriu un nom per a l'informe."
  },
  "Escribe una consulta y pulsa Ejecutar.": {
    "en": "Enter a query and click Run.",
    "ca": "Escriu una consulta i fes clic a Executa."
  },
  "Esquema": {
    "en": "Schema",
    "ca": "Esquema"
  },
  "Esta acción no tiene deshacer automático.": {
    "en": "This action cannot be undone automatically.",
    "ca": "Aquesta acció no es pot desfer automàticament."
  },
  "Esta base de datos no contiene tablas ni vistas.": {
    "en": "This database contains no tables or views.",
    "ca": "Aquesta base de dades no conté taules ni vistes."
  },
  "Esta tabla no ofrece un identificador de fila. Puedes recorrer los datos, pero no guardar cambios en registros existentes.": {
    "en": "This table does not provide a row identifier. You can browse the data, but you cannot save changes to existing records.",
    "ca": "Aquesta taula no ofereix cap identificador de fila. Pots consultar les dades, però no desar canvis als registres existents."
  },
  "Esta tabla no tiene campos. Actualiza la vista o revisa su estructura.": {
    "en": "This table has no fields. Refresh the view or check its structure.",
    "ca": "Aquesta taula no té camps. Actualitza la vista o revisa'n l'estructura."
  },
  "Este campo enlaza con otra tabla": {
    "en": "This field links to another table",
    "ca": "Aquest camp enllaça amb una altra taula"
  },
  "Estructura": {
    "en": "Structure",
    "ca": "Estructura"
  },
  "Etiqueta": {
    "en": "Label",
    "ca": "Etiqueta"
  },
  "Etiquetas (separadas por comas)": {
    "en": "Tags (comma-separated)",
    "ca": "Etiquetes (separades per comes)"
  },
  "Evidencia exportada. No incluye nombre, consultas, rutas ni filas de la base.": {
    "en": "Exported evidence. Does not include name, queries, paths or database rows.",
    "ca": "Evidència exportada. No inclou el nom, les consultes, les rutes ni les files de la base de dades."
  },
  "Evidencia importada": {
    "en": "Imported evidence",
    "ca": "Evidència importada"
  },
  "Evidencia importada para revisión local.": {
    "en": "Evidence imported for local review.",
    "ca": "Evidència importada per revisar-la localment."
  },
  "Exportar a CSV": {
    "en": "Export to CSV",
    "ca": "Exporta a CSV"
  },
  "Exportar actividad didáctica": {
    "en": "Export learning activity",
    "ca": "Exporta l'activitat didàctica"
  },
  "No hay tablas disponibles": {
    "en": "No tables available",
    "ca": "No hi ha taules disponibles"
  },
  "No hay tablas todavía": {
    "en": "No tables yet",
    "ca": "Encara no hi ha taules"
  },
  "No se puede crear una auto-relación": {
    "en": "A self-relationship cannot be created",
    "ca": "No es pot crear una autorelació"
  },
  "No se puede editar este registro.": {
    "en": "This record cannot be edited.",
    "ca": "Aquest registre no es pot editar."
  },
  "No todavía. Revisa la explicación y vuelve a intentarlo.": {
    "en": "Not yet. Review the explanation and try again.",
    "ca": "Encara no. Revisa l’explicació i torna-ho a provar."
  },
  "No unir": {
    "en": "Do not join",
    "ca": "No unir"
  },
  "nombre": {
    "en": "name",
    "ca": "nom"
  },
  "Nombre": {
    "en": "Name",
    "ca": "Nom"
  },
  "Nombre (opcional, se genera automáticamente)": {
    "en": "Name (optional, generated automatically)",
    "ca": "Nom (opcional, es genera automàticament)"
  },
  "Nombre de la tabla": {
    "en": "Table name",
    "ca": "Nom de la taula"
  },
  "Nombre del diseño": {
    "en": "Layout name",
    "ca": "Nom del disseny"
  },
  "Nombre del formulario": {
    "en": "Form name",
    "ca": "Nom del formulari"
  },
  "NOT NULL": {
    "en": "NOT NULL",
    "ca": "NOT NULL"
  },
  "nota": {
    "en": "grade",
    "ca": "nota"
  },
  "Nueva": {
    "en": "New",
    "ca": "Nova"
  },
  "Nueva actividad": {
    "en": "New activity",
    "ca": "Activitat nova"
  },
  "Nueva tabla": {
    "en": "New table",
    "ca": "Taula nova"
  },
  "Nuevo campo FK en «": {
    "en": "New FK field in «",
    "ca": "Camp FK nou a «"
  },
  "Nuevo nombre": {
    "en": "New name",
    "ca": "Nom nou"
  },
  "Nuevo registro": {
    "en": "New record",
    "ca": "Registre nou"
  },
  "NULL": {
    "en": "NULL",
    "ca": "NULL"
  },
  "Objetivo": {
    "en": "Objective",
    "ca": "Objectiu"
  },
  "Objetivo:": {
    "en": "Objective:",
    "ca": "Objectiu:"
  },
  "Obligatorio": {
    "en": "Required",
    "ca": "Obligatori"
  },
  "Operador": {
    "en": "Operator",
    "ca": "Operador"
  },
  "Orden de las columnas": {
    "en": "Column order",
    "ca": "Ordre de les columnes"
  },
  "Orden original": {
    "en": "Original order",
    "ca": "Ordre original"
  },
  "Ordena la nota de menor a mayor; comprueba que aparecen Hugo y Marcos.": {
    "en": "Sort grades from lowest to highest; check that Hugo and Marcos appear.",
    "ca": "Ordena les notes de menor a major; comprova que hi apareixen en Hugo i en Marcos."
  },
  "Ordenar por": {
    "en": "Sort by",
    "ca": "Ordena per"
  },
  "p. ej. clientes": {
    "en": "e.g. customers",
    "ca": "p. ex. clients"
  },
  "p. ej. Consulta de notas por ciclo": {
    "en": "e.g. Grades query by programme",
    "ca": "p. ex. Consulta de notes per cicle"
  },
  "p. ej. Ficha del alumno": {
    "en": "e.g. Student record",
    "ca": "p. ex. Fitxa de l’alumne"
  },
  "p. ej. Inventario por almacén": {
    "en": "e.g. Inventory by warehouse",
    "ca": "p. ex. Inventari per magatzem"
  },
  "p. ej. Ventas, Trimestre 2": {
    "en": "e.g. Sales, Term 2",
    "ca": "p. ex. Vendes, trimestre 2"
  },
  "Paquete de actividad exportado. No contiene filas de la base de datos.": {
    "en": "Activity package exported. It does not contain any database rows.",
    "ca": "Paquet d’activitat exportat. No conté cap fila de la base de dades."
  },
  "Índices": {
    "en": "Indexes",
    "ca": "Índexs"
  },
  "Informe eliminado.": {
    "en": "Report deleted.",
    "ca": "Informe eliminat."
  },
  "Informes": {
    "en": "Reports",
    "ca": "Informes"
  },
  "Inicia un ejercicio SQL con una base en memoria y datos ficticios. La conexión es independiente de la base de datos abierta; las consultas se revierten al evaluarse y puedes cerrar o reiniciar el ejercicio sin afectar tus tablas.": {
    "en": "Start an SQL exercise with an in-memory database and sample data. The connection is independent of the open database; queries are rolled back when evaluated, and you can close or restart the exercise without affecting your tables.",
    "ca": "Inicia un exercici SQL amb una base de dades en memòria i dades fictícies. La connexió és independent de la base de dades oberta; les consultes es reverteixen quan s'avaluen i pots tancar o reiniciar l'exercici sense afectar les teves taules."
  },
  "Iniciar práctica aislada": {
    "en": "Start isolated practice",
    "ca": "Inicia una pràctica aïllada"
  },
  "Insertar una fila vacía": {
    "en": "Insert an empty row",
    "ca": "Insereix una fila buida"
  },
  "Instrucciones": {
    "en": "Instructions",
    "ca": "Instruccions"
  },
  "Ir al editor SQL": {
    "en": "Go to SQL editor",
    "ca": "Ves a l'editor SQL"
  },
  "La actividad se guarda como metadata de esta base. Al exportarla, solo se incluyen las instrucciones y la rúbrica; no se adjuntan tablas, filas ni datos personales.": {
    "en": "The activity is saved as metadata for this database. When exported, only the instructions and rubric are included; tables, rows, and personal data are not attached.",
    "ca": "L'activitat es desa com a metadades d'aquesta base de dades. En exportar-la, només s'hi inclouen les instruccions i la rúbrica; no s'hi adjunten taules, files ni dades personals."
  },
  "La base temporal de ejercicios se ha reiniciado.": {
    "en": "The temporary exercise database has been reset.",
    "ca": "S'ha reiniciat la base de dades temporal dels exercicis."
  },
  "La consulta contiene una operación que puede modificar o eliminar datos o estructura. Revisa el SQL antes de continuar:": {
    "en": "The query contains an operation that may modify or delete data or structure. Review the SQL before continuing:",
    "ca": "La consulta conté una operació que pot modificar o eliminar dades o l'estructura. Revisa l'SQL abans de continuar:"
  },
  "Las columnas NOT NULL necesitan un DEFAULT para tablas con datos. No se pueden añadir\n        columnas PK a una tabla existente.": {
    "en": "NOT NULL columns need a DEFAULT for tables with data. PK columns cannot be added\n        to an existing table.",
    "ca": "Les columnes NOT NULL necessiten un DEFAULT en taules amb dades. No es poden afegir\n        columnes PK a una taula existent."
  },
  "Las relaciones solo se pueden crear entre tablas": {
    "en": "Relationships can only be created between tables",
    "ca": "Les relacions només es poden crear entre taules"
  },
  "Las vistas se muestran como referencia; solo las tablas admiten nuevas relaciones.": {
    "en": "Views are shown for reference; only tables can have new relationships.",
    "ca": "Les vistes es mostren com a referència; només les taules admeten relacions noves."
  },
  "Leyenda de cardinalidad": {
    "en": "Cardinality legend",
    "ca": "Llegenda de cardinalitat"
  },
  "Leyendo columnas…": {
    "en": "Reading columns…",
    "ca": "Llegint les columnes…"
  },
  "Lienzo del diagrama entidad-relación": {
    "en": "Entity-relationship diagram canvas",
    "ca": "Llenç del diagrama entitat-relació"
  },
  "Límite de filas (1–5000)": {
    "en": "Row limit (1–5000)",
    "ca": "Límit de files (1–5000)"
  },
  "Marca una o más columnas; aquí podrás cambiar su orden.": {
    "en": "Select one or more columns; you can change their order here.",
    "ca": "Marca una o més columnes; aquí en podràs canviar l'ordre."
  },
  "Máximo": {
    "en": "Maximum",
    "ca": "Màxim"
  },
  "Máximo de registros": {
    "en": "Maximum number of records",
    "ca": "Nombre màxim de registres"
  },
  "mayor que": {
    "en": "greater than",
    "ca": "més gran que"
  },
  "Media": {
    "en": "Average",
    "ca": "Mitjana"
  },
  "menor que": {
    "en": "less than",
    "ca": "menys que"
  },
  "Mínimo": {
    "en": "Minimum",
    "ca": "Mínim"
  },
  "Mis informes": {
    "en": "My reports",
    "ca": "Els meus informes"
  },
  "Modo docente": {
    "en": "Teacher mode",
    "ca": "Mode docent"
  },
  "Modo docente bloqueado · solo el administrador puede habilitarlo": {
    "en": "Teacher mode locked · only the administrator can enable it",
    "ca": "Mode docent bloquejat · només l'administrador el pot habilitar"
  },
  "ms": {
    "en": "ms",
    "ca": "ms"
  },
  "N": {
    "en": "N",
    "ca": "N"
  },
  "N · hija": {
    "en": "N · child",
    "ca": "N · filla"
  },
  "Ninguno (detalle)": {
    "en": "None (detail)",
    "ca": "Cap (detall)"
  },
  "NN": {
    "en": "NN",
    "ca": "NN"
  },
  "No": {
    "en": "No",
    "ca": "No"
  },
  "No hay registros que coincidan con este criterio.": {
    "en": "No records match this criterion.",
    "ca": "No hi ha registres que coincideixin amb aquest criteri."
  },
  "para aprender": {
    "en": "for learning",
    "ca": "per aprendre"
  },
  "Pasos y recursos necesarios": {
    "en": "Steps and resources needed",
    "ca": "Passos i recursos necessaris"
  },
  "Permisos de archivo amplios": {
    "en": "Broad file permissions",
    "ca": "Permisos de fitxer amplis"
  },
  "Pista": {
    "en": "Hint",
    "ca": "Pista"
  },
  "PK": {
    "en": "PK",
    "ca": "PK"
  },
  "Por ahora, las relaciones gráficas requieren una clave primaria de una sola columna": {
    "en": "For now, graphical relationships require a single-column primary key",
    "ca": "De moment, les relacions gràfiques requereixen una clau primària d’una sola columna"
  },
  "Práctica activa: filtrar y ordenar alumnado": {
    "en": "Active practice: filter and sort students",
    "ca": "Pràctica activa: filtrar i ordenar l’alumnat"
  },
  "Práctica aislada iniciada. La base abierta permanece intacta.": {
    "en": "Isolated practice started. The open database remains unchanged.",
    "ca": "S’ha iniciat la pràctica aïllada. La base de dades oberta es manté intacta."
  },
  "Práctica guiada: filtrar y ordenar alumnado": {
    "en": "Guided practice: filter and sort students",
    "ca": "Pràctica guiada: filtrar i ordenar l’alumnat"
  },
  "Práctica superada anteriormente.": {
    "en": "Practice completed previously.",
    "ca": "Pràctica superada anteriorment."
  },
  "Práctica terminada; se ha descartado su base temporal.": {
    "en": "Practice complete; its temporary database has been discarded.",
    "ca": "Pràctica acabada; s’ha descartat la base de dades temporal."
  },
  "Prepara fichas y revisa evidencias locales, sin enviar datos a ningún servicio.": {
    "en": "Prepare worksheets and review local evidence without sending data to any service.",
    "ca": "Prepara fitxes i revisa evidències locals, sense enviar dades a cap servei."
  },
  "Preparar los datos": {
    "en": "Prepare the data",
    "ca": "Preparar les dades"
  },
  "Procesando…": {
    "en": "Processing…",
    "ca": "S’està processant…"
  },
  "Qué debe aprender el grupo": {
    "en": "What the group should learn",
    "ca": "Què ha d’aprendre el grup"
  },
  "Quitar columna": {
    "en": "Remove column",
    "ca": "Suprimeix la columna"
  },
  "Recargar": {
    "en": "Reload",
    "ca": "Torna a carregar"
  },
  "Recuento de filas": {
    "en": "Row count",
    "ca": "Recompte de files"
  },
  "Registro anterior": {
    "en": "Previous record",
    "ca": "Registre anterior"
  },
  "Registro guardado": {
    "en": "Record saved",
    "ca": "Registre desat"
  },
  "Registro seleccionado:": {
    "en": "Selected record:",
    "ca": "Registre seleccionat:"
  },
  "Registro siguiente": {
    "en": "Next record",
    "ca": "Registre següent"
  },
  "registro(s) cargados": {
    "en": "record(s) loaded",
    "ca": "registre(s) carregats"
  },
  "Reiniciar práctica": {
    "en": "Restart practice",
    "ca": "Reinicia la pràctica"
  },
  "Relación 1:1 (crear también una restricción UNIQUE)": {
    "en": "1:1 relationship (also create a UNIQUE constraint)",
    "ca": "Relació 1:1 (crea també una restricció UNIQUE)"
  },
  "Relaciones entre tablas": {
    "en": "Relationships between tables",
    "ca": "Relacions entre taules"
  },
  "Renombrar": {
    "en": "Rename",
    "ca": "Canvia el nom"
  },
  "Renombrar columna": {
    "en": "Rename column",
    "ca": "Canvia el nom de la columna"
  },
  "Renombrar tabla": {
    "en": "Rename table",
    "ca": "Canvia el nom de la taula"
  },
  "Restablecer": {
    "en": "Reset",
    "ca": "Restableix"
  },
  "Restricciones": {
    "en": "Constraints",
    "ca": "Restriccions"
  },
  "Reto superado y guardado.": {
    "en": "Challenge completed and saved.",
    "ca": "Repte superat i desat."
  },
  "Rúbrica, requisitos o criterios observables": {
    "en": "Rubric, requirements or observable criteria",
    "ca": "Rúbrica, requisits o criteris observables"
  },
  "Ruta local guardada en la celda": {
    "en": "Local path saved in the cell",
    "ca": "Ruta local desada a la cel·la"
  },
  "Ruta para practicar conceptos de bases de datos, relaciones, formularios, informes y CSV en Ofimática de SMX. Combina retos de conceptos con una consulta SQL evaluada sobre datos ficticios.": {
    "en": "A pathway for practising database concepts, relationships, forms, reports and CSV in SMX Office Applications. Combines concept challenges with an assessed SQL query using fictional data.",
    "ca": "Itinerari per practicar conceptes de bases de dades, relacions, formularis, informes i CSV a Ofimàtica de SMX. Combina reptes conceptuals amb una consulta SQL avaluable sobre dades fictícies."
  },
  "Unir con otra tabla (opcional)": {
    "en": "Join with another table (optional)",
    "ca": "Uneix amb una altra taula (opcional)"
  },
  "UQ": {
    "en": "UQ",
    "ca": "UQ"
  },
  "Usar SQL en el editor": {
    "en": "Use SQL in the editor",
    "ca": "Fes servir SQL a l’editor"
  },
  "vacío": {
    "en": "empty",
    "ca": "buit"
  },
  "Valor": {
    "en": "Value",
    "ca": "Valor"
  },
  "Valor a buscar": {
    "en": "Value to search for",
    "ca": "Valor que cal cercar"
  },
  "valor del filtro": {
    "en": "filter value",
    "ca": "valor del filtre"
  },
  "Valor por defecto": {
    "en": "Default value",
    "ca": "Valor per defecte"
  },
  "Ver y modificar la estructura": {
    "en": "View and modify the structure",
    "ca": "Mostra i modifica l’estructura"
  },
  "Vista previa del informe": {
    "en": "Report preview",
    "ca": "Previsualització de l’informe"
  },
  "vistas · SQLite": {
    "en": "views · SQLite",
    "ca": "vistes · SQLite"
  },
  "Volver a Aprender": {
    "en": "Back to Learning",
    "ca": "Torna a Aprendre"
  },
  "Volver a cargar registros": {
    "en": "Reload records",
    "ca": "Torna a carregar els registres"
  },
  "WHERE": {
    "en": "WHERE",
    "ca": "WHERE"
  },
  "y": {
    "en": "and",
    "ca": "i"
  },
  "y sus datos? Esta acción no se puede\n              deshacer.": {
    "en": "and its data? This action cannot be\n              undone.",
    "ca": "i les seves dades? Aquesta acció no es pot\n              desfer."
  },
  "Zoom del diagrama": {
    "en": "Diagram zoom",
    "ca": "Zoom del diagrama"
  },
  "Se alcanzó el límite configurado; puede haber más registros.": {
    "en": "The configured limit has been reached; there may be more records.",
    "ca": "S'ha assolit el límit configurat; pot haver-hi més registres."
  },
  "Se añadirá una columna de clave foránea a": {
    "en": "A foreign key column will be added to",
    "ca": "S'afegirà una columna de clau forana a"
  },
  "Selecciona al menos una columna para la vista previa.": {
    "en": "Select at least one column for the preview.",
    "ca": "Selecciona almenys una columna per a la previsualització."
  },
  "Selecciona al menos una columna.": {
    "en": "Select at least one column.",
    "ca": "Selecciona almenys una columna."
  },
  "Selecciona las columnas": {
    "en": "Select columns",
    "ca": "Selecciona les columnes"
  },
  "Selecciona una respuesta antes de comprobar.": {
    "en": "Select an answer before checking.",
    "ca": "Selecciona una resposta abans de comprovar-ho."
  },
  "Selecciona una sola fila para gestionar adjuntos BLOB y rutas a ficheros": {
    "en": "Select a single row to manage BLOB attachments and file paths",
    "ca": "Selecciona una sola fila per gestionar els adjunts BLOB i les rutes dels fitxers"
  },
  "Selecciona una tabla con columnas.": {
    "en": "Select a table with columns.",
    "ca": "Selecciona una taula amb columnes."
  },
  "Sí": {
    "en": "Yes",
    "ca": "Sí"
  },
  "Si es una base importante, guarda antes una copia desde «Copia».": {
    "en": "If this is an important database, save a backup first from «Backup».",
    "ca": "Si és una base de dades important, desa'n primer una còpia des de «Còpia»."
  },
  "Sin agrupación": {
    "en": "No grouping",
    "ca": "Sense agrupació"
  },
  "Sin base de datos abierta.": {
    "en": "No database is open.",
    "ca": "No hi ha cap base de dades oberta."
  },
  "Sin claves foráneas.": {
    "en": "No foreign keys.",
    "ca": "No hi ha claus foranes."
  },
  "Sin filtro": {
    "en": "No filter",
    "ca": "Sense filtre"
  },
  "Sin índices definidos.": {
    "en": "No indexes defined.",
    "ca": "No hi ha índexs definits."
  },
  "Sin ordenación": {
    "en": "No sorting",
    "ca": "Sense ordenació"
  },
  "Sin UNIQUE, varias filas hijas pueden referenciar una misma fila padre (1:N). Con UNIQUE, cada padre puede tener como máximo una fila hija (1:1).": {
    "en": "Without UNIQUE, multiple child rows can reference the same parent row (1:N). With UNIQUE, each parent can have at most one child row (1:1).",
    "ca": "Sense UNIQUE, diverses files filles poden fer referència a una mateixa fila pare (1:N). Amb UNIQUE, cada pare pot tenir com a màxim una fila filla (1:1)."
  },
  "Sin valor (NULL)": {
    "en": "No value (NULL)",
    "ca": "Sense valor (NULL)"
  },
  "SQL copiado al portapapeles": {
    "en": "SQL copied to clipboard",
    "ca": "SQL copiat al porta-retalls"
  },
  "SQLite · local": {
    "en": "SQLite · local",
    "ca": "SQLite · local"
  },
  "Subtítulo (opcional)": {
    "en": "Subtitle (optional)",
    "ca": "Subtítol (opcional)"
  },
  "Suma": {
    "en": "Sum",
    "ca": "Suma"
  },
  "Suma y media solo están disponibles para columnas de tipo numérico.": {
    "en": "Sum and average are only available for numeric columns.",
    "ca": "La suma i la mitjana només estan disponibles per a les columnes numèriques."
  },
  "Tabla": {
    "en": "Table",
    "ca": "Taula"
  },
  "Tabla de origen": {
    "en": "Source table",
    "ca": "Taula d'origen"
  },
  "Tabla eliminada": {
    "en": "Table deleted",
    "ca": "Taula eliminada"
  },
  "Tabla renombrada": {
    "en": "Table renamed",
    "ca": "Taula canviada de nom"
  },
  "tablas ·": {
    "en": "tables ·",
    "ca": "taules ·"
  },
  "Terminar práctica": {
    "en": "Finish exercise",
    "ca": "Acaba la pràctica"
  },
  "Tipo": {
    "en": "Type",
    "ca": "Tipus"
  },
  "Título": {
    "en": "Title",
    "ca": "Títol"
  },
  "Título del informe": {
    "en": "Report title",
    "ca": "Títol de l'informe"
  },
  "Todavía no hay informes guardados. Configura uno y pulsa «Guardar diseño» para conservarlo en esta base de datos.": {
    "en": "No reports have been saved yet. Configure one and click «Save layout» to keep it in this database.",
    "ca": "Encara no s'ha desat cap informe. Configura'n un i fes clic a «Desa el disseny» per conservar-lo en aquesta base de dades."
  },
  "Última edición de celda deshecha.": {
    "en": "Last cell edit undone.",
    "ca": "S'ha desfet l'última edició de cel·la."
  },
  "UNIQUE": {
    "en": "UNIQUE",
    "ca": "UNIQUE"
  },
  "Seleccionar idioma": {
    "en": "Select language",
    "ca": "Tria l’idioma"
  },
  "Bases de datos SQLite": {
    "en": "SQLite databases",
    "ca": "Bases de dades SQLite"
  },
  "Abierta «{fileName}»": {
    "en": "Opened «{fileName}»",
    "ca": "S’ha obert «{fileName}»"
  },
  "Base de datos creada: {fileName}": {
    "en": "Database created: {fileName}",
    "ca": "Base de dades creada: {fileName}"
  },
  "Tabla «{name}» creada": {
    "en": "Table «{name}» created",
    "ca": "S’ha creat la taula «{name}»"
  },
  "{count} fila(s) eliminada(s)": {
    "en": "{count} row(s) deleted",
    "ca": "S’han eliminat {count} fila(es)"
  },
  "{count} fila(s) exportadas a CSV": {
    "en": "{count} row(s) exported to CSV",
    "ca": "S’han exportat {count} fila(es) a CSV"
  },
  "{count} registro(s) importados correctamente": {
    "en": "{count} record(s) imported successfully",
    "ca": "S’han importat correctament {count} registre(s)"
  },
  "Relación detectada: {sourceTable}.{sourceColumn} → {targetTable}.{targetColumn}": {
    "en": "Relationship detected: {sourceTable}.{sourceColumn} → {targetTable}.{targetColumn}",
    "ca": "Relació detectada: {sourceTable}.{sourceColumn} → {targetTable}.{targetColumn}"
  },
  "La tabla «{table}» no tiene una clave primaria para referenciar": {
    "en": "Table «{table}» has no primary key to reference",
    "ca": "La taula «{table}» no té cap clau primària per referenciar"
  },
  "La columna «{column}» ya existe en «{table}».": {
    "en": "Column «{column}» already exists in «{table}».",
    "ca": "La columna «{column}» ja existeix a «{table}»."
  },
  "Adjuntar archivo a «{column}»": {
    "en": "Attach file to «{column}»",
    "ca": "Adjunta un fitxer a «{column}»"
  },
  "Guardar adjunto de «{column}»": {
    "en": "Save attachment from «{column}»",
    "ca": "Desa el fitxer adjunt de «{column}»"
  },
  "Vincular fichero en «{column}»": {
    "en": "Link file in «{column}»",
    "ca": "Enllaça un fitxer a «{column}»"
  },
  "Adjunto guardado ({bytes} bytes)": {
    "en": "Attachment saved ({bytes} bytes)",
    "ca": "Fitxer adjunt desat ({bytes} bytes)"
  },
  "Adjunto exportado ({bytes} bytes)": {
    "en": "Attachment exported ({bytes} bytes)",
    "ca": "Fitxer adjunt exportat ({bytes} bytes)"
  },
  "El archivo se copia dentro de la base de datos SQLite. Límite: 100 MiB por archivo.{replacement}": {
    "en": "The file is copied into the SQLite database. Limit: 100 MiB per file.{replacement}",
    "ca": "El fitxer es copia dins de la base de dades SQLite. Límit: 100 MiB per fitxer.{replacement}"
  },
  "BLOB · {bytes} bytes": {
    "en": "BLOB · {bytes} bytes",
    "ca": "BLOB · {bytes} bytes"
  },
  "Formulario de {table}": {
    "en": "Form for {table}",
    "ca": "Formulari de {table}"
  },
  "No se pudieron cargar los formularios: {error}": {
    "en": "Could not load forms: {error}",
    "ca": "No s’han pogut carregar els formularis: {error}"
  },
  "No se pudieron cargar las opciones relacionadas: {error}": {
    "en": "Could not load related options: {error}",
    "ca": "No s’han pogut carregar les opcions relacionades: {error}"
  },
  "No se pudo guardar la configuración: {error}": {
    "en": "Could not save settings: {error}",
    "ca": "No s’ha pogut desar la configuració: {error}"
  },
  "Formulario {number} de {table}": {
    "en": "Form {number} of {table}",
    "ca": "Formulari {number} de {table}"
  },
  "«{column}» debe ser un número válido.": {
    "en": "«{column}» must be a valid number.",
    "ca": "«{column}» ha de ser un nombre vàlid."
  },
  "«{column}» debe ser un número entero.": {
    "en": "«{column}» must be an integer.",
    "ca": "«{column}» ha de ser un nombre enter."
  },
  "Completa «{field}»: este campo es obligatorio.": {
    "en": "Complete «{field}»: this field is required.",
    "ca": "Completa «{field}»: aquest camp és obligatori."
  },
  "Mostrar {field}": {
    "en": "Show {field}",
    "ca": "Mostra {field}"
  },
  "Etiqueta para {field}": {
    "en": "Label for {field}",
    "ca": "Etiqueta per a {field}"
  },
  "Progreso {completed} de {total}": {
    "en": "Progress: {completed} of {total}",
    "ca": "Progrés: {completed} de {total}"
  },
  "{completed} de {total} objetivos · {percentage}%": {
    "en": "{completed} of {total} objectives · {percentage}%",
    "ca": "{completed} de {total} objectius · {percentage}%"
  },
  "Progreso de aprendizaje": {
    "en": "Learning progress",
    "ca": "Progrés d’aprenentatge"
  },
  "Arrastrar desde {table}": {
    "en": "Drag from {table}",
    "ca": "Arrossega des de {table}"
  },
  "Conector de destino para {table}": {
    "en": "Target connector for {table}",
    "ca": "Connector de destinació per a {table}"
  },
  "Tabla «{table}»": {
    "en": "Table «{table}»",
    "ca": "Taula «{table}»"
  },
  "Vista «{table}»": {
    "en": "View «{table}»",
    "ca": "Vista «{table}»"
  },
  "Añadir columna a «{table}»": {
    "en": "Add column to «{table}»",
    "ca": "Afegeix una columna a «{table}»"
  },
  "Nuevo índice en «{table}»": {
    "en": "New index on «{table}»",
    "ca": "Índex nou a «{table}»"
  },
  "Importar CSV en «{table}»": {
    "en": "Import CSV into «{table}»",
    "ca": "Importa un CSV a «{table}»"
  },
  "Adjunto de «{table}»": {
    "en": "Attachment from «{table}»",
    "ca": "Fitxer adjunt de «{table}»"
  },
  "El archivo se copia dentro de la base de datos SQLite. Límite: 100 MiB por archivo. Al adjuntar otro, se reemplazará el contenido actual.": {
    "en": "The file is copied into the SQLite database. Limit: 100 MiB per file. Attaching another file will replace the current content.",
    "ca": "El fitxer es copia dins de la base de dades SQLite. Límit: 100 MiB per fitxer. Si n’adjuntes un altre, se substituirà el contingut actual."
  },
  "No se pudieron cargar los formularios:": {
    "en": "Could not load forms:",
    "ca": "No s’han pogut carregar els formularis:"
  },
  "No se pudo guardar la configuración:": {
    "en": "Could not save settings:",
    "ca": "No s’ha pogut desar la configuració:"
  },
  "idioma": {
    "en": "language",
    "ca": "idioma"
  },
  "Idioma": {
    "en": "Language",
    "ca": "Idioma"
  },
  "Tablas, campos y registros": {
    "en": "Tables, fields, and records",
    "ca": "Taules, camps i registres"
  },
  "Organizar la información": {
    "en": "Organizing information",
    "ca": "Organitzar la informació"
  },
  "Una tabla agrupa datos del mismo tipo; cada columna es un campo y cada fila representa un registro.": {
    "en": "A table groups data of the same kind; each column is a field, and each row represents a record.",
    "ca": "Una taula agrupa dades del mateix tipus; cada columna és un camp i cada fila representa un registre."
  },
  "En una tabla de alumnado, ¿qué representa una fila?": {
    "en": "In a student table, what does a row represent?",
    "ca": "En una taula d'alumnes, què representa una fila?"
  },
  "Un campo, como el correo electrónico": {
    "en": "A field, such as an email address",
    "ca": "Un camp, com ara l'adreça electrònica"
  },
  "Un registro: los datos de una persona": {
    "en": "A record: one person's data",
    "ca": "Un registre: les dades d'una persona"
  },
  "Toda la base de datos": {
    "en": "The entire database",
    "ca": "Tota la base de dades"
  },
  "¡Correcto! Una fila reúne los valores de los campos para un registro.": {
    "en": "Correct! A row brings together the field values for one record.",
    "ca": "Correcte! Una fila agrupa els valors dels camps d'un registre."
  },
  "Explorar estructura de tabla": {
    "en": "Explore table structure",
    "ca": "Explora l'estructura de la taula"
  },
  "La clave primaria": {
    "en": "The primary key",
    "ca": "La clau primària"
  },
  "Identificar cada registro": {
    "en": "Identifying each record",
    "ca": "Identificar cada registre"
  },
  "Una clave primaria distingue una fila de todas las demás. Suele ser un número id y no debe repetirse.": {
    "en": "A primary key distinguishes one row from all others. It is usually an ID number and must not be repeated.",
    "ca": "Una clau primària distingeix una fila de totes les altres. Sol ser un número id i no s'ha de repetir."
  },
  "¿Para qué sirve principalmente la clave primaria?": {
    "en": "What is the primary purpose of a primary key?",
    "ca": "Quina és la funció principal de la clau primària?"
  },
  "Identificar cada registro de forma única": {
    "en": "Uniquely identify each record",
    "ca": "Identificar cada registre de manera única"
  },
  "Dar formato de impresión a la tabla": {
    "en": "Format the table for printing",
    "ca": "Donar format d'impressió a la taula"
  },
  "Crear una copia de seguridad": {
    "en": "Create a backup",
    "ca": "Crear una còpia de seguretat"
  },
  "¡Exacto! La clave primaria permite localizar una fila sin confundirla con otra.": {
    "en": "Exactly! The primary key lets you find a row without confusing it with another.",
    "ca": "Exacte! La clau primària permet localitzar una fila sense confondre-la amb cap altra."
  },
  "Ver una estructura": {
    "en": "View a table structure",
    "ca": "Mostra una estructura"
  },
  "Clave foránea y diagrama": {
    "en": "Foreign keys and diagrams",
    "ca": "Clau forana i diagrama"
  },
  "La clave foránea guarda una referencia a una clave primaria de otra tabla. Así se conectan datos sin duplicar toda la información.": {
    "en": "A foreign key stores a reference to a primary key in another table. This links data without duplicating all the information.",
    "ca": "Una clau forana desa una referència a la clau primària d'una altra taula. Així es connecten dades sense duplicar tota la informació."
  },
  "Si una matrícula contiene alumno_id, ¿qué debería identificar ese valor?": {
    "en": "If an enrolment contains alumno_id, what should that value identify?",
    "ca": "Si una matrícula conté alumno_id, què hauria d'identificar aquest valor?"
  },
  "El nombre de la columna email": {
    "en": "The name of the email column",
    "ca": "El nom de la columna email"
  },
  "La clave primaria de una fila de alumnos": {
    "en": "The primary key of a row in the students table",
    "ca": "La clau primària d'una fila de la taula d'alumnes"
  },
  "La ruta de un archivo CSV": {
    "en": "The path to a CSV file",
    "ca": "La ruta d'un fitxer CSV"
  },
  "¡Bien! alumno_id es una clave foránea cuando referencia el id de un alumno.": {
    "en": "Well done! alumno_id is a foreign key when it refers to a student's ID.",
    "ca": "Molt bé! alumno_id és una clau forana quan fa referència a l'id d'un alumne."
  },
  "Abrir el diagrama relacional": {
    "en": "Open the relationship diagram",
    "ca": "Obre el diagrama relacional"
  },
  "Formularios de captura": {
    "en": "Data-entry forms",
    "ca": "Formularis d'entrada de dades"
  },
  "Introducir datos con claridad": {
    "en": "Entering data clearly",
    "ca": "Introduir dades amb claredat"
  },
  "Un formulario presenta etiquetas comprensibles y controles adecuados. Para una clave foránea, un selector legible ayuda a elegir el registro relacionado.": {
    "en": "A form presents clear labels and suitable controls. For a foreign key, a readable selector helps you choose the related record.",
    "ca": "Un formulari presenta etiquetes entenedores i controls adequats. Per a una clau forana, un selector clar ajuda a triar el registre relacionat."
  },
  "¿Qué ventaja ofrece un selector para elegir un curso relacionado?": {
    "en": "What is the advantage of using a selector to choose a related course?",
    "ca": "Quin avantatge ofereix un selector per triar un curs relacionat?"
  },
  "Muestra opciones comprensibles en vez de pedir memorizar el id": {
    "en": "It shows clear options instead of requiring you to memorise the ID",
    "ca": "Mostra opcions entenedores en lloc d'haver de memoritzar l'id"
  },
  "Duplica automáticamente todas las tablas": {
    "en": "It automatically duplicates all tables",
    "ca": "Duplica automàticament totes les taules"
  },
  "Evita que la base de datos tenga claves primarias": {
    "en": "It removes the need for primary keys in the database",
    "ca": "Evita que la base de dades tingui claus primàries"
  },
  "Correcto. La persona elige un valor legible y el formulario guarda la referencia correspondiente.": {
    "en": "Correct. The user chooses a readable value, and the form saves the corresponding reference.",
    "ca": "Correcte. La persona tria un valor entenedor i el formulari desa la referència corresponent."
  },
  "Diseñar un formulario": {
    "en": "Design a form",
    "ca": "Dissenya un formulari"
  },
  "Informes y totales": {
    "en": "Reports and totals",
    "ca": "Informes i totals"
  },
  "Resumir datos para Ofimática": {
    "en": "Summarising data for Office applications",
    "ca": "Resumir dades per a Ofimàtica"
  },
  "Los informes permiten filtrar, ordenar y agrupar filas. COUNT cuenta registros; SUM suma los valores de un campo numérico.": {
    "en": "Reports let you filter, sort, and group rows. COUNT counts records; SUM adds the values in a numeric field.",
    "ca": "Els informes permeten filtrar, ordenar i agrupar files. COUNT compta registres; SUM suma els valors d'un camp numèric."
  },
  "Para obtener el total de ventas de un campo importe, ¿qué cálculo corresponde?": {
    "en": "To get total sales from an amount field, which calculation should you use?",
    "ca": "Per obtenir el total de vendes d'un camp d'import, quin càlcul cal fer?"
  },
  "Recuento de filas (COUNT)": {
    "en": "Row count (COUNT)",
    "ca": "Recompte de files (COUNT)"
  },
  "Suma (SUM) sobre importe": {
    "en": "Sum (SUM) of amount",
    "ca": "Suma (SUM) de l'import"
  },
  "Mínimo (MIN) sobre importe": {
    "en": "Minimum (MIN) amount",
    "ca": "Mínim (MIN) de l'import"
  },
  "¡Sí! SUM(importe) calcula el total; COUNT solo contaría cuántas filas hay.": {
    "en": "Yes! SUM(importe) calculates the total; COUNT would only count the rows.",
    "ca": "Sí! SUM(importe) calcula el total; COUNT només comptaria les files."
  },
  "Preparar un informe agrupado": {
    "en": "Prepare a grouped report",
    "ca": "Prepara un informe agrupat"
  },
  "Intercambio con CSV": {
    "en": "Exchanging data with CSV",
    "ca": "Intercanvi de dades amb CSV"
  },
  "Importar y exportar desde hojas de cálculo": {
    "en": "Importing and exporting from spreadsheets",
    "ca": "Importar i exportar des de fulls de càlcul"
  },
  "CSV permite intercambiar datos con programas de hojas de cálculo. La primera fila suele contener encabezados que deben corresponder a las columnas.": {
    "en": "CSV lets you exchange data with spreadsheet software. The first row usually contains headers that should match the columns.",
    "ca": "El CSV permet intercanviar dades amb programes de fulls de càlcul. La primera fila sol contenir capçaleres que han de correspondre a les columnes."
  },
  "Al importar un CSV en Ieti-db, ¿qué contiene la primera fila?": {
    "en": "When importing a CSV into Ieti-db, what does the first row contain?",
    "ca": "Quan s'importa un CSV a Ieti-db, què conté la primera fila?"
  },
  "Los nombres de las columnas de destino": {
    "en": "The names of the destination columns",
    "ca": "Els noms de les columnes de destinació"
  },
  "Una imagen de la hoja de cálculo": {
    "en": "An image of the spreadsheet",
    "ca": "Una imatge del full de càlcul"
  },
  "Una consulta SQL obligatoria": {
    "en": "A required SQL query",
    "ca": "Una consulta SQL obligatòria"
  },
  "Correcto. Ieti-db usa los encabezados para asignar cada dato a su columna.": {
    "en": "Correct. Ieti-db uses the headers to assign each value to its column.",
    "ca": "Correcte. Ieti-db fa servir les capçaleres per assignar cada dada a la seva columna."
  },
  "Abrir una tabla para importar CSV": {
    "en": "Open a table to import CSV",
    "ca": "Obre una taula per importar-hi un CSV"
  },
  "Cargando progreso…": {
    "en": "Loading progress…",
    "ca": "S'està carregant el progrés…"
  },
  "Evaluando…": {
    "en": "Evaluating…",
    "ca": "S'està avaluant…"
  },
  "Ejecutar y comprobar": {
    "en": "Run and check",
    "ca": "Executa i comprova"
  },
  "siguiente": {
    "en": "next",
    "ca": "següent"
  },
  "(solución)": {
    "en": "(solution)",
    "ca": "(solució)"
  },
  "Guardando…": {
    "en": "Saving…",
    "ca": "S'està desant…"
  },
  "Comprobar de nuevo": {
    "en": "Check again",
    "ca": "Torna-ho a comprovar"
  },
  "Comprobar respuesta": {
    "en": "Check answer",
    "ca": "Comprova la resposta"
  },
  "WHERE combina condiciones; usa AND para exigir las dos a la vez.": {
    "en": "WHERE combines conditions; use AND to require both at the same time.",
    "ca": "WHERE combina condicions; fes servir AND per exigir-les totes dues alhora."
  },
  "Para ordenar de menor a mayor, añade ORDER BY nota ASC al final.": {
    "en": "To sort from lowest to highest, add ORDER BY nota ASC at the end.",
    "ca": "Per ordenar de menor a major, afegeix ORDER BY nota ASC al final."
  },
  "Consulta completa: SELECT nombre, nota FROM alumnos WHERE ciclo = 'SMX' AND nota >= 8 ORDER BY nota ASC;": {
    "en": "Complete query: SELECT nombre, nota FROM alumnos WHERE ciclo = 'SMX' AND nota >= 8 ORDER BY nota ASC;",
    "ca": "Consulta completa: SELECT nombre, nota FROM alumnos WHERE ciclo = 'SMX' AND nota >= 8 ORDER BY nota ASC;"
  },
  "Deleted {count} row(s)": { "en": "Deleted {count} row(s)", "ca": "S'han suprimit {count} fila(es)" },
  "Exported {count} row(s) to CSV": { "en": "Exported {count} row(s) to CSV", "ca": "S'han exportat {count} fila(es) a CSV" },
  "Import CSV into “{table}”": { "en": "Import CSV into “{table}”", "ca": "Importa un CSV a “{table}”" },
  "CSV files": { "en": "CSV files", "ca": "Fitxers CSV" },
  "Imported {count} record(s) successfully": { "en": "Imported {count} record(s) successfully", "ca": "S'han importat {count} registre(s) correctament" },
  "Undoing…": { "en": "Undoing…", "ca": "S'està desfent…" },
  "Undo cell edit": { "en": "Undo cell edit", "ca": "Desfés l'edició de la cel·la" },
  "Importing…": { "en": "Importing…", "ca": "S'està important…" },
  "Import CSV": { "en": "Import CSV", "ca": "Importa CSV" },
  "No records match the filter.": { "en": "No records match the filter.", "ca": "Cap registre coincideix amb el filtre." },
  "Table has no records.": { "en": "Table has no records.", "ca": "La taula no té registres." },
  " (row limit reached)": { "en": " (row limit reached)", "ca": " (s'ha arribat al límit de files)" },
  "Delete {count} row(s) from “{table}”? This cannot be undone.": { "en": "Delete {count} row(s) from “{table}”? This cannot be undone.", "ca": "Vols suprimir {count} fila(es) de “{table}”? Aquesta acció no es pot desfer." },
  "Attach file to “{column}”": { "en": "Attach file to “{column}”", "ca": "Adjunta un fitxer a “{column}”" },
  "Attachment saved ({bytes} bytes)": { "en": "Attachment saved ({bytes} bytes)", "ca": "S'ha desat el fitxer adjunt ({bytes} bytes)" },
  "Save attachment from “{column}”": { "en": "Save attachment from “{column}”", "ca": "Desa el fitxer adjunt de “{column}”" },
  "Attachment exported ({bytes} bytes)": { "en": "Attachment exported ({bytes} bytes)", "ca": "S'ha exportat el fitxer adjunt ({bytes} bytes)" },
  "Link file in “{column}”": { "en": "Link file in “{column}”", "ca": "Enllaça un fitxer a “{column}”" },
  "Replace with file…": { "en": "Replace with file…", "ca": "Substitueix-lo amb un fitxer…" },
  "Attach file…": { "en": "Attach file…", "ca": "Adjunta un fitxer…" },
  "text": { "en": "text", "ca": "text" },
  "no attachment (NULL)": { "en": "no attachment (NULL)", "ca": "sense fitxer adjunt (NULL)" },
  "no saved path": { "en": "no saved path", "ca": "cap ruta desada" },
  "The file is copied into the SQLite database. Limit: 100 MiB per file.": { "en": "The file is copied into the SQLite database. Limit: 100 MiB per file.", "ca": "El fitxer es copia dins de la base de dades SQLite. Límit: 100 MiB per fitxer." },
  "The file is copied into the SQLite database. Limit: 100 MiB per file. Attaching another file will replace the current content.": { "en": "The file is copied into the SQLite database. Limit: 100 MiB per file. Attaching another file will replace the current content.", "ca": "El fitxer es copia dins de la base de dades SQLite. Límit: 100 MiB per fitxer. Si n'adjuntes un altre, se substituirà el contingut actual." },
  "The absolute path is saved in this text field; the file stays outside the database and will not be included in its backups.": { "en": "The absolute path is saved in this text field; the file stays outside the database and will not be included in its backups.", "ca": "La ruta absoluta es desa en aquest camp de text; el fitxer queda fora de la base de dades i no s'inclourà a les còpies de seguretat." },
  "La base de datos está vacía.": { "en": "The database is empty.", "ca": "La base de dades és buida." },
  "Sin resultados.": { "en": "No results.", "ca": "Sense resultats." },
  "vista": { "en": "view", "ca": "vista" },
  "El archivo no es un paquete de actividad ni una evidencia compatible de Ieti-db.": { "en": "The file is not a compatible Ieti-db activity or evidence package.", "ca": "El fitxer no és un paquet d'activitat ni d'evidència compatible amb Ieti-db." },
  "es igual a": { "en": "is equal to", "ca": "és igual a" },
  "es mayor que": { "en": "is greater than", "ca": "és més gran que" },
  "Nuevo informe": { "en": "New report", "ca": "Informe nou" },
  "Informe": { "en": "Report", "ca": "Informe" },
  "Ordenar detalle por (solo informes sin cálculo)": { "en": "Sort detail by (reports without calculations only)", "ca": "Ordena el detall per (només informes sense càlcul)" },
  "Ordenar filas por": { "en": "Sort rows by", "ca": "Ordena les files per" },
  "Orden del resultado": { "en": "Result order", "ca": "Ordre del resultat" },
  "Menor a mayor": { "en": "Lowest to highest", "ca": "De menor a major" },
  "Mayor a menor": { "en": "Highest to lowest", "ca": "De major a menor" },
  "Ascendente (A → Z)": { "en": "Ascending (A → Z)", "ca": "Ascendent (A → Z)" },
  "Descendente (Z → A)": { "en": "Descending (Z → A)", "ca": "Descendent (Z → A)" },
  "Preparando…": { "en": "Preparing…", "ca": "S'està preparant…" },
  "Actualizar vista previa": { "en": "Update preview", "ca": "Actualitza la previsualització" },
  "Sin tabla": { "en": "No table", "ca": "Sense taula" },
  "La vista previa aún no se ha generado": { "en": "Preview has not been generated yet", "ca": "La previsualització encara no s'ha generat" },
  "grupos": { "en": "groups", "ca": "grups" },
  "resumen": { "en": "summary", "ca": "resum" },
  "registros": { "en": "records", "ca": "registres" },
  "Tamaño de tablas": { "en": "Table sizes", "ca": "Mida de les taules" },
  "Transacción": { "en": "Transaction", "ca": "Transacció" },
  "Modo claro": { "en": "Light mode", "ca": "Mode clar" },
  "Modo oscuro": { "en": "Dark mode", "ca": "Mode fosc" },
  "superada": { "en": "passed", "ca": "superada" },
  "pendiente": { "en": "pending", "ca": "pendent" },
  "Guardar diseño": { "en": "Save design", "ca": "Desa el disseny" },
  "Nuevo": { "en": "New", "ca": "Nou" },
  "Show {field}": { "en": "Show {field}", "ca": "Mostra {field}" },
  "Label for {field}": { "en": "Label for {field}", "ca": "Etiqueta per a {field}" },
  "The database assigns this key automatically": { "en": "The database assigns this key automatically", "ca": "La base de dades assigna aquesta clau automàticament" },
  "Enter this key when creating a record": { "en": "Enter this key when creating a record", "ca": "Introdueix aquesta clau en crear un registre" },
  "PK · automática": { "en": "PK · automatic", "ca": "PK · automàtica" },
  "PK · obligatoria": { "en": "PK · required", "ca": "PK · obligatòria" },
  " · showing up to {limit}": { "en": " · showing up to {limit}", "ca": " · se'n mostren fins a {limit}" },
  " · clave automática": { "en": " · automatic key", "ca": " · clau automàtica" },
  " · clave primaria requerida": { "en": " · required primary key", "ca": " · clau primària obligatòria" },
  "Selecciona un registro…": { "en": "Select a record…", "ca": "Selecciona un registre…" },
  "Sin relación (NULL)": { "en": "No relation (NULL)", "ca": "Sense relació (NULL)" },
  "Lo asigna la base de datos": { "en": "Assigned by the database", "ca": "L'assigna la base de dades" },
  "Contenido binario; solo lectura": { "en": "Binary content; read-only", "ca": "Contingut binari; només lectura" },
  "Por defecto: {value}": { "en": "Default: {value}", "ca": "Per defecte: {value}" },
  "Escribe aquí…": { "en": "Type here…", "ca": "Escriu aquí…" },
  "Guardar registro": { "en": "Save record", "ca": "Desa el registre" },
  "Guardar cambios": { "en": "Save changes", "ca": "Desa els canvis" },
  "View {table}": { "en": "View {table}", "ca": "Vista {table}" },
  "Table {table}": { "en": "Table {table}", "ca": "Taula {table}" },
  "Destination connector for {table}": { "en": "Destination connector for {table}", "ca": "Connector de destinació per a {table}" },
  "Drag from {table}": { "en": "Drag from {table}", "ca": "Arrossega des de {table}" },
  "Las vistas no aceptan relaciones": { "en": "Views cannot have relationships", "ca": "Les vistes no accepten relacions" },
  "Suelta aquí el conector de la tabla padre": { "en": "Drop the parent table connector here", "ca": "Deixa anar aquí el connector de la taula pare" },
  "Las vistas no pueden ser tablas padre": { "en": "Views cannot be parent tables", "ca": "Les vistes no poden ser taules pare" },
  "Arrastra para crear una relación": { "en": "Drag to create a relationship", "ca": "Arrossega per crear una relació" },
  "Vista": { "en": "View", "ca": "Vista" },
  "Cargando columnas…": { "en": "Loading columns…", "ca": "Carregant columnes…" },
  "Sin columnas": { "en": "No columns", "ca": "Sense columnes" },
  "Creando…": { "en": "Creating…", "ca": "S'està creant…" },
  "Crear relación": { "en": "Create relationship", "ca": "Crea una relació" },
  "Guardar actividad": { "en": "Save activity", "ca": "Desa l'activitat" },
  "Vista (solo lectura)": { "en": "View (read-only)", "ca": "Vista (només lectura)" },
  "Varias columnas PK: se creará una clave primaria compuesta.": { "en": "Multiple PK columns will create a composite primary key.", "ca": "Amb diverses columnes PK, es crearà una clau primària composta." },
  "PK = clave primaria · NN = NOT NULL · UQ = UNIQUE · AUTOINC solo con INTEGER PK.": { "en": "PK = primary key · NN = NOT NULL · UQ = UNIQUE · AUTOINC only with INTEGER PK.", "ca": "PK = clau primària · NN = NOT NULL · UQ = UNIQUE · AUTOINC només amb INTEGER PK." },
  "Comprueba la consulta, los nombres de campos y el tipo de dato; SQLite señala el motivo técnico arriba.": { "en": "Check the query, field names, and data type; SQLite reports the technical reason above.", "ca": "Comprova la consulta, els noms dels camps i el tipus de dada; SQLite indica el motiu tècnic a dalt." },
  "No existe esa tabla o vista. Comprueba su nombre en el panel lateral.": { "en": "No such table or view exists. Check its name in the sidebar.", "ca": "No existeix aquesta taula o vista. Comprova'n el nom al panell lateral." },
  "No existe ese campo en la tabla indicada. Abre Estructura para consultar los nombres.": { "en": "No such field exists in the specified table. Open Structure to check the names.", "ca": "No existeix aquest camp a la taula indicada. Obre Estructura per consultar-ne els noms." },
  "El valor ya está usado en un campo UNIQUE o en una clave primaria; utiliza otro valor.": { "en": "The value is already used in a UNIQUE field or primary key; use a different value.", "ca": "El valor ja s'utilitza en un camp UNIQUE o en una clau primària; fes servir un altre valor." },
  "La referencia no apunta a una clave existente. Primero crea el registro relacionado.": { "en": "The reference does not point to an existing key. Create the related record first.", "ca": "La referència no apunta a cap clau existent. Crea primer el registre relacionat." },
  "Falta un valor obligatorio. Completa el campo o define un valor DEFAULT.": { "en": "A required value is missing. Fill in the field or define a DEFAULT value.", "ca": "Falta un valor obligatori. Omple el camp o defineix un valor DEFAULT." },
  "Revisa el orden SELECT → FROM → WHERE → GROUP BY → ORDER BY y las comas o comillas.": { "en": "Check the order SELECT → FROM → WHERE → GROUP BY → ORDER BY and commas or quotation marks.", "ca": "Revisa l'ordre SELECT → FROM → WHERE → GROUP BY → ORDER BY i les comes o les cometes." },
  "El campo existe en varias tablas; antepón el nombre o alias de la tabla, por ejemplo alumnos.nombre.": { "en": "The field exists in multiple tables; prefix it with the table name or alias, e.g. students.name.", "ca": "El camp existeix en diverses taules; posa al davant el nom o l'àlies de la taula, per exemple alumnes.nom." },
  "El valor no es compatible con el tipo de campo. Revisa TEXT, INTEGER, REAL o BLOB.": { "en": "The value is incompatible with the field type. Check TEXT, INTEGER, REAL, or BLOB.", "ca": "El valor no és compatible amb el tipus de camp. Revisa TEXT, INTEGER, REAL o BLOB." },
  "Otra operación mantiene la base ocupada. Espera un momento y vuelve a intentarlo.": { "en": "Another operation is keeping the database busy. Wait a moment and try again.", "ca": "Una altra operació manté la base de dades ocupada. Espera un moment i torna-ho a provar." }
};

let activeLanguage: UiLanguage = "es";
const LanguageContext = createContext<{ language: UiLanguage; setLanguage: (language: UiLanguage) => void } | null>(null);

export function t(source: string, params?: Record<string, string | number>): string {
  const translated = activeLanguage === "es" ? source : (messages[source]?.[activeLanguage] ?? source);
  if (!params) return translated;
  return translated.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, key: string) =>
    Object.prototype.hasOwnProperty.call(params, key) ? String(params[key]) : match,
  );
}

export function numberLocale(): string {
  return activeLanguage === "en" ? "en-GB" : activeLanguage === "ca" ? "ca-ES" : "es-ES";
}

function savedLanguage(): UiLanguage {
  try {
    const saved = localStorage.getItem("ieti-language");
    if (saved === "en" || saved === "ca" || saved === "es") return saved;
  } catch { /* Storage may be unavailable in a restricted webview. */ }
  return "es";
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<UiLanguage>(savedLanguage);
  activeLanguage = language;
  const setLanguage = useCallback((next: UiLanguage) => {
    activeLanguage = next;
    try { localStorage.setItem("ieti-language", next); } catch { /* Keep the in-session choice. */ }
    setLanguageState(next);
  }, []);
  useEffect(() => { document.documentElement.lang = language; }, [language]);
  const value = useMemo(() => ({ language, setLanguage }), [language, setLanguage]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useI18n() {
  const context = useContext(LanguageContext);
  if (!context) throw new Error("useI18n must be used within I18nProvider");
  return context;
}
