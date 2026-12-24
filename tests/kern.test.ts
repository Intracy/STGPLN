import { describe, expect, it } from "vitest";
import { CATALOG, makeKinds } from "../shared/catalog";
import { lay, lengths, misfit, nextNr, pairs } from "../shared/cables";
import { check, circuits, netRange, poeSource, suggestIp } from "../shared/checks";
import { Builder, demo } from "../shared/demo";
import { apply, cascade, checkOps, diff, emptyDoc } from "../shared/doc";
import { flow } from "../shared/flow";
import { route, view } from "../shared/geo";
import { arrange, resolve } from "../shared/place";
import { RULES } from "../shared/signals";
import { allTables, buildList, csv } from "../shared/tables";
import type { Doc, Port } from "../shared/types";

const K = makeKinds(), port = (kind: string, id: string) => K(kind).ports!.find((p) => p.id === id)!;
describe("Schritte", () => {
  it("lassen sich exakt rückgängig machen", () => {
    const a = demo(), id = Object.keys(a.objects)[4], r = apply(a, [{ c: "objects", id, set: { x: 1, note: "neu" } }, ...cascade(a, [Object.keys(a.objects).find((i) => a.objects[i].name === "Bildmischer")!]), { c: "meta", id: "", set: { name: "B" } }]);
    expect(r.doc).not.toEqual(a); expect(diff(r.doc, apply(r.doc, r.inverse).doc).length).toBeGreaterThan(0); expect(diff(a, apply(r.doc, r.inverse).doc)).toEqual([]);
  });
  it("weisen Fremdes ab", () => { for (const bad of [null, [{ c: "users", id: "x", set: {} }], [{ c: "objects", id: "__proto__", set: {} }], [{ c: "objects", id: "a", set: { x: "5" } }], [{ c: "objects", id: "a", set: { x: Infinity } }]]) expect(() => checkOps(bad)).toThrow(); });
  it("löschen Kabel mit, wenn ein Gerät geht", () => { const a = demo(), id = Object.keys(a.objects).find((i) => a.objects[i].name === "Kamera 1")!, b = apply(a, cascade(a, [id])).doc; expect(Object.values(b.cables).some((k) => k.from.obj === id || k.to.obj === id)).toBe(false); });
});
describe("Bibliothek", () => {
  it("hat eindeutige Kennungen und Anschlüsse", () => { expect(new Set(CATALOG.map((k) => k.id)).size).toBe(CATALOG.length); for (const k of CATALOG) { const ids = (k.ports ?? []).map((p) => p.id); expect(new Set(ids).size, k.name).toBe(ids.length); for (const p of k.ports ?? []) if (p.x !== undefined) { expect(p.x).toBeGreaterThanOrEqual(0); expect(p.x).toBeLessThanOrEqual(1); expect(p.y).toBeLessThanOrEqual(1); } expect(k.w * k.d, k.name).toBeGreaterThan(0); } });
  it("kennt die SRG-X400 richtig: 3G-SDI, VISCA ist kein Netzwerk", () => { expect(port("srg-x400", "sdi-out").conn).toBe("BNC"); expect(port("srg-x400", "visca-in").sig).toBe("steuer"); expect(misfit(port("srg-x400", "visca-in"), port("switch-8-poe", "port-1"))).toMatch(/passt nicht/); expect(port("srg-x400", "lan").poe).toBe("in"); });
  it("Videohub hat 20 Eingänge und 20 Ausgänge", () => { const s = K("videohub-20").ports!.filter((p) => p.sig === "sdi"); expect([s.filter((p) => p.dir === "in").length, s.filter((p) => p.dir === "out").length]).toEqual([20, 20]); });
});
describe("Kabel", () => {
  const two = (dx: number, za: number, zb: number) => { const b = new Builder("t").room(60, 20), a = b.put("srg-x400", "A", 2, 5, { z: za }), c = b.put("atem-sdi-extreme-iso", "B", 2 + dx, 5, { z: zb }); return { b, a, c, k: b.plug(a, c, "sdi") }; };
  it("rechnet Weg plus Höhen mal 1,1 plus 2 m Reserve", () => { const { b, k } = two(8.9, 1500, 700), l = lengths(b.doc, b.doc.cables[k], RULES); expect(l.raw).toBeCloseTo(11.1); expect(l.need).toBeCloseTo(14.21); expect(lay(b.doc, K, RULES).get(k)!.pieces).toEqual([20]); });
  it("nimmt den Bestand und koppelt zwei Stücke", () => { const { b, k } = two(8.9, 1500, 700), r = { ...RULES, stock: { SDI: [{ len: 1, n: 10 }, { len: 10, n: 5 }, { len: 50, n: 4 }] } }; expect(lay(b.doc, K, r).get(k)).toMatchObject({ pieces: [10, 10], state: "bestand" }); });
  it("meldet fehlende Kabel statt sie doppelt zu vergeben", () => { const b = new Builder("t").room(60, 20), m = b.put("atem-sdi-extreme-iso", "M", 12, 5); for (let i = 0; i < 3; i++) b.plug(b.put("srg-x400", `K${i}`, 2, 3 + i), m, "sdi"); const l = [...lay(b.doc, K, { ...RULES, stock: { SDI: [{ len: 20, n: 2 }] } }).values()]; expect(l.filter((x) => x.state === "bestand").length).toBe(2); expect(l.filter((x) => x.state === "fehlt").length).toBe(1); });
  it("rechnet auf der Bühne ab Bühnenboden", () => { const b = new Builder("t").room(20, 10); b.put("buehne", "Bühne", 5, 5, { w: 10000, d: 8000, h: 1000 }); const a = b.put("srg-x400", "A", 2, 5, { z: 2500 }), c = b.put("atem-sdi-extreme-iso", "B", 8, 5, { z: 1750 }), k = b.plug(a, c, "sdi"), l = lengths(b.doc, b.doc.cables[k], RULES); expect([l.up, l.down]).toEqual([1.5, 0.75]); b.doc.objects[c].x = 15000; expect(lengths(b.doc, b.doc.cables[k], RULES).up).toBe(2.5); });
  it("läuft rechtwinklig durch Zwischenpunkte", () => { const { b, k } = two(10, 0, 0); b.doc.cables[k].pts = [[4000, 9000]]; const p = route(b.doc, b.doc.cables[k]); for (let i = 1; i < p.length; i++) expect(p[i][0] === p[i - 1][0] || p[i][1] === p[i - 1][1]).toBe(true); expect(p.some(([x, y]) => x === 4000 && y === 9000)).toBe(true); });
  it("schlägt nur Passendes vor und nummeriert je Signal", () => { const { b, a, c } = two(5, 0, 0), l = pairs(b.doc, K, a, c); expect(l.every((x) => !misfit(x.a, x.b))).toBe(true); expect(l.some((x) => x.b.id === "sdi-in-1")).toBe(false); expect(nextNr(b.doc, "sdi")).toBe("V-02"); expect(nextNr(b.doc, "netz")).toBe("N-01"); });
  const P = (conn: string, sig: Port["sig"], dir: Port["dir"]): Port => ({ id: "x", label: "x", conn, sig, dir });
  it("erkennt falsche Stecker und Richtungen", () => { expect(misfit(P("BNC", "sdi", "out"), P("BNC", "sdi", "out"))).toMatch(/Ausgänge/); expect(misfit(P("CEE 32", "strom", "out"), P("CEE 16", "strom", "in"))).toMatch(/CEE/); expect(misfit(P("Schuko", "strom", "out"), P("IEC C14", "strom", "in"))).toBeNull(); expect(misfit(P("RJ45", "netz", "io"), P("etherCON", "netz", "io"))).toBeNull(); });
});
describe("Prüfung", () => {
  const name = (d: Doc, n: string) => Object.keys(d.objects).find((i) => d.objects[i].name === n)!;
  it("lässt das Beispiel ohne Fehler durch", () => { const d = demo(), l = check(d, K, RULES); expect(l.filter((i) => i.level === "fehler")).toEqual([]); });
  it("findet PoE durch Hausleitungen hindurch", () => { const b = new Builder("t"), cam = b.put("srg-x400", "K", 1, 1), f1 = b.put("anschlussfeld", "Feld Bühne", 2, 1, { house: true }), f2 = b.put("anschlussfeld", "Feld FOH", 9, 1, { house: true }), sw = b.put("switch-8-poe", "S", 10, 1); b.plug(f1, f2, "netz", "cat-3", "cat-3", undefined, { house: true }); b.plug(cam, f1, "netz", "lan", "cat-3"); expect(poeSource(b.doc, K, cam)).toBeNull(); b.plug(f2, sw, "netz", "cat-3", "port-1"); expect(poeSource(b.doc, K, cam)?.sw).toBe(sw); expect(check(b.doc, K, RULES).filter((i) => i.level === "fehler")).toEqual([]); });
  it("meldet Überlast, doppelte IP, doppelte Ports und PoE-Budget", () => {
    const b = new Builder("t"), d = b.put("schuko-haus", "Dose", 1, 1), m = b.put("mehrfachdose", "Leiste", 1, 2); b.plug(d, m, "strom"); for (let i = 0; i < 6; i++) b.plug(m, b.put("stufenlinse", `Licht ${i}`, i, 4), "strom"); expect(circuits(b.doc, K)[0].load).toBe(3900); const sw = b.put("switch-8-poe", "Switch", 5, 5, { ip: "192.168.10.2" }); for (let i = 0; i < 5; i++) b.plug(b.put("srg-x400", `K ${i}`, i, 7, { ip: "192.168.10.11" }), sw, "netz"); b.put("laptop", "Fremd", 8, 8, { ip: "10.0.0.4" }); const t = check(b.doc, K, RULES).map((i) => i.text).join("\n"); expect(t).toMatch(/überlastet: 3.900 W/); expect(t).toMatch(/doppelt vergeben/); expect(t).toMatch(/150 W eingeplant/); expect(t).toMatch(/liegt nicht im Netz/);
    const c = Object.keys(b.doc.cables)[1]; b.doc = apply(b.doc, [{ c: "cables", id: "dop", set: { ...b.doc.cables[c], nr: "P-99" } as never }]).doc; expect(check(b.doc, K, RULES).some((i) => /doppelt belegt/.test(i.text))).toBe(true);
  });
  it("warnt vor Geräten im Fluchtweg", () => { const b = new Builder("t").zone("Weg", 0, 0, 5, 2, "flucht"); b.put("rack-6", "Rack", 2, 1); expect(check(b.doc, K, RULES).some((i) => i.level === "warnung" && /Fluchtweg/.test(i.text))).toBe(true); });
  it("rechnet Netze richtig", () => { const r = netRange("10.1.2.77/26")!; expect(r.last - r.first).toBe(61); expect(netRange("quatsch")).toBeNull(); const d = demo(); expect(new Set(Object.values(d.objects).map((o) => o.ip).filter(Boolean)).size).toBe(Object.values(d.objects).filter((o) => o.ip).length); expect(d.objects[name(d, "Kamera 1")].ip).toBe("192.168.10.11"); expect(suggestIp(d, K, name(d, "Kamera 1"))).toBe("192.168.10.14"); });
});
describe("Bild und Ausgabe", () => {
  it("Bildwinkel der SRG-X400 liegt bei Weitwinkel um 67 Grad", () => { const b = new Builder("t"), id = b.put("srg-x400", "K", 1, 1), v = view(b.doc.objects[id], K("srg-x400"))!; expect(v.h).toBeGreaterThan(62); expect(v.h).toBeLessThan(72); expect(v.widthAt(10)).toBeCloseTo(13.1, 0); });
  it("Kabelplan zeigt jedes Gerät einmal und kommt mit Schleifen klar", () => { const d = demo(), f = flow(d, K); expect(new Set(f.nodes.map((n) => n.id)).size).toBe(f.nodes.length); expect(f.edges.length).toBe(Object.values(d.cables).length); for (const a of f.nodes) for (const b of f.nodes) if (a !== b && a.col === b.col) expect(a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(true); const b = new Builder("s"), x = b.put("switch-8-poe", "A", 1, 1), y = b.put("switch-8-poe", "B", 2, 1), z = b.put("switch-8-poe", "C", 3, 1); b.plug(x, y, "netz"); b.plug(y, z, "netz"); b.plug(z, x, "netz"); expect(flow(b.doc, K).nodes.length).toBe(3); });
  it("Tabellen und Aufbauliste sind vollständig, CSV ist sicher", () => { const d = demo(), t = allTables(d, K, RULES); expect(t[0].rows.length).toBe(Object.keys(d.cables).length); const l = buildList(d, K, RULES).flatMap((s) => s.tasks); expect(l.filter((x) => x.key.startsWith("c:")).length).toBe(Object.values(d.cables).filter((c) => c.sig !== "hf").length); expect(csv({ id: "x", title: "", empty: "", head: ["a"], rows: [{ id: "1", cells: ["=1+1"] }] })).toContain("'=1+1"); });
  it("leerer Plan macht keine Schwierigkeiten", () => { const d = emptyDoc(); expect(check(d, K, RULES)).toEqual([]); expect(flow(d, K).nodes).toEqual([]); expect(allTables(d, K, RULES).every((t) => !t.rows.length)).toBe(true); });
});
describe("Platzieren in Worten", () => {
  const b = new Builder("t").room(20, 10).zone("Bühne", 5, 0, 10, 4); b.put("tisch", "Tisch", 10, 8);
  it("versteht Bereich, Lage und Nachbarn", () => { expect(resolve(b.doc, { bereich: "bühne" }, K("stuhl"))).toEqual([10000, 2000]); expect(resolve(b.doc, { bereich: "Bühne", lage: "oben links" }, K("stuhl"))[0]).toBeLessThan(6000); const r = resolve(b.doc, { neben: "Tisch", seite: "links", abstand_m: 1 }, K("stuhl")); expect(r).toEqual([10000 - 900 - 250 - 1000, 8000]); expect(() => resolve(b.doc, { bereich: "Keller" }, K("stuhl"))).toThrow(/Keller/); });
  it("stellt Halbkreise ohne Überschneidung", () => { const l = arrange([0, 0], 4, "halbkreis", 300, K("sessel")); for (let i = 1; i < 4; i++) expect(Math.hypot(l[i].p[0] - l[i - 1].p[0], l[i].p[1] - l[i - 1].p[1])).toBeGreaterThan(850); expect(l[0].rot).toBeLessThan(0); });
});
