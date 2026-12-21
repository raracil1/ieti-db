import { t } from "../i18n";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { api, errorText } from "../api";
import { notify } from "../toast";
import type { ColumnInfo, DatabaseInfo, ForeignKeyInfo, TableInfo } from "../types";

interface RelationsViewProps {
  db: DatabaseInfo;
  onChanged: () => Promise<void>;
}

interface Point {
  x: number;
  y: number;
}

type Layout = Record<string, Point>;

interface TableSchema {
  columns: ColumnInfo[];
  foreignKeys: ForeignKeyInfo[];
}

interface RelationDraft {
  parent: string;
  child: string;
}

interface LinkDrag {
  parent: string;
  point: Point;
}

const META_KEY = "diagram.layout.v1";
const CARD_WIDTH = 292;
const CARD_HEADER_HEIGHT = 44;
const CARD_ROW_HEIGHT = 30;
const CARD_FOOTER_HEIGHT = 8;
const MAX_VISIBLE_ROWS = 8;
const GRID_X = 360;
const GRID_Y = 270;

type RelationApi = typeof api & {
  getMetadata: (key: string) => Promise<unknown>;
  setMetadata: (key: string, value: unknown) => Promise<void>;
  createRelation: (
    parentTable: string,
    parentColumn: string,
    childTable: string,
    childColumn: string,
    unique: boolean,
  ) => Promise<void>;
};

// La implementación de estas operaciones se integra en api.ts en paralelo.
const relationApi = api as RelationApi;

function automaticLayout(names: string[]): Layout {
  const columns = Math.max(1, Math.ceil(Math.sqrt(names.length)));
  return Object.fromEntries(
    names.map((name, index) => [name, { x: 36 + (index % columns) * GRID_X, y: 36 + Math.floor(index / columns) * GRID_Y }]),
  );
}

function parseLayout(value: unknown): Layout {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return {};
  const result: Layout = {};
  for (const [name, raw] of Object.entries(value)) {
    if (typeof raw !== "object" || raw === null) continue;
    const candidate = raw as { x?: unknown; y?: unknown };
    if (typeof candidate.x === "number" && Number.isFinite(candidate.x) &&
      typeof candidate.y === "number" && Number.isFinite(candidate.y)) {
      result[name] = { x: Math.max(16, candidate.x), y: Math.max(16, candidate.y) };
    }
  }
  return result;
}

function rowsFor(table: TableSchema | undefined): number {
  return Math.max(1, Math.min(MAX_VISIBLE_ROWS, table?.columns.length ?? 0));
}

function cardHeight(table: TableSchema | undefined): number {
  return CARD_HEADER_HEIGHT + rowsFor(table) * CARD_ROW_HEIGHT + CARD_FOOTER_HEIGHT;
}

export function RelationsView({ db, onChanged }: RelationsViewProps) {
  const [positions, setPositions] = useState<Layout>({});
  const [schemas, setSchemas] = useState<Record<string, TableSchema>>({});
  const [loading, setLoading] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [linkDrag, setLinkDrag] = useState<LinkDrag | null>(null);
  const [draft, setDraft] = useState<RelationDraft | null>(null);
  const [savingRelation, setSavingRelation] = useState(false);
  const viewportRef = useRef<HTMLDivElement>(null);
  const layoutRef = useRef<Layout>({});
  const dragRef = useRef<{ table: string; pointer: Point; origin: Point } | null>(null);
  const linkRef = useRef<LinkDrag | null>(null);
  const generationRef = useRef(0);
  const markerId = `erd-arrow-${useId().replace(/:/g, "")}`;

  const tableNames = useMemo(() => db.tables.map((table) => table.name), [db.tables]);
  const tablesByName = useMemo(
    () => new Map(db.tables.map((table) => [table.name, table])),
    [db.tables],
  );

  const loadSchemas = useCallback(async (tables: TableInfo[]) => {
    const results = await Promise.all(tables.map(async (table) => {
      const [columns, foreignKeys] = await Promise.all([
        api.listTableColumns(table.name),
        api.listForeignKeys(table.name),
      ]);
      return [table.name, { columns, foreignKeys }] as const;
    }));
    return Object.fromEntries(results) as Record<string, TableSchema>;
  }, []);

  const persistLayout = useCallback((next: Layout) => {
    layoutRef.current = next;
    void relationApi.setMetadata(META_KEY, next).catch((error: unknown) => {
      notify(errorText(error), "error");
    });
  }, []);

  const refreshSchema = useCallback(async () => {
    try {
      const next = await loadSchemas(db.tables);
      setSchemas(next);
    } catch (error) {
      notify(errorText(error), "error");
    }
  }, [db.tables, loadSchemas]);

  useEffect(() => {
    let cancelled = false;
    const generation = ++generationRef.current;
    const names = db.tables.map((table) => table.name);
    setLoading(true);
    setZoom(1);
    setLinkDrag(null);
    linkRef.current = null;
    setDraft(null);
    setSchemas({});

    void Promise.all([
      relationApi.getMetadata(META_KEY),
      loadSchemas(db.tables),
    ]).then(([metadata, loadedSchemas]) => {
      if (cancelled || generation !== generationRef.current) return;
      const saved = parseLayout(metadata);
      const defaults = automaticLayout(names);
      const merged: Layout = {};
      for (const name of names) merged[name] = saved[name] ?? defaults[name];
      setSchemas(loadedSchemas);
      setPositions(merged);
      layoutRef.current = merged;
      setLoading(false);
      if (Object.keys(saved).length !== names.length || names.some((name) => !saved[name])) {
        void relationApi.setMetadata(META_KEY, merged).catch((error: unknown) => {
          notify(errorText(error), "error");
        });
      }
    }).catch((error: unknown) => {
      if (cancelled || generation !== generationRef.current) return;
      notify(errorText(error), "error");
      const defaults = automaticLayout(names);
      setPositions(defaults);
      layoutRef.current = defaults;
      setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [db.path, db.tables, loadSchemas]);

  const diagramSize = useMemo(() => {
    let width = 920;
    let height = 560;
    for (const name of tableNames) {
      const point = positions[name];
      if (!point) continue;
      width = Math.max(width, point.x + CARD_WIDTH + 100);
      height = Math.max(height, point.y + cardHeight(schemas[name]) + 100);
    }
    return { width, height };
  }, [positions, schemas, tableNames]);

  const diagramRelations = useMemo(() => {
    const relations: Array<{ key: string; parent: string; child: string; from: string; to: string | null }> = [];
    for (const [child, schema] of Object.entries(schemas)) {
      for (const fk of schema.foreignKeys) {
        if (!positions[fk.table] || !positions[child]) continue;
        relations.push({ key: `${child}:${fk.id}:${fk.from}:${fk.table}:${fk.to ?? ""}`, parent: fk.table, child, from: fk.from, to: fk.to });
      }
    }
    return relations;
  }, [positions, schemas]);

  const diagramPoint = useCallback((clientX: number, clientY: number): Point => {
    const viewport = viewportRef.current;
    if (!viewport) return { x: 0, y: 0 };
    const bounds = viewport.getBoundingClientRect();
    return {
      x: (clientX - bounds.left + viewport.scrollLeft) / zoom,
      y: (clientY - bounds.top + viewport.scrollTop) / zoom,
    };
  }, [zoom]);

  const updateTablePosition = (table: string, next: Point) => {
    const current = layoutRef.current;
    const updated = { ...current, [table]: next };
    layoutRef.current = updated;
    setPositions(updated);
  };

  const finishCardDrag = (event?: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    if (event?.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    persistLayout(layoutRef.current);
  };

  const startLink = (parent: string, event: ReactPointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    const start = { parent, point: diagramPoint(event.clientX, event.clientY) };
    linkRef.current = start;
    setLinkDrag(start);
  };

  useEffect(() => {
    if (!linkDrag) return;
    const onMove = (event: PointerEvent) => {
      const current = linkRef.current;
      if (!current) return;
      const next = { ...current, point: diagramPoint(event.clientX, event.clientY) };
      linkRef.current = next;
      setLinkDrag(next);
    };
    const onUp = (event: PointerEvent) => {
      const current = linkRef.current;
      linkRef.current = null;
      setLinkDrag(null);
      if (!current) return;
      const connector = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-relation-target]");
      const child = connector?.dataset.relationTarget;
      if (!child) return;
      if (child === current.parent) {
        notify(t("No se puede crear una auto-relación"), "error");
        return;
      }
      if (tablesByName.get(current.parent)?.kind !== "table" || tablesByName.get(child)?.kind !== "table") {
        notify(t("Las relaciones solo se pueden crear entre tablas"), "error");
        return;
      }
      const primaryKeys = (schemas[current.parent]?.columns ?? []).filter((column) => column.pk > 0);
      if (primaryKeys.length === 0) {
        notify(`La tabla «${current.parent}» no tiene una clave primaria para referenciar`, "error");
        return;
      }
      if (primaryKeys.length > 1) {
        notify(t("Por ahora, las relaciones gráficas requieren una clave primaria de una sola columna"), "error");
        return;
      }
      setDraft({ parent: current.parent, child });
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [diagramPoint, linkDrag, schemas, tablesByName]);

  const saveRelation = async (parentColumn: string, childColumn: string, unique: boolean) => {
    if (!draft || savingRelation) return;
    setSavingRelation(true);
    try {
      await relationApi.createRelation(draft.parent, parentColumn, draft.child, childColumn, unique);
      notify(unique ? "Relación 1:1 creada" : "Relación 1:N creada", "success");
      setDraft(null);
      await onChanged();
      await refreshSchema();
    } catch (error) {
      notify(errorText(error), "error");
    } finally {
      setSavingRelation(false);
    }
  };

  const zoomBy = (factor: number) => setZoom((current) => Math.min(1.5, Math.max(0.65, Math.round(current * factor * 100) / 100)));

  return (
    <section className="relations-view" style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
      <div className="toolbar" style={{ gap: 10 }}>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontSize: 13, fontWeight: 600 }}>
            {t("Arrastra el conector de una tabla al conector de otra para crear una relación")}
          </div>
          <div className="muted" style={{ fontSize: 11.5, marginTop: 2 }}>
            {t("Las vistas se muestran como referencia; solo las tablas admiten nuevas relaciones.")}
          </div>
        </div>
        <div aria-label={t("Leyenda de cardinalidad")} style={{ display: "flex", alignItems: "center", gap: 6, flex: "none" }}>
          <span className="badge badge-accent">{t("1 · padre")}</span>
          <span className="muted" aria-hidden="true">→</span>
          <span className="badge">{t("N · hija")}</span>
        </div>
        <div className="toolbar-right" style={{ marginLeft: 4 }} aria-label={t("Zoom del diagrama")}>
          <button className="btn btn-sm" type="button" aria-label={t("Alejar")} onClick={() => zoomBy(0.9)} disabled={zoom <= 0.65}>−</button>
          <span className="muted" style={{ minWidth: 42, textAlign: "center", fontSize: 12 }} aria-live="polite">{Math.round(zoom * 100)}%</span>
          <button className="btn btn-sm" type="button" aria-label={t("Acercar")} onClick={() => zoomBy(1.1)} disabled={zoom >= 1.5}>+</button>
          <button className="btn btn-sm" type="button" onClick={() => setZoom(1)}>{t("Restablecer")}</button>
        </div>
      </div>

      <div
        ref={viewportRef}
        className="erd-viewport"
        style={{ flex: 1, minHeight: 0, overflow: "auto", position: "relative", background: "var(--bg)", touchAction: "pan-x pan-y" }}
        aria-label={t("Lienzo del diagrama entidad-relación")}
      >
        {loading ? (
          <div className="muted" style={{ padding: 28 }}>{t("Cargando tablas y relaciones…")}</div>
        ) : tableNames.length === 0 ? (
          <div className="muted" style={{ padding: 28 }}>{t("Esta base de datos no contiene tablas ni vistas.")}</div>
        ) : (
          <div style={{ width: diagramSize.width * zoom, height: diagramSize.height * zoom, position: "relative" }}>
            <div
              className="erd-canvas"
              style={{
                width: diagramSize.width,
                height: diagramSize.height,
                position: "absolute",
                inset: 0,
                transform: `scale(${zoom})`,
                transformOrigin: "top left",
                backgroundImage: "radial-gradient(var(--border-strong) 0.8px, transparent 0.8px)",
                backgroundSize: "24px 24px",
              }}
            >
              <svg
                aria-label={t("Relaciones entre tablas")}
                role="img"
                width={diagramSize.width}
                height={diagramSize.height}
                style={{ position: "absolute", inset: 0, overflow: "visible", pointerEvents: "none" }}
              >
                <defs>
                  <marker id={markerId} markerWidth="9" markerHeight="9" refX="7" refY="4.5" orient="auto" markerUnits="strokeWidth">
                    <path d="M 0 0 L 9 4.5 L 0 9 z" fill="var(--accent)" />
                  </marker>
                </defs>
                {diagramRelations.map((relation) => {
                  const parentPosition = positions[relation.parent];
                  const childPosition = positions[relation.child];
                  if (!parentPosition || !childPosition) return null;
                  const x1 = parentPosition.x + CARD_WIDTH;
                  const y1 = parentPosition.y + cardHeight(schemas[relation.parent]) / 2;
                  const x2 = childPosition.x;
                  const y2 = childPosition.y + cardHeight(schemas[relation.child]) / 2;
                  const bend = Math.max(62, Math.abs(x2 - x1) * 0.42) * (x2 >= x1 ? 1 : -1);
                  const d = `M ${x1} ${y1} C ${x1 + bend} ${y1}, ${x2 - bend} ${y2}, ${x2} ${y2}`;
                  const midX = (x1 + x2) / 2;
                  const midY = (y1 + y2) / 2;
                  return (
                    <g key={relation.key}>
                      <title>{`${relation.parent}.${relation.to ?? "PK"} → ${relation.child}.${relation.from} (1 a N)`}</title>
                      <path d={d} fill="none" stroke="var(--accent)" strokeWidth="2" markerEnd={`url(#${markerId})`} opacity="0.82" />
                      <text x={midX} y={midY - 7} textAnchor="middle" fill="var(--muted)" fontSize="10" fontFamily="system-ui" paintOrder="stroke" stroke="var(--bg)" strokeWidth="4">{t("1 → N")}</text>
                    </g>
                  );
                })}
                {linkDrag && (() => {
                  const parentPosition = positions[linkDrag.parent];
                  if (!parentPosition) return null;
                  const x1 = parentPosition.x + CARD_WIDTH;
                  const y1 = parentPosition.y + cardHeight(schemas[linkDrag.parent]) / 2;
                  const x2 = linkDrag.point.x;
                  const y2 = linkDrag.point.y;
                  const bend = Math.max(62, Math.abs(x2 - x1) * 0.42) * (x2 >= x1 ? 1 : -1);
                  return <path d={`M ${x1} ${y1} C ${x1 + bend} ${y1}, ${x2 - bend} ${y2}, ${x2} ${y2}`} fill="none" stroke="var(--accent)" strokeWidth="2" strokeDasharray="6 5" markerEnd={`url(#${markerId})`} />;
                })()}
              </svg>

              {db.tables.map((table) => {
                const position = positions[table.name] ?? { x: 36, y: 36 };
                const schema = schemas[table.name];
                const columns = schema?.columns ?? [];
                const foreignColumns = new Set((schema?.foreignKeys ?? []).map((foreignKey) => foreignKey.from));
                const isView = table.kind === "view";
                const handleStyle: CSSProperties = {
                  position: "absolute", top: "50%", transform: "translateY(-50%)", width: 24, height: 24,
                  borderRadius: "50%", display: "grid", placeItems: "center", padding: 0, zIndex: 2,
                  border: "2px solid var(--accent)", color: "var(--accent)", background: "var(--bg-panel)",
                  cursor: isView ? "not-allowed" : "crosshair", fontSize: 12, fontWeight: 700,
                };
                return (
                  <div
                    key={table.name}
                    className="erd-card"
                    onPointerDown={(event) => {
                      if (event.button !== 0 || (event.target as HTMLElement).closest("button, input, select, a")) return;
                      event.preventDefault();
                      event.currentTarget.setPointerCapture(event.pointerId);
                      const pointer = diagramPoint(event.clientX, event.clientY);
                      dragRef.current = { table: table.name, pointer, origin: position };
                    }}
                    onPointerMove={(event) => {
                      const drag = dragRef.current;
                      if (!drag || drag.table !== table.name) return;
                      const pointer = diagramPoint(event.clientX, event.clientY);
                      updateTablePosition(table.name, {
                        x: Math.max(12, drag.origin.x + pointer.x - drag.pointer.x),
                        y: Math.max(12, drag.origin.y + pointer.y - drag.pointer.y),
                      });
                    }}
                    onPointerUp={(event) => finishCardDrag(event)}
                    onPointerCancel={(event) => finishCardDrag(event)}
                    style={{
                      position: "absolute", left: position.x, top: position.y, width: CARD_WIDTH,
                      height: cardHeight(schema), borderRadius: 11, overflow: "visible", zIndex: dragRef.current?.table === table.name ? 4 : 1,
                      background: "var(--bg-panel)", border: "1px solid var(--border-strong)", boxShadow: "var(--shadow-sm)",
                      userSelect: "none", touchAction: "none", cursor: dragRef.current?.table === table.name ? "grabbing" : "grab",
                    }}
                    aria-label={t(isView ? "View {table}" : "Table {table}", { table: table.name })}
                  >
                    <button
                      type="button"
                      aria-label={t("Destination connector for {table}", { table: table.name })}
                      title={isView ? t("Las vistas no aceptan relaciones") : t("Suelta aquí el conector de la tabla padre")}
                      data-relation-target={isView ? undefined : table.name}
                      disabled={isView}
                      style={{ ...handleStyle, left: -12 }}
                      onPointerDown={(event) => event.stopPropagation()}
                    >{t("N")}</button>
                    <button
                      type="button"
                      aria-label={t("Drag from {table}", { table: table.name })}
                      title={isView ? t("Las vistas no pueden ser tablas padre") : t("Arrastra para crear una relación")}
                      disabled={isView}
                      style={{ ...handleStyle, right: -12 }}
                      onPointerDown={(event) => startLink(table.name, event)}
                    >1</button>
                    <div style={{ height: CARD_HEADER_HEIGHT, display: "flex", alignItems: "center", gap: 7, padding: "0 13px", borderBottom: "1px solid var(--border)", background: "var(--bg-elev)" }}>
                      <span aria-hidden="true" style={{ color: "var(--accent)", fontSize: 13 }}>{isView ? "◫" : "▦"}</span>
                      <strong title={table.name} style={{ minWidth: 0, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis", fontSize: 13 }}>{table.name}</strong>
                      <span className="badge" style={{ marginLeft: "auto" }}>{isView ? t("Vista") : t("Tabla")}</span>
                    </div>
                    <div style={{ maxHeight: MAX_VISIBLE_ROWS * CARD_ROW_HEIGHT, overflowY: columns.length > MAX_VISIBLE_ROWS ? "auto" : "hidden" }}>
                      {columns.length === 0 ? (
                        <div className="muted" style={{ height: CARD_ROW_HEIGHT, padding: "6px 13px", fontSize: 11.5 }}>{loading ? t("Cargando columnas…") : t("Sin columnas")}</div>
                      ) : columns.map((column) => (
                        <div key={`${column.cid}:${column.name}`} style={{ height: CARD_ROW_HEIGHT, display: "flex", alignItems: "center", gap: 6, padding: "0 13px", borderBottom: "1px solid var(--grid-line)", minWidth: 0 }}>
                          <span title={column.pk > 0 ? t("Clave primaria") : undefined} style={{ width: 14, flex: "none", textAlign: "center", color: column.pk > 0 ? "var(--warning)" : "var(--accent)", fontSize: 11, fontWeight: 700 }}>{column.pk > 0 ? t("PK") : foreignColumns.has(column.name) ? "FK" : ""}</span>
                          <span className="mono" title={column.name} style={{ minWidth: 0, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis", flex: 1, fontSize: 11.5 }}>{column.name}</span>
                          <span className="muted" title={column.type || "ANY"} style={{ maxWidth: 94, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis", fontFamily: "var(--mono)", fontSize: 10 }}>{column.type || "ANY"}</span>
                        </div>
                      ))}
                    </div>
                    <div style={{ height: CARD_FOOTER_HEIGHT, background: "var(--bg-elev)" }} />
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {draft && (
        <RelationDialog
          key={`${draft.parent}:${draft.child}`}
          parent={draft.parent}
          child={draft.child}
          parentColumns={schemas[draft.parent]?.columns ?? []}
          childColumns={schemas[draft.child]?.columns ?? []}
          busy={savingRelation}
          onCancel={() => setDraft(null)}
          onSubmit={saveRelation}
        />
      )}
    </section>
  );
}

interface RelationDialogProps {
  parent: string;
  child: string;
  parentColumns: ColumnInfo[];
  childColumns: ColumnInfo[];
  busy: boolean;
  onCancel: () => void;
  onSubmit: (parentColumn: string, childColumn: string, unique: boolean) => Promise<void>;
}

function RelationDialog({ parent, child, parentColumns, childColumns, busy, onCancel, onSubmit }: RelationDialogProps) {
  const primaryKeys = parentColumns.filter((column) => column.pk > 0).sort((a, b) => a.pk - b.pk);
  const [parentColumn, setParentColumn] = useState(primaryKeys[0]?.name ?? "");
  const [childColumn, setChildColumn] = useState(`${parent}_id`);
  const [unique, setUnique] = useState(false);
  const [validation, setValidation] = useState("");
  const headingId = `relation-title-${useId().replace(/:/g, "")}`;
  const descriptionId = `relation-description-${useId().replace(/:/g, "")}`;
  const dialogRef = useRef<HTMLDivElement>(null);
  const childFieldRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    childFieldRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onCancel();
      if (event.key !== "Tab") return;
      const dialog = dialogRef.current;
      if (!dialog) return;
      const focusable = Array.from(dialog.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled)'));
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [busy, onCancel]);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = childColumn.trim();
    if (!parentColumn) {
      setValidation("Selecciona la clave primaria que se va a referenciar.");
      return;
    }
    if (!name) {
      setValidation("Indica el nombre de la nueva columna hija.");
      return;
    }
    if (childColumns.some((column) => column.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
      setValidation(`La columna «${name}» ya existe en «${child}».`);
      return;
    }
    setValidation("");
    void onSubmit(parentColumn, name, unique);
  };

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onCancel();
      }}
      style={{ zIndex: 120 }}
    >
      <div ref={dialogRef} className="modal" role="dialog" aria-modal="true" aria-labelledby={headingId} aria-describedby={descriptionId} tabIndex={-1}>
        <header className="modal-header">
          <h2 id={headingId}>{t("Crear relación entre tablas")}</h2>
          <button className="icon-btn" type="button" aria-label={t("Cerrar diálogo")} disabled={busy} onClick={onCancel}>×</button>
        </header>
        <form onSubmit={submit}>
          <div className="modal-body">
            <p className="modal-text" id={descriptionId}>
              {t("Se añadirá una columna de clave foránea a")} <b>{child}</b>{t(", apuntando a la clave primaria de")} <b>{parent}</b>{t(". Esta operación modifica el esquema de la base de datos.")}
            </p>
            <label className="field" style={{ marginTop: 14 }}>
              <span>{t("Clave primaria de «")}{parent}»</span>
              <select className="select" value={parentColumn} onChange={(event) => setParentColumn(event.target.value)} required>
                {primaryKeys.map((column) => <option key={column.name} value={column.name}>{column.name}{column.type ? ` · ${column.type}` : ""}</option>)}
              </select>
            </label>
            <label className="field">
              <span>{t("Nuevo campo FK en «")}{child}»</span>
              <input ref={childFieldRef} className="input" value={childColumn} onChange={(event) => setChildColumn(event.target.value)} autoComplete="off" required />
            </label>
            <label className="check check-block" style={{ marginTop: 2 }}>
              <input type="checkbox" checked={unique} onChange={(event) => setUnique(event.target.checked)} />
              <span>{t("Relación 1:1 (crear también una restricción UNIQUE)")}</span>
            </label>
            <p className="hint" style={{ lineHeight: 1.5 }}>
              {t("Sin UNIQUE, varias filas hijas pueden referenciar una misma fila padre (1:N). Con UNIQUE, cada padre puede tener como máximo una fila hija (1:1).")}
            </p>
            {validation && <p role="alert" style={{ color: "var(--danger)", fontSize: 12.5, margin: "10px 0 0" }}>{validation}</p>}
          </div>
          <footer className="modal-footer">
            <button className="btn" type="button" onClick={onCancel} disabled={busy}>{t("Cancelar")}</button>
            <button className="btn btn-primary" type="submit" disabled={busy || primaryKeys.length === 0}>
              {busy ? t("Creando…") : t("Crear relación")}
            </button>
          </footer>
        </form>
      </div>
    </div>
  );
}
