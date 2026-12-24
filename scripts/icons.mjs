/* Erzeugt die App-Symbole aus icon.svg */
import { readFileSync, writeFileSync } from "node:fs"; import { Resvg } from "@resvg/resvg-js";
const s = readFileSync("web/public/icon.svg", "utf8"); for (const n of [180, 192, 512]) writeFileSync(`web/public/icon-${n}.png`, new Resvg(n === 180 ? s.replace(' rx="44"', "") : s, { fitTo: { mode: "width", value: n } }).render().asPng());
