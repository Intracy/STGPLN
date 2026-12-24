import React from "react";

/** Plansymbole von oben, maßstäblich in Millimetern. Vorn ist unten. s = Strichstärke, i = Tinte, f = Füllung, a = Akzent */
interface P { sym: string; w: number; d: number; s: number; i: string; f: string; a: string; text?: string }
export function Symbol({ sym, w, d, s, i, f, a }: P): React.ReactElement {
  const x = -w / 2, y = -d / 2, l = { stroke: i, strokeWidth: s, fill: f }, n = { stroke: i, strokeWidth: s, fill: "none" }, r = Math.min(w, d) / 2;
  const R = (X: number, Y: number, W: number, H: number, k = 0, st: object = l) => <rect x={X} y={Y} width={Math.max(1, W)} height={Math.max(1, H)} rx={k} {...st} />;
  switch (sym) {
    case "stuhl": return <>{R(x, y + d * 0.12, w, d * 0.88, w * 0.12)}{R(x, y, w, d * 0.16, w * 0.06)}</>;
    case "sessel": case "sofa2": case "sofa3": { const c = sym === "sessel" ? 1 : sym === "sofa2" ? 2 : 3, arm = Math.min(140, w * 0.14), back = d * 0.24, iw = (w - 2 * arm) / c; return <>{R(x, y, w, d, 90)}{Array.from({ length: c }, (_, q) => <React.Fragment key={q}>{R(x + arm + q * iw, y + back, iw, d - back - s, 60, n)}</React.Fragment>)}{R(x, y + back * 0.6, arm, d - back * 0.6, 50, n)}{R(x + w - arm, y + back * 0.6, arm, d - back * 0.6, 50, n)}</>; }
    case "rund": return <><ellipse rx={w / 2} ry={d / 2} {...l} /><ellipse rx={w / 2 * 0.2} ry={d / 2 * 0.2} {...n} /></>;
    case "saeule": return <><circle r={r} {...l} fill={i} fillOpacity={0.35} /></>;
    case "tisch": return <>{R(x, y, w, d, 20)}</>;
    case "regal": return <>{R(x, y, w, d)}<path d={`M${x} ${y}L${-x} ${-y}M${-x} ${y}L${x} ${-y}`} {...n} strokeOpacity={0.45} /></>;
    case "pflanze": return <>{Array.from({ length: 7 }, (_, q) => <ellipse key={q} cx={0} cy={-r * 0.55} rx={r * 0.27} ry={r * 0.45} transform={`rotate(${q * 51.4})`} stroke={i} strokeWidth={s} fill="#5f9e6e" fillOpacity={0.55} />)}<circle r={r * 0.28} {...l} /></>;
    case "kasten": return <>{R(x, y, w, d)}{Array.from({ length: Math.max(2, Math.round(w / d)) }, (_, q, c = Math.max(2, Math.round(w / d))) => <circle key={q} cx={x + ((q + 0.5) * w) / c} cy={0} r={Math.min(w / c, d) * 0.38} stroke={i} strokeWidth={s * 0.8} fill="#5f9e6e" fillOpacity={0.6} />)}</>;
    case "podest": return <>{R(x, y, w, d)}<path d={`M${x} ${y}L${-x} ${-y}`} {...n} strokeOpacity={0.3} /></>;
    case "flaeche": return <>{R(x, y, w, d, 0, { ...l, strokeWidth: s * 1.5 })}</>;
    case "wand": return <>{R(x, y, w, d, 0, { ...l, fill: a, fillOpacity: 0.8 })}</>;
    case "mauer": return <>{R(x, y, w, d, 0, { ...l, fill: i, fillOpacity: 0.55 })}</>;
    case "tuer": return <><path d={`M${x} 0A${w} ${w} 0 0 1 ${-x} ${w}`} transform={`translate(0 0)`} {...n} strokeDasharray={`${s * 4} ${s * 3}`} />{R(x, y, w, d, 0, { ...l })}<path d={`M${-x} 0V${w}`} {...n} /></>;
    case "person": return <><ellipse rx={w / 2} ry={d / 2} {...l} /><circle r={r * 0.62} stroke={i} strokeWidth={s} fill={f} /><path d={`M${-r * 0.2} ${r * 0.55}L0 ${r * 0.85}L${r * 0.2} ${r * 0.55}`} {...n} /></>;
    case "reihe": return <>{Array.from({ length: 10 }, (_, q) => <React.Fragment key={q}>{R(x + (q * w) / 10 + w * 0.008, -d * 0.28, w / 10 - w * 0.016, d * 0.56, 40)}</React.Fragment>)}</>;
    case "notiz": return <></>;
    case "traverse": { const c = Math.max(1, Math.round(w / 500)), z = Array.from({ length: c }, (_, q) => `M${x + (q * w) / c} ${q % 2 ? -y : y}L${x + ((q + 1) * w) / c} ${q % 2 ? y : -y}`).join(""); return <>{R(x, y, w, d, 0, { ...l, fillOpacity: 0.25 })}<path d={z} {...n} strokeOpacity={0.6} />{<path d={`M${x} ${y + d * 0.16}H${-x}M${x} ${-y - d * 0.16}H${-x}`} {...n} strokeOpacity={0.6} />}</>; }
    case "stativ": return <><path d={[90, 210, 330].map((g) => `M0 0L${Math.cos((g * Math.PI) / 180) * r} ${Math.sin((g * Math.PI) / 180) * r}`).join("")} {...n} strokeWidth={s * 1.6} /><circle r={r * 0.16} {...l} /></>;
    case "ptz": return <><circle r={r} {...l} /><rect x={-r * 0.42} y={-r * 0.35} width={r * 0.84} height={r * 1.35} rx={r * 0.2} fill={i} /><circle cy={r * 0.62} r={r * 0.24} fill={a} /></>;
    case "kamera": return <>{R(x + w * 0.1, y, w * 0.8, d * 0.62, 20, { ...l, fill: i })}<path d={`M${-w * 0.3} ${y + d * 0.62}H${w * 0.3}L${w * 0.42} ${-y}H${-w * 0.42}Z`} {...l} /><circle cy={y + d * 0.2} r={w * 0.12} fill={a} /></>;
    case "mischer": case "tonpult": return <>{R(x, y, w, d, 15)}<path d={Array.from({ length: 6 }, (_, q) => `M${x + ((q + 1) * w) / 7} ${y + d * 0.45}V${-y - d * 0.15}`).join("")} {...n} strokeOpacity={0.7} />{R(x + w * 0.1, y + d * 0.12, w * 0.8, d * 0.18, 0, { ...n, strokeOpacity: 0.7 })}</>;
    case "fernbedienung": return <>{R(x, y, w, d, 15)}<circle cx={w * 0.26} r={r * 0.4} {...n} /><circle cx={w * 0.26} r={r * 0.15} fill={i} /></>;
    case "display": return <>{R(x, -Math.min(d, 90) / 2, w, Math.min(d, 90), 0, { ...l, fill: i })}<path d={`M${x} ${Math.min(d, 90) / 2 + s}H${-x}`} stroke={a} strokeWidth={s * 2} />{d > 120 && <path d={`M${-w * 0.18} ${-d * 0.3}H${w * 0.18}V${d * 0.3}H${-w * 0.18}Z`} {...n} strokeOpacity={0.6} />}</>;
    case "beamer": return <>{R(x, y, w, d, 20)}<circle cx={-w * 0.2} cy={-y - d * 0.05} r={d * 0.16} fill={a} /></>;
    case "rechner": return <>{R(x, y, w, d, Math.min(w, d) * 0.16)}<circle r={r * 0.3} {...n} strokeOpacity={0.6} /></>;
    case "lautsprecher": return <><path d={`M${x} ${-y}H${-x}L${w * 0.32} ${y}H${-w * 0.32}Z`} {...l} /><path d={`M${x} ${-y - s}H${-x}`} stroke={i} strokeWidth={s * 2.5} /></>;
    case "mikro": return <><circle r={Math.max(r, 45)} {...l} /><circle r={Math.max(r, 45) * 0.4} fill={i} /></>;
    case "headset": return <><path d={`M${-r} 0A${r} ${r} 0 0 1 ${r} 0`} {...n} strokeWidth={s * 2} /><rect x={-r * 1.1} y={-r * 0.1} width={r * 0.45} height={r * 0.7} rx={r * 0.15} fill={i} /><path d={`M${-r * 0.8} ${r * 0.5}Q${-r * 0.2} ${r} ${r * 0.2} ${r * 0.8}`} {...n} /></>;
    case "flaeche-licht": return <>{R(x, y, w, d, 15)}<path d={`M${x} ${-y}H${-x}`} stroke={a} strokeWidth={s * 3} /></>;
    case "scheinwerfer": return <><path d={`M${x * 0.6} ${y}H${-x * 0.6}V${d * 0.1}L${-x} ${-y}H${x}L${x * 0.6} ${d * 0.1}Z`} {...l} /><path d={`M${x} ${-y}H${-x}`} stroke={a} strokeWidth={s * 2} /></>;
    case "movinghead": return <><circle r={r} {...l} /><rect x={-r * 0.5} y={-r * 0.6} width={r} height={r * 1.2} rx={r * 0.3} {...l} /><circle cy={r * 0.25} r={r * 0.3} fill={a} /></>;
    case "switch": return <>{R(x, y, w, d)}<path d={Array.from({ length: 6 }, (_, q) => `M${x + w * 0.1 + (q * w * 0.8) / 6} ${-y - d * 0.28}h${(w * 0.8) / 6 - w * 0.03}`).join("")} {...n} strokeWidth={s * 1.6} /></>;
    case "router": return <>{R(x, y, w, d, 15)}<path d={`M${-w * 0.25} 0a${w * 0.25} ${w * 0.25} 0 0 1 ${w * 0.5} 0M${-w * 0.12} ${d * 0.1}a${w * 0.12} ${w * 0.12} 0 0 1 ${w * 0.24} 0`} {...n} /></>;
    case "dose": return <>{R(x, y, w, d)}<circle cx={-w * 0.18} r={Math.min(w, d) * 0.13} fill={i} /><circle cx={w * 0.18} r={Math.min(w, d) * 0.13} fill={i} /></>;
    case "verteiler": return <>{R(x, y, w, d, 15)}<path d={`M${w * 0.06} ${y * 0.6}L${-w * 0.12} ${d * 0.05}H${w * 0.12}L${-w * 0.06} ${-y * 0.6}`} fill="none" stroke={a} strokeWidth={s * 2} /></>;
    case "rack": return <>{R(x, y, w, d)}{R(x + w * 0.1, y + d * 0.1, w * 0.8, d * 0.8, 0, n)}<path d={`M${x + w * 0.1} ${-y - d * 0.1}H${-x - w * 0.1}`} stroke={i} strokeWidth={s * 3} /></>;
    case "feld": return <>{R(x, y, w, d)}{Array.from({ length: 5 }, (_, q) => <circle key={q} cx={x + ((q + 0.5) * w) / 5} r={Math.min(d * 0.25, w / 14)} fill={i} />)}</>;
    case "klein": return <>{R(x, y, w, d, Math.min(w, d) * 0.15)}<circle r={Math.min(w, d) * 0.22} fill={a} /></>;
    default: return <>{R(x, y, w, d, 10)}</>;
  }
}
