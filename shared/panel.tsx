import React from "react";
import type { Kind, Port } from "./types";
import { sigOf } from "./signals";
import { Text, type Theme } from "./scene";

const SHAPE: Record<string, [number, number, string]> = { "XLR-3": [15, 15, "o"], "XLR-4": [15, 15, "o"], "XLR-5": [15, 15, "o"], "XLR/Klinke": [15, 15, "o"], BNC: [13, 13, "bnc"], "HD-BNC": [10, 10, "bnc"], RJ45: [15, 13, "rj"], etherCON: [16, 16, "rj"], HDMI: [20, 9, "hdmi"], "USB-C": [13, 6, "r"], "USB-A": [15, 7, "q"], "USB-B": [11, 11, "q"], DC: [10, 10, "o"], "IEC C14": [22, 16, "iec"], Schuko: [22, 22, "sch"], "D-Sub 9": [26, 11, "hdmi"], "Klinke 3,5": [9, 9, "o"], "Klinke 6,3": [12, 12, "o"], Klemme: [24, 10, "q"], SFP: [18, 9, "q"], "powerCON TRUE1": [18, 18, "o"], DisplayPort: [20, 9, "hdmi"], "CEE 16": [22, 22, "sch"], "CEE 32": [26, 26, "sch"], "CEE 63": [30, 30, "sch"] };
export interface Slot { port: Port; x: number; y: number }
/** Anschlüsse mit bekannter Lage sitzen am echten Platz, alle anderen kommen darunter in ein Raster. */
export function layout(ports: Port[], ratio: number, width: number) {
  const known = ports.filter((p) => p.x !== undefined), rest = ports.filter((p) => p.x === undefined), H = known.length ? Math.max(76, Math.min(width / ratio, width * 1.1)) : 0;
  const slots: Slot[] = known.map((p) => ({ port: p, x: p.x! * width, y: p.y! * H })), cols = Math.max(3, Math.floor(width / 74)), top = H + (known.length && rest.length ? 34 : 12);
  rest.forEach((p, i) => slots.push({ port: p, x: ((i % cols) + 0.5) * (width / cols), y: top + 18 + Math.floor(i / cols) * 54 }));
  return { slots, H, total: rest.length ? top + 18 + Math.floor((rest.length - 1) / cols) * 54 + 40 : H, unknown: rest.length > 0, known: known.length > 0 };
}
export function Panel({ kind, ports, width, t, state, font }: { kind: Kind; ports: Port[]; width: number; t: Theme; state?: (p: Port) => { on?: boolean; busy?: string; hint?: boolean; off?: boolean }; font?: string }) {
  const l = layout(ports, kind.face?.r ?? 3, width);
  return <g>
    {l.known && <rect x={0.75} y={0.75} width={width - 1.5} height={l.H - 1.5} fill={t.body} stroke={t.muted} strokeWidth={1.5} />}
    {l.unknown && l.known && <Text x={0} y={l.H + 24} size={12} fill={t.muted} anchor="start" font={font}>Lage auf dem Gerät unbekannt</Text>}
    {l.slots.map(({ port: p, x, y }, i) => {
      const [w, h, sh] = SHAPE[p.conn] ?? [14, 12, "q"], s = state?.(p) ?? {}, c = sigOf(p.sig).color, fill = s.on ? c : s.busy ? c : t.panel, st = { stroke: s.off ? t.hair : c, strokeWidth: s.on || s.hint ? 3 : 1.8, fill, fillOpacity: s.busy && !s.on ? 0.55 : 1 };
      const tight = l.slots.some((q, j) => j !== i && Math.abs(q.x - x) < Math.max(26, (Math.min(13, q.port.label.length) + Math.min(13, p.label.length)) * 2.75 + 3) && Math.abs(q.y - y) < 6), up = tight && l.slots.filter((q) => q.x < x && Math.abs(q.y - y) < 6).length % 2 === 1, name = p.label.length > 13 ? p.label.slice(0, 12) + "…" : p.label;
      return <g key={p.id} data-p={p.id} opacity={s.off ? 0.35 : 1} style={{ cursor: s.off ? "default" : "pointer" }}><title>{`${p.label}, ${p.conn}, ${p.dir === "in" ? "Eingang" : p.dir === "out" ? "Ausgang" : "beide Richtungen"}${s.busy ? `, belegt mit ${s.busy}` : ""}`}</title><rect x={x - Math.max(w, 24) / 2 - 3} y={y - Math.max(h, 24) / 2 - 3} width={Math.max(w, 24) + 6} height={Math.max(h, 24) + 6} fill="transparent" />{s.hint && !s.on && <circle cx={x} cy={y} r={Math.max(w, h) * 0.95} fill="none" stroke={c} strokeWidth={1.5} strokeDasharray="3 3" />}
        {sh === "o" || sh === "bnc" || sh === "sch" ? <><circle cx={x} cy={y} r={w / 2} {...st} />{sh === "bnc" && <circle cx={x} cy={y} r={2} fill={s.on || s.busy ? t.panel : c} />}{sh === "sch" && <><circle cx={x - w * 0.18} cy={y} r={2} fill={c} /><circle cx={x + w * 0.18} cy={y} r={2} fill={c} /></>}</>
          : sh === "hdmi" ? <path d={`M${x - w / 2} ${y - h / 2}H${x + w / 2}V${y + h * 0.1}L${x + w * 0.38} ${y + h / 2}H${x - w * 0.38}L${x - w / 2} ${y + h * 0.1}Z`} {...st} />
          : sh === "iec" ? <path d={`M${x - w / 2} ${y - h / 2 + 4}L${x - w / 2 + 4} ${y - h / 2}H${x + w / 2 - 4}L${x + w / 2} ${y - h / 2 + 4}V${y + h / 2}H${x - w / 2}Z`} {...st} />
          : <rect x={x - w / 2} y={y - h / 2} width={w} height={h} rx={sh === "r" ? h / 2 : 0} {...st} />}
        <Text x={x} y={up ? y - h / 2 - 5 : y + h / 2 + 11} size={tight ? 8.5 : 9.5} fill={t.ink} font={font}>{tight ? name.replace(/^(SDI|HDMI) (IN|OUT) /, (_, a, b) => `${b} `) : name}</Text></g>;
    })}
  </g>;
}
