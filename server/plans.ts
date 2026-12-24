import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Doc, Kind, LayerId, Op, Step } from "../shared/types";
import { apply, checkOps, emptyDoc, newId } from "../shared/doc";
import { ports } from "../shared/catalog";
import { all, DATA, one, openDevices, run, tx, type Row } from "./db";

type Listener = (variant: string, msg: Row) => void; const ears = new Set<Listener>();
export const listen = (f: Listener) => { ears.add(f); }; export const tell = (variant: string, msg: Row) => ears.forEach((f) => f(variant, msg));
export class Bad extends Error { constructor(m: string, public status = 400) { super(m); } }

export function getVariant(id: string) { const v = one("SELECT * FROM variants WHERE id=?", id); if (!v) throw new Bad("Diesen Plan gibt es nicht.", 404); return { id: v.id as string, plan: v.plan as string, name: v.name as string, seq: v.seq as number, doc: JSON.parse(v.doc) as Doc }; }
export function createPlan(name: string, doc: Doc = emptyDoc(name), template = false) {
  const id = newId(), v = newId(), t = Date.now(), d: Doc = { ...doc, meta: { ...doc.meta, name } };
  tx(() => { run("INSERT INTO plans(id,name,site,date,at,changed,template,main) VALUES(?,?,?,?,?,?,?,?)", id, name, d.meta.site, d.meta.date, t, t, template ? 1 : 0, v); run("INSERT INTO variants(id,plan,name,doc,seq,at) VALUES(?,?,?,?,0,?)", v, id, "Variante A", JSON.stringify(d), t); }); return { id, variant: v };
}
/** Schreibt einen Schritt. Derselbe Schritt zählt nur einmal, auch wenn er nach einem Funkloch zweimal ankommt. */
export function commit(variant: string, s: { id: string; label: string; ops: unknown; via?: "claude" }, who: { id?: string; name: string }): Step {
  const ops = checkOps(s.ops); if (!/^[\w-]{4,60}$/.test(s.id)) throw new Bad("Ungültige Kennung");
  const step = tx(() => {
    const dup = one("SELECT * FROM steps WHERE id=?", s.id); if (dup) return { ...toStep(dup), dup: true };
    const v = getVariant(variant), r = apply(v.doc, ops), seq = v.seq + 1, at = Date.now(), json = JSON.stringify(r.doc); if (json.length > 12e6) throw new Bad("Der Plan ist zu groß.");
    run("INSERT INTO steps VALUES(?,?,?,?,?,?,?,?,?,?)", variant, seq, s.id, who.name, who.id ?? null, at, String(s.label).slice(0, 140), JSON.stringify(ops), JSON.stringify(r.inverse), s.via ?? null);
    run("UPDATE variants SET doc=?, seq=? WHERE id=?", json, seq, variant); const m = r.doc.meta; run("UPDATE plans SET changed=?, name=?, site=?, date=? WHERE id=?", at, m.name || "Ohne Namen", m.site ?? "", m.date ?? "", v.plan);
    return { id: s.id, seq, who: who.name, at, label: s.label, ops, via: s.via, dup: false };
  });
  const { dup, ...clean } = step; if (!dup) tell(variant, { t: "step", step: clean }); return clean;
}
export const toStep = (r: Row): Step => ({ id: r.id, seq: r.seq, who: r.who, at: r.at, label: r.label, ops: JSON.parse(r.ops), ...(r.via ? { via: r.via } : {}) });
export const saveVersion = (variant: string, name: string, who: string, kind: string) => { const v = getVariant(variant), id = newId(); run("INSERT INTO versions VALUES(?,?,?,?,?,?,?,?)", id, variant, name.slice(0, 80), who, Date.now(), v.seq, JSON.stringify(v.doc), kind); return id; };
/** Schritte, die seit der Freigabe wirklich etwas am Plan geändert haben. Abhaken zählt nicht. */
export const changedSince = (variant: string, seq: number) => all("SELECT ops FROM steps WHERE variant=? AND seq>?", variant, seq).filter((r) => (JSON.parse(r.ops) as Op[]).some((o) => o.c !== "checks")).length;
export const approvals = (variant: string) => all("SELECT * FROM approvals WHERE variant=? ORDER BY at DESC", variant).map((a) => ({ id: a.id, name: a.name, at: a.at, seq: a.seq, version: a.version, changes: changedSince(variant, a.seq) }));

export function openProposal(variant: string) { const p = one("SELECT * FROM proposals WHERE variant=? AND status='offen' ORDER BY at DESC", variant); return p ? { id: p.id as string, title: p.title as string, who: p.who as string, at: p.at as number, ops: JSON.parse(p.ops) as Op[], notes: JSON.parse(p.notes) as string[] } : null; }
/** Claude schreibt nie direkt in den Plan. Alles landet im offenen Vorschlag. */
export function propose(variant: string, ops: Op[], who: string, title?: string, notes: string[] = []) {
  const p = openProposal(variant), clean = checkOps(ops), n = notes.map((x) => String(x).slice(0, 300)); if ((p?.ops.length ?? 0) + clean.length > 20000) throw new Bad("Der Vorschlag ist zu groß.");
  if (p) run("UPDATE proposals SET ops=?, notes=?, title=?, at=? WHERE id=?", JSON.stringify([...p.ops, ...clean]), JSON.stringify([...p.notes, ...n]), title ?? p.title, Date.now(), p.id); else run("INSERT INTO proposals(id,variant,title,who,ops,notes,at) VALUES(?,?,?,?,?,?,?)", newId(), variant, title ?? "Vorschlag", who, JSON.stringify(clean), JSON.stringify(n), Date.now());
  tell(variant, { t: "proposal" });
}

export const saveFile = (plan: string, name: string, mime: string, data: Buffer, w?: number, h?: number) => { const id = newId(16); writeFileSync(join(DATA, "dateien", id), data); run("INSERT INTO files VALUES(?,?,?,?,?,?,?)", id, plan, name.slice(0, 200), mime, w ?? null, h ?? null, Date.now()); return id; };
export const readFile = (id: string) => { const f = one("SELECT * FROM files WHERE id=?", id); if (!f) throw new Bad("Datei nicht gefunden", 404); return { mime: f.mime as string, name: f.name as string, plan: f.plan as string, data: readFileSync(join(DATA, "dateien", f.id)) }; };

const CAT: Record<string, [string, LayerId, string]> = { Speakers: ["Audio", "audio", "lautsprecher"], Speaker: ["Audio", "audio", "lautsprecher"], Subwoofer: ["Audio", "audio", "lautsprecher"], Audio: ["Audio", "audio", "geraet"], "Audio I/O": ["Audio", "audio", "geraet"], Amplifiers: ["Audio", "audio", "geraet"], "Mixing Consoles": ["Audio", "audio", "tonpult"], Microphones: ["Audio", "audio", "mikro"], Wireless: ["Funk", "audio", "geraet"], Intercom: ["Intercom", "audio", "geraet"], Networking: ["Netzwerk", "netzwerk", "switch"], Firewalls: ["Netzwerk", "netzwerk", "switch"], Lighting: ["Licht", "licht", "scheinwerfer"], Displays: ["Monitore und Displays", "video", "display"], Monitoring: ["Monitore und Displays", "regie", "display"], Projection: ["Monitore und Displays", "video", "beamer"], "LED Video": ["Monitore und Displays", "video", "display"], Sources: ["Kameras", "video", "geraet"] };
/** Macht aus einem Eintrag der offenen Gerätedaten ein Gerät für die Bibliothek. Es gilt als ungeprüft. */
export function fromOpen(i: number): Kind | null {
  const e = openDevices()[i]; if (!e) return null; const [maker, name, cat, w, d, h, watts, poeW, poeBudget, url, ps] = e, [group, layer, sym] = CAT[cat] ?? ["Regie", "regie", "geraet"], cam = cat === "Sources" && ps.some((p) => p[2] === "sdi" || p[2] === "hdmi") && /cam|ptz|brc|srg|aw-/i.test(name);
  const list = ports(...ps.map(([l, c, s, r]) => `${l.replace(/\|/g, "/")}|${c}|${s}|${r === "i" ? "in" : r === "o" ? "out" : "io"}`)); if (poeW) { const n = list.find((p) => p.sig === "netz"); if (n) { n.poe = "in"; n.w = poeW; } } if (poeBudget) for (const p of list) if (p.sig === "netz" && p.conn === "RJ45") { p.poe = "out"; p.w = 30; }
  return { id: `offen-${i}`, name, maker, group: cam ? "Kameras" : group, layer: cam ? "video" : layer, sym: cam ? "ptz" : sym, w: w || 400, d: d || 300, h: h || 100, ...(w > 430 && w < 490 && h ? { he: Math.max(1, Math.round(h / 44.45)) } : {}), ports: list, ...(watts ? { watts } : {}), ...(poeW ? { poeW } : {}), ...(poeBudget ? { poeBudget, ip: "switch" as const } : {}), status: "ungeprueft", source: { title: "Offene Gerätedaten von EasySchematic", ...(url.startsWith("http") ? { url } : {}) } };
}
export function searchOpen(q: string, limit = 24) { const words = q.toLowerCase().split(/\s+/).filter(Boolean); if (!words.length) return []; const out: { i: number; s: number }[] = []; openDevices().forEach((e, i) => { const t = `${e[0]} ${e[1]}`.toLowerCase(); if (words.every((w) => t.includes(w))) out.push({ i, s: t.length + (t.startsWith(words[0]) ? -40 : 0) }); }); return out.sort((a, b) => a.s - b.s).slice(0, limit).map((x) => fromOpen(x.i)!); }
