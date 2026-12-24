/** Alle Längen im Plan sind Millimeter, alle Winkel Grad im Uhrzeigersinn. 0° schaut im Plan nach unten (zum Publikum). */
export type LayerId = "raum" | "buehne" | "traversen" | "video" | "regie" | "audio" | "licht" | "strom" | "netzwerk" | "notizen";
export type Signal = "sdi" | "hdmi" | "video" | "dp" | "netz" | "audio" | "lautsprecher" | "dmx" | "strom" | "usb" | "steuer" | "sync" | "glas" | "hdbt" | "hf" | "sonst";
export type Dir = "in" | "out" | "io";
export type Pt = [number, number];

export interface Port {
  id: string; label: string; conn: string; sig: Signal; dir: Dir;
  /** Lage auf dem Anschlussfeld, 0 bis 1. Fehlt sie, ist die Lage unbekannt. */
  x?: number; y?: number;
  poe?: "in" | "out"; w?: number;
  /** Nur bei Stromausgängen: Phase und Absicherung */
  phase?: "L1" | "L2" | "L3"; amp?: number;
  note?: string;
}
export type Check = "geprueft" | "ungeprueft" | "angenommen";
export interface Lens { sensorW: number; sensorH: number; fmin: number; fmax: number; mount?: string }
export interface Kind {
  id: string; name: string; maker?: string; group: string; layer: LayerId; sym: string;
  /** Breite, Tiefe, Höhe des Objekts und übliche Montagehöhe */
  w: number; d: number; h: number; z?: number;
  img?: string; ports?: Port[]; watts?: number; poeW?: number; poeBudget?: number;
  /** Seitenverhältnis des Anschlussfelds und seine Bezeichnung */
  face?: { r: number; name: string };
  cam?: Lens; lens?: { fmin: number; fmax: number; mount: string };
  he?: number; rackHe?: number; ip?: "kamera" | "switch" | "router" | "mischer" | "recorder" | "rechner" | "licht" | "sonst";
  tags?: string; status?: Check; source?: { title: string; page?: string; url?: string }; note?: string; own?: boolean;
}
export interface Obj {
  kind: string; name: string; layer: LayerId; x: number; y: number; rot: number; z: number; w: number; d: number; h: number;
  house?: boolean; locked?: boolean; text?: string; note?: string;
  ip?: string; vlan?: string; watts?: number; circuit?: string; focal?: number; tilt?: number; lens?: string; cone?: boolean;
  /** Steckt in einem Rack oder hängt an einer Traverse */
  parent?: string; he?: number;
  ports?: Port[]; assumed?: string[]; color?: string;
}
export interface End { obj: string; port?: string }
export interface Cable { nr: string; sig: Signal; from: End; to: End; pts?: Pt[]; type?: string; fixed?: number; house?: boolean; note?: string; assumed?: string[] }
export interface Zone { name: string; kind: "zone" | "flucht" | "backstage" | "sperr" | "publikum"; pts: Pt[] }
export interface Dim { a: Pt; b: Pt; off?: number }
export interface Tick { by: string; at: number }
export interface Sheet { file: string; name: string; w: number; h: number; mm: number; x: number; y: number; mode: "original" | "dunkel" | "aus"; checked?: number }
export interface Meta {
  name: string; site: string; date: string; client: string;
  outline: Pt[]; sheet: Sheet | null; net: string; gateway: string;
  contact: string; note: string;
}
export interface Doc {
  v: 1; meta: Meta;
  objects: Record<string, Obj>; cables: Record<string, Cable>; zones: Record<string, Zone>; dims: Record<string, Dim>; checks: Record<string, Tick>;
}
export type Coll = "objects" | "cables" | "zones" | "dims" | "checks" | "meta";
/** Eine Änderung. set legt an oder ergänzt Felder (null löscht ein Feld), del entfernt den Eintrag. */
export interface Op { c: Coll; id: string; set?: Record<string, unknown>; del?: true }
export interface Step { id: string; seq?: number; who: string; at: number; label: string; ops: Op[]; via?: "claude" }

export interface StockItem { len: number; n: number; name?: string }
export interface Rules {
  factor: number; reserve: number;
  stock: Record<string, StockItem[]>;
  limits: Record<string, number>;
  owned: Record<string, number>;
}
export type Kinds = (id: string) => Kind;
