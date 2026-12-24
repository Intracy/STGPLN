# Aufbau des Programms

[← Zurück zur Übersicht](../README.md)

```bash
npm install
npm run dev          # Oberfläche auf 5173, Server auf 3000
npm test             # Regeln, Server, Freigaben, Claude
npm run build && npm run test:e2e   # Abläufe im Browser
```

Ein Container, ein Node-Prozess, eine SQLite-Datei. Node 22 bringt SQLite mit.

| Ordner | Inhalt |
| --- | --- |
| `shared/` | Datenmodell, Bibliothek, Kabelrechnung, Prüfung, Tabellen und alle Zeichnungen. Browser, PDF und Claude nutzen denselben Code. |
| `server/` | Hono-Server, Datenbank, PDF, Import von Lageplänen, MCP |
| `web/` | Oberfläche mit React, Zeichenfläche in SVG |

**Maße.** Alles in Millimetern. 0° schaut im Plan nach unten, Winkel laufen im Uhrzeigersinn.

**Schritte.** Jede Änderung ist eine Liste von Operationen (`set` oder `del`) mit Person und Zeit. `apply()` liefert die Umkehrung gleich mit. Darauf bauen Rückgängig, Verlauf, Vergleich, Vorschläge und gemeinsames Bearbeiten auf. Der Browser wendet eigene Schritte sofort an, der Server vergibt die Reihenfolge. Jeder Schritt hat eine Kennung und zählt nur einmal, deshalb darf er nach einem Funkloch erneut kommen.

**Kabellänge.** (Weg + Höhe am Anfang + Höhe am Ende) × Zuschlag + Reserve je Ende. Auf derselben Traverse, im selben Rack oder auf demselben Tisch entfällt die Höhe, auf einer gemeinsamen Bühne zählt sie ab Bühnenboden.

**Geräte.** Neue Einträge der Startbibliothek stehen in `shared/catalog.ts`, ein Anschluss ist eine Zeile: `Name|Stecker|Signal|Richtung|x|y`. Ohne x und y gilt die Lage als unbekannt.
