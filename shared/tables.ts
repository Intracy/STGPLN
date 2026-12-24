import type { Doc, Kinds, LayerId, Rules } from "./types";
import { lay, lengths, portOf, used, type Laid } from "./cables";
import { circuits, poeSource } from "./checks";
import { inRack, num, portsOf, support } from "./geo";
import { LAYERS, SIGNALS, sigOf } from "./signals";

export interface Table { id: string; title: string; head: string[]; rows: { id: string; ref?: { o?: string; k?: string }; cells: string[]; warn?: boolean }[]; empty: string }
const byNr = (a: string, b: string) => a.localeCompare(b, "de", { numeric: true });
export const endName = (doc: Doc, kinds: Kinds, e: { obj: string; port?: string }) => ({ name: doc.objects[e.obj]?.name ?? "?", port: portOf(doc, kinds, e)?.label ?? "offen", conn: portOf(doc, kinds, e)?.conn ?? "" });

export function cableTable(doc: Doc, kinds: Kinds, r: Rules, laid = lay(doc, kinds, r)): Table {
  const ids = Object.keys(doc.cables).sort((a, b) => byNr(doc.cables[a].nr, doc.cables[b].nr));
  return { id: "kabel", title: "Kabel", empty: "Noch keine Kabel. Ziehe im Grundriss von einem Gerät zum anderen.", head: ["Nr.", "Signal", "Von", "Anschluss", "Nach", "Anschluss", "Weg", "Bedarf", "Kabel", "Notiz"], rows: ids.map((id) => { const k = doc.cables[id], a = endName(doc, kinds, k.from), b = endName(doc, kinds, k.to), l = laid.get(id)!; return { id, ref: { k: id }, warn: l.state === "fehlt" || a.port === "offen" || b.port === "offen", cells: [k.nr, sigOf(k.sig).name, a.name, a.port, b.name, b.port, k.house ? "" : `${num(lengths(doc, k, r).raw)} m`, k.house ? "" : `${num(l.need)} m`, l.state === "haus" ? "Hausleitung" : k.sig === "hf" ? "Funk" : `${l.type} ${l.label}`, k.note ?? ""] }; }) };
}
export function cableSum(doc: Doc, kinds: Kinds, r: Rules, laid = lay(doc, kinds, r)): Table {
  const n = new Map<string, { type: string; len: number; n: number }>(); for (const l of laid.values()) for (const p of l.pieces) { const k = `${l.type}|${p}`, x = n.get(k) ?? { type: l.type, len: p, n: 0 }; x.n++; n.set(k, x); }
  return { id: "kabelmengen", title: "Kabelmengen", empty: "Noch keine Kabel.", head: ["Kabel", "Länge", "Benötigt", "Im Bestand", "Fehlt"], rows: [...n.values()].sort((a, b) => a.type.localeCompare(b.type) || a.len - b.len).map((x) => { const own = r.stock[x.type]?.find((s) => s.len === x.len)?.n ?? 0, miss = Math.max(0, x.n - own); return { id: `${x.type}${x.len}`, warn: miss > 0 && own > 0, cells: [x.type, `${num(x.len)} m`, String(x.n), own ? String(own) : "nicht erfasst", own && miss ? String(miss) : own ? "0" : ""] }; }) };
}
export function gearTable(doc: Doc, kinds: Kinds, r: Rules, free?: Record<string, number>): Table {
  const n = new Map<string, string[]>(); for (const id in doc.objects) { const o = doc.objects[id]; if (o.house || ["notiz", "person", "wand", "tuer", "saeule", "buehne", "bestuhlung"].includes(o.kind)) continue; n.set(o.kind, [...(n.get(o.kind) ?? []), id]); }
  const rows = [...n].map(([k, ids]) => ({ k: kinds(k), ids })).sort((a, b) => a.k.group.localeCompare(b.k.group, "de") || a.k.name.localeCompare(b.k.name, "de"));
  return { id: "geraete", title: "Packliste", empty: "Noch keine Geräte im Plan.", head: ["Gruppe", "Hersteller", "Gerät", "Anzahl", "Eigener Bestand", ...(free ? ["Frei laut RNTL"] : []), "Im Plan als"], rows: rows.map(({ k, ids }) => { const own = r.owned[k.id], f = free?.[k.id]; return { id: k.id, ref: { o: ids[0] }, warn: (own !== undefined && own < ids.length) || (f !== undefined && f < ids.length), cells: [k.group, k.maker ?? "", k.name, String(ids.length), own === undefined ? "" : own < ids.length ? `${own}, ${ids.length - own} zu mieten` : String(own), ...(free ? [f === undefined ? "nicht gefunden" : String(f)] : []), ids.map((i) => doc.objects[i].name).sort(byNr).join(", ")] }; }) };
}
export function netTable(doc: Doc, kinds: Kinds): Table {
  const busy = used(doc), ids = Object.keys(doc.objects).filter((id) => { const o = doc.objects[id], k = kinds(o.kind); return o.ip || (k.ip && portsOf(o, kinds).some((p) => p.sig === "netz")); });
  return { id: "netzwerk", title: "Netzwerk", empty: "Noch keine Geräte mit Netzwerkanschluss.", head: ["Gerät", "Modell", "IP-Adresse", "VLAN", "Steckt an", "Strom über Netzwerk"], rows: ids.sort((a, b) => (doc.objects[a].ip ?? "zzz").localeCompare(doc.objects[b].ip ?? "zzz", "de", { numeric: true })).map((id) => {
    const o = doc.objects[id], k = kinds(o.kind), at = portsOf(o, kinds).filter((p) => p.sig === "netz").flatMap((p) => busy.get(`${id}:${p.id}`) ?? []).map((c) => { const x = doc.cables[c], e = endName(doc, kinds, x.from.obj === id ? x.to : x.from); return `${e.name} · ${e.port}`; });
    const poe = poeSource(doc, kinds, id); return { id, ref: { o: id }, warn: !o.ip && at.length > 0, cells: [o.name, [k.maker, k.name].filter(Boolean).join(" "), o.ip ?? "", o.vlan ?? "", at.length > 3 ? `${at.length} Geräte` : at.join(", "), poe ? `PoE von ${doc.objects[poe.sw].name}` : k.poeBudget ? `liefert ${k.poeBudget} W` : ""] };
  }) };
}
export function powerTable(doc: Doc, kinds: Kinds): Table {
  return { id: "strom", title: "Strom", empty: "Noch keine Stromquelle im Plan. Du findest sie im Bausatz unter Strom.", head: ["Stromkreis", "Phase", "Absicherung", "Geplant", "Möglich", "Auslastung", "Geräte"], rows: circuits(doc, kinds).filter((c) => c.load > 0 || !doc.objects[c.obj].house).map((c) => ({ id: c.key, ref: { o: c.obj }, warn: c.load > c.max * 0.8, cells: [c.name, c.phase ?? "drei Phasen", `${c.amp} A`, `${num(c.load, 0)} W`, `${num(c.max, 0)} W`, `${Math.round((c.load / c.max) * 100)} %`, c.devices.map((d) => d.name).join(", ")] })) };
}
export const phaseLoad = (doc: Doc, kinds: Kinds) => { const s: Record<string, number> = { L1: 0, L2: 0, L3: 0 }; for (const c of circuits(doc, kinds)) if (c.phase && c.devices.length) s[c.phase] += c.devices.reduce((a, d) => a + d.w, 0); return s; };
export const allTables = (doc: Doc, kinds: Kinds, r: Rules, free?: Record<string, number>) => { const l = lay(doc, kinds, r); return [cableTable(doc, kinds, r, l), gearTable(doc, kinds, r, free), cableSum(doc, kinds, r, l), netTable(doc, kinds), powerTable(doc, kinds)]; };

export interface Task { key: string; text: string; sub?: string; ref?: { o?: string; k?: string } }
export interface Section { id: string; title: string; color: string; tasks: Task[] }
const TITLES: [LayerId, string][] = [["raum", "Raum"], ["buehne", "Bühne und Kulisse"], ["traversen", "Traversen und Stative"], ["strom", "Strom"], ["licht", "Licht"], ["video", "Kameras und Bild"], ["regie", "Regie"], ["audio", "Ton"], ["netzwerk", "Netzwerk"]];
/** Reihenfolge wie auf der Baustelle: erst aufstellen, dann verkabeln, dann prüfen. */
export function buildList(doc: Doc, kinds: Kinds, r: Rules, laid: Map<string, Laid> = lay(doc, kinds, r)): Section[] {
  const out: Section[] = [], O = doc.objects, ids = Object.keys(O).filter((i) => !O[i].house && O[i].layer !== "notizen" && O[i].kind !== "person");
  for (const [layer, title] of TITLES) { const t = ids.filter((i) => O[i].layer === layer).sort((a, b) => byNr(O[a].name, O[b].name)).map((i) => { const o = O[i], k = kinds(o.kind); return { key: `o:${i}`, ref: { o: i }, text: o.name, sub: [k.name !== o.name.replace(/\s\d+$/, "") ? [k.maker, k.name].filter(Boolean).join(" ") : "", inRack(o) ? `${O[o.parent!]?.name}, HE ${o.he}` : o.parent ? `an ${O[o.parent]?.name}` : "", !inRack(o) && o.z ? (support(doc, o) ? `auf ${support(doc, o)!.name}` : `Höhe ${num(o.z / 1000, 2)} m`) : "", o.ip ?? ""].filter(Boolean).join(" · ") }; }); if (t.length) out.push({ id: layer, title, color: LAYERS.find((l) => l.id === layer)!.color, tasks: t }); }
  const cables = Object.keys(doc.cables).filter((i) => !doc.cables[i].house && doc.cables[i].sig !== "hf");
  for (const l of LAYERS) { const t = cables.filter((i) => sigOf(doc.cables[i].sig).layer === l.id).sort((a, b) => byNr(doc.cables[a].nr, doc.cables[b].nr)).map((i) => { const k = doc.cables[i], a = endName(doc, kinds, k.from), b = endName(doc, kinds, k.to); return { key: `c:${i}`, ref: { k: i }, text: `${k.nr}  ${a.name} bis ${b.name}`, sub: `${laid.get(i)!.type} ${laid.get(i)!.label} · ${a.port} bis ${b.port}` }; }); if (t.length) out.push({ id: `k-${l.id}`, title: `Kabel ${l.name}`, color: l.color, tasks: t }); }
  const has = (f: (id: string) => boolean) => ids.some(f), test: Task[] = [];
  if (cables.length) test.push({ key: "x:kabelwege", text: "Kabelwege gesichert, Stolperstellen abgeklebt" });
  if (Object.values(doc.zones).some((z) => z.kind === "flucht")) test.push({ key: "x:fluchtwege", text: "Fluchtwege frei" });
  if (has((i) => !!kinds(O[i].kind).cam)) test.push({ key: "x:bild", text: "Jede Kamera am Mischer geprüft, Farben abgeglichen" });
  if (has((i) => kinds(O[i].kind).sym === "ptz")) test.push({ key: "x:ptz", text: "PTZ-Positionen gespeichert" });
  if (has((i) => O[i].layer === "audio")) test.push({ key: "x:ton", text: "Jede Tonquelle gehört und gepegelt" });
  if (has((i) => kinds(O[i].kind).ip === "recorder")) test.push({ key: "x:aufnahme", text: "Testaufnahme gemacht und angesehen" });
  if (has((i) => !!O[i].ip)) test.push({ key: "x:netz", text: "Alle IP-Adressen erreichbar" });
  if (test.length) out.push({ id: "test", title: "Funktionsprüfung", color: "#ff2a1f", tasks: test }); return out;
}
export const csv = (t: Table) => "\ufeff" + [t.head, ...t.rows.map((r) => r.cells)].map((r) => r.map((c) => { const s = /^[=+\-@\t]/.test(c) ? `'${c}` : c; return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(";")).join("\r\n");
export const signalNames = Object.fromEntries(Object.entries(SIGNALS).map(([k, v]) => [k, v.name]));
