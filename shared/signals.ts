import type { LayerId, Rules, Signal } from "./types";

export const LAYERS: { id: LayerId; name: string; color: string }[] = [
  { id: "raum", name: "Raum", color: "#8a8a8e" },
  { id: "buehne", name: "Bühne und Kulisse", color: "#b08a5b" },
  { id: "traversen", name: "Traversen", color: "#9aa3ad" },
  { id: "video", name: "Video", color: "#2f7de1" },
  { id: "regie", name: "Regie", color: "#8a63d2" },
  { id: "audio", name: "Audio", color: "#1f9d57" },
  { id: "licht", name: "Licht", color: "#d99a00" },
  { id: "strom", name: "Strom", color: "#d9480f" },
  { id: "netzwerk", name: "Netzwerk", color: "#0c98a6" },
  { id: "notizen", name: "Notizen und Maße", color: "#c2417c" },
];
export const layerOf = (id: LayerId) => LAYERS.find((l) => l.id === id) ?? LAYERS[0];

/** layer = Gewerk, auf dem das Kabel liegt. dash hilft beim Schwarz-Weiß-Druck und bei Farbsehschwäche. */
export const SIGNALS: Record<Signal, { name: string; short: string; layer: LayerId; color: string; prefix: string; dash?: string; type: string }> = {
  sdi: { name: "SDI", short: "SDI", layer: "video", color: "#2f7de1", prefix: "V", type: "SDI" },
  hdmi: { name: "HDMI", short: "HDMI", layer: "video", color: "#8a63d2", prefix: "V", dash: "12 5", type: "HDMI" },
  dp: { name: "DisplayPort", short: "DP", layer: "video", color: "#8a63d2", prefix: "V", dash: "4 4", type: "DisplayPort" },
  video: { name: "Video analog", short: "Video", layer: "video", color: "#6d7bb0", prefix: "V", dash: "4 4", type: "Video" },
  hdbt: { name: "HDBaseT", short: "HDBT", layer: "video", color: "#3b8f9e", prefix: "V", dash: "12 5", type: "CAT" },
  sync: { name: "Sync und Timecode", short: "Sync", layer: "video", color: "#7a8790", prefix: "S", dash: "4 4", type: "BNC" },
  netz: { name: "Netzwerk", short: "Netz", layer: "netzwerk", color: "#0c98a6", prefix: "N", type: "CAT" },
  audio: { name: "Audio", short: "Audio", layer: "audio", color: "#1f9d57", prefix: "A", type: "XLR" },
  lautsprecher: { name: "Lautsprecher", short: "LS", layer: "audio", color: "#0f7a3f", prefix: "A", dash: "12 5", type: "speakON" },
  dmx: { name: "DMX", short: "DMX", layer: "licht", color: "#d99a00", prefix: "L", type: "DMX" },
  strom: { name: "Strom", short: "Strom", layer: "strom", color: "#d9480f", prefix: "P", type: "Strom" },
  usb: { name: "USB", short: "USB", layer: "regie", color: "#7a6a58", prefix: "U", type: "USB" },
  steuer: { name: "Steuerung", short: "Steuer", layer: "regie", color: "#a3576f", prefix: "C", dash: "4 4", type: "Steuerung" },
  glas: { name: "Glasfaser", short: "LWL", layer: "netzwerk", color: "#c2417c", prefix: "G", type: "LWL" },
  hf: { name: "Funk und Antenne", short: "HF", layer: "audio", color: "#7a8790", prefix: "F", dash: "2 4", type: "Antenne" },
  sonst: { name: "Sonstiges", short: "?", layer: "regie", color: "#8a8a8e", prefix: "X", dash: "4 4", type: "Sonstiges" },
};
export const sigOf = (s: Signal) => SIGNALS[s] ?? SIGNALS.sonst;

/** Vorgaben. Bestand und Grenzwerte lassen sich in den Einstellungen ändern. */
export const RULES: Rules = {
  factor: 1.1, reserve: 1,
  stock: {
    SDI: [1, 5, 10, 20, 25, 50].map((len) => ({ len, n: 0 })), HDMI: [1, 2, 3, 5, 10].map((len) => ({ len, n: 0 })),
    CAT: [1, 2, 5, 10, 20, 30, 50].map((len) => ({ len, n: 0 })), XLR: [1, 3, 5, 10, 20].map((len) => ({ len, n: 0 })),
    DMX: [1, 3, 5, 10, 20].map((len) => ({ len, n: 0 })), Strom: [1.5, 3, 5, 10, 25, 50].map((len) => ({ len, n: 0 })),
    speakON: [5, 10, 20].map((len) => ({ len, n: 0 })), USB: [1, 2, 3, 5].map((len) => ({ len, n: 0 })),
  },
  limits: { sdi: 50, hdmi: 10, dp: 5, netz: 100, hdbt: 100, audio: 100, dmx: 300, usb: 5, steuer: 100, sync: 50 },
  owned: {},
};
