import { useSyncExternalStore } from "react";
import { allKinds, makeKinds } from "../shared/catalog";
import { lay, type Laid } from "../shared/cables";
import { check, type Issue } from "../shared/checks";
import { apply, newId } from "../shared/doc";
import type { Doc, Kind, Kinds, Op, Rules, Step } from "../shared/types";
import { api, ApiError, store, type Approval, type Me, type Note, type PlanData, type Proposal } from "./api";

export interface Peer { id: string; name: string; x?: number; y?: number; sel?: string[] }
interface Local { id: string; label: string; ops: Op[] }
interface Undo { label: string; ops: Op[] }

/** Ein geöffneter Plan. Eigene Schritte gelten sofort, der Server vergibt die Reihenfolge. Ohne Netz warten sie im Browser. */
export class PlanStore {
  base: Doc; seq: number; pending: Local[] = []; doc: Doc; undo: Undo[] = []; redo: Undo[] = []; kinds: Kinds; all: Kind[]; own: Kind[]; rules: Rules; proposal: Proposal | null; comments: Note[]; approvals: Approval[]; peers: Peer[] = []; meId = ""; online = true; error = ""; version = 0;
  private ears = new Set<() => void>(); private ws?: WebSocket; private busy = false; private closed = false; private timer = 0; private retry = 0; readonly key: string;
  constructor(public data: PlanData, public me: Me) { this.base = data.doc; this.seq = data.variante.seq; this.own = data.kinds; this.kinds = makeKinds(data.kinds); this.all = allKinds(data.kinds); this.rules = data.rules; this.proposal = data.vorschlag; this.comments = data.comments; this.approvals = data.freigaben; this.key = `stgpln-offen-${data.variante.id}`; try { this.pending = JSON.parse(store.get(this.key) ?? "[]"); } catch { this.pending = []; } this.doc = this.calc(); }
  get id() { return this.data.variante.id; } get canEdit() { return this.me.role !== "lesen"; }
  subscribe = (f: () => void) => { this.ears.add(f); return () => { this.ears.delete(f); }; };
  emit() { this.version++; this.ears.forEach((f) => f()); }
  private calc() { let d = this.base; for (const p of this.pending) d = apply(d, p.ops).doc; return d; }
  private keep() { store.set(this.key, this.pending.length ? JSON.stringify(this.pending) : null); }
  start() { this.closed = false; this.connect(); this.flush(); this.timer = window.setInterval(() => this.flush(), 5000); window.addEventListener("online", this.flush); }
  stop() { this.closed = true; this.ws?.close(); clearInterval(this.timer); window.removeEventListener("online", this.flush); }
  /** Führt eine Änderung aus. Sie ist genau ein Schritt zum Rückgängigmachen. */
  do(label: string, ops: Op[], history: "neu" | "undo" | "redo" = "neu") {
    if (!ops.length || !this.canEdit) return; const r = apply(this.doc, ops); this.doc = r.doc; this.pending.push({ id: newId(12), label, ops }); this.keep();
    if (history === "undo") this.redo.push({ label, ops: r.inverse }); else { this.undo.push({ label, ops: r.inverse }); if (this.undo.length > 200) this.undo.shift(); if (history === "neu") this.redo = []; } this.emit(); this.flush();
  }
  back() { const u = this.undo.pop(); if (u) this.do(`Rückgängig: ${u.label.replace(/^Rückgängig: /, "")}`, u.ops, "undo"); }
  forward() { const u = this.redo.pop(); if (u) this.do(u.label.replace(/^Rückgängig: /, ""), u.ops, "redo"); }
  private took(s: Step) { if (s.seq! <= this.seq) { const n = this.pending.length; this.pending = this.pending.filter((p) => p.id !== s.id); if (n !== this.pending.length) { this.keep(); this.doc = this.calc(); this.emit(); } return; } if (s.seq! > this.seq + 1) { void this.catchUp(); return; } this.base = apply(this.base, s.ops).doc; this.seq = s.seq!; this.pending = this.pending.filter((p) => p.id !== s.id); this.keep(); this.doc = this.calc(); this.emit(); }
  async catchUp() { try { const v = await api<{ doc: Doc; seq: number }>(`v/${this.id}`), done = new Set((await api<{ id: string }[]>(`v/${this.id}/schritte?ab=${this.seq}`)).map((s) => s.id)); this.base = v.doc; this.seq = v.seq; this.pending = this.pending.filter((p) => !done.has(p.id)); this.keep(); this.doc = this.calc(); this.emit(); } catch { /* nächster Versuch folgt */ } }
  flush = async () => {
    if (this.busy || !this.pending.length) return; this.busy = true;
    try { while (this.pending.length) { const p = this.pending[0]; try { const s = await api<Step>(`v/${this.id}/schritte`, "POST", p); this.setOnline(true); this.took(s); if (this.pending[0]?.id === p.id) { await this.catchUp(); if (this.pending[0]?.id === p.id) break; } } catch (e) { const x = e as ApiError; if (!x.status || x.status >= 500 || x.status === 429 || x.status === 401) { this.setOnline(x.status !== 0); break; } this.pending.shift(); this.keep(); this.doc = this.calc(); this.error = x.message; this.emit(); } } } finally { this.busy = false; }
  };
  private setOnline(v: boolean) { if (this.online !== v) { this.online = v; this.emit(); } }
  private connect() {
    if (this.closed) return; const ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/live?v=${this.id}`); this.ws = ws;
    ws.onopen = () => { if (this.retry) void this.catchUp().then(this.flush); this.retry = 0; this.setOnline(true); };
    ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.t === "step") this.took(m.step); else if (m.t === "who") { this.meId = m.me; this.peers = m.list.filter((p: Peer) => p.id !== m.me).map((p: Peer) => ({ ...this.peers.find((q) => q.id === p.id), ...p })); this.emit(); } else if (m.t === "cursor") { this.peers = this.peers.map((p) => (p.id === m.id ? { ...p, ...m } : p)); this.emit(); } else if (m.t === "kinds") void this.reloadKinds(); else if (["comments", "proposal", "approvals"].includes(m.t)) void this.reloadSide(); };
    ws.onclose = () => { if (this.closed) return; this.setOnline(false); setTimeout(() => this.connect(), Math.min(15000, 800 * 2 ** this.retry++)); };
  }
  private last = 0; cursor(x: number, y: number, sel: string[]) { const t = Date.now(); if (t - this.last < 90 || !this.peers.length || this.ws?.readyState !== 1) return; this.last = t; this.ws.send(JSON.stringify({ t: "cursor", x: Math.round(x), y: Math.round(y), sel })); }
  async reloadSide() { const r = await api(`v/${this.id}/kommentare`); this.comments = r.comments; this.approvals = r.freigaben; this.proposal = r.vorschlag; this.emit(); }
  async reloadKinds() { const [k, r] = await Promise.all([api<Kind[]>("kinds"), api<{ rules: Rules }>("einstellungen")]); this.setKinds(k); this.rules = r.rules; this.emit(); }
  setKinds(k: Kind[]) { this.own = k; this.kinds = makeKinds(k); this.all = allKinds(k); this.emit(); }
  private memo: { doc?: Doc; rules?: Rules; kinds?: Kinds; laid?: Map<string, Laid>; issues?: Issue[] } = {};
  private fresh() { if (this.memo.doc !== this.doc || this.memo.rules !== this.rules || this.memo.kinds !== this.kinds) this.memo = { doc: this.doc, rules: this.rules, kinds: this.kinds }; return this.memo; }
  get laid() { const m = this.fresh(); return (m.laid ??= lay(this.doc, this.kinds, this.rules)); }
  get issues() { const m = this.fresh(); return (m.issues ??= check(this.doc, this.kinds, this.rules)); }
}
export const useStore = (s: PlanStore) => { useSyncExternalStore(s.subscribe, () => s.version); return s; };
