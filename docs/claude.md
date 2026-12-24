# Claude verbinden

[← Zurück zur Übersicht](../README.md)

1. In STGPLN **Einstellungen → Claude → Zugang anlegen**.
2. Die Adresse in Claude unter Einstellungen, Konnektoren als eigenen Konnektor eintragen. Sie enthält den geheimen Schlüssel, also nicht weitergeben.
3. Loslegen, zum Beispiel: *„Leg in STGPLN einen Plan an, 14 × 10 m. Bühne oben mit drei Sesseln im Halbkreis, davor drei SRG-X400, Regietisch unten rechts mit dem ATEM SDI Extreme ISO. Verkabel alles und prüf den Plan.“*

STGPLN muss dafür aus dem Internet erreichbar sein. Für Claude Code zeigt STGPLN einen fertigen Befehl an, der auch im eigenen Netz funktioniert.

## Regeln

- Claude ändert nie direkt etwas. Alles landet als **Vorschlag** im Plan, rot markiert. Du übernimmst ihn ganz, einzeln oder gar nicht. Übernommenes ist ein einziger Schritt.
- Was Claude annimmt, etwa eine Höhe, steht am Objekt als **angenommen**, bis du es bestätigst.
- Haustechnik der Location ist für Claude gesperrt.
- Freigabelinks darf Claude nur anlegen, wenn du es beim Zugang erlaubst.

## Werkzeuge

| Name | Aufgabe |
| --- | --- |
| `plaene_liste`, `plan_lesen`, `plan_bild` | Pläne finden, lesen und ansehen |
| `bibliothek_suchen` | Geräte mit Maßen und Anschlüssen finden |
| `plan_anlegen`, `lageplan_hochladen`, `raum_festlegen` | Raum vorbereiten |
| `platzieren`, `aendern`, `entfernen` | Objekte, viele auf einmal, mit Ortsangaben wie „links auf der Bühne“ |
| `verbinden` | Kabel stecken, freie passende Anschlüsse findet STGPLN |
| `pruefen`, `ausgeben` | Prüfung, Tabellen, PDF, Links |
| `geraet_anlegen` | Neues Gerät aus einer Anleitung, immer mit Quelle |

Technisch ist es ein MCP-Server über Streamable HTTP unter `/mcp`, Anmeldung mit `Authorization: Bearer stg_…` oder dem Schlüssel in der Adresse.
