import type { Doc, Kinds, Obj, Port, Rules } from "./types";
import { follow, lay, misfit, portOf, used } from "./cables";
import { crosses, inside, inRack, num, place, portsOf, route } from "./geo";
import { sigOf } from "./signals";

export interface Issue { id: string; level: "fehler" | "warnung" | "hinweis"; text: string; objects: string[]; cables: string[] }
export const VOLT = 230;

export interface Circuit { key: string; obj: string; port: string; name: string; phase?: string; amp: number; max: number; load: number; devices: { id: string; name: string; w: number }[]; feed?: string }
const watt = (o: Obj, kinds: Kinds) => o.watts ?? kinds(o.kind).watts ?? 0;
/** Strom kommt über Netzwerk, wenn der Anschluss über PoE läuft und am anderen Ende ein PoE-Ausgang sitzt. */
export function poeSource(doc: Doc, kinds: Kinds, id: string): { sw: string; port: Port } | null {
  for (const p of portsOf(doc.objects[id], kinds)) { if (p.poe !== "in") continue; const e = { obj: id, port: p.id }, k = Object.keys(doc.cables).find((c) => !doc.cables[c].house && [doc.cables[c].from, doc.cables[c].to].some((x) => x.obj === id && x.port === p.id)); if (!k) continue; const end = follow(doc, e, k).end, q = portOf(doc, kinds, end); if (q?.poe === "out") return { sw: end.obj, port: q }; }
  return null;
}
const feedCable = (doc: Doc, kinds: Kinds, id: string) => Object.values(doc.cables).find((k) => k.sig === "strom" && ((k.to.obj === id && portOf(doc, kinds, k.to)?.dir !== "out") || (k.from.obj === id && portOf(doc, kinds, k.from)?.dir === "in")));
/** Sucht den abgesicherten Stromkreis eines Geräts, auch durch Mehrfachsteckdosen und durchgeschleiften Strom. */
export function circuitOf(doc: Doc, kinds: Kinds, id: string, seen = new Set<string>()): string | null {
  const o = doc.objects[id]; if (!o || seen.has(id)) return null; seen.add(id); if (o.circuit) return o.circuit;
  const k = feedCable(doc, kinds, id); if (!k) return null; const src = k.to.obj === id ? k.from : k.to, p = portOf(doc, kinds, src);
  if (p?.amp) return `${src.obj}:${src.port}`; return circuitOf(doc, kinds, src.obj, seen);
}
export function circuits(doc: Doc, kinds: Kinds): Circuit[] {
  const out = new Map<string, Circuit>();
  for (const id in doc.objects) { const o = doc.objects[id]; for (const p of portsOf(o, kinds)) if (p.sig === "strom" && p.dir === "out" && p.amp) out.set(`${id}:${p.id}`, { key: `${id}:${p.id}`, obj: id, port: p.id, name: `${o.name} · ${p.label}`, phase: p.phase, amp: p.amp, max: p.amp * VOLT * (p.phase ? 1 : 3), load: 0, devices: [] }); }
  for (const id in doc.objects) {
    const o = doc.objects[id], poe = poeSource(doc, kinds, id), w = poe ? (kinds(o.kind).poeW ?? 0) || watt(o, kinds) : watt(o, kinds); if (!w) continue;
    const key = poe ? circuitOf(doc, kinds, poe.sw) : circuitOf(doc, kinds, id), c = key ? out.get(key) : undefined; if (c) { c.load += w; c.devices.push({ id, name: o.name, w }); }
  }
  /* Verteiler geben ihre Last an die Einspeisung weiter */
  const add = (c: Circuit, depth: number): number => { if (depth > 4) return 0; let s = 0; for (const d of out.values()) if (d !== c && circuitOf(doc, kinds, d.obj) === c.key) { d.feed = c.key; s += d.load + add(d, depth + 1); } return s; };
  const own = new Map([...out.values()].map((c) => [c.key, c.load])); for (const c of out.values()) { const s = add(c, 0); own.set(c.key, c.load + s); } for (const c of out.values()) c.load = own.get(c.key)!;
  return [...out.values()];
}
export const ipNum = (ip: string) => { const p = ip.trim().split("."); if (p.length !== 4 || p.some((x) => !/^\d{1,3}$/.test(x) || +x > 255)) return null; return p.reduce((a, b) => a * 256 + +b, 0); };
export const ipStr = (n: number) => [24, 16, 8, 0].map((s) => Math.floor(n / 2 ** s) % 256).join(".");
export function netRange(cidr: string) { const [ip, bits] = cidr.split("/"), n = ipNum(ip), b = +bits; if (n === null || !(b >= 8 && b <= 30)) return null; const size = 2 ** (32 - b), base = Math.floor(n / size) * size; return { base, size, first: base + 1, last: base + size - 2 }; }
const START: Record<string, number> = { router: 1, switch: 2, kamera: 11, mischer: 21, recorder: 31, rechner: 41, licht: 51, sonst: 61 };
/** Schlägt die nächste freie Adresse vor: Router ab .1, Switches ab .2, Kameras ab .11, Mischer ab .21 und so weiter. */
export function suggestIp(doc: Doc, kinds: Kinds, id: string, taken: string[] = []): string | null {
  const r = netRange(doc.meta.net), role = kinds(doc.objects[id]?.kind ?? "").ip ?? "sonst"; if (!r) return null;
  const busy = new Set([...Object.values(doc.objects).map((o) => o.ip), ...taken].filter(Boolean).map((x) => ipNum(x!)));
  for (let n = r.base + START[role]; n <= r.last; n++) if (n >= r.first && !busy.has(n)) return ipStr(n); return null;
}

export function check(doc: Doc, kinds: Kinds, rules: Rules): Issue[] {
  const out: Issue[] = [], O = doc.objects, say = (level: Issue["level"], text: string, objects: string[] = [], cables: string[] = []) => out.push({ id: `${text}|${objects}|${cables}`, level, text, objects, cables });
  const laid = lay(doc, kinds, rules);
  for (const id in doc.cables) {
    const k = doc.cables[id], a = portOf(doc, kinds, k.from), b = portOf(doc, kinds, k.to), na = O[k.from.obj]?.name ?? "?", nb = O[k.to.obj]?.name ?? "?";
    if (!O[k.from.obj] || !O[k.to.obj]) { say("fehler", `${k.nr}: Ein Ende hängt in der Luft.`, [], [id]); continue; }
    if (!a || !b) { say("hinweis", `${k.nr} ist noch offen: Anschluss an ${[!a && na, !b && nb].filter(Boolean).join(" und ")} wählen.`, [], [id]); continue; }
    const bad = k.house ? null : misfit(a, b); if (bad) say("fehler", `${k.nr} von ${na} zu ${nb}: ${bad}.`, [], [id]);
    const l = laid.get(id)!, max = rules.limits[k.sig]; if (!k.house && max && l.need > max) say("warnung", `${k.nr} braucht ${num(l.need)} m. Für ${sigOf(k.sig).name} sind ${max} m als Grenze eingestellt.`, [], [id]);
    if (l.state === "fehlt") say("warnung", `${k.nr}: Im Bestand ist kein passendes ${l.type}-Kabel ab ${num(l.need)} m mehr frei.`, [], [id]);
  }
  for (const [key, ids] of used(doc)) if (ids.length > 1) { const [o, p] = [key.slice(0, key.indexOf(":")), key.slice(key.indexOf(":") + 1)]; say("fehler", `${O[o]?.name} · ${portsOf(O[o], kinds).find((x) => x.id === p)?.label ?? p} ist doppelt belegt: ${ids.map((i) => doc.cables[i].nr).join(", ")}.`, [o], ids); }
  const cs = circuits(doc, kinds), dark: string[] = [];
  for (const c of cs) if (c.load > c.max) say("fehler", `${c.name}${c.phase ? ` (${c.phase})` : ""} ist überlastet: ${num(c.load, 0)} W geplant, höchstens ${num(c.max, 0)} W möglich.`, [c.obj]); else if (c.load > c.max * 0.8) say("warnung", `${c.name}${c.phase ? ` (${c.phase})` : ""} ist zu ${Math.round((c.load / c.max) * 100)} % ausgelastet.`, [c.obj]);
  const ips = new Map<string, string[]>(), range = netRange(doc.meta.net), noIp: string[] = [], busy = used(doc);
  for (const id in O) {
    const o = O[id], kind = kinds(o.kind), ps = portsOf(o, kinds);
    if (!o.house && watt(o, kinds) > 0 && ps.some((p) => p.sig === "strom" && p.dir === "in") && !circuitOf(doc, kinds, id) && !poeSource(doc, kinds, id) && !feedCable(doc, kinds, id)) dark.push(id);
    if (o.ip) { const n = ipNum(o.ip); if (n === null) say("fehler", `${o.name}: ${o.ip} ist keine gültige IP-Adresse.`, [id]); else { if (range && (n < range.first || n > range.last)) say("warnung", `${o.name}: ${o.ip} liegt nicht im Netz ${doc.meta.net}.`, [id]); ips.set(ipStr(n), [...(ips.get(ipStr(n)) ?? []), id]); } }
    else if (kind.ip && ps.some((p) => p.sig === "netz" && busy.has(`${id}:${p.id}`))) noIp.push(id);
    const budget = kind.poeBudget; if (budget) { const list = Object.keys(O).filter((x) => poeSource(doc, kinds, x)?.sw === id), sum = list.reduce((s, x) => s + Math.max(30, kinds(O[x].kind).poeW ?? 0), 0); if (sum > budget) say("fehler", `${o.name}: Über PoE werden ${sum} W eingeplant, das Gerät liefert zusammen ${budget} W.`, [id, ...list]); }
    const truss = o.parent && !inRack(o) ? O[o.parent] : undefined; if (truss && !o.house && /keine zusatzlast|nicht belasten/i.test(truss.note ?? "")) say("warnung", `${o.name} hängt an ${truss.name}. Dort ist keine Zusatzlast erlaubt.`, [id, o.parent!]);
  }
  if (dark.length) say("hinweis", dark.length === 1 ? `${O[dark[0]].name} hat noch keinen Strom.` : `${dark.length} Geräte haben noch keinen Strom: ${dark.slice(0, 4).map((i) => O[i].name).join(", ")}${dark.length > 4 ? " …" : "."}`, dark);
  if (noIp.length) say("hinweis", `${noIp.map((i) => O[i].name).slice(0, 4).join(", ")}${noIp.length > 4 ? " …" : ""}: Netzwerk gesteckt, aber keine IP-Adresse.`, noIp);
  for (const [ip, ids] of ips) if (ids.length > 1) say("fehler", `${ip} ist doppelt vergeben: ${ids.map((i) => O[i].name).join(", ")}.`, ids);
  for (const z of Object.values(doc.zones)) {
    if (z.kind !== "flucht" && z.kind !== "sperr" && z.kind !== "backstage") continue; const word = z.kind === "flucht" ? "im Fluchtweg" : z.kind === "sperr" ? "in der Sperrfläche" : "im Backstage-Weg";
    const os = Object.keys(O).filter((i) => { const o = O[i]; return !o.house && !inRack(o) && o.z < 2200 && !["person", "notiz"].includes(o.kind) && inside([o.x, o.y], z.pts); });
    if (os.length) say(z.kind === "backstage" ? "hinweis" : "warnung", `${os.map((i) => O[i].name).slice(0, 4).join(", ")}${os.length > 4 ? " …" : ""} ${os.length > 1 ? "stehen" : "steht"} ${word} ${z.name}.`, os);
    const ks = Object.keys(doc.cables).filter((i) => !doc.cables[i].house && doc.cables[i].sig !== "hf" && crosses(route(doc, doc.cables[i]), z.pts)); if (ks.length) say("hinweis", `${ks.map((i) => doc.cables[i].nr).join(", ")} ${ks.length > 1 ? "kreuzen" : "kreuzt"} ${z.name}. Kabelbrücke einplanen oder anders führen.`, [], ks);
  }
  const s = doc.meta.sheet; if (s && s.checked === undefined) say("hinweis", "Der Maßstab ist noch nicht mit einer zweiten Strecke geprüft."); else if (s && s.checked! > 2) say("warnung", `Die Prüfstrecke weicht um ${num(s.checked!)} % vom Maßstab ab.`);
  const w = { fehler: 0, warnung: 1, hinweis: 2 }; return out.sort((a, b) => w[a.level] - w[b.level]);
}
export const at = (doc: Doc, i: Issue): [number, number] | null => { const o = i.objects[0] && place(doc, i.objects[0]); if (o) return [o.x, o.y]; const k = i.cables[0] && doc.cables[i.cables[0]]; if (k) { const p = route(doc, k); return p[Math.floor(p.length / 2)] ?? null; } return null; };
