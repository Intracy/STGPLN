<h1 align="center">STGPLN</h1>
<p align="center"><b>Planung für Veranstaltungstechnik.</b><br>Lageplan hochladen, Maßstab setzen, Technik hineinstellen, Kabel ziehen, teilen.</p>
<p align="center"><a href="https://github.com/Intracy/STGPLN/actions/workflows/pruefung.yml"><img src="https://github.com/Intracy/STGPLN/actions/workflows/pruefung.yml/badge.svg" alt="Stand der automatischen Prüfung"></a></p>

![Grundriss mit Bühne, Kameras und Kabeln. Ein Vorschlag von Claude ist rot markiert.](docs/bilder/grundriss.webp)

## Schnellstart

Du brauchst [Docker](https://docs.docker.com/get-docker/) mit Compose.

```bash
git clone https://github.com/Intracy/STGPLN.git && cd STGPLN
./setup.sh                      # fragt nach der Domain
docker compose up -d --build
docker compose logs stgpln      # zeigt den Einrichtungscode
```

Mit einer Domain holt sich STGPLN das Zertifikat selbst. Ohne Domain läuft es unter <http://localhost:3000>. Beim ersten Start öffnet „Beispiel öffnen“ eine fertige Produktion zum Ausprobieren.

## Was es kann

| | |
| --- | --- |
| **Lageplan** | PDF oder Bild hochladen. Bei gezeichneten PDFs erkennt STGPLN Maßstab und Raumumriss selbst, sonst reichen zwei Punkte mit bekanntem Abstand. |
| **Layer** | Raum, Bühne, Traversen, Video, Regie, Audio, Licht, Strom, Netzwerk, Notizen. Einzeln hervorheben, ausblenden oder sperren. |
| **Bausatz** | Möbel, Pflanzen, Kameras, Regie, Licht, Ton, Strom. Dazu rund 5.000 Geräte aus offenen Gerätedaten in der Suche und eigene Geräte mit Foto. |
| **Kabel** | Von Gerät zu Gerät ziehen, Anschlüsse auf der Rückseite anklicken. Länge aus Weg, Montagehöhe und Reserve, verteilt auf deinen Kabelbestand. |
| **Netzwerk und Strom** | IP-Vorschläge je Geräteart, PoE-Budget, Last je Stromkreis und Phase. |
| **Kameras** | Bildfeld im Plan und einfache Vorschau aus Position, Höhe, Neigung und Brennweite. |
| **Prüfung** | Falsche Stecker, doppelte Anschlüsse, zu lange Kabel, Überlast, doppelte IPs, Technik im Fluchtweg. Sie warnt, sperrt aber nichts. |
| **Ausgabe** | Kabelplan, Tabellen, Aufbauliste, maßstäbliches PDF, CSV und Kabeletiketten mit QR-Code für 42 × 30 und 24 × 20 mm. |
| **Teilen** | Link für Kunde oder Crew, mit Kommentaren und Freigabe. Gemeinsam bearbeiten in Echtzeit, ohne Netz weiterarbeiten. |
| **Varianten** | Kopien nebeneinander, Stände vergleichen und zurückholen. |
| **Claude** | Plant nach Beschreibung mit. Alles kommt als Vorschlag, den du übernimmst oder verwirfst. [So geht es](docs/claude.md) |

<p><img src="docs/bilder/kabelplan.webp" alt="Kabelplan: Geräte in Spalten von der Quelle zum Ziel, jedes Kabel an seinem Anschluss"></p>
<p><img src="docs/bilder/patch.webp" width="66%" alt="Patch-Ansicht: Rückseiten von Kamera und Bildmischer mit gewählten Anschlüssen"> <img src="docs/bilder/handy.webp" width="32%" alt="Crew-Link am Handy: Kabel V-01 mit beiden Enden, daneben die Aufbauliste"></p>

## Bedienung

| Taste | |
| --- | --- |
| `V` `K` `M` `B` `N` | Auswählen, Kabel, Maß, Bereich, Notiz |
| `R` | Auswahl um 90° drehen, mit Umschalt um 15° |
| Pfeile | 5 cm verschieben, mit Umschalt 50 cm, mit Alt 1 cm |
| Umschalt + Ziehen | Mehrere Objekte einrahmen |
| Alt beim Ziehen | Ohne Raster und Hilfslinien |
| `⌘Z` `⌘⇧Z` `⌘C` `⌘V` `⌘D` | Rückgängig, Wiederholen, Kopieren, Einfügen, Verdoppeln |

## Gerätedaten

Jedes Gerät hat einen Stand: *geprüft*, *ungeprüft* (aus Herstellerangaben) oder *angenommen* (allgemeines Modell). Mit „Stimmt so“ bestätigst du es einmal für alle Pläne. Anschlüsse ohne bekannte Lage stehen getrennt darunter, nichts wird geschätzt.

Die offenen Gerätedaten stammen von [EasySchematic](https://easyschematic.live), das sie zur freien Nutzung bereitstellt. Einzelne Einträge sind falsch, deshalb gelten alle als ungeprüft. Der Programmcode von STGPLN ist eigenständig.

## Grenzen

STGPLN rechnet keine Statik, keine Lichtstärken und keinen Schall. Traglasten und Stromanschlüsse prüft eine Fachkraft.

## Mehr

[Betrieb, Sicherung und Umzug](docs/betrieb.md) · [Claude verbinden](docs/claude.md) · [Aufbau des Programms](docs/entwicklung.md)
