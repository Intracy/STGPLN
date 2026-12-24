import type { Cable, Doc, End, Kinds, Obj, Port, Rules, Signal } from "./types";
import { corners, inRack, inside, pathLength, portsOf, route, sharedStage } from "./geo";
import { SIGNALS, sigOf } from "./signals";

export const portOf = (doc: Doc, kinds: Kinds, e: End): Port | undefined => { const o = doc.objects[e.obj]; return o && e.port ? portsOf(o, kinds).find((p) => p.id === e.port) : undefined; };
const FAMILY: string[][] = [["RJ45", "etherCON"], ["XLR-3", "XLR/Klinke", "Klinke 6,3", "Klinke 3,5", "Cinch"], ["XLR-5", "XLR-3"], ["HDMI", "Mini-HDMI", "Micro-HDMI"], ["BNC", "HD-BNC"], ["USB-A", "USB-B", "USB-C", "Mini-USB", "Micro-USB", "Multipin"], ["DisplayPort", "Mini-DP"], ["LC", "SC", "SFP", "opticalCON"]];
const cee = (c: string) => /^CEE/.test(c);

/** Passt a an b? Liefert den Grund, wenn nicht. */
export function misfit(a: Port, b: Port): string | null {
  if (a.sig !== b.sig) return `${sigOf(a.sig).name} passt nicht an ${sigOf(b.sig).name}`;
  if (a.dir !== "io" && a.dir === b.dir) return a.dir === "out" ? "Beide Seiten sind Ausgänge" : "Beide Seiten sind Eingänge";
  if (a.conn === b.conn) return null;
  if (a.sig === "strom") return cee(a.conn) || cee(b.conn) ? `Stecker ${a.conn} passt nicht in ${b.conn}` : null;
  if (FAMILY.some((f) => f.includes(a.conn) && f.includes(b.conn))) return null;
  return `Stecker ${a.conn} und ${b.conn} passen nicht zusammen`;
}
/** Belegte Anschlüsse. Hausleitungen sitzen hinter dem Anschlussfeld und belegen vorn nichts. */
export function used(doc: Doc, skip?: string) {
  const m = new Map<string, string[]>();
  for (const id in doc.cables) { const k = doc.cables[id]; if (k.house || id === skip) continue; for (const e of [k.from, k.to]) if (e.port) { const key = `${e.obj}:${e.port}`; m.set(key, [...(m.get(key) ?? []), id]); } }
  return m;
}
const RANK: Signal[] = ["sdi", "hdmi", "netz", "audio", "dmx", "lautsprecher", "dp", "hdbt", "strom", "sync", "steuer", "video", "glas", "usb", "hf", "sonst"];
export interface Pair { a: Port; b: Port }
/** Freie, passende Anschlusspaare, das naheliegendste zuerst. */
export function pairs(doc: Doc, kinds: Kinds, a: string, b: string, sig?: Signal, busy = used(doc)): Pair[] {
  const oa = doc.objects[a], ob = doc.objects[b]; if (!oa || !ob) return []; const out: (Pair & { s: number })[] = [];
  const pa = portsOf(oa, kinds), pb = portsOf(ob, kinds);
  pa.forEach((x, i) => { if (busy.has(`${a}:${x.id}`)) return; pb.forEach((y, j) => { if (busy.has(`${b}:${y.id}`) || (sig && x.sig !== sig) || misfit(x, y)) return; out.push({ a: x, b: y, s: RANK.indexOf(x.sig) * 1000 + (x.conn === y.conn ? 0 : 400) + (x.dir === "in" ? 150 : 0) + i + j }); }); });
  return out.sort((x, y) => x.s - y.s);
}
export function nextNr(doc: Doc, sig: Signal, taken: string[] = []) {
  const p = sigOf(sig).prefix, all = new Set([...Object.values(doc.cables).map((k) => k.nr), ...taken]);
  for (let i = 1; ; i++) { const n = `${p}-${String(i).padStart(2, "0")}`; if (!all.has(n)) return n; }
}
/** Richtet das Kabel so aus, dass es vom Ausgang zum Eingang läuft. */
export function direct(doc: Doc, kinds: Kinds, k: Cable): Cable { const a = portOf(doc, kinds, k.from), b = portOf(doc, kinds, k.to); return (a?.dir === "in" && b?.dir !== "in") || (b?.dir === "out" && a?.dir !== "out") ? { ...k, from: k.to, to: k.from, pts: k.pts ? [...k.pts].reverse() : undefined } : k; }

export const typeOf = (doc: Doc, kinds: Kinds, k: Cable) => { if (k.type) return k.type; if (k.sig === "strom") { const c = [portOf(doc, kinds, k.from)?.conn, portOf(doc, kinds, k.to)?.conn].find((x) => x && cee(x)); if (c) return c; } return SIGNALS[k.sig]?.type ?? "Sonstiges"; };
/** Hängen beide Enden an derselben Traverse, stecken sie im selben Rack oder stehen sie auf demselben Tisch, muss das Kabel nicht auf den Boden. */
const sameMount = (doc: Doc, a?: Obj, b?: Obj) => !!a && !!b && ((!!a.parent && a.parent === b.parent) || (a.z > 0 && b.z > 0 && Object.values(doc.objects).some((t) => t.kind === "tisch" && inside([a.x, a.y], corners(t)) && inside([b.x, b.y], corners(t)))));
export function lengths(doc: Doc, k: Cable, r: Rules) {
  const a = doc.objects[k.from.obj], b = doc.objects[k.to.obj], way = pathLength(route(doc, k)) / 1000, same = sameMount(doc, a, b), floor = a && b && !same ? sharedStage(doc, a, b) : 0;
  const h = (o?: Obj) => (!o || same ? 0 : inRack(o) ? ((doc.objects[o.parent!]?.z ?? 0) + 500) / 1000 : Math.max(0, o.z - floor) / 1000);
  const up = h(a), down = h(b), raw = way + up + down; return { way, up, down, raw, need: k.fixed ?? raw * r.factor + 2 * r.reserve };
}
export interface Laid { need: number; pieces: number[]; total: number; state: "bestand" | "standard" | "fehlt" | "haus"; label: string; type: string }
const L = (n: number) => `${n.toLocaleString("de-DE")} m`;
/** Verteilt den Bestand auf alle Kabel, die längsten zuerst. Reicht ein Stück nicht, werden zwei gekoppelt. */
export function lay(doc: Doc, kinds: Kinds, r: Rules): Map<string, Laid> {
  const left: Record<string, Map<number, number>> = {}, out = new Map<string, Laid>();
  const todo = Object.keys(doc.cables).map((id) => ({ id, k: doc.cables[id], need: lengths(doc, doc.cables[id], r).need })).sort((a, b) => b.need - a.need);
  for (const { id, k, need } of todo) {
    const type = typeOf(doc, kinds, k);
    if (k.house) { out.set(id, { need, pieces: [], total: 0, state: "haus", label: "liegt im Haus", type }); continue; }
    const items = r.stock[type] ?? [], owned = items.some((s) => s.n > 0), lens = items.map((s) => s.len).sort((a, b) => a - b);
    if (!lens.length || k.sig === "hf") { const t = Math.ceil(need); out.set(id, { need, pieces: k.sig === "hf" ? [] : [t], total: t, state: "standard", label: k.sig === "hf" ? "Funk" : L(t), type }); continue; }
    if (!owned) { const one = lens.find((l) => l >= need), max = lens[lens.length - 1], ps = one ? [one] : [...Array(Math.floor(need / max)).fill(max), ...[lens.find((l) => l >= need % max)].filter((x): x is number => !!x && need % max > 0)]; out.set(id, { need, pieces: ps, total: ps.reduce((a, b) => a + b, 0), state: "standard", label: ps.map(L).join(" + "), type }); continue; }
    const pool = (left[type] ??= new Map(items.map((s) => [s.len, s.n]))), have = lens.filter((l) => (pool.get(l) ?? 0) > 0);
    let pick: number[] | null = null; const one = have.find((l) => l >= need); if (one) pick = [one];
    if (!pick || pick[0] > need * 2.2) { let best: number[] | null = null; for (const a of have) for (const b of have) if (a >= b && a + b >= need && (a !== b || pool.get(a)! > 1) && (!best || a + b < best[0] + best[1])) best = [a, b]; if (best && (!pick || best[0] + best[1] < pick[0] / 1.8)) pick = best; }
    if (!pick) { const std = lens.find((l) => l >= need) ?? Math.ceil(need); out.set(id, { need, pieces: [std], total: std, state: "fehlt", label: `${L(std)} fehlt`, type }); continue; }
    for (const l of pick) pool.set(l, pool.get(l)! - 1); out.set(id, { need, pieces: pick, total: pick.reduce((a, b) => a + b, 0), state: "bestand", label: pick.map(L).join(" + "), type });
  }
  return out;
}

/** Folgt einer Leitung durch Anschlussfelder und Hausleitungen bis zum nächsten echten Gerät. */
export function follow(doc: Doc, start: End, first: string): { end: End; cables: string[] } {
  let id = first, at = start; const seen = [first];
  for (let i = 0; i < 12; i++) {
    const k = doc.cables[id], next = k.from.obj === at.obj && k.from.port === at.port ? k.to : k.from; at = next;
    const cont = next.port ? Object.keys(doc.cables).find((c) => !seen.includes(c) && !!doc.cables[c].house !== !!k.house && [doc.cables[c].from, doc.cables[c].to].some((e) => e.obj === next.obj && e.port === next.port)) : undefined;
    if (!cont) break; seen.push(cont); id = cont;
  }
  return { end: at, cables: seen };
}
