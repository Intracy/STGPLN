import React from "react";
import type { Doc, Kinds, LayerId, Obj, Pt, Rules } from "./types";
import { lay, type Laid } from "./cables";
import { box, corners, inRack, m, mid, midPoint, rad, route, spread, view } from "./geo";
import { layerOf, sigOf } from "./signals";
import { Symbol } from "./symbols";

export interface Theme { ground: string; panel: string; ink: string; muted: string; hair: string; red: string; house: string; body: string }
export const LIGHT: Theme = { ground: "#f4f2ee", panel: "#ffffff", ink: "#0e0e10", muted: "#5e5e63", hair: "#d9d7d2", red: "#ff2a1f", house: "#a3a2a0", body: "#ffffff" };
export const DARK: Theme = { ground: "#0e0e10", panel: "#1d1d21", ink: "#f4f2ee", muted: "#c9c5bd", hair: "#2b2b30", red: "#ff2a1f", house: "#6d6d73", body: "#1d1d21" };
export const ZONES: Record<string, { name: string; color: string }> = { zone: { name: "Bereich", color: "#8a8a8e" }, publikum: { name: "Publikum", color: "#2f7de1" }, flucht: { name: "Fluchtweg", color: "#1f9d57" }, backstage: { name: "Backstage-Weg", color: "#8a63d2" }, sperr: { name: "Sperrfläche", color: "#ff2a1f" } };

export interface SceneProps {
  doc: Doc; kinds: Kinds; rules: Rules; t: Theme;
  /** Millimeter je Bildpunkt. Steuert Schriftgröße, Strichstärke und wie viele Einzelheiten zu sehen sind. */
  u: number;
  hidden?: Set<LayerId>; focus?: LayerId | null; hideHouse?: boolean; sheet?: string | null; cones?: boolean; laid?: Map<string, Laid>;
  mark?: Map<string, string>; ghost?: boolean; names?: boolean; hot?: Set<string>; font?: string; mono?: string; grid?: boolean;
}
const d = (p: Pt[], close = false) => p.map(([x, y], i) => `${i ? "L" : "M"}${Math.round(x)} ${Math.round(y)}`).join("") + (close ? "Z" : "");
/** Liegt unter den Kabeln. Alles andere steht darüber, so verschwinden Kabelenden unter ihrem Gerät. */
const FLOOR = new Set(["flaeche", "podest", "traverse", "mauer", "wand", "reihe", "tisch"]);
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export function Text({ x, y, size, fill, children, anchor = "middle", weight = 500, halo, font, rot }: { x: number; y: number; size: number; fill: string; children: string; anchor?: "start" | "middle" | "end"; weight?: number; halo?: string; font?: string; rot?: number }) {
  const p = { x, y, fontSize: size, textAnchor: anchor, fontWeight: weight, fontFamily: font ?? "Space Grotesk", ...(rot ? { transform: `rotate(${rot} ${x} ${y})` } : {}) } as const;
  return <>{halo && <text {...p} fill={halo} stroke={halo} strokeWidth={size * 0.32} strokeLinejoin="round">{children}</text>}<text {...p} fill={fill}>{children}</text></>;
}

export const Scene = React.memo(function Scene(s: SceneProps) {
  const { doc, kinds, t, u } = s, sw = Math.max(u * 1.1, 6), fs = u * 12.5, O = doc.objects, show = (l: LayerId) => !s.hidden?.has(l), dim = (l: LayerId) => (s.focus && s.focus !== l ? 0.22 : 1);
  const laid = s.laid ?? lay(doc, kinds, s.rules), list = Object.keys(O).filter((id) => !inRack(O[id]) && show(O[id].layer) && !(s.hideHouse && O[id].house));
  const ORDER: Record<string, number> = { flaeche: -3, podest: -2, traverse: 1, mauer: -1 }; list.sort((a, b) => (ORDER[kinds(O[a].kind).sym] ?? 0) - (ORDER[kinds(O[b].kind).sym] ?? 0) || O[a].z - O[b].z);
  const hang = new Map<string, string[]>(); for (const id of list) { const p = O[id].parent; if (p && O[p]) hang.set(p, [...(hang.get(p) ?? []), id]); }
  const names = s.names ?? true, near = u < 9, mid1 = u < 24, B = box(doc.meta.outline), step = u > 40 ? 5000 : 1000;
  const lines: string[] = []; if (s.grid !== false) { for (let x = Math.ceil(B.x / step) * step; x < B.x + B.w; x += step) lines.push(`M${x} ${B.y}V${B.y + B.h}`); for (let y = Math.ceil(B.y / step) * step; y < B.y + B.h; y += step) lines.push(`M${B.x} ${y}H${B.x + B.w}`); }
  const sh = doc.meta.sheet, placed: { x: number; y: number; w: number; h: number }[] = [];
  const free = (x: number, y: number, w: number, h: number) => { const r = { x: x - w / 2, y: y - h, w, h }; if (placed.some((q) => r.x < q.x + q.w && q.x < r.x + r.w && r.y < q.y + q.h && q.y < r.y + r.h)) return false; placed.push(r); return true; };
  const paths = new Map<string, Pt[]>(), house = new Map<string, { id: string; n: number }>(); for (const id in doc.cables) { const k = doc.cables[id]; if (!O[k.from.obj] || !O[k.to.obj] || !show(sigOf(k.sig).layer) || (s.hideHouse && k.house)) continue; if (k.house) { const key = `${k.from.obj}>${k.to.obj}`, h = house.get(key); if (h) { h.n++; if (!s.hot?.has(id)) continue; } else house.set(key, { id, n: 1 }); } const p = route(doc, k); if (p.length > 1) paths.set(id, p); }
  const many = new Map([...house.values()].map((h) => [h.id, h.n])), drawn = spread(paths, u * 3.6), clipId = `raum${s.grid === false ? "p" : ""}`;
  const labels: React.ReactElement[] = [];
  const draw = (ids: string[]) => ids.map((id) => {
        const o = O[id], k = kinds(o.kind), mk = s.mark?.get(id), hid = o.parent && O[o.parent] && !near && u > 16; if (hid && !mk) return null;
        if (k.sym === "notiz") return <g key={id} data-o={id} opacity={dim(o.layer)}><Text x={o.x} y={o.y + fs * 0.35} size={fs * 1.1} fill={t.ink} weight={600} halo={t.panel} font={s.font} rot={o.rot}>{o.text || o.name}</Text></g>;
        const min = u * 11, sc = Math.max(1, min / Math.max(o.w, o.d));
        return <g key={id} data-o={id} opacity={dim(o.layer)} transform={`translate(${o.x} ${o.y}) rotate(${o.rot})${sc > 1.05 ? ` scale(${sc.toFixed(2)})` : ""}`}>{mk && <rect x={-o.w / 2 - u * 5 / sc} y={-o.d / 2 - u * 5 / sc} width={o.w + (u * 10) / sc} height={o.d + (u * 10) / sc} fill={mk} fillOpacity={0.25} stroke={mk} strokeWidth={(u * 2) / sc} />}<Symbol sym={k.sym} w={o.w} d={o.d} s={sw / sc} i={o.house ? t.house : t.ink} f={k.sym === "flaeche" ? t.ground : t.body} a={o.house ? t.house : o.color ?? layerOf(o.layer).color} /></g>;
      });
  return (
    <g fontFamily={s.font ?? "Space Grotesk"}>
      {!s.ghost && <path d={d(doc.meta.outline, true)} fill={t.panel} />}
      {!s.ghost && s.sheet && sh && sh.mode !== "aus" && <image href={s.sheet} x={sh.x} y={sh.y} width={sh.w * sh.mm} height={sh.h * sh.mm} opacity={sh.mode === "dunkel" ? 0.28 : 0.9} preserveAspectRatio="none" style={{ pointerEvents: "none" }} />}
      {!s.ghost && s.grid !== false && <path d={lines.join("")} stroke={t.hair} strokeWidth={u * 0.6} fill="none" />}
      {show("raum") && Object.entries(doc.zones).map(([id, z]) => { const c = ZONES[z.kind]?.color ?? t.muted, b = box(z.pts); return <g key={id} data-z={id} opacity={dim("raum")}><path d={d(z.pts, true)} fill={c} fillOpacity={0.1} stroke={c} strokeWidth={sw} strokeDasharray={`${u * 7} ${u * 5}`} />{names && b.w > fs * 4 && <Text x={b.x + fs * 0.6} y={b.y + fs * 1.3} size={fs} fill={t.muted} anchor="start" halo={t.panel} font={s.font}>{z.name}</Text>}</g>; })}
      {!s.ghost && <path d={d(doc.meta.outline, true)} fill="none" stroke={t.ink} strokeWidth={Math.max(u * 2.6, 40)} strokeLinejoin="miter" opacity={dim("raum")} />}
      <defs><clipPath id={clipId}><path d={d(doc.meta.outline, true)} /></clipPath></defs>
      {s.cones !== false && <g clipPath={`url(#${clipId})`}>{list.map((id) => { const o = O[id], v = o.cone ? view(o, kinds(o.kind)) : null; if (!v) return null; const L = Math.min(12000, Math.hypot(B.w, B.h) * 0.6), h = Math.min(v.h, 150) / 2, p = (g: number): Pt => [o.x - Math.sin(rad(o.rot + g)) * L, o.y + Math.cos(rad(o.rot + g)) * L], a = p(-h), b = p(h), c = layerOf(o.layer).color; return <path key={`k${id}`} d={`M${o.x} ${o.y}L${a[0].toFixed(0)} ${a[1].toFixed(0)}A${L} ${L} 0 0 1 ${b[0].toFixed(0)} ${b[1].toFixed(0)}Z`} fill={c} fillOpacity={0.09 * dim(o.layer)} stroke={c} strokeOpacity={0.45 * dim(o.layer)} strokeWidth={u * 0.8} />; })}</g>}
      {draw(list.filter((id) => FLOOR.has(kinds(O[id].kind).sym)))}
      {Object.entries(doc.cables).map(([id, k]) => {
        const sig = sigOf(k.sig), q = drawn.get(id); if (!q) return null; const mk = s.mark?.get(id) ?? (s.hot?.has(id) ? t.red : undefined), open = !k.from.port || !k.to.port, c = k.house ? t.house : sig.color;
        const n = many.get(id) ?? 0, text = k.house ? `${n} Hausleitungen` : near ? `${k.nr} ${laid.get(id)?.label ?? ""}` : k.nr, c0 = midPoint(q), lab = mid1 && (!k.house || n > 1) && names, w = fs * 0.62 * text.length + fs * 0.4, ok = lab && free(c0[0], c0[1] + fs * 0.65, w, fs * 1.3);
        return <g key={id} data-c={id} opacity={dim(sig.layer)}><path d={d(q)} fill="none" stroke="transparent" strokeWidth={u * 12} data-hit="1" />{mk && <path d={d(q)} fill="none" stroke={mk} strokeWidth={u * 7} strokeOpacity={0.4} />}<path d={d(q)} fill="none" stroke={c} strokeWidth={u * (k.house ? 2.4 : 2)} strokeLinejoin="round" strokeDasharray={open ? `${u * 3} ${u * 4}` : k.house ? `${u * 9} ${u * 5}` : sig.dash?.split(" ").map((v) => +v * u).join(" ")} />{ok && void labels.push(<g key={`t${id}`} data-c={id} opacity={dim(sig.layer)}><rect x={c0[0] - w / 2} y={c0[1] - fs * 0.65} width={w} height={fs * 1.3} fill={t.panel} stroke={c} strokeWidth={u} /><Text x={c0[0]} y={c0[1] + fs * 0.33} size={fs * 0.9} fill={t.ink} weight={500} font={s.mono ?? "Space Mono"}>{text}</Text></g>)}</g>;
      })}
      {draw(list.filter((id) => !FLOOR.has(kinds(O[id].kind).sym)))}
      {labels}
      {names && list.map((id) => {
        const o = O[id], k = kinds(o.kind); if (k.sym === "notiz") return null; const kids = hang.get(id), c = corners(o), b = box(c), quiet = ["sessel", "sofa2", "sofa3", "rund", "mikro", "klein", "stuhl", "reihe", "tuer", "mauer", "pflanze", "kasten", "saeule", "podest"].includes(k.sym), big = o.w > 3000 && o.d > 2000;
        if (o.parent && O[o.parent] && !near) return null; if (u > 40 && !kids) return null; if (!near && (quiet || o.house) && !kids && !(o.house && o.w > 2500)) return null;
        const text = kids && !near && u > 16 ? `${o.name} · ${kids.length} ${kids.length > 1 ? "Geräte" : "Gerät"}` : near && o.ip ? `${o.name} · ${o.ip}` : o.name, lbl = clip(text, 34), w = lbl.length * fs * 0.56, y = big ? b.y + fs * 1.5 : Math.max(b.y + b.h, o.y + u * 6) + fs * 1.15;
        if (!free(o.x, y, w, fs)) { const y2 = b.y - fs * 0.45; if (!free(o.x, y2, w, fs)) return null; return <Text key={`n${id}`} x={o.x} y={y2} size={fs} fill={o.house ? t.muted : t.ink} halo={t.panel} font={s.font}>{lbl}</Text>; }
        return <g key={`n${id}`} opacity={dim(o.layer)}><Text x={o.x} y={y} size={fs} fill={o.house ? t.muted : t.ink} halo={t.panel} font={s.font}>{lbl}</Text></g>;
      })}
      {show("notizen") && Object.entries(doc.dims).map(([id, x]) => { const c = layerOf("notizen").color, L = Math.hypot(x.b[0] - x.a[0], x.b[1] - x.a[1]), g = (Math.atan2(x.b[1] - x.a[1], x.b[0] - x.a[0]) * 180) / Math.PI, flip = Math.abs(g) > 90, M = mid([x.a, x.b]); return <g key={id} data-d={id} opacity={dim("notizen")}><path d={`M${x.a[0]} ${x.a[1]}L${x.b[0]} ${x.b[1]}`} stroke="transparent" strokeWidth={u * 12} /><g transform={`translate(${x.a[0]} ${x.a[1]}) rotate(${g})`}><path d={`M0 0H${L}M0 ${-u * 6}V${u * 6}M${L} ${-u * 6}V${u * 6}`} stroke={c} strokeWidth={u * 1.4} fill="none" /></g><Text x={M[0]} y={M[1] - fs * 0.45} size={fs} fill={t.ink} weight={600} halo={t.panel} font={s.font} rot={flip ? g + 180 : g}>{`${m(L, 2)} m`}</Text></g>; })}
    </g>
  );
});

/** Maßstabsleiste mit runder Länge */
export function ScaleBar({ x, y, u, t, font }: { x: number; y: number; u: number; t: Theme; font?: string }) {
  const len = [500, 1000, 2000, 5000, 10000, 20000, 50000].find((l) => l / u > 70) ?? 50000;
  return <g><path d={`M${x} ${y - u * 5}V${y}H${x + len}V${y - u * 5}`} fill="none" stroke={t.ink} strokeWidth={u * 1.6} /><Text x={x + len / 2} y={y - u * 7} size={u * 12} fill={t.ink} font={font}>{`${m(len, len % 1000 ? 1 : 0)} m`}</Text></g>;
}
export const colorsOf = (o: Obj) => layerOf(o.layer).color;
