import React from "react";
import type { Doc, Kinds, LayerId, Rules } from "./types";
import { lay, portOf, type Laid } from "./cables";
import { layerOf, sigOf } from "./signals";
import { Text, type Theme } from "./scene";

interface Pin { key: string; label: string; y: number }
export interface Node { id: string; x: number; y: number; w: number; h: number; col: number; left: Pin[]; right: Pin[]; dummy?: boolean }
export interface Flow { nodes: Node[]; edges: { id: string; d: string; sig: string; label: [number, number] }[]; w: number; h: number }
const W = 240, HEAD = 44, ROW = 19;

/** Kabelplan: Geräte in Spalten von der Quelle zum Ziel, jedes Kabel an seinem Anschluss. */
export function flow(doc: Doc, kinds: Kinds, layers?: Set<LayerId>): Flow {
  const O = doc.objects, tier = (id: string) => { const r = kinds(O[id].kind).ip; return kinds(O[id].kind).id === "internet" ? 0 : r === "router" ? 1 : r === "switch" ? 2 : 3; };
  const E = Object.entries(doc.cables).filter(([, k]) => O[k.from.obj] && O[k.to.obj] && k.from.obj !== k.to.obj && (!layers || layers.has(sigOf(k.sig).layer))).filter(([, k]) => !k.house || Object.values(doc.cables).some((c) => !c.house && [c.from, c.to].some((e) => (e.obj === k.from.obj && e.port === k.from.port) || (e.obj === k.to.obj && e.port === k.to.port))))
    .map(([id, k]) => { const a = portOf(doc, kinds, k.from), b = portOf(doc, kinds, k.to), flip = a?.dir === "in" || b?.dir === "out" || (k.sig === "netz" && tier(k.to.obj) < tier(k.from.obj)); return { id, k, s: flip ? k.to : k.from, t: flip ? k.from : k.to }; });
  const ids = [...new Set(E.flatMap((e) => [e.s.obj, e.t.obj]))], next = new Map(ids.map((i) => [i, E.filter((e) => e.s.obj === i).map((e) => e.t.obj)])), state = new Map<string, number>(), back = new Set<string>();
  const visit = (i: string) => { state.set(i, 1); for (const j of next.get(i)!) { if (state.get(j) === 1) back.add(`${i}>${j}`); else if (!state.has(j)) visit(j); } state.set(i, 2); };
  const indeg = (i: string) => E.filter((e) => e.t.obj === i).length; [...ids].sort((a, b) => indeg(a) - indeg(b)).forEach((i) => state.has(i) || visit(i));
  const col = new Map(ids.map((i) => [i, 0])); for (let n = 0; n < ids.length; n++) { let ch = false; for (const e of E) if (!back.has(`${e.s.obj}>${e.t.obj}`) && col.get(e.t.obj)! <= col.get(e.s.obj)!) { col.set(e.t.obj, col.get(e.s.obj)! + 1); ch = true; } if (!ch) break; }
  for (const i of ids) { const outs = next.get(i)!.filter((j) => !back.has(`${i}>${j}`)); if (outs.length && !E.some((e) => e.t.obj === i)) col.set(i, Math.min(...outs.map((j) => col.get(j)!)) - 1); }
  const lo = Math.min(0, ...col.values()); for (const [i, c] of col) col.set(i, c - lo);
  const nodes = new Map<string, Node>(); for (const i of ids) nodes.set(i, { id: i, x: 0, y: 0, w: W, h: 0, col: col.get(i)!, left: [], right: [] });
  type Seg = { a: string; b: string; ap: string; bp: string }; const segs = new Map<string, Seg[]>();
  const pin = (n: Node, side: "left" | "right", key: string, label: string) => { if (!n[side].some((p) => p.key === key)) n[side].push({ key, label, y: 0 }); };
  for (const e of E) {
    const a = nodes.get(e.s.obj)!, b = nodes.get(e.t.obj)!, back1 = b.col <= a.col, ap = e.s.port ?? `?${e.id}`, bp = e.t.port ?? `?${e.id}`, bs = back1 ? "right" : "left";
    pin(a, "right", ap, portOf(doc, kinds, e.s)?.label ?? "offen"); pin(b, bs, bp, portOf(doc, kinds, e.t)?.label ?? "offen"); const list: Seg[] = []; let prev = a.id, pp = ap;
    if (!back1) for (let c = a.col + 1; c < b.col; c++) { const id = `~${e.id}~${c}`; nodes.set(id, { id, x: 0, y: 0, w: W, h: 8, col: c, left: [{ key: "l", label: "", y: 4 }], right: [{ key: "r", label: "", y: 4 }], dummy: true }); list.push({ a: prev, ap: pp, b: id, bp: "l" }); prev = id; pp = "r"; }
    list.push({ a: prev, ap: pp, b: b.id, bp }); segs.set(e.id, list);
  }
  const cols: Node[][] = []; for (const n of nodes.values()) (cols[n.col] ??= []).push(n); const all = [...segs.values()].flat();
  const order = (id: string) => { const p = kinds(O[id]?.kind ?? "").ports ?? []; return (x: Pin) => { const i = p.findIndex((q) => q.id === x.key); return i < 0 ? 999 : i; }; };
  for (const n of nodes.values()) if (!n.dummy) { const f = order(n.id); n.left.sort((a, b) => f(a) - f(b)); n.right.sort((a, b) => f(a) - f(b)); n.h = HEAD + Math.max(1, n.left.length, n.right.length) * ROW + 8; for (const s of [n.left, n.right]) s.forEach((p, i) => (p.y = HEAD + i * ROW + ROW / 2)); }
  const stack = () => { for (const c of cols) { if (!c) continue; let y = 0; for (const n of c) { n.y = y; y += n.h + (n.dummy ? 10 : 26); } } };
  cols.forEach((c) => c?.sort((a, b) => (O[a.id]?.layer ?? "").localeCompare(O[b.id]?.layer ?? "") || (O[a.id]?.name ?? "").localeCompare(O[b.id]?.name ?? "", "de", { numeric: true }))); stack();
  const py = (id: string, key: string) => { const n = nodes.get(id)!, p = [...n.left, ...n.right].find((q) => q.key === key); return n.y + (p?.y ?? n.h / 2); };
  for (let r = 0; r < 6; r++) { const fwd = r % 2 === 0, cs = fwd ? cols : [...cols].reverse(); for (const c of cs) { if (!c) continue; const w = new Map(c.map((n) => { const v = all.filter((s) => (fwd ? s.b : s.a) === n.id).map((s) => (fwd ? py(s.a, s.ap) - (nodes.get(n.id)!.left.find((p) => p.key === s.bp)?.y ?? 0) : py(s.b, s.bp) - (n.right.find((p) => p.key === s.ap)?.y ?? 0))); return [n.id, v.length ? v.reduce((a, b) => a + b, 0) / v.length : n.y]; })); c.sort((a, b) => w.get(a.id)! - w.get(b.id)!); let y = -Infinity; for (const n of c) { n.y = Math.max(w.get(n.id)!, y); y = n.y + n.h + (n.dummy ? 10 : 26); } } const lo2 = Math.min(...[...nodes.values()].map((n) => n.y)); for (const n of nodes.values()) n.y -= lo2; }
  /* Jede Lücke zwischen zwei Spalten bekommt so viele Spuren wie Kabel */
  const lanes: { s: Seg; id: string }[][] = []; for (const [id, l] of segs) for (const s of l) (lanes[nodes.get(s.a)!.col] ??= []).push({ s, id });
  let x = 0; const gap: number[] = []; cols.forEach((c, i) => { const n = lanes[i]?.length ?? 0; gap[i] = Math.max(70, 40 + n * 9); c?.forEach((q) => (q.x = x)); x += W + gap[i]; });
  const lane = new Map<Seg, number>(); lanes.forEach((l, i) => { if (!l) return; const sorted = [...l].sort((p, q) => { const pa = py(p.s.a, p.s.ap), pb = py(p.s.b, p.s.bp), qa = py(q.s.a, q.s.ap), qb = py(q.s.b, q.s.bp); const du = pb > pa ? 1 : -1, dv = qb > qa ? 1 : -1; return du !== dv ? du - dv : du > 0 ? qa - pa : pa - qa; }); sorted.forEach((q, j) => lane.set(q.s, 26 + ((gap[i] - 40) * (j + 0.5)) / sorted.length)); });
  const edges = E.map((e) => { let path = "", lb: [number, number] = [0, 0]; segs.get(e.id)!.forEach((s, i) => { const a = nodes.get(s.a)!, b = nodes.get(s.b)!, y1 = py(s.a, s.ap), y2 = py(s.b, s.bp), x1 = a.x + W, lx = x1 + (lane.get(s) ?? 30), back1 = b.col <= a.col, x2 = back1 ? b.x + W : b.x; if (!i) { path = `M${x1} ${y1}`; lb = [x1 + 4, y1]; } path += `H${lx.toFixed(1)}V${y2}H${x2}`; if (b.dummy) path += `H${b.x + W}`; }); return { id: e.id, d: path, sig: e.k.sig, label: lb }; });
  const real = [...nodes.values()].filter((n) => !n.dummy); return { nodes: real, edges, w: Math.max(W, ...real.map((n) => n.x + W + 40)), h: Math.max(80, ...[...nodes.values()].map((n) => n.y + n.h)) };
}

export function FlowView({ doc, kinds, rules, t, f, laid = lay(doc, kinds, rules), sel, font, mono }: { doc: Doc; kinds: Kinds; rules: Rules; t: Theme; f: Flow; laid?: Map<string, Laid>; sel?: Set<string>; font?: string; mono?: string }) {
  const lit = sel && sel.size ? new Set(f.edges.filter((e) => sel.has(e.id) || sel.has(doc.cables[e.id]?.from.obj) || sel.has(doc.cables[e.id]?.to.obj)).map((e) => e.id)) : null;
  return <g>
    {f.edges.map((e) => { const s = sigOf(e.sig as never), k = doc.cables[e.id], c = k?.house ? t.house : s.color; return <g key={e.id} data-c={e.id} opacity={lit && !lit.has(e.id) ? 0.18 : 1}><path d={e.d} fill="none" stroke="transparent" strokeWidth={10} /><path d={e.d} fill="none" stroke={t.ground} strokeWidth={5} /><path d={e.d} fill="none" stroke={c} strokeWidth={sel?.has(e.id) ? 3.5 : 2} strokeDasharray={!k?.from.port || !k?.to.port ? "3 4" : k.house ? "9 5" : s.dash} /></g>; })}
    {f.nodes.map((n) => { const o = doc.objects[n.id], k = kinds(o.kind), c = layerOf(o.layer).color, on = sel?.has(n.id); return <g key={n.id} data-o={n.id}><rect x={n.x} y={n.y} width={n.w} height={n.h} fill={t.body} stroke={on ? t.ink : o.house ? t.house : t.muted} strokeWidth={on ? 3 : 1.2} /><rect x={n.x} y={n.y} width={5} height={n.h} fill={o.house ? t.house : c} />
      <Text x={n.x + 14} y={n.y + 18} size={14} fill={t.ink} anchor="start" weight={700} font={font}>{o.name.length > 25 ? `${o.name.slice(0, 24)}…` : o.name}</Text><Text x={n.x + 14} y={n.y + 33} size={11} fill={t.muted} anchor="start" font={font}>{(() => { const x = [o.ip, k.name].filter(Boolean).join(" · "); return x.length > 38 ? `${x.slice(0, 37)}…` : x; })()}</Text>
      {[...n.left.map((p) => ({ p, l: true })), ...n.right.map((p) => ({ p, l: false }))].map(({ p, l }) => <g key={`${l}${p.key}`}><circle cx={l ? n.x : n.x + n.w} cy={n.y + p.y} r={3.5} fill={t.ink} /><Text x={l ? n.x + 14 : n.x + n.w - 10} y={n.y + p.y + 4} size={11} fill={t.ink} anchor={l ? "start" : "end"} font={font}>{p.label.length > 15 ? `${p.label.slice(0, 14)}…` : p.label}</Text></g>)}</g>; })}
    {f.edges.map((e) => { const k = doc.cables[e.id]; if (!k || k.house) return null; const x = k.nr, w = x.length * 6.4 + 6; return <g key={`l${e.id}`} data-c={e.id} opacity={lit && !lit.has(e.id) ? 0.18 : 1}><rect x={e.label[0]} y={e.label[1] - 6.5} width={w} height={13} fill={t.ground} /><Text x={e.label[0] + 3} y={e.label[1] + 3.6} size={10} fill={t.ink} anchor="start" font={mono ?? "Space Mono"}>{x}</Text></g>; })}
    {void laid}
  </g>;
}
