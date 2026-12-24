import type { Doc, Kind, Op, Rules, Step } from "../shared/types";

export class ApiError extends Error { constructor(m: string, public status: number) { super(m); } }
export async function api<T = any>(path: string, method = "GET", data?: unknown): Promise<T> {
  let r: Response; try { r = await fetch(`/api/${path}`, { method, headers: data instanceof FormData || data === undefined ? {} : { "content-type": "application/json" }, body: data === undefined ? undefined : data instanceof FormData ? data : JSON.stringify(data) }); } catch { throw new ApiError("Keine Verbindung zum Server.", 0); }
  const j = await r.json().catch(() => ({})); if (!r.ok) { if (r.status === 401 && !["anmelden", "ich"].includes(path) && !path.startsWith("s/")) location.assign(`/anmelden?weiter=${encodeURIComponent(location.pathname + location.search)}`); throw new ApiError(j.fehler ?? "Das hat nicht geklappt.", r.status); } return j as T;
}
export interface Me { id: string; name: string; email: string; role: "admin" | "bearbeiten" | "lesen" }
export interface Note { id: string; ref: string | null; x: number | null; y: number | null; text: string; who: string; guest: boolean; at: number; done: boolean }
export interface Proposal { id: string; title: string; who: string; at: number; ops: Op[]; notes: string[] }
export interface Approval { id: string; name: string; at: number; seq: number; changes: number; version: string }
export interface PlanData { plan: { id: string; name: string; main: string; template: boolean; archived: boolean }; varianten: { id: string; name: string; seq: number }[]; variante: { id: string; name: string; seq: number }; doc: Doc; kinds: Kind[]; rules: Rules; vorschlag: Proposal | null; comments: Note[]; freigaben: Approval[]; url: string }
export type { Step };
export const when = (t: number) => { const d = new Date(t), same = d.toDateString() === new Date().toDateString(); return same ? `heute, ${d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })}` : d.toLocaleDateString("de-DE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }); };
export const save = (name: string, data: BlobPart, type: string) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([data], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
export const store = { get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* Speicher gesperrt oder voll */ } } };
