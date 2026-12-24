import React, { Suspense, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { api, type Me } from "./api";
import { Auth, Settings, Start } from "./Pages";
import { Toasts } from "./ui";
import "./style.css";

const Editor = React.lazy(() => import("./Editor").then((m) => ({ default: m.Editor }))), Share = React.lazy(() => import("./Share").then((m) => ({ default: m.Share })));
function App() {
  const [, a, b] = location.pathname.split("/"), pub = a === "s" || a === "einladung", [me, set] = useState<{ user: Me | null; einrichten: boolean } | null>(null), [err, setErr] = useState("");
  useEffect(() => { if (!pub) api("ich").then((r) => { if (r.einrichten && a !== "einrichten") return location.replace("/einrichten"); if (!r.einrichten && !r.user && a !== "anmelden") return location.replace(`/anmelden${location.pathname === "/" ? "" : `?weiter=${encodeURIComponent(location.pathname + location.search)}`}`); if (r.user && (a === "anmelden" || a === "einrichten")) return location.replace("/"); set(r); }).catch((e) => setErr(e.message)); }, [a, pub]);
  if (a === "s" && b) return <Share token={b} />; if (a === "einladung" && b) return <Auth mode="einladung" token={b} />; if (err) return <div className="page"><h1>Keine Verbindung</h1><p>{err}</p></div>; if (!me) return null;
  if (a === "anmelden") return <Auth mode="anmelden" />; if (a === "einrichten") return <Auth mode="einrichten" />; if (a === "p" && b) return <Editor id={b} me={me.user!} />; if (a === "einstellungen") return <Settings me={me.user!} />; return <Start me={me.user!} />;
}
createRoot(document.getElementById("app")!).render(<><Suspense fallback={null}><App /></Suspense><Toasts /></>);
if ("serviceWorker" in navigator && import.meta.env.PROD) void navigator.serviceWorker.register("/sw.js").catch(() => {});
