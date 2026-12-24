import { createCanvas, loadImage } from "@napi-rs/canvas";
import type { Pt } from "../shared/types";

export interface SheetPage { page: number; png: Buffer; w: number; h: number; scale?: { n: number; mm: number }; rooms: Pt[][] }
const MAX = 3200;
export const sniff = (b: Buffer) => (b.subarray(0, 5).toString("latin1") === "%PDF-" ? "pdf" : b.readUInt32BE(0) === 0x89504e47 ? "png" : b.readUInt16BE(0) === 0xffd8 ? "jpg" : b.subarray(8, 12).toString("latin1") === "WEBP" ? "webp" : null);

/** Liest einen Lageplan. Bei PDFs kommen Maßstab (aus der Beschriftung) und mögliche Raumumrisse (aus den Linien) gleich mit. */
export async function readPlan(buf: Buffer): Promise<SheetPage[]> {
  const kind = sniff(buf); if (!kind) throw new Error("Bitte ein PDF, PNG, JPG oder WebP hochladen.");
  if (kind !== "pdf") { const im = await loadImage(buf); if (im.width * im.height > 120e6) throw new Error("Das Bild ist zu groß."); const f = Math.min(1, MAX / Math.max(im.width, im.height)), c = createCanvas(Math.round(im.width * f), Math.round(im.height * f)); c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); return [{ page: 1, png: c.toBuffer("image/png"), w: c.width, h: c.height, rooms: [] }]; }
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs"), task = pdfjs.getDocument({ data: new Uint8Array(buf), isEvalSupported: false, useSystemFonts: true, verbosity: 0 } as never), pdf = await task.promise, out: SheetPage[] = [];
  try {
    for (let i = 1; i <= Math.min(pdf.numPages, 8); i++) {
      const page = await pdf.getPage(i), v1 = page.getViewport({ scale: 1 }), s = Math.min(4, 2600 / Math.max(v1.width, v1.height)), vp = page.getViewport({ scale: s }), c = createCanvas(Math.ceil(vp.width), Math.ceil(vp.height)), ctx = c.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
      await page.render({ canvas: null, canvasContext: ctx as never, viewport: vp } as never).promise;
      const text = (await page.getTextContent()).items.map((t) => ("str" in t ? t.str : "")).join(" "), hits = [...text.matchAll(/\b1\s?:\s?(\d{2,4})\b/g)].map((m) => +m[1]).filter((n) => n >= 10 && n <= 1000), n = hits.sort((a, b) => hits.filter((x) => x === b).length - hits.filter((x) => x === a).length)[0];
      const lines: [Pt, Pt][] = [], found = await rooms(page, pdfjs, vp, lines).catch(() => []), items = (await page.getTextContent()).items.flatMap((t) => ("str" in t && t.str.trim() ? [{ s: t.str, p: at(vp, t) }] : [])), best = n ? { n, hits: 9 } : fromDims(items, lines, s);
      out.push({ page: i, png: c.toBuffer("image/png"), w: c.width, h: c.height, ...(best ? { scale: { n: best.n, mm: (best.n * 25.4) / 72 / s } } : {}), rooms: found }); page.cleanup();
    }
  } finally { await task.destroy(); }
  return out;
}

const at = (vp: import("pdfjs-dist").PageViewport, t: { transform: number[]; width: number }): Pt => { const [a, b, , , e, f] = t.transform, l = Math.hypot(a, b) || 1; const [x, y] = vp.convertToViewportPoint(e + (a / l) * (t.width / 2), f + (b / l) * (t.width / 2)); return [x, y]; };
/** Vergleicht Maßzahlen wie "5,1m" mit Linien in der Nähe. Es gewinnt der übliche Maßstab, zu dem die meisten Zahlen passen. */
export function fromDims(items: { s: string; p: Pt }[], lines: [Pt, Pt][], s: number): { n: number; hits: number } | null {
  const labels = items.flatMap((i) => { const m = i.s.match(/(\d{1,2}(?:[.,]\d{1,3})?)\s?m\b/); const v = m ? +m[1].replace(",", ".") : 0; return v >= 1 ? [{ v, p: i.p }] : []; }); if (labels.length < 2) return null; let best: { n: number; hits: number } | null = null;
  for (const n of [20, 25, 50, 75, 100, 125, 150, 200, 250, 300, 400, 500]) { const mm = (n * 25.4) / 72 / s, seen = new Set<number>(); for (const l of labels) { const L = (l.v * 1000) / mm; if (L < 25) continue; if (lines.some(([a, b]) => { const d = Math.hypot(a[0] - b[0], a[1] - b[1]); return Math.abs(d - L) < Math.max(1.5, L * 0.012) && Math.hypot((a[0] + b[0]) / 2 - l.p[0], (a[1] + b[1]) / 2 - l.p[1]) < Math.max(70, L * 0.35); })) seen.add(l.v); } if (seen.size >= 2 && seen.size > (best?.hits ?? 0)) best = { n, hits: seen.size }; }
  return best;
}

/** Sucht große, geschlossene Linienzüge. Der Blattrahmen zählt nicht. Der Mensch wählt am Ende aus. */
async function rooms(page: import("pdfjs-dist").PDFPageProxy, pdfjs: typeof import("pdfjs-dist"), vp: import("pdfjs-dist").PageViewport, lines: [Pt, Pt][]): Promise<Pt[][]> {
  const list = await page.getOperatorList(), O = pdfjs.OPS, stack: number[][] = []; let m = vp.transform as number[]; const mul = (a: number[], b: number[]) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
  const found: { p: Pt[]; a: number }[] = [], total = vp.width * vp.height, T = (x: number, y: number): Pt => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  const done = (p: Pt[]) => { for (let i = 1; i < p.length && lines.length < 60000; i++) if (Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]) > 20) lines.push([p[i - 1], p[i]]); if (p.length < 4) return; const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]), w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys), a = (w * h) / total; if (a < 0.12 || a > 0.88 || w > vp.width * 0.97 || h > vp.height * 0.97) return; const q = p.filter((x, i) => { const y = p[(i + p.length - 1) % p.length], z = p[(i + 1) % p.length]; return Math.abs((x[0] - y[0]) * (z[1] - y[1]) - (x[1] - y[1]) * (z[0] - y[0])) > 20; }); if (q.length >= 4 && q.length <= 60) found.push({ p: q, a }); };
  for (let i = 0; i < list.fnArray.length; i++) {
    const f = list.fnArray[i], a = list.argsArray[i];
    if (f === O.save) stack.push(m); else if (f === O.restore) m = stack.pop() ?? m; else if (f === O.transform) m = mul(m, a as number[]);
    else if (f === O.constructPath) { const d = (a as unknown[])[1] as ArrayLike<number>[] | undefined, raw = Array.isArray(d) ? d[0] : d; if (!raw) continue; const v = Array.from(raw as ArrayLike<number>); let cur: Pt[] = []; for (let j = 0; j < v.length; ) { const op = v[j++]; if (op === 0) { done(cur); cur = [T(v[j], v[j + 1])]; j += 2; } else if (op === 1) { cur.push(T(v[j], v[j + 1])); j += 2; } else if (op === 2) { cur.push(T(v[j + 4], v[j + 5])); j += 6; } else if (op === 3) { cur.push(T(v[j + 2], v[j + 3])); j += 4; } else if (op === 4) { done(cur); cur = []; } else break; } done(cur); }
  }
  found.sort((a, b) => b.a - a.a); const uniq: typeof found = []; for (const f of found) if (!uniq.some((u) => Math.abs(u.a - f.a) < 0.01 && u.p.length === f.p.length)) uniq.push(f); return uniq.slice(0, 6).map((f) => f.p.map(([x, y]) => [Math.round(x), Math.round(y)] as Pt));
}
