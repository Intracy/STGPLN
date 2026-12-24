import type { Coll, Doc, Obj, Op, Kind } from "./types";

const COLLS: Coll[] = ["objects", "cables", "zones", "dims", "checks", "meta"];
export const emptyDoc = (name = "Neuer Plan"): Doc => ({
  v: 1,
  meta: { name, site: "", date: "", client: "", outline: [[0, 0], [16000, 0], [16000, 11000], [0, 11000]], sheet: null, net: "192.168.10.0/24", gateway: "192.168.10.1", contact: "", note: "" },
  objects: {}, cables: {}, zones: {}, dims: {}, checks: {},
});
export const newId = (n = 8) => { const a = "abcdefghijkmnpqrstuvwxyz23456789", b = new Uint8Array(n); globalThis.crypto.getRandomValues(b); return Array.from(b, (x) => a[x % 32]).join(""); };

const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);
const merge = (old: Record<string, unknown>, set: Record<string, unknown>) => { const n = { ...old }; for (const k in set) if (set[k] === null || set[k] === undefined) delete n[k]; else n[k] = set[k]; return n; };

/** Wendet Änderungen an und liefert die Umkehrung gleich mit. Das alte Dokument bleibt unverändert. */
export function apply(doc: Doc, ops: Op[]): { doc: Doc; inverse: Op[] } {
  const d = { ...doc } as unknown as Record<string, Record<string, unknown>>; const inv: Op[] = []; const copied = new Set<string>();
  for (const op of ops) {
    if (!copied.has(op.c)) { d[op.c] = { ...d[op.c] }; copied.add(op.c); }
    if (op.c === "meta") {
      const old = d.meta, back: Record<string, unknown> = {};
      for (const k in op.set) { back[k] = old[k] ?? null; if (op.set[k] === undefined) continue; old[k] = op.set[k]; }
      inv.unshift({ c: "meta", id: "", set: back }); continue;
    }
    const cur = d[op.c][op.id] as Record<string, unknown> | undefined;
    if (op.del) { if (cur) { inv.unshift({ c: op.c, id: op.id, set: { ...cur } }); delete d[op.c][op.id]; } continue; }
    const set = op.set ?? {};
    if (!cur) { inv.unshift({ c: op.c, id: op.id, del: true }); d[op.c][op.id] = merge({}, set); continue; }
    const back: Record<string, unknown> = {}; for (const k in set) back[k] = cur[k] ?? null;
    inv.unshift({ c: op.c, id: op.id, set: back }); d[op.c][op.id] = merge(cur, set);
  }
  return { doc: d as unknown as Doc, inverse: inv };
}

/** Prüft, was von außen kommt, bevor es in einen Plan geschrieben wird. */
export function checkOps(ops: unknown): Op[] {
  if (!Array.isArray(ops) || ops.length > 5000) throw new Error("Ungültige Änderung");
  return ops.map((o) => {
    if (!o || typeof o !== "object" || !COLLS.includes(o.c) || typeof o.id !== "string" || o.id.length > 60 || ["__proto__", "constructor", "prototype"].includes(o.id)) throw new Error("Ungültige Änderung");
    if (o.del) return { c: o.c, id: o.id, del: true };
    if (!o.set || typeof o.set !== "object" || Array.isArray(o.set)) throw new Error("Ungültige Änderung");
    for (const k in o.set) { if (k.startsWith("__")) throw new Error("Ungültiges Feld"); const v = o.set[k]; if (typeof v === "number" && !Number.isFinite(v)) throw new Error("Ungültige Zahl"); }
    for (const k of ["x", "y", "w", "d", "h", "z", "rot"]) if (k in o.set && o.c === "objects" && typeof o.set[k] !== "number") throw new Error(`Feld ${k} muss eine Zahl sein`);
    return { c: o.c, id: o.id, set: { ...o.set } };
  });
}
/** Entfernt Kabel, deren Objekte es nicht mehr gibt, und löst Verweise auf gelöschte Racks und Traversen. */
export function cascade(doc: Doc, ids: string[]): Op[] {
  const gone = new Set(ids), ops: Op[] = ids.map((id) => ({ c: "objects", id, del: true }));
  for (const id in doc.cables) { const k = doc.cables[id]; if (gone.has(k.from.obj) || gone.has(k.to.obj)) ops.push({ c: "cables", id, del: true }); }
  for (const id in doc.objects) { const o = doc.objects[id]; if (!gone.has(id) && o.parent && gone.has(o.parent)) ops.push({ c: "objects", id, set: { parent: null, he: null } }); }
  return ops;
}

export function objectFrom(kind: Kind, x: number, y: number, name: string, extra: Partial<Obj> = {}): Obj {
  const o: Obj = { kind: kind.id, name, layer: kind.layer, x: Math.round(x), y: Math.round(y), rot: 0, z: kind.z ?? 0, w: kind.w, d: kind.d, h: kind.h };
  if (kind.watts) o.watts = kind.watts;
  if (kind.cam) { o.focal = kind.cam.fmin; o.cone = true; }
  return { ...o, ...extra };
}
/** Kamera 1, Kamera 2 … */
export function nextName(doc: Doc, base: string, taken: Set<string> = new Set()): string {
  const b = base.replace(/\s+\d+$/, ""), names = new Set([...Object.values(doc.objects).map((o) => o.name), ...taken]);
  for (let i = 1; ; i++) { const n = `${b} ${i}`; if (!names.has(n)) return n; }
}

export interface Change { c: Coll; id: string; what: "neu" | "weg" | "anders"; name: string; fields: string[]; before?: unknown; after?: unknown }
const FIELD: Record<string, string> = { x: "Position", y: "Position", rot: "Drehung", z: "Höhe", w: "Breite", d: "Tiefe", h: "Höhe", name: "Name", ip: "IP-Adresse", from: "Anschluss", to: "Anschluss", pts: "Weg", focal: "Brennweite", tilt: "Neigung", circuit: "Stromkreis", watts: "Leistung", kind: "Gerät", note: "Notiz", text: "Text", layer: "Layer", parent: "Montage", he: "Rackplatz", nr: "Nummer", outline: "Umriss", sheet: "Lageplan", net: "Netz", type: "Kabelart", fixed: "Länge" };
export function diff(a: Doc, b: Doc): Change[] {
  const out: Change[] = [];
  for (const c of COLLS) {
    if (c === "checks") continue;
    if (c === "meta") { const f = Object.keys({ ...a.meta, ...b.meta }).filter((k) => !same((a.meta as never)[k], (b.meta as never)[k])); if (f.length) out.push({ c, id: "", what: "anders", name: "Projekt", fields: [...new Set(f.map((k) => FIELD[k] ?? k))] }); continue; }
    const A = a[c] as unknown as Record<string, Record<string, unknown>>, B = b[c] as unknown as Record<string, Record<string, unknown>>;
    const nm = (o: Record<string, unknown>) => String(o.name ?? o.nr ?? (c === "dims" ? "Maß" : "Eintrag"));
    for (const id in B) if (!A[id]) out.push({ c, id, what: "neu", name: nm(B[id]), fields: [], after: B[id] });
      else { const f = Object.keys({ ...A[id], ...B[id] }).filter((k) => !same(A[id][k], B[id][k])); if (f.length) out.push({ c, id, what: "anders", name: nm(B[id]), fields: [...new Set(f.map((k) => FIELD[k] ?? k))], before: A[id], after: B[id] }); }
    for (const id in A) if (!B[id]) out.push({ c, id, what: "weg", name: nm(A[id]), fields: [], before: A[id] });
  }
  return out;
}
