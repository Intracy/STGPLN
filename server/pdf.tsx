import React from "react";
import PDFDocument from "pdfkit";
import SVGtoPDF from "svg-to-pdfkit";
import QRCode from "qrcode";
import { Resvg } from "@resvg/resvg-js";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { renderToStaticMarkup } from "react-dom/server";
import type { Doc, Kinds, LayerId, Rules } from "../shared/types";
import { flow, FlowView } from "../shared/flow";
import { box, viewBox } from "../shared/geo";
import { LIGHT, Scene, ScaleBar } from "../shared/scene";
import { LAYERS, sigOf } from "../shared/signals";
import { allTables, buildList, endName, type Table } from "../shared/tables";
import { lay } from "../shared/cables";

const dir = ["./fonts/", "../server/fonts/"].map((p) => fileURLToPath(new URL(p, import.meta.url))).find((p) => existsSync(p))!;
export const FONTS = ["SpaceGrotesk-Regular", "SpaceGrotesk-Bold", "SpaceMono-Regular"].map((f) => `${dir}${f}.ttf`);
const mm = 72 / 25.4, RED = "#ff2a1f", INK = "#0e0e10", MUTED = "#5e5e63";
type Pdf = InstanceType<typeof PDFDocument>;
const fonts = (d: Pdf) => { d.registerFont("R", FONTS[0]); d.registerFont("B", FONTS[1]); d.registerFont("M", FONTS[2]); };
const svg = (d: Pdf, node: React.ReactElement, x: number, y: number, w: number, h: number) => SVGtoPDF(d as never, renderToStaticMarkup(node), x, y, { width: w, height: h, preserveAspectRatio: "xMidYMid meet", fontCallback: (f: string, bold: boolean) => (/mono/i.test(f) ? "M" : bold ? "B" : "R"), assumePt: true } as never);
/** Kürzt eine Zeile auf die Breite. pdfkit bricht sonst um und schreibt in die nächste Zeile. */
const one = (d: Pdf, t: string, w: number) => { if (d.widthOfString(t) <= w) return t; let n = t.length; while (n > 1 && d.widthOfString(`${t.slice(0, n)}…`) > w) n--; return `${t.slice(0, n).trimEnd()}…`; };
const collect = (d: Pdf) => new Promise<Buffer>((ok, no) => { const b: Buffer[] = []; d.on("data", (x: Buffer) => b.push(x)); d.on("end", () => ok(Buffer.concat(b))); d.on("error", no); });
export interface PdfOpts { parts: string[]; hideHouse?: boolean; sheet?: string | null; layers?: LayerId[]; hidden?: Set<LayerId>; variant: string; who?: string }

export async function planPdf(doc: Doc, kinds: Kinds, rules: Rules, o: PdfOpts): Promise<Buffer> {
  const d = new PDFDocument({ autoFirstPage: false, bufferPages: true, info: { Title: `${doc.meta.name} · STGPLN`, Author: o.who ?? "STGPLN" }, margin: 0 }); fonts(d); const out = collect(d), M = 10 * mm, laid = lay(doc, kinds, rules), day = new Date().toLocaleDateString("de-DE");
  const page = (size: "A3" | "A4", landscape: boolean, title: string, extra = "") => {
    d.addPage({ size, layout: landscape ? "landscape" : "portrait", margin: 0 }); const W = d.page.width, H = d.page.height, y = H - M - 26;
    d.rect(M, y, W - 2 * M, 26).fill(INK); d.circle(M + 14, y + 13, 5).fill(RED); d.font("B").fontSize(12).fillColor("#f4f2ee").text(title, M + 26, y + 6.5, { lineBreak: false });
    d.font("R").fontSize(8.5); const line = one(d, [doc.meta.name, doc.meta.site, doc.meta.date && new Date(`${doc.meta.date}T12:00`).toLocaleDateString("de-DE")].filter(Boolean).join(" · "), W * 0.38), right = one(d, [extra, o.variant, `Stand ${day}`].filter(Boolean).join(" · "), W * 0.32); d.text(line, W * 0.47 - d.widthOfString(line) / 2, y + 9, { lineBreak: false }); d.text(right, W - M - 10 - d.widthOfString(right), y + 9, { lineBreak: false }); return { W, H: y - 8, M };
  };
  const plan = (title: string, focus: LayerId | null) => {
    const vb = viewBox(doc, 500), land = vb.w >= vb.h, A = land ? [420, 297] : [297, 420], n = [20, 25, 50, 75, 100, 125, 150, 200, 250, 300, 400, 500, 1000].find((s) => vb.w / s <= A[0] - 22 && vb.h / s <= A[1] - 42) ?? 1000, p = page("A3", land, title, `1:${n} auf A3`), wPt = p.W - 2 * p.M, hPt = p.H - p.M, W = (wPt / mm) * n, H = (hPt / mm) * n, x = vb.x - (W - vb.w) / 2, y = vb.y - (H - vb.h) / 2, u = (n / mm) * 0.62;
    svg(d, <svg xmlns="http://www.w3.org/2000/svg" viewBox={`${x} ${y} ${W} ${H}`}><Scene doc={doc} kinds={kinds} rules={rules} t={LIGHT} u={u} laid={laid} focus={focus} hideHouse={o.hideHouse} sheet={o.sheet} hidden={o.hidden} grid={false} /><ScaleBar x={x + u * 14} y={y + H - u * 12} u={u} t={LIGHT} /></svg>, p.M, p.M, wPt, hPt);
    let lx = p.W - p.M; d.font("R").fontSize(8); for (const l of [...LAYERS].reverse()) { if (!Object.values(doc.objects).some((q) => q.layer === l.id)) continue; const w = d.widthOfString(l.name); lx -= w + 20; d.rect(lx, p.H - 9, 8, 8).fill(l.color); d.fillColor(INK).text(l.name, lx + 11, p.H - 9.5, { lineBreak: false }); }
  };
  if (o.parts.includes("plan")) plan("Grundriss", null);
  if (o.parts.includes("gewerke")) for (const l of LAYERS) if ((!o.layers || o.layers.includes(l.id)) && l.id !== "raum" && l.id !== "notizen" && Object.values(doc.objects).some((q) => q.layer === l.id && !q.house)) plan(`Gewerk ${l.name}`, l.id);
  if (o.parts.includes("kabelplan")) { const f = flow(doc, kinds); if (f.nodes.length) { const p = page("A3", true, "Kabelplan"), pad = 14; svg(d, <svg xmlns="http://www.w3.org/2000/svg" viewBox={`${-pad} ${-pad} ${Math.max(f.w, 1050) + 2 * pad} ${Math.max(f.h, 620) + 2 * pad}`}><FlowView doc={doc} kinds={kinds} rules={rules} t={{ ...LIGHT, ground: "#ffffff" }} f={f} laid={laid} /></svg>, p.M, p.M, p.W - 2 * p.M, p.H - p.M); } }
  const table = (t: Table) => {
    if (!t.rows.length) return; let p = page("A4", true, t.title), y = p.M; const W = p.W - 2 * p.M; d.font("R").fontSize(8.5); const raw = t.head.map((h, i) => Math.min(230, Math.max(d.widthOfString(h) + 12, ...t.rows.slice(0, 300).map((r) => d.widthOfString(r.cells[i] ?? "") + 12)))), sum = raw.reduce((a, b) => a + b, 0), ws = raw.map((w) => (w / sum) * W);
    const head = () => { d.font("B").fontSize(8.5).fillColor(INK); let x = p.M; t.head.forEach((h, i) => { d.text(one(d, h, ws[i] - 6), x + 4, y + 4, { lineBreak: false }); x += ws[i]; }); y += 18; d.moveTo(p.M, y).lineTo(p.M + W, y).lineWidth(1.2).strokeColor(INK).stroke(); }; head();
    for (const r of t.rows) { d.font("R").fontSize(8.5); const h = Math.max(...r.cells.map((c, i) => d.heightOfString(c || " ", { width: ws[i] - 8 }))) + 7; if (y + h > p.H - 6) { p = page("A4", true, t.title); y = p.M; head(); d.font("R").fontSize(8.5); } let x = p.M; if (r.warn) d.rect(p.M, y + 1, 2.5, h - 2).fill(RED); d.fillColor(INK); r.cells.forEach((c, i) => { d.font(i === 0 && t.id === "kabel" ? "M" : "R").text(c, x + 4, y + 4, { width: ws[i] - 8 }); x += ws[i]; }); y += h; d.moveTo(p.M, y).lineTo(p.M + W, y).lineWidth(0.4).strokeColor("#c9c5bd").stroke(); }
  };
  if (o.parts.includes("tabellen")) allTables(doc, kinds, rules).forEach(table);
  if (o.parts.includes("aufbauliste")) {
    let p = page("A4", false, "Aufbauliste"), y = p.M; const need = (h: number) => { if (y + h > p.H - 6) { p = page("A4", false, "Aufbauliste"); y = p.M; } };
    for (const s of buildList(doc, kinds, rules, laid)) { need(52); y += 8; d.rect(p.M, y, 5, 15).fill(s.color); d.font("B").fontSize(12).fillColor(INK).text(s.title, p.M + 12, y, { lineBreak: false }); y += 22; for (const t of s.tasks) { need(24); const done = doc.checks[t.key]; d.rect(p.M + 1, y + 1, 9, 9).lineWidth(1).strokeColor(INK).stroke(); if (done) d.moveTo(p.M + 3, y + 5.5).lineTo(p.M + 5, y + 8).lineTo(p.M + 9, y + 2.5).lineWidth(1.4).stroke(); d.font("B").fontSize(9).fillColor(INK); const tw = t.sub ? 236 : p.W - 2 * p.M - 20; d.text(one(d, t.text, tw), p.M + 18, y, { lineBreak: false }); if (t.sub) { d.font("R").fontSize(8.5).fillColor(MUTED); d.text(one(d, t.sub, p.W - 2 * p.M - 264), p.M + 262, y, { lineBreak: false }); }; y += 15; } }
  }
  if (!d.bufferedPageRange().count) page("A4", false, "Leerer Plan"); d.end(); return out;
}

export const LABELS: Record<string, { w: number; h: number; name: string }> = { klein: { w: 24, h: 20, name: "24 × 20 mm" }, gross: { w: 42, h: 30, name: "42 × 30 mm" } };
/** Je Kabel zwei Etiketten, eins für jedes Ende. Das eigene Ende steht oben. */
export async function labelPdf(doc: Doc, kinds: Kinds, size: string, url: (cable: string) => string, only?: string[]): Promise<Buffer> {
  const s = LABELS[size] ?? LABELS.gross, d = new PDFDocument({ autoFirstPage: false, margin: 0, info: { Title: `Etiketten ${doc.meta.name}` } }); fonts(d); const out = collect(d), W = s.w * mm, H = s.h * mm, big = s.w > 30, pad = 1.6 * mm, q = (big ? 15.5 : 11) * mm;
  const ids = Object.keys(doc.cables).filter((i) => !doc.cables[i].house && doc.cables[i].sig !== "hf" && (!only || only.includes(i))).sort((a, b) => doc.cables[a].nr.localeCompare(doc.cables[b].nr, "de", { numeric: true }));
  for (const id of ids) { const k = doc.cables[id], qr = QRCode.create(url(id), { errorCorrectionLevel: big ? "M" : "L" }), n = qr.modules.size, c = q / n;
    for (const [a, b] of [[k.from, k.to], [k.to, k.from]]) { d.addPage({ size: [W, H], margin: 0 }); const x = endName(doc, kinds, a), y = endName(doc, kinds, b); d.fillColor("#000"); for (let r = 0; r < n; r++) for (let l = 0; l < n; l++) if (qr.modules.get(r, l)) d.rect(W - pad - q + l * c, pad + r * c, c + 0.05, c + 0.05); d.fill();
      d.font("B").fontSize(big ? 17 : 10.5).text(k.nr, pad, pad - 1, { lineBreak: false }); if (big) { d.font("R").fontSize(6).text(sigOf(k.sig).name, pad, pad + 18, { lineBreak: false }); }
      const fs = big ? 7 : 5, y0 = pad + q + (big ? 4 : 2.5), line = (f: string, t: string, yy: number) => { d.font(f).fontSize(fs); d.text(one(d, t, W - 2 * pad), pad, yy, { lineBreak: false }); }; line("B", `Hier: ${x.name} · ${x.port}`, y0); line("R", `Zu: ${y.name} · ${y.port}`, y0 + fs + 2); } }
  if (!ids.length) { d.addPage({ size: [W, H], margin: 0 }); d.font("R").fontSize(6).text("Keine Kabel im Plan", pad, pad); } d.end(); return out;
}

export function planPng(doc: Doc, kinds: Kinds, rules: Rules, o: { width?: number; mark?: Map<string, string>; focus?: LayerId | null; hideHouse?: boolean; kabelplan?: boolean; area?: { x: number; y: number; w: number; h: number } } = {}): Buffer {
  const W = Math.min(2400, o.width ?? 1600); let node: React.ReactElement;
  if (o.kabelplan) { const f = flow(doc, kinds); node = <svg xmlns="http://www.w3.org/2000/svg" viewBox={`-20 -20 ${f.w + 40} ${f.h + 40}`} width={W} height={(W * (f.h + 40)) / (f.w + 40)}><rect x={-20} y={-20} width={f.w + 40} height={f.h + 40} fill="#ffffff" /><FlowView doc={doc} kinds={kinds} rules={rules} t={{ ...LIGHT, ground: "#ffffff" }} f={f} /></svg>; }
  else { const v = o.area ?? viewBox(doc), u = v.w / W; node = <svg xmlns="http://www.w3.org/2000/svg" viewBox={`${v.x} ${v.y} ${v.w} ${v.h}`} width={W} height={(W * v.h) / v.w}><rect x={v.x} y={v.y} width={v.w} height={v.h} fill={LIGHT.ground} /><Scene doc={doc} kinds={kinds} rules={rules} t={LIGHT} u={u} mark={o.mark} focus={o.focus} hideHouse={o.hideHouse} />{Array.from({ length: Math.ceil(v.w / 2000) }, (_, i) => Math.ceil(v.x / 2000) * 2000 + i * 2000).map((x) => <text key={x} x={x} y={v.y + u * 14} fontSize={u * 11} fill="#5e5e63" fontFamily="Space Mono" textAnchor="middle">{x / 1000}</text>)}{Array.from({ length: Math.ceil(v.h / 2000) }, (_, i) => Math.ceil(v.y / 2000) * 2000 + i * 2000).map((y) => <text key={y} x={v.x + u * 4} y={y + u * 4} fontSize={u * 11} fill="#5e5e63" fontFamily="Space Mono">{y / 1000}</text>)}<ScaleBar x={v.x + u * 16} y={v.y + v.h - u * 12} u={u} t={LIGHT} /></svg>; }
  return Buffer.from(new Resvg(renderToStaticMarkup(node), { font: { fontFiles: FONTS, loadSystemFonts: false, defaultFontFamily: "Space Grotesk" }, fitTo: { mode: "width", value: W } }).render().asPng());
}
void box;
