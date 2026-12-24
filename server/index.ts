import { serve } from "@hono/node-server";
import type { Server } from "node:http";
import { WebSocketServer, type WebSocket } from "ws";
import { app, PUBLIC, setupHint, shareOf, userOf } from "./app";
import { backup } from "./db";
import { getVariant, listen } from "./plans";

const port = Number(process.env.PORT ?? 3000);
const server = serve({ fetch: app.fetch, port, hostname: process.env.HOST ?? "0.0.0.0" }, () => { console.log(`STGPLN läuft auf Port ${port}, erreichbar unter ${PUBLIC}`); const code = setupHint(); if (code) console.log(`Einrichtungscode: ${code.slice(0, 4)} ${code.slice(4)}`); }) as Server;

/** Wer hat gerade denselben Plan offen? Verteilt Schritte, Mauszeiger und Auswahl. */
interface Peer { ws: WebSocket; variant: string; id: string; name: string; guest: boolean; alive: boolean }
const peers = new Set<Peer>(), wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 }); let n = 0;
const send = (p: Peer, m: unknown) => { if (p.ws.readyState === 1) p.ws.send(JSON.stringify(m)); };
const roster = (v: string) => { const list = [...peers].filter((p) => p.variant === v && !p.guest).map((p) => ({ id: p.id, name: p.name })); for (const p of peers) if (p.variant === v && !p.guest) send(p, { t: "who", list, me: p.id }); };
listen((v, m) => { for (const p of peers) if (v === "*" || p.variant === v) send(p, p.guest ? { t: "neu" } : m); });
server.on("upgrade", (req, socket, head) => {
  const no = (s: string) => { socket.write(`HTTP/1.1 ${s}\r\nConnection: close\r\n\r\n`); socket.destroy(); };
  try {
    const u = new URL(req.url ?? "/", "http://x"); if (u.pathname !== "/live") return no("404 Not Found"); const o = req.headers.origin; if (o && new URL(o).host !== req.headers.host && new URL(o).host !== new URL(PUBLIC).host) return no("403 Forbidden");
    const share = u.searchParams.get("s"); let variant: string, name = "Gast", guest = true; if (share) variant = shareOf(share).variant; else { const user = userOf(/(?:^|;\s*)stgpln=([^;]+)/.exec(req.headers.cookie ?? "")?.[1]); if (!user) return no("401 Unauthorized"); variant = getVariant(u.searchParams.get("v") ?? "").id; name = user.name; guest = false; }
    wss.handleUpgrade(req, socket, head, (ws) => { const p: Peer = { ws, variant, id: `p${++n}`, name, guest, alive: true }; peers.add(p); roster(variant); ws.on("pong", () => (p.alive = true)); ws.on("message", (d) => { if (guest) return; try { const m = JSON.parse(String(d)); if (m.t !== "cursor") return; const x = { t: "cursor", id: p.id, name, x: Number(m.x) || 0, y: Number(m.y) || 0, sel: Array.isArray(m.sel) ? m.sel.slice(0, 30).map(String) : [] }; for (const q of peers) if (q !== p && q.variant === variant && !q.guest) send(q, x); } catch { /* unlesbar, wird verworfen */ } }); ws.on("close", () => { peers.delete(p); roster(variant); }); ws.on("error", () => ws.close()); });
  } catch { no("404 Not Found"); }
});
setInterval(() => { for (const p of peers) { if (!p.alive) { p.ws.terminate(); continue; } p.alive = false; p.ws.ping(); } }, 30_000).unref();
const safe = () => { try { backup(); } catch (e) { console.error("Sicherung fehlgeschlagen:", e); } }; safe(); setInterval(safe, 6 * 3600e3).unref();
for (const s of ["SIGTERM", "SIGINT"] as const) process.on(s, () => { server.close(); process.exit(0); });
