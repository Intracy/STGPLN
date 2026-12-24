import type { Check, Dir, Kind, LayerId, Lens, Port, Signal } from "./types";

/** Kurzform: "Name|Stecker|Signal|Richtung|x|y". Fehlen x und y, ist die Lage auf dem Gerät noch unbekannt. */
export function ports(...rows: string[]): Port[] {
  const seen = new Map<string, number>();
  return rows.map((r) => {
    const [label, conn, sig, dir, x, y] = r.split("|"); const base = label.toLowerCase().replace(/[^a-z0-9]+/g, "-"); const n = (seen.get(base) ?? 0) + 1; seen.set(base, n);
    const p: Port = { id: n > 1 ? `${base}-${n}` : base, label, conn, sig: sig as Signal, dir: dir as Dir }; if (x) { p.x = +x; p.y = +y; } return p;
  });
}
const row = (n: number, label: string, conn: string, sig: Signal, dir: Dir, x0: number, x1: number, y: number, rev = false) =>
  Array.from({ length: n }, (_, i) => `${label} ${i + 1}|${conn}|${sig}|${dir}|${(x0 + ((x1 - x0) * (rev ? n - 1 - i : i)) / Math.max(1, n - 1)).toFixed(3)}|${y}`);
const list = (n: number, label: string, conn: string, sig: Signal, dir: Dir) => Array.from({ length: n }, (_, i) => `${label} ${i + 1}|${conn}|${sig}|${dir}`);
const poe = (ps: Port[], re: RegExp, dir: "in" | "out", w: number) => ps.map((p) => (re.test(p.label) ? { ...p, poe: dir, w } : p));
const AC = "Strom|IEC C14|strom|in", DC = "DC IN|DC|strom|in", SCHUKO = "Netzstecker|Schuko|strom|in";
/** Sechs Schukokreise, gleichmäßig auf drei Phasen verteilt */
const phases = (n: number, amp = 16) => ports(...row(n, "Schuko", "Schuko", "strom", "out", 0.3, 0.92, 0.5)).map((p, i) => ({ ...p, phase: (["L1", "L2", "L3"] as const)[i % 3], amp }));

const K: Kind[] = [];
const add = (id: string, name: string, group: string, layer: LayerId, sym: string, w: number, d: number, h: number, x: Partial<Kind> = {}) => K.push({ id, name, group, layer, sym, w, d, h, ...x });
const src = (title: string, page?: string, url?: string) => ({ title, page, url });
const S35: Lens = { sensorW: 24.3, sensorH: 13.7, fmin: 16, fmax: 200, mount: "E" }, FF: Lens = { sensorW: 35.6, sensorH: 18.8, fmin: 16, fmax: 600, mount: "E" };
const un: Check = "ungeprueft", ang: Check = "angenommen";

/* Möbel und Kulisse */
const M = "Möbel", B: LayerId = "buehne";
add("stuhl", "Stuhl", M, B, "stuhl", 500, 550, 850, { img: "stuhl" });
add("sessel", "Sessel", M, B, "sessel", 850, 850, 800, { img: "sessel" });
add("sofa-2", "Sofa 2-Sitzer", M, B, "sofa2", 1600, 900, 800, { img: "sofa2", tags: "couch" });
add("sofa-3", "Sofa 3-Sitzer", M, B, "sofa3", 2100, 900, 800, { img: "sofa3", tags: "couch" });
add("beistelltisch", "Beistelltisch", M, B, "rund", 450, 450, 500, { img: "beistelltisch" });
add("stehtisch", "Stehtisch", M, B, "rund", 700, 700, 1100, { img: "stehtisch" });
add("tisch", "Tisch 1,80 m", M, B, "tisch", 1800, 750, 740, { img: "tisch", tags: "regietisch klapptisch" });
add("rednerpult", "Rednerpult", M, B, "tisch", 600, 500, 1150, { tags: "pult lectern" });
add("regal", "Regal", M, B, "regal", 800, 400, 1500, { img: "regal" });
add("pflanze", "Pflanze", "Pflanzen und Deko", B, "pflanze", 600, 600, 1400, { img: "pflanze" });
add("pflanzkasten", "Pflanzkasten halbhoch", "Pflanzen und Deko", B, "kasten", 800, 300, 800, { img: "pflanzkasten" });
add("pflanzkasten-hoch", "Pflanzkasten hoch", "Pflanzen und Deko", B, "kasten", 800, 300, 1800, { img: "pflanzkasten-hoch" });
add("vase", "Vase mit Blumen", "Pflanzen und Deko", B, "pflanze", 250, 250, 600, { img: "vase" });
add("podest", "Podest 2 × 1 m", "Bühne", B, "podest", 2000, 1000, 400, { img: "podest", tags: "bühnenelement" });
add("podest-1", "Podest 1 × 1 m", "Bühne", B, "podest", 1000, 1000, 400, { img: "podest", tags: "bühnenelement" });
add("buehne", "Bühnenfläche", "Bühne", B, "flaeche", 6000, 4000, 400, { tags: "stage" });
add("backdrop", "Rückwand", "Bühne", B, "wand", 4000, 100, 2500, { tags: "backdrop kulisse banner" });
add("leinwand", "Leinwand", "Bühne", "video", "wand", 3200, 80, 1800, { z: 1200, tags: "projektion screen", ports: [] });
add("wand", "Wand", "Raum", "raum", "mauer", 3000, 150, 3000);
add("tuer", "Tür", "Raum", "raum", "tuer", 1000, 150, 2100, { tags: "eingang ausgang" });
add("saeule", "Säule", "Raum", "raum", "saeule", 400, 400, 3000);
add("person", "Person", "Raum", B, "person", 500, 350, 1750, { tags: "moderator gast sprecher" });
add("bestuhlung", "Sitzreihe 10 Plätze", "Raum", "raum", "reihe", 5000, 900, 850, { tags: "publikum stühle" });
add("notiz", "Notiz", "Notizen", "notizen", "notiz", 1200, 500, 0, { tags: "text beschriftung" });

/* Traversen und Stative */
const T = "Traversen und Stative", TR: LayerId = "traversen";
for (const m of [0.5, 1, 1.5, 2, 2.5, 3]) add(`traverse-${m * 100}`, `Traverse ${String(m).replace(".", ",")} m`, T, TR, "traverse", m * 1000, 290, 290, { img: "traverse", z: 3500, tags: "truss 4-punkt f34" });
add("stativ", "Stativ", T, TR, "stativ", 1000, 1000, 2500, { img: "stativ", tags: "lampenstativ" });
add("cstand", "C-Stand", T, TR, "stativ", 900, 900, 2600, { img: "cstand", tags: "galgen" });
add("dolly", "Dolly", T, "video", "geraet", 900, 600, 300, { img: "dolly" });

/* Kameras */
const C = "Kameras", V: LayerId = "video";
const sony = (t: string) => src(t, undefined, "https://pro.sony/");
add("srg-x400", "SRG-X400", C, V, "ptz", 160, 180, 200, {
  maker: "Sony", img: "ptz", z: 2000, watts: 25.5, poeW: 25.5, ip: "kamera", tags: "ptz kamera remote roboter brc", status: un, cam: { sensorW: 5.76, sensorH: 3.24, fmin: 4.4, fmax: 88 },
  face: { r: 2.6, name: "Rückseite" }, source: src("Sony BRC-X400/X401, SRG-X400/X402, Bedienungsanleitung", "Seite 8 bis 10 und 101", "https://pro.sony/ue_US/products/ptz-network-cameras/srg-x400"),
  ports: poe(ports("VISCA IN|RJ45|steuer|in|.155|.35", "VISCA OUT|RJ45|steuer|out|.26|.35", "MIC R|Klinke 3,5|audio|in|.08|.73", "MIC L|Klinke 3,5|audio|in|.165|.73", "HDMI OUT|HDMI|hdmi|out|.387|.71", "SDI OUT|BNC|sdi|out|.53|.69", "LAN|RJ45|netz|io|.79|.66", "DC 12V|DC|strom|in|.90|.65"), /LAN/, "in", 25.5),
  note: "SDI bis 1080p60 (3G). VISCA ist RS-422 auf RJ45, kein Netzwerk. Strom über PoE+ oder Netzteil.",
});
const camPorts = ["HDMI OUT|HDMI|hdmi|out", "SDI OUT|BNC|sdi|out", "TC IN/OUT|BNC|sync|io", "REMOTE|Klinke 2,5|steuer|io", "USB/Multi|Multipin|usb|io", "DC IN|DC|strom|in", "USB-C|USB-C|usb|io", "INPUT 1|XLR-3|audio|in", "INPUT 2|XLR-3|audio|in"];
add("fx6", "FX6", C, V, "kamera", 160, 300, 160, {
  maker: "Sony", img: "kamera", z: 1500, watts: 18, tags: "kamera cinema ilme", status: un, cam: FF, face: { r: 0.62, name: "Rechte Seite hinten" }, source: src("Sony ILME-FX6, Bedienungsanleitung", "Seite 7", "https://pro.sony/"),
  ports: ports("HDMI OUT|HDMI|hdmi|out|.5|.08", "SDI OUT|BNC|sdi|out|.5|.2", "TC IN/OUT|BNC|sync|io|.5|.33", "REMOTE|Klinke 2,5|steuer|io|.5|.45", "USB/Multi|Multipin|usb|io|.5|.57", "DC IN|DC|strom|in|.5|.7", "USB-C|USB-C|usb|io|.2|.92", ...camPorts.slice(7)), note: "Die XLR-Eingänge sitzen am Handgriff.",
});
add("fx9", "FX9", C, V, "kamera", 150, 330, 230, { maker: "Sony", img: "kamera", z: 1500, watts: 36, tags: "kamera cinema pxw", status: un, cam: FF, source: sony("Herstellerangaben Sony PXW-FX9"), ports: ports("HDMI OUT|HDMI|hdmi|out", "SDI OUT 1|BNC|sdi|out", "SDI OUT 2|BNC|sdi|out", "TC IN/OUT|BNC|sync|io", "GENLOCK|BNC|sync|in", "REMOTE|Klinke 2,5|steuer|io", "DC IN|XLR-4|strom|in", "INPUT 1|XLR-3|audio|in", "INPUT 2|XLR-3|audio|in") });
add("fx3", "FX3", C, V, "kamera", 130, 150, 85, { maker: "Sony", img: "boxkamera", z: 1500, watts: 10, tags: "kamera ilme", status: un, cam: FF, source: sony("Herstellerangaben Sony ILME-FX3"), note: "Nur HDMI, kein SDI.", ports: ports("HDMI OUT|HDMI|hdmi|out", "USB-C|USB-C|usb|io", "Multi/Micro USB|Micro-USB|usb|io", "MIC|Klinke 3,5|audio|in", "Kopfhörer|Klinke 3,5|audio|out", "INPUT 1|XLR-3|audio|in", "INPUT 2|XLR-3|audio|in") });
add("fx30", "FX30", C, V, "kamera", 130, 150, 85, { maker: "Sony", img: "boxkamera", z: 1500, watts: 10, tags: "kamera ilme", status: un, cam: S35, source: sony("Herstellerangaben Sony ILME-FX30"), note: "Nur HDMI, kein SDI.", ports: ports("HDMI OUT|HDMI|hdmi|out", "USB-C|USB-C|usb|io", "Multi/Micro USB|Micro-USB|usb|io", "MIC|Klinke 3,5|audio|in", "Kopfhörer|Klinke 3,5|audio|out") });
add("kamera", "Kamera allgemein", C, V, "kamera", 150, 300, 200, { img: "kamera", z: 1500, watts: 20, cam: FF, status: ang, ports: ports("SDI OUT|BNC|sdi|out", "HDMI OUT|HDMI|hdmi|out", "TC IN|BNC|sync|in", "DC IN|DC|strom|in", "INPUT 1|XLR-3|audio|in", "INPUT 2|XLR-3|audio|in") });

/* Bildtechnik und Regie */
const R = "Regie", RE: LayerId = "regie";
add("atem-sdi-extreme-iso", "ATEM SDI Extreme ISO", R, RE, "mischer", 370, 151, 40, {
  maker: "Blackmagic Design", img: "mischer", z: 750, watts: 36, ip: "mischer", tags: "bildmischer switcher", status: un, face: { r: 8, name: "Rückseite" }, source: src("Blackmagic Design, technische Daten ATEM SDI Extreme ISO", undefined, "https://www.blackmagicdesign.com/de/products/atemsdi/techspecs"),
  ports: ports("Strom|DC|strom|in|.073|.5", "LAN|RJ45|netz|io|.118|.5", "USB-C B|USB-C|usb|io|.165|.5", "USB-C A|USB-C|usb|io|.201|.5", "SDI OUT 1|BNC|sdi|out|.403|.5", "SDI OUT 2|BNC|sdi|out|.352|.5", "SDI OUT 3|BNC|sdi|out|.301|.5", "SDI OUT 4|BNC|sdi|out|.249|.5",
    ...[0.817, 0.766, 0.715, 0.663, 0.61, 0.559, 0.508, 0.456].map((x, i) => `SDI IN ${i + 1}|BNC|sdi|in|${x}|.5`), "MIC 1|Klinke 3,5|audio|in|.893|.5", "MIC 2|Klinke 3,5|audio|in|.861|.5", "Kopfhörer|Klinke 3,5|audio|out|.924|.5"),
});
add("atem-mini", "ATEM Mini", R, RE, "mischer", 238, 104, 34, { maker: "Blackmagic Design", img: "mischer", z: 750, watts: 18, ip: "mischer", tags: "bildmischer switcher", status: un, source: src("Herstellerangaben Blackmagic Design ATEM Mini"), ports: ports("Strom|DC|strom|in", "LAN|RJ45|netz|io", "USB-C|USB-C|usb|io", "HDMI OUT|HDMI|hdmi|out", ...list(4, "HDMI IN", "HDMI", "hdmi", "in"), "MIC 1|Klinke 3,5|audio|in", "MIC 2|Klinke 3,5|audio|in") });
add("hyperdeck-studio-4k-pro", "HyperDeck Studio 4K Pro", R, RE, "geraet", 483, 236, 44, {
  maker: "Blackmagic Design", img: "kreuzschiene", z: 750, watts: 40, he: 1, ip: "recorder", tags: "recorder aufzeichnung player", status: un, face: { r: 10, name: "Rückseite" }, source: src("Blackmagic Design, technische Daten HyperDeck Studio 4K Pro", undefined, "https://www.blackmagicdesign.com/de/products/hyperdeckstudio/techspecs"),
  ports: ports("Strom 1|IEC C14|strom|in|.07|.5", "Strom 2|IEC C14|strom|in|.16|.5", "DC 12V|XLR-4|strom|in|.24|.5", "REMOTE IN|D-Sub 9|steuer|in|.33|.28", "10G LAN|RJ45|netz|io|.33|.74", "EXT DISK|USB-C|usb|io|.4|.5", "REMOTE OUT|D-Sub 9|steuer|out|.47|.28", "MONITOR OUT|BNC|sdi|out|.47|.74", "REF OUT|BNC|sync|out|.54|.28", "REF IN|BNC|sync|in|.54|.74", "TC IN|XLR-3|sync|in|.62|.5", "TC OUT|XLR-3|sync|out|.7|.5", "HDMI OUT|HDMI|hdmi|out|.79|.28", "HDMI IN|HDMI|hdmi|in|.79|.74", "SDI OUT A|BNC|sdi|out|.87|.28", "SDI OUT B|BNC|sdi|out|.94|.28", "SDI IN|BNC|sdi|in|.87|.74", "SDI LOOP|BNC|sdi|out|.94|.74"),
});
add("videohub-20", "Smart Videohub 20x20", R, RE, "geraet", 483, 180, 44, { maker: "Blackmagic Design", img: "kreuzschiene", z: 750, watts: 34, he: 1, ip: "sonst", tags: "kreuzschiene router matrix videohub", status: un, source: src("Blackmagic Design, Videohub Installation and Operation Manual", undefined, "https://www.blackmagicdesign.com/de/products/smartvideohub/techspecs"), ports: ports(AC, "LAN|RJ45|netz|io", "USB|USB-B|usb|io", "CONTROL|D-Sub 9|steuer|io", "REF IN|BNC|sync|in", ...list(20, "SDI IN", "BNC", "sdi", "in"), ...list(20, "SDI OUT", "BNC", "sdi", "out")) });
add("wandler-sdi-hdmi", "Micro Converter SDI zu HDMI", R, V, "klein", 100, 50, 25, { maker: "Blackmagic Design", img: "wandler", watts: 5, tags: "wandler konverter", status: un, source: src("Herstellerangaben Blackmagic Micro Converter"), ports: ports("SDI IN|BNC|sdi|in|.12|.5", "SDI LOOP|BNC|sdi|out|.3|.5", "HDMI OUT|HDMI|hdmi|out|.85|.5", "USB-C Strom|USB-C|strom|in|.55|.5"), face: { r: 4, name: "Anschlüsse schematisch" } });
add("wandler-hdmi-sdi", "Micro Converter HDMI zu SDI", R, V, "klein", 100, 50, 25, { maker: "Blackmagic Design", img: "wandler", watts: 5, tags: "wandler konverter", status: un, source: src("Herstellerangaben Blackmagic Micro Converter"), ports: ports("HDMI IN|HDMI|hdmi|in|.12|.5", "SDI OUT A|BNC|sdi|out|.72|.5", "SDI OUT B|BNC|sdi|out|.88|.5", "USB-C Strom|USB-C|strom|in|.42|.5"), face: { r: 4, name: "Anschlüsse schematisch" } });
add("superjoy", "SuperJoy", R, RE, "fernbedienung", 340, 180, 120, { maker: "PTZOptics", img: "fernbedienung", z: 750, watts: 12, poeW: 12, ip: "sonst", tags: "ptz steuerung controller joystick", status: un, face: { r: 6, name: "Rückseite" }, source: src("PTZOptics SuperJoy, User Guide", "Seite 9", "https://ptzoptics.com/superjoy/"), ports: poe(ports("RS-232|D-Sub 9|steuer|io|.39|.5", "RS-422/485|Klemme|steuer|io|.48|.5", "LAN|RJ45|netz|io|.55|.5", "HDMI|HDMI|hdmi|out|.61|.5", "USB|USB-A|usb|io|.67|.5", "DC 12V|DC|strom|in|.72|.5"), /LAN/, "in", 12) });
add("mac-studio", "Mac Studio", R, RE, "rechner", 197, 197, 95, { maker: "Apple", img: "rechner", z: 750, watts: 120, ip: "rechner", tags: "computer rechner obs streaming", status: un, source: src("Apple, technische Daten Mac Studio (2022)", undefined, "https://support.apple.com/de-de"), ports: ports(AC, "10G LAN|RJ45|netz|io", ...list(4, "Thunderbolt", "USB-C", "usb", "io"), ...list(2, "USB-A", "USB-A", "usb", "io"), "HDMI OUT|HDMI|hdmi|out", "Kopfhörer|Klinke 3,5|audio|out", ...list(2, "USB-C vorne", "USB-C", "usb", "io")) });
add("mac-mini", "Mac mini", R, RE, "rechner", 197, 197, 36, { maker: "Apple", img: "rechner", z: 750, watts: 60, ip: "rechner", tags: "computer rechner", status: un, source: src("Apple, technische Daten Mac mini (2023)", undefined, "https://support.apple.com/de-de"), ports: ports("Strom|IEC C8|strom|in", "LAN|RJ45|netz|io", ...list(4, "Thunderbolt", "USB-C", "usb", "io"), ...list(2, "USB-A", "USB-A", "usb", "io"), "HDMI OUT|HDMI|hdmi|out", "Kopfhörer|Klinke 3,5|audio|out") });
add("laptop", "Laptop", R, RE, "rechner", 360, 250, 25, { img: "rechner", z: 750, watts: 90, ip: "rechner", tags: "notebook macbook zuspieler", status: ang, ports: ports("USB-C 1|USB-C|usb|io", "USB-C 2|USB-C|usb|io", "HDMI OUT|HDMI|hdmi|out", "Kopfhörer|Klinke 3,5|audio|out", "LAN über Adapter|RJ45|netz|io", "Netzteil|Schuko|strom|in") });
add("stream-deck", "Stream Deck", R, RE, "klein", 185, 115, 45, { maker: "Elgato", img: "fernbedienung", z: 750, tags: "steuerung tasten", status: un, ports: ports("USB-C|USB-C|usb|io") });

/* Monitore */
const MO = "Monitore und Displays";
add("benq-pd3220u", "PD3220U", MO, RE, "display", 715, 230, 550, { maker: "BenQ", img: "monitor", z: 750, watts: 60, tags: "monitor 32 zoll 4k", status: ang, source: src("BenQ, technische Daten PD3220U", undefined, "https://www.benq.eu/de-de/studio/designer/pd3220u/specs.html"), note: "Modell aus der Beschreibung abgeleitet: 32 Zoll, 4K, mit Drehregler. Bitte am Typenschild prüfen.", ports: ports(AC, "HDMI 1|HDMI|hdmi|in", "HDMI 2|HDMI|hdmi|in", "DisplayPort|DisplayPort|dp|in", "Thunderbolt 3 IN|USB-C|usb|io", "Thunderbolt 3 OUT|USB-C|usb|io", "USB-B|USB-B|usb|io", "Kopfhörer|Klinke 3,5|audio|out") });
add("lilliput-4k", "4K-Monitor im Koffer", MO, RE, "display", 720, 480, 480, { maker: "Lilliput", img: "kofferdisplay", z: 750, watts: 60, tags: "regiemonitor koffer case bm280 bm310", status: ang, note: "Genaues Modell offen, zum Beispiel BM280-4KS oder BM310-4KS. Bitte am Typenschild prüfen.", ports: ports("Strom|DC|strom|in", "SDI IN 1|BNC|sdi|in", "SDI IN 2|BNC|sdi|in", "HDMI IN 1|HDMI|hdmi|in", "HDMI IN 2|HDMI|hdmi|in", "SDI OUT|BNC|sdi|out", "HDMI OUT|HDMI|hdmi|out", "Kopfhörer|Klinke 3,5|audio|out") });
add("fernseher-65", "Fernseher 65 Zoll", MO, V, "display", 1460, 70, 840, { img: "fernseher", z: 1000, watts: 150, tags: "display tv screen", status: ang, ports: ports(SCHUKO, ...list(3, "HDMI IN", "HDMI", "hdmi", "in"), "LAN|RJ45|netz|io") });
add("fernseher-55", "Fernseher 55 Zoll", MO, V, "display", 1240, 70, 720, { img: "fernseher", z: 1000, watts: 120, tags: "display tv screen vorschau", status: ang, ports: ports(SCHUKO, ...list(3, "HDMI IN", "HDMI", "hdmi", "in"), "LAN|RJ45|netz|io") });
add("beamer", "Beamer", MO, V, "beamer", 500, 400, 180, { img: "beamer", z: 3000, watts: 500, tags: "projektor", status: ang, ports: ports(AC, "HDMI 1|HDMI|hdmi|in", "HDMI 2|HDMI|hdmi|in", "SDI IN|BNC|sdi|in", "HDBaseT|RJ45|hdbt|in", "LAN|RJ45|netz|io") });
add("atomos-ninja", "Ninja", MO, V, "klein", 150, 30, 90, { maker: "Atomos", img: "fieldmonitor", z: 1600, watts: 22, tags: "recorder monitor ninja v v+ ultra", status: un, ports: ports("HDMI IN|HDMI|hdmi|in", "HDMI OUT|HDMI|hdmi|out", "Kopfhörer|Klinke 3,5|audio|out", DC) });
add("atomos-sumo", "Sumo 19SE", MO, RE, "display", 504, 64, 316, { maker: "Atomos", img: "monitor", z: 750, watts: 65, tags: "recorder monitor", status: un, ports: ports("HDMI IN|HDMI|hdmi|in", "HDMI OUT|HDMI|hdmi|out", ...list(4, "SDI IN", "BNC", "sdi", "in"), "SDI OUT|BNC|sdi|out", "REF/LTC|BNC|sync|in", "XLR IN 1|XLR-3|audio|in", "XLR IN 2|XLR-3|audio|in", "DC IN|XLR-4|strom|in") });
add("atomos-shinobi", "Shinobi II", MO, V, "klein", 150, 20, 90, { maker: "Atomos", img: "fieldmonitor", z: 1600, watts: 7, tags: "monitor", status: un, ports: ports("HDMI IN|HDMI|hdmi|in", "USB-C|USB-C|usb|io") });

/* Funk */
add("dji-transmission-tx", "Transmission Sender", "Funk", V, "klein", 110, 30, 80, { maker: "DJI", img: "funkstrecke", z: 1600, watts: 11, tags: "funkstrecke video sender", status: un, ports: ports("SDI IN|BNC|sdi|in", "HDMI IN|HDMI|hdmi|in", "SDI OUT|BNC|sdi|out", "USB-C|USB-C|strom|in", "Funk|Funk|hf|out") });
add("dji-transmission-rx", "Transmission Empfänger", "Funk", V, "klein", 200, 40, 130, { maker: "DJI", img: "funkstrecke", z: 1500, watts: 15, tags: "funkstrecke video empfänger monitor", status: un, ports: ports("Funk|Funk|hf|in", "SDI OUT|BNC|sdi|out", "HDMI OUT|HDMI|hdmi|out", DC) });
add("deity-tc1", "TC-1 Timecode", "Funk", V, "klein", 50, 20, 45, { maker: "Deity", img: "wandler", z: 1500, tags: "timecode sync", status: un, ports: ports("TC|Klinke 3,5|sync|io", "USB-C|USB-C|usb|io") });

/* Audio */
const A = "Audio", AU: LayerId = "audio";
add("tonpult-klein", "Tonpult 16 Kanäle", A, AU, "tonpult", 500, 500, 200, { img: "tonpult", z: 750, watts: 60, ip: "mischer", tags: "mischpult audiomischer", status: ang, ports: ports(AC, ...list(16, "Eingang", "XLR-3", "audio", "in"), ...list(8, "Ausgang", "XLR-3", "audio", "out"), "Main L|XLR-3|audio|out", "Main R|XLR-3|audio|out", "LAN|RJ45|netz|io", "USB|USB-B|usb|io") });
add("stagebox-16", "Stagebox 16/8", A, AU, "geraet", 483, 300, 130, { img: "stagebox", watts: 40, he: 3, tags: "bühnenkasten digital", status: ang, ports: ports(AC, ...list(16, "Eingang", "XLR-3", "audio", "in"), ...list(8, "Ausgang", "XLR-3", "audio", "out"), "Netz A|etherCON|netz|io", "Netz B|etherCON|netz|io") });
add("avx-empfaenger", "AVX Empfänger EKP", A, AU, "klein", 100, 35, 30, { maker: "Sennheiser", img: "ansteckmikro", tags: "funkmikro empfänger mke", status: un, source: src("Sennheiser AVX, Produktseite", undefined, "https://www.sennheiser.com/"), note: "Steckt direkt in einer XLR-Buchse. 1,9 GHz.", ports: ports("Funk|Funk|hf|in", "XLR OUT|XLR-3|audio|out") });
add("avx-mke2", "AVX Sender mit MKE 2", A, AU, "mikro", 100, 60, 1300, { maker: "Sennheiser", img: "ansteckmikro", z: 1300, tags: "ansteckmikrofon lavalier funk sk", status: un, source: src("Sennheiser AVX-MKE2 Set, Produktseite", undefined, "https://www.sennheiser.com/"), ports: ports("Funk|Funk|hf|out") });
add("dji-mic-3", "Mic 3 Set", A, AU, "mikro", 120, 60, 30, { maker: "DJI", img: "ansteckmikro", tags: "funkmikro ansteck", status: un, ports: ports("Ausgang|Klinke 3,5|audio|out", "USB-C|USB-C|usb|io") });
add("handmikro", "Handmikrofon", A, AU, "mikro", 60, 60, 270, { img: "handmikro", z: 1200, tags: "mikrofon rode interview", status: ang, ports: ports("XLR|XLR-3|audio|out") });
add("lautsprecher-aktiv", "Aktivlautsprecher", A, AU, "lautsprecher", 380, 380, 660, { img: "lautsprecher", z: 1600, watts: 300, tags: "box pa monitor", status: ang, ports: ports(AC, "Eingang 1|XLR/Klinke|audio|in", "Eingang 2|XLR/Klinke|audio|in", "LINK OUT|XLR-3|audio|out") });
add("linearray", "Line-Array", A, AU, "lautsprecher", 700, 450, 2000, { img: "linearray", z: 3500, tags: "pa beschallung", status: ang, ports: ports("Eingang|speakON|lautsprecher|in") });
add("eartec", "UltraLITE Headset", "Intercom", AU, "headset", 180, 180, 90, { maker: "Eartec", img: "headset", z: 1500, tags: "intercom kommunikation einohrig", status: ang, note: "Einseitiges Funk-Headset. Genaues Modell bitte prüfen.", ports: ports("Funk|Funk|hf|io") });

/* Licht */
const L = "Licht", LI: LayerId = "licht", TC = "powerCON TRUE1";
add("aputure-p300c", "Nova P300c", L, LI, "flaeche-licht", 700, 200, 400, { maker: "Aputure", img: "flaechenlicht", z: 2300, watts: 360, tags: "led panel softlight", status: un, ports: ports(`Strom|${TC}|strom|in`, "DMX IN|XLR-5|dmx|in", "DMX OUT|XLR-5|dmx|out", "LAN|RJ45|netz|io") });
add("skypanel-s30", "SkyPanel S30-C", L, LI, "flaeche-licht", 540, 320, 470, { maker: "ARRI", img: "flaechenlicht", z: 2300, watts: 220, tags: "led panel softlight", status: un, ports: ports("Strom|DC|strom|in", "DMX IN|XLR-5|dmx|in", "DMX OUT|XLR-5|dmx|out", "LAN|RJ45|netz|io", "USB|USB-A|usb|io") });
add("astera-brick", "PixelBrick", L, LI, "scheinwerfer", 110, 110, 100, { maker: "Astera", img: "lichtwuerfel", tags: "akku led uplight pixel", status: un, ports: ports("Funk-DMX|Funk|dmx|in", DC) });
add("ulanzi-al60", "AL60", L, LI, "scheinwerfer", 90, 60, 100, { maker: "Ulanzi", img: "lichtwuerfel", z: 1800, watts: 60, tags: "led klein", status: un, ports: ports(DC) });
add("stufenlinse", "Stufenlinse", L, LI, "scheinwerfer", 400, 400, 400, { img: "stufenlinse", z: 3500, watts: 650, tags: "fresnel scheinwerfer", status: ang, ports: ports(SCHUKO, "DMX IN|XLR-5|dmx|in", "DMX OUT|XLR-5|dmx|out") });
add("led-par", "LED-PAR", L, LI, "scheinwerfer", 300, 300, 350, { img: "stufenlinse", z: 3500, watts: 150, tags: "par scheinwerfer", status: ang, ports: ports(`Strom|${TC}|strom|in`, `Strom weiter|${TC}|strom|out`, "DMX IN|XLR-5|dmx|in", "DMX OUT|XLR-5|dmx|out") });
add("profiler", "Profilscheinwerfer", L, LI, "scheinwerfer", 300, 650, 400, { img: "stufenlinse", z: 3500, watts: 300, tags: "profiler ellipsoid", status: ang, ports: ports(`Strom|${TC}|strom|in`, "DMX IN|XLR-5|dmx|in", "DMX OUT|XLR-5|dmx|out") });
add("movinghead", "Movinghead", L, LI, "movinghead", 400, 400, 600, { img: "movinghead", z: 3500, watts: 500, tags: "spot wash kopfbewegt", status: ang, ports: ports(`Strom|${TC}|strom|in`, "DMX IN|XLR-5|dmx|in", "DMX OUT|XLR-5|dmx|out", "LAN|etherCON|netz|io") });
add("hazer", "Hazer", L, LI, "geraet", 500, 300, 300, { img: "hazer", watts: 700, tags: "nebel dunst", status: ang, ports: ports(SCHUKO, "DMX IN|XLR-5|dmx|in", "DMX OUT|XLR-5|dmx|out") });
add("lichtpult", "Lichtpult", L, LI, "tonpult", 600, 450, 150, { img: "tonpult", z: 750, watts: 100, ip: "licht", tags: "dmx konsole", status: ang, ports: ports(AC, ...list(4, "DMX OUT", "XLR-5", "dmx", "out"), "LAN|RJ45|netz|io") });

/* Netzwerk und Strom */
const N: LayerId = "netzwerk", ST: LayerId = "strom";
add("switch-8-poe", "Switch 8 Ports PoE+", "Netzwerk", N, "switch", 240, 105, 44, { img: "switch", watts: 20, ip: "switch", poeBudget: 120, he: 1, tags: "poe gigabit", status: ang, face: { r: 5, name: "Vorderseite" }, ports: [...poe(ports(...row(8, "Port", "RJ45", "netz", "io", 0.3, 0.92, 0.5)), /Port/, "out", 30), ...ports("Strom|IEC C14|strom|in|.08|.5")] });
add("switch-24-poe", "Switch 24 Ports PoE+", "Netzwerk", N, "switch", 440, 250, 44, { img: "switch", watts: 40, ip: "switch", poeBudget: 370, he: 1, tags: "poe gigabit", status: ang, face: { r: 9, name: "Vorderseite" }, ports: [...poe(ports(...Array.from({ length: 24 }, (_, i) => `Port ${i + 1}|RJ45|netz|io|${(0.24 + Math.floor(i / 2) * 0.056).toFixed(3)}|${i % 2 ? 0.72 : 0.3}`)), /Port/, "out", 30), ...ports("Strom|IEC C14|strom|in|.07|.5", "SFP 1|SFP|glas|io|.92|.3", "SFP 2|SFP|glas|io|.92|.72")] });
add("gl-mt3000", "GL-MT3000", "Netzwerk", N, "router", 120, 83, 34, { maker: "GL.iNet", img: "router", watts: 15, ip: "router", tags: "router wlan reiserouter beryl", status: un, ports: ports("WAN|RJ45|netz|io", "LAN|RJ45|netz|io", "USB|USB-A|usb|io", "USB-C Strom|USB-C|strom|in", "WLAN|Funk|hf|io") });
add("internet", "Internetanschluss", "Netzwerk", N, "dose", 150, 80, 150, { z: 300, tags: "wan uplink", ports: ports("LAN|RJ45|netz|io") });
add("schuko-haus", "Steckdose 16 A", "Strom", ST, "dose", 150, 80, 150, { z: 300, tags: "schuko hausstrom", ports: ports("Schuko|Schuko|strom|out").map((p) => ({ ...p, phase: "L1" as const, amp: 16 })) });
add("cee-16", "CEE 16 A", "Strom", ST, "dose", 200, 100, 200, { z: 300, tags: "drehstrom hausstrom", ports: ports("CEE 16|CEE 16|strom|out").map((p) => ({ ...p, amp: 16 })) });
add("cee-32", "CEE 32 A", "Strom", ST, "dose", 200, 100, 200, { z: 300, tags: "drehstrom hausstrom", ports: ports("CEE 32|CEE 32|strom|out").map((p) => ({ ...p, amp: 32 })) });
add("cee-63", "CEE 63 A", "Strom", ST, "dose", 200, 100, 200, { z: 300, tags: "drehstrom hausstrom", ports: ports("CEE 63|CEE 63|strom|out").map((p) => ({ ...p, amp: 63 })) });
add("verteiler-16", "Stromverteiler CEE 16 A, 3 × Schuko", "Strom", ST, "verteiler", 400, 300, 300, { img: "stromverteiler", tags: "unterverteilung", face: { r: 3, name: "Abgänge" }, ports: [...ports("Zuleitung|CEE 16|strom|in|.1|.5"), ...phases(3)] });
add("verteiler-32", "Stromverteiler CEE 32 A, 6 × Schuko", "Strom", ST, "verteiler", 500, 400, 350, { img: "stromverteiler", tags: "unterverteilung", face: { r: 4, name: "Abgänge" }, ports: [...ports("Zuleitung|CEE 32|strom|in|.1|.5"), ...phases(6)] });
add("mehrfachdose", "Mehrfachsteckdose 6-fach", "Strom", ST, "klein", 400, 60, 50, { img: "kabeltrommel", tags: "steckdosenleiste", face: { r: 7, name: "Abgänge" }, ports: ports("Zuleitung|Schuko|strom|in|.06|.5", ...row(6, "Dose", "Schuko", "strom", "out", 0.2, 0.94, 0.5)) });
add("kabeltrommel", "Kabeltrommel 4-fach", "Strom", ST, "rund", 350, 250, 400, { img: "kabeltrommel", tags: "verlängerung", ports: ports("Zuleitung|Schuko|strom|in", ...list(4, "Dose", "Schuko", "strom", "out")) });

/* Racks und Hausleitungen */
add("rack-12", "Rack 12 HE", "Racks und Felder", RE, "rack", 600, 600, 700, { img: "rack", rackHe: 12, tags: "case 19 zoll" });
add("rack-6", "Rack 6 HE", "Racks und Felder", RE, "rack", 600, 600, 400, { img: "rack", rackHe: 6, tags: "case 19 zoll" });
add("anschlussfeld", "Anschlussfeld", "Racks und Felder", "raum", "feld", 600, 120, 300, { z: 400, tags: "wandanschluss patchfeld hausleitung", face: { r: 3, name: "Anschlussfeld" }, ports: ports(...row(8, "XLR", "XLR-3", "audio", "io", 0.08, 0.92, 0.2), ...row(8, "DMX", "XLR-5", "dmx", "io", 0.08, 0.92, 0.5), ...row(8, "CAT", "RJ45", "netz", "io", 0.08, 0.92, 0.8)) });
add("geraet", "Eigenes Gerät", "Sonstiges", RE, "geraet", 400, 300, 100, { tags: "platzhalter allgemein", status: ang, ports: [] });

export const CATALOG: Kind[] = K;
export const LENSES = [
  { id: "16-35", name: "16–35 mm", fmin: 16, fmax: 35 }, { id: "24-70", name: "24–70 mm", fmin: 24, fmax: 70 },
  { id: "70-200", name: "70–200 mm", fmin: 70, fmax: 200 }, { id: "200-600", name: "200–600 mm", fmin: 200, fmax: 600 },
];
const UNKNOWN: Kind = { id: "?", name: "Unbekanntes Gerät", group: "Sonstiges", layer: "regie", sym: "geraet", w: 400, d: 300, h: 100, ports: [], status: "angenommen" };
/** Eigene Geräte überschreiben gleichnamige aus der Startbibliothek. */
export function makeKinds(own: Kind[] = []) { const m = new Map([...CATALOG, ...own].map((k) => [k.id, k])); return (id: string): Kind => m.get(id) ?? UNKNOWN; }
export const allKinds = (own: Kind[]) => { const ids = new Set(own.map((k) => k.id)); return [...CATALOG.filter((k) => !ids.has(k.id)), ...own]; };
