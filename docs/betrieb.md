# Betrieb

[← Zurück zur Übersicht](../README.md)

## Domain zuerst festlegen

Freigabelinks und QR-Codes auf Kabeletiketten enthalten die Adresse aus `PUBLIC_URL`. Leg sie fest, bevor du die ersten Etiketten druckst. Ändert sie sich später, führen alte Etiketten ins Leere.

## Hinter einem vorhandenen Proxy

Läuft auf dem Server schon ein Proxy (etwa für RNTL) oder nutzt du den Reverse Proxy der Synology, nimm in der `.env` die Zeile `COMPOSE_PROFILES=https` heraus und wähle einen freien Port:

```ini
PUBLIC_URL=https://plan.example.de
APP_PORT=3010
# Nur wenn der Proxy auf einem anderen Gerät läuft:
# BIND=0.0.0.0
```

Der Proxy muss WebSockets für `/live` durchreichen und `X-Forwarded-For` setzen.

## Sicherung

Alles liegt im Volume `data`: die Datenbank `stgpln.db` und hochgeladene Lagepläne in `dateien/`. Einmal am Tag legt STGPLN eine Kopie der Datenbank in `sicherung/` ab und behält die letzten 30. Für eine Sicherung außer Haus kopierst du den ganzen Ordner:

```bash
docker compose cp stgpln:/data ./backup
```

Zurückspielen: Container stoppen, eine Datei aus `sicherung/` als `stgpln.db` ablegen, `stgpln.db-wal` und `stgpln.db-shm` löschen, starten.

## Aktualisieren

```bash
git pull && docker compose up -d --build
```

## Passwort vergessen

Wer verwaltet, erzeugt unter **Einstellungen → Team** einen Passwort-Link. Er gilt sieben Tage und nur einmal.

## Einstellungen in der `.env`

| Name | Bedeutung |
| --- | --- |
| `PUBLIC_URL` | Adresse, unter der STGPLN erreichbar ist |
| `DOMAIN` | Domain für das eigene Zertifikat |
| `APP_PORT`, `BIND` | Port und Schnittstelle auf dem Host |
