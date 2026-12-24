import React, { useMemo, useState } from "react";
import { direct, misfit, nextNr, pairs, used } from "../shared/cables";
import { newId } from "../shared/doc";
import { portsOf } from "../shared/geo";
import { layout, Panel } from "../shared/panel";
import { SIGNALS, sigOf } from "../shared/signals";
import type { Cable, Doc, Kinds, Port, Signal } from "../shared/types";
import type { PlanStore } from "./store";
import { Dialog, Select, useTheme } from "./ui";

export const kindName = (k: { maker?: string; name: string }) => [k.maker, k.name].filter(Boolean).join(" ");
export function DevicePanel({ doc, kinds, id, state, onPick, width = 480 }: { doc: Doc; kinds: Kinds; id: string; state?: (p: Port) => { on?: boolean; busy?: string; hint?: boolean; off?: boolean }; onPick?: (p: Port) => void; width?: number }) {
  const [t] = useTheme(), o = doc.objects[id], k = kinds(o.kind), ps = portsOf(o, kinds), l = layout(ps, k.face?.r ?? 3, width); if (!ps.length) return <p className="hint">Für dieses Gerät sind keine Anschlüsse hinterlegt.</p>;
  return <svg viewBox={`-6 -6 ${width + 12} ${l.total + 26}`} style={{ width: "100%", display: "block" }} role="group" aria-label={`Anschlüsse ${o.name}`} onClick={(e) => { const i = (e.target as Element).closest("[data-p]")?.getAttribute("data-p"), p = ps.find((x) => x.id === i); if (p) onPick?.(p); }}><Panel kind={k} ports={ps} width={width} t={t} state={state} /></svg>;
}
/** Patch-Ansicht: zwei Geräte nebeneinander, links stecken, rechts stecken, fertig. Ein passendes Paar ist schon gewählt. */
export function Patch({ s, a, b, cable, portA, onClose }: { s: PlanStore; a: string; b: string; cable?: string; portA?: string; onClose: () => void }) {
  const { doc, kinds } = s, busy = useMemo(() => used(doc, cable), [doc, cable]), pa = portsOf(doc.objects[a], kinds), pb = portsOf(doc.objects[b], kinds), all = useMemo(() => pairs(doc, kinds, a, b, undefined, busy).filter((p) => !portA || p.a.id === portA), [doc, kinds, a, b, busy, portA]);
  const cur = cable ? doc.cables[cable] : undefined, [x, setX] = useState<string | undefined>(cur ? cur.from.port : all[0]?.a.id), [y, setY] = useState<string | undefined>(cur ? cur.to.port : all[0]?.b.id), [sig, setSig] = useState<Signal>(cur?.sig ?? all[0]?.a.sig ?? pa[0]?.sig ?? "sdi"), [open, setOpen] = useState(false), A = pa.find((p) => p.id === x), B = pb.find((p) => p.id === y), bad = A && B ? misfit(A, B) : null, sigs = [...new Set(all.map((p) => p.a.sig))];
  const st = (id: string, sel: string | undefined, other?: Port) => (p: Port) => { const nr = busy.get(`${id}:${p.id}`)?.map((c) => doc.cables[c]?.nr).join(", "); return { on: p.id === sel, busy: nr, hint: !!other && !nr && !misfit(id === a ? p : other, id === a ? other : p), off: !!other && !!misfit(p, other) }; };
  const pick = (side: "a" | "b") => (p: Port) => { if (side === "a") { setX(p.id); const f = B && !misfit(p, B) ? B : pairs(doc, kinds, a, b, p.sig, busy).find((q) => q.a.id === p.id)?.b; setY(f?.id); } else { setY(p.id); if (!A || misfit(A, p)) setX(pairs(doc, kinds, a, b, p.sig, busy).find((q) => q.b.id === p.id)?.a.id); } setSig(p.sig); };
  const taken = [A && busy.get(`${a}:${A.id}`), B && busy.get(`${b}:${B.id}`)].flat().filter(Boolean) as string[], ok = open || (A && B && !bad);
  const save = () => { const k: Cable = direct(doc, kinds, { ...(cur ?? {}), nr: cur && cur.sig === (A?.sig ?? sig) ? cur.nr : nextNr(doc, A?.sig ?? sig), sig: A?.sig ?? sig, from: { obj: a, ...(open && !A ? {} : { port: A?.id }) }, to: { obj: b, ...(open && !B ? {} : { port: B?.id }) } }), id = cable ?? newId(); s.do(cable ? `${k.nr} umgesteckt` : `Kabel ${k.nr} gesteckt`, [{ c: "cables", id, set: { ...k, ...(cable && !k.pts ? { pts: null } : {}) } }]); return id; };
  return <Dialog title={`${doc.objects[a].name} mit ${doc.objects[b].name} verbinden`} onClose={onClose} wide>
    {!open && sigs.length > 1 && <div className="chips" role="group" aria-label="Signal">{sigs.map((g) => <button type="button" key={g} className="chip" aria-pressed={A?.sig === g} onClick={() => { const q = all.find((p) => p.a.sig === g)!; setX(q.a.id); setY(q.b.id); setSig(g); }}><i className="led" style={{ background: sigOf(g).color }} />{sigOf(g).name}</button>)}</div>}
    {!all.length && !cur && !open && <p>Diese beiden Geräte haben kein freies Anschlusspaar, das zusammenpasst. Vielleicht fehlt ein Wandler dazwischen, oder du legst das Kabel vorerst offen an.</p>}
    <div className="patch">{([["a", a, x, B] as const, ["b", b, y, A] as const]).map(([side, id, sel, other]) => <div key={side}><h3>{doc.objects[id].name}</h3><p className="hint" style={{ marginBottom: 10 }}>{kindName(kinds(doc.objects[id].kind))}{kinds(doc.objects[id].kind).face ? `, ${kinds(doc.objects[id].kind).face!.name}` : ""}</p><DevicePanel doc={doc} kinds={kinds} id={id} state={st(id, sel, other)} onPick={pick(side)} /><p style={{ marginTop: 8 }}>{(side === "a" ? A : B) ? <><strong>{(side === "a" ? A : B)!.label}</strong> <span className="hint">{(side === "a" ? A : B)!.conn}</span></> : <span className="hint">Kein Anschluss gewählt</span>}</p></div>)}</div>
    {bad && <p style={{ color: "var(--redtext)", fontWeight: 600 }}>{bad}.</p>}{taken.length > 0 && !bad && <p style={{ color: "var(--redtext)", fontWeight: 600 }}>Schon belegt mit {taken.map((c) => doc.cables[c]?.nr).join(", ")}.</p>}
    {open && <Select label="Signal" value={sig} onChange={(v) => setSig(v as Signal)} options={Object.entries(SIGNALS).map(([v, q]) => [v, q.name])} />}
    <div className="row" style={{ justifyContent: "flex-end" }}>{!cur && !open && <button type="button" className="btn" onClick={() => { setOpen(true); setX(undefined); setY(undefined); }}>Anschlüsse später wählen</button>}{!cur && all.length > 1 && !open && <button type="button" className="btn" disabled={!ok || taken.length > 0} onClick={() => { save(); const next = pairs(s.doc, kinds, a, b, A!.sig)[0]; setX(next?.a.id); setY(next?.b.id); }}>Stecken und nächstes Kabel</button>}<button type="button" className="btn main" disabled={!ok || taken.length > 0} onClick={() => { save(); onClose(); }}>{cur ? "Umstecken" : "Kabel stecken"}</button></div>
  </Dialog>;
}
