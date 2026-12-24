#!/bin/sh
# Legt die .env an. Eine vorhandene .env bleibt unangetastet.
set -eu
cd "$(dirname "$0")"
[ ! -f .env ] || { echo "Es gibt schon eine .env. Nichts geändert."; exit 0; }
d="${1:-}"; [ -n "$d" ] || { printf 'Domain, zum Beispiel plan.lndnr.studio (leer = nur auf diesem Rechner): '; read -r d; }
umask 077
case "$d" in
  ""|lokal) printf 'PUBLIC_URL=http://localhost:3000\n' > .env ;;
  *) printf 'DOMAIN=%s\nPUBLIC_URL=https://%s\nCOMPOSE_PROFILES=https\n' "$d" "$d" > .env ;;
esac
echo "Fertig. Als Nächstes:  docker compose up -d --build"
echo "Den Einrichtungscode zeigt danach:  docker compose logs stgpln"
