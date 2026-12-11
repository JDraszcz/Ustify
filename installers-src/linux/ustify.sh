#!/bin/bash
# Lance Ustify en mode application (fenetre dediée).
# L'app charge toujours la derniere version du site : mises a jour auto.
URL="https://ustify-a27ea.web.app/"
DIR="$(cd "$(dirname "$0")" && pwd)"

BIN=""
for c in google-chrome google-chrome-stable chromium chromium-browser microsoft-edge; do
  if command -v "$c" >/dev/null 2>&1; then BIN="$c"; break; fi
done

if [ -n "$BIN" ]; then
  exec "$BIN" --app="$URL" --window-size=1280,800
else
  exec xdg-open "$URL"
fi
