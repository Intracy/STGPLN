import type { Doc, Kind, Obj, Pt } from "./types";
import { box, mid } from "./geo";

/** Ortsangabe in Worten. Richtungen gelten immer im Plan: links, rechts, oben, unten. */
export interface Where { x_m?: number; y_m?: number; bereich?: string; lage?: string; neben?: string; seite?: "links" | "rechts" | "oben" | "unten"; abstand_m?: number }
const key = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "");
export function findObj(doc: Doc, name: string): string { if (doc.objects[name]) return name; const k = key(name), ids = Object.keys(doc.objects), hit = ids.filter((i) => key(doc.objects[i].name) === k), part = hit.length ? hit : ids.filter((i) => key(doc.objects[i].name).includes(k)); if (part.length === 1) return part[0]; if (!part.length) throw new Error(`Im Plan gibt es nichts mit dem Namen "${name}".`); throw new Error(`"${name}" ist nicht eindeutig: ${part.slice(0, 6).map((i) => doc.objects[i].name).join(", ")}.`); }
export function resolve(doc: Doc, w: Where, kind: Pick<Kind, "w" | "d">): Pt {
  if (w.x_m !== undefined && w.y_m !== undefined) return [w.x_m * 1000, w.y_m * 1000];
  if (w.neben) { const o = doc.objects[findObj(doc, w.neben)], s = w.seite ?? "rechts", g = w.abstand_m !== undefined ? w.abstand_m * 1000 : 300, side = Math.abs(Math.sin((o.rot * Math.PI) / 180)) > 0.7, ow = side ? o.d : o.w, od = side ? o.w : o.d; const dx = ow / 2 + kind.w / 2 + g, dy = od / 2 + kind.d / 2 + g; return s === "links" ? [o.x - dx, o.y] : s === "rechts" ? [o.x + dx, o.y] : s === "oben" ? [o.x, o.y - dy] : [o.x, o.y + dy]; }
  let area: Pt[] = doc.meta.outline;
  if (w.bereich) { const k = key(w.bereich), z = Object.values(doc.zones).find((x) => key(x.name) === k) ?? Object.values(doc.zones).find((x) => key(x.name).includes(k)); if (z) area = z.pts; else { const o = doc.objects[findObj(doc, w.bereich)], b = { x: o.x - o.w / 2, y: o.y - o.d / 2 }; area = [[b.x, b.y], [b.x + o.w, b.y], [b.x + o.w, b.y + o.d], [b.x, b.y + o.d]]; } }
  const b = box(area), l = (w.lage ?? "mitte").toLowerCase(); let [x, y] = mid(area); const px = Math.min(b.w / 2, kind.w / 2 + 200), py = Math.min(b.h / 2, kind.d / 2 + 200);
  if (l.includes("links")) x = b.x + px; if (l.includes("rechts")) x = b.x + b.w - px; if (l.includes("oben")) y = b.y + py; if (l.includes("unten")) y = b.y + b.h - py; return [Math.round(x), Math.round(y)];
}
/** Mehrere Objekte als Reihe, Spalte oder Halbkreis um einen Mittelpunkt. Halbkreis öffnet sich nach unten, gedreht um rot. */
export function arrange(c: Pt, n: number, how: string, gap: number, kind: Pick<Kind, "w" | "d">, rot = 0): { p: Pt; rot: number }[] {
  if (n <= 1) return [{ p: c, rot }];
  if (how === "halbkreis") { const r = Math.max(900, ((kind.w + gap) * n) / Math.PI), span = Math.min(170, n * 38), a = (rot * Math.PI) / 180; return Array.from({ length: n }, (_, i) => { const g = ((-span / 2 + (span * i) / (n - 1)) * Math.PI) / 180, x = Math.sin(g) * r, y = -Math.cos(g) * r + r * 0.6; return { p: [Math.round(c[0] + x * Math.cos(a) - y * Math.sin(a)), Math.round(c[1] + x * Math.sin(a) + y * Math.cos(a))] as Pt, rot: Math.round(rot + (g * 180) / Math.PI) }; }); }
  const col = how === "spalte"; return Array.from({ length: n }, (_, i) => { const o = (i - (n - 1) / 2) * ((col ? kind.d : kind.w) + gap); return { p: [Math.round(c[0] + (col ? 0 : o)), Math.round(c[1] + (col ? o : 0))] as Pt, rot }; });
}
export const lookAt = (o: Pick<Obj, "x" | "y">, t: Pick<Obj, "x" | "y">) => Math.round((((Math.atan2(-(t.x - o.x), t.y - o.y) * 180) / Math.PI) + 360) % 360);
