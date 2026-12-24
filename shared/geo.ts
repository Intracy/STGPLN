import type { Cable, Doc, Kind, Kinds, Obj, Pt, Zone } from "./types";

export const rad = (g: number) => (g * Math.PI) / 180;
export const rotate = ([x, y]: Pt, g: number): Pt => { const c = Math.cos(rad(g)), s = Math.sin(rad(g)); return [x * c - y * s, x * s + y * c]; };
export const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const corners = (o: Obj): Pt[] => ([[-o.w / 2, -o.d / 2], [o.w / 2, -o.d / 2], [o.w / 2, o.d / 2], [-o.w / 2, o.d / 2]] as Pt[]).map((p) => { const q = rotate(p, o.rot); return [q[0] + o.x, q[1] + o.y]; });
export const box = (pts: Pt[]) => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const [x, y] of pts) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); } return { x: a, y: b, w: c - a, h: d - b }; };
export const mid = (pts: Pt[]): Pt => { const b = box(pts); return [b.x + b.w / 2, b.y + b.h / 2]; };
export function inside([x, y]: Pt, poly: Pt[]) { let r = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) r = !r; } return r; }
export const area = (p: Pt[]) => Math.abs(p.reduce((s, [x, y], i) => { const [u, v] = p[(i + 1) % p.length]; return s + x * v - u * y; }, 0)) / 2;

/** Ein Objekt im Rack sitzt dort, wo das Rack steht. */
export function place(doc: Doc, id: string): Obj | undefined { const o = doc.objects[id]; if (!o) return; const p = o.parent && o.he !== undefined ? doc.objects[o.parent] : undefined; return p ? { ...o, x: p.x, y: p.y, rot: p.rot, z: p.z + 300 } : o; }
export const inRack = (o: Obj) => !!o.parent && o.he !== undefined;

/** Kabelweg: rechtwinklig durch alle Zwischenpunkte. Schräge Teilstücke bekommen eine Ecke. */
export function route(doc: Doc, k: Cable): Pt[] {
  const a = place(doc, k.from.obj), b = place(doc, k.to.obj); if (!a || !b) return [];
  const raw: Pt[] = [[a.x, a.y], ...(k.pts ?? []), [b.x, b.y]], out: Pt[] = [raw[0]];
  for (let i = 1; i < raw.length; i++) {
    const p = out[out.length - 1], q = raw[i], dx = q[0] - p[0], dy = q[1] - p[1];
    if (Math.abs(dx) > 1 && Math.abs(dy) > 1) { const prev = out.length > 1 ? out[out.length - 2] : null, horizontal = prev ? Math.abs(p[0] - prev[0]) < 1 : Math.abs(dx) >= Math.abs(dy); out.push(horizontal ? [q[0], p[1]] : [p[0], q[1]]); }
    out.push(q);
  }
  return out;
}
export const pathLength = (p: Pt[]) => p.slice(1).reduce((s, q, i) => s + dist(p[i], q), 0);
export function midPoint(p: Pt[]): Pt { let r = pathLength(p) / 2; for (let i = 1; i < p.length; i++) { const l = dist(p[i - 1], p[i]); if (r <= l && l > 0) return [p[i - 1][0] + ((p[i][0] - p[i - 1][0]) * r) / l, p[i - 1][1] + ((p[i][1] - p[i - 1][1]) * r) / l]; r -= l; } return p[0] ?? [0, 0]; }
export function crosses(path: Pt[], poly: Pt[]) {
  const c = (a: Pt, b: Pt, p: Pt) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
  for (let i = 1; i < path.length; i++) { if (inside(path[i], poly)) return true; for (let j = 0; j < poly.length; j++) { const a = path[i - 1], b = path[i], u = poly[j], v = poly[(j + 1) % poly.length]; if (c(a, b, u) * c(a, b, v) < 0 && c(u, v, a) * c(u, v, b) < 0) return true; } }
  return path[0] ? inside(path[0], poly) : false;
}

/** Bildwinkel. Bei Kameras mit Wechselobjektiv gilt der Sensor aus der Bibliothek, bei festem Zoom die Brennweite des Geräts. */
export function view(o: Obj, kind: Kind) {
  if (!kind.cam) return null; const f = o.focal ?? kind.cam.fmin;
  return { f, h: (2 * Math.atan(kind.cam.sensorW / 2 / f) * 180) / Math.PI, v: (2 * Math.atan(kind.cam.sensorH / 2 / f) * 180) / Math.PI, widthAt: (m: number) => (kind.cam!.sensorW / f) * m };
}
export const viewBox = (doc: Doc, pad = 900) => { const pts: Pt[] = [...doc.meta.outline]; for (const o of Object.values(doc.objects)) if (!inRack(o)) pts.push(...corners(o)); for (const z of Object.values(doc.zones)) pts.push(...z.pts); const b = box(pts.length ? pts : [[0, 0], [10000, 8000]]); return { x: b.x - pad, y: b.y - pad, w: b.w + 2 * pad, h: b.h + 2 * pad }; };
export const zoneAt = (doc: Doc, p: Pt): Zone | undefined => Object.values(doc.zones).find((z) => inside(p, z.pts));
export const portsOf = (o: Obj, kinds: Kinds) => o.ports ?? kinds(o.kind).ports ?? [];
export const m = (mm: number, n = 1) => (mm / 1000).toLocaleString("de-DE", { minimumFractionDigits: n, maximumFractionDigits: n });
export const num = (v: number, n = 1) => v.toLocaleString("de-DE", { maximumFractionDigits: n });

/** Legt übereinanderliegende Kabel nebeneinander, damit man jedes einzeln sieht und trifft. Nur fürs Bild, die Länge bleibt. */
/** Entfernt Punkte, an denen der Weg geradeaus weiterläuft. */
const straight = (p: Pt[]) => p.filter((b, i) => { const a = p[i - 1], c = p[i + 1]; return !a || !c || Math.abs((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])) > 1 || (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]) < 0; });
export function spread(input: Map<string, Pt[]>, gap: number): Map<string, Pt[]> {
  const paths = new Map([...input].map(([k, p]) => [k, straight(p)]));
  const out = new Map([...paths].map(([k, p]) => [k, p.map(([x, y]) => [x, y] as Pt)])), groups = new Map<string, { id: string; i: number; a: number; b: number }[]>(), raster = Math.max(60, gap * 2);
  for (const [id, p] of paths) for (let i = 1; i < p.length; i++) { const v = Math.abs(p[i][0] - p[i - 1][0]) < 1, a = v ? p[i - 1][1] : p[i - 1][0], b = v ? p[i][1] : p[i][0]; if (Math.abs(a - b) < 1) continue; const key = `${v ? "v" : "h"}${Math.round((v ? p[i][0] : p[i][1]) / raster)}`; groups.set(key, [...(groups.get(key) ?? []), { id, i, a: Math.min(a, b), b: Math.max(a, b) }]); }
  for (const [key, l] of groups) { if (l.length < 2) continue; l.sort((x, y) => x.a - y.a || x.id.localeCompare(y.id)); const ends: number[] = [], slot = l.map((s) => { let n = ends.findIndex((e) => e <= s.a - gap); if (n < 0) n = ends.length; ends[n] = s.b; return n; }); if (ends.length < 2) continue; const ax = key[0] === "v" ? 0 : 1; l.forEach((s, j) => { const o = (slot[j] - (ends.length - 1) / 2) * gap, p = out.get(s.id)!; p[s.i][ax] += o; p[s.i - 1][ax] += o; }); }
  return out;
}

/** Worauf ein Objekt steht: Tisch, Podest oder Bühne, wenn die Höhe dazu passt. */
export function support(doc: Doc, o: Obj): Obj | undefined { if (o.z <= 0 || o.parent) return; return Object.values(doc.objects).filter((s) => s !== o && ["tisch", "podest", "podest-1", "buehne"].includes(s.kind) && s.h > 0 && Math.abs(s.z + s.h - o.z) < 30 && inside([o.x, o.y], corners(s))).sort((a, b) => a.w * a.d - b.w * b.d)[0]; }
/** Bühne, auf der beide Enden eines Kabels stehen. Das Kabel liegt dann auf dem Bühnenboden, nicht im Saal. */
export function sharedStage(doc: Doc, a: Obj, b: Obj): number { let h = 0; for (const s of Object.values(doc.objects)) if (s.kind === "buehne" && a.z >= s.h - 30 && b.z >= s.h - 30 && s.h > h) { const c = corners(s); if (inside([a.x, a.y], c) && inside([b.x, b.y], c)) h = s.h; } return h; }
