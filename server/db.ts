import { DatabaseSync } from "node:sqlite";
import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import type { Kind, Rules } from "../shared/types";
import { makeKinds } from "../shared/catalog";
import { RULES } from "../shared/signals";

export const DATA = process.env.DATA_DIR || "./data";
mkdirSync(join(DATA, "dateien"), { recursive: true }); mkdirSync(join(DATA, "sicherung"), { recursive: true });
const sq = new DatabaseSync(join(DATA, "stgpln.db"));
sq.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=4000;
CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, pw TEXT NOT NULL, role TEXT NOT NULL, at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY, user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS invites(hash TEXT PRIMARY KEY, role TEXT NOT NULL, user TEXT, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS keys(id TEXT PRIMARY KEY, name TEXT NOT NULL, hash TEXT NOT NULL UNIQUE, user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, rights TEXT NOT NULL, at INTEGER NOT NULL, last INTEGER);
CREATE TABLE IF NOT EXISTS plans(id TEXT PRIMARY KEY, name TEXT NOT NULL, site TEXT NOT NULL DEFAULT '', date TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL, changed INTEGER NOT NULL, archived INTEGER NOT NULL DEFAULT 0, template INTEGER NOT NULL DEFAULT 0, main TEXT);
CREATE TABLE IF NOT EXISTS variants(id TEXT PRIMARY KEY, plan TEXT NOT NULL REFERENCES plans(id) ON DELETE CASCADE, name TEXT NOT NULL, doc TEXT NOT NULL, seq INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS steps(variant TEXT NOT NULL REFERENCES variants(id) ON DELETE CASCADE, seq INTEGER NOT NULL, id TEXT NOT NULL UNIQUE, who TEXT NOT NULL, user TEXT, at INTEGER NOT NULL, label TEXT NOT NULL, ops TEXT NOT NULL, inverse TEXT NOT NULL, via TEXT, PRIMARY KEY(variant, seq));
CREATE TABLE IF NOT EXISTS versions(id TEXT PRIMARY KEY, variant TEXT NOT NULL REFERENCES variants(id) ON DELETE CASCADE, name TEXT NOT NULL, who TEXT NOT NULL, at INTEGER NOT NULL, seq INTEGER NOT NULL, doc TEXT NOT NULL, kind TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS proposals(id TEXT PRIMARY KEY, variant TEXT NOT NULL REFERENCES variants(id) ON DELETE CASCADE, title TEXT NOT NULL, who TEXT NOT NULL, key TEXT, ops TEXT NOT NULL, notes TEXT NOT NULL DEFAULT '[]', status TEXT NOT NULL DEFAULT 'offen', at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS shares(token TEXT PRIMARY KEY, plan TEXT NOT NULL REFERENCES plans(id) ON DELETE CASCADE, variant TEXT NOT NULL REFERENCES variants(id) ON DELETE CASCADE, name TEXT NOT NULL, view TEXT NOT NULL, opts TEXT NOT NULL, expires INTEGER, at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS comments(id TEXT PRIMARY KEY, plan TEXT NOT NULL REFERENCES plans(id) ON DELETE CASCADE, variant TEXT NOT NULL REFERENCES variants(id) ON DELETE CASCADE, ref TEXT, x REAL, y REAL, text TEXT NOT NULL, who TEXT NOT NULL, guest INTEGER NOT NULL DEFAULT 0, share TEXT, at INTEGER NOT NULL, done INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS approvals(id TEXT PRIMARY KEY, variant TEXT NOT NULL REFERENCES variants(id) ON DELETE CASCADE, share TEXT, name TEXT NOT NULL, at INTEGER NOT NULL, seq INTEGER NOT NULL, version TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS kinds(id TEXT PRIMARY KEY, data TEXT NOT NULL, at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS files(id TEXT PRIMARY KEY, plan TEXT NOT NULL REFERENCES plans(id) ON DELETE CASCADE, name TEXT NOT NULL, mime TEXT NOT NULL, w INTEGER, h INTEGER, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS i_steps ON steps(variant, at); CREATE INDEX IF NOT EXISTS i_comments ON comments(variant);`);

type V = string | number | null; export type Row = Record<string, any>;
const cache = new Map<string, ReturnType<typeof sq.prepare>>(); const st = (q: string) => { let s = cache.get(q); if (!s) cache.set(q, (s = sq.prepare(q))); return s; };
export const one = (q: string, ...v: V[]) => st(q).get(...v) as Row | undefined;
export const all = (q: string, ...v: V[]) => st(q).all(...v) as Row[];
export const run = (q: string, ...v: V[]) => st(q).run(...v);
let depth = 0;
export function tx<T>(f: () => T): T { if (depth) return f(); sq.exec("BEGIN IMMEDIATE"); depth++; try { const r = f(); sq.exec("COMMIT"); return r; } catch (e) { sq.exec("ROLLBACK"); throw e; } finally { depth--; } }

export const token = (n = 24) => randomBytes(n).toString("base64url");
export const sha = (s: string) => createHash("sha256").update(s).digest("hex");
export const hashPw = (p: string) => { const s = randomBytes(16); return `${s.toString("hex")}:${scryptSync(p, s, 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }).toString("hex")}`; };
export const checkPw = (p: string, h: string) => { const [s, k] = h.split(":"); return timingSafeEqual(Buffer.from(k, "hex"), scryptSync(p, Buffer.from(s, "hex"), 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 })); };
export const setting = <T,>(k: string, d: T): T => { const r = one("SELECT value FROM settings WHERE key=?", k); return r ? (JSON.parse(r.value) as T) : d; };
export const setSetting = (k: string, v: unknown) => run("INSERT INTO settings VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", k, JSON.stringify(v));
export const secret = () => { let s = setting("geheimnis", ""); if (!s) setSetting("geheimnis", (s = token(32))); return s; };
export const rules = (): Rules => { const r = setting<Partial<Rules>>("regeln", {}); return { ...RULES, ...r, stock: { ...RULES.stock, ...r.stock }, limits: { ...RULES.limits, ...r.limits }, owned: r.owned ?? {} }; };
export const ownKinds = (): Kind[] => all("SELECT data FROM kinds").map((r) => JSON.parse(r.data) as Kind);
export const kinds = () => makeKinds(ownKinds());

/** Tägliche Sicherung der Datenbank. Die letzten 30 bleiben erhalten. */
export function backup() { const dir = join(DATA, "sicherung"), f = `stgpln-${new Date().toISOString().slice(0, 10)}.db`; if (!readdirSync(dir).includes(f)) sq.prepare("VACUUM INTO ?").run(join(dir, f)); const old = readdirSync(dir).filter((x) => /^stgpln-[\d-]+\.db$/.test(x)).sort().slice(0, -30); for (const x of old) unlinkSync(join(dir, x)); }
let openData: [string, string, string, number, number, number, number, number, number, string, [string, string, string, string][]][] | null = null;
/** Offene Gerätedaten (rund 5.000 Geräte), erst bei der ersten Suche geladen */
export function openDevices() { if (!openData) { const dir = [new URL("./data/geraete-offen.json", import.meta.url), new URL("../server/data/geraete-offen.json", import.meta.url)]; for (const u of dir) try { openData = JSON.parse(readFileSync(u, "utf8")); break; } catch { /* nächster Ort */ } } return openData ?? []; }
