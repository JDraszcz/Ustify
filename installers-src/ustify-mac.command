#!/bin/bash
# Installation de Ustify sur macOS.
# L'application ouvre le site en mode "app" : elle charge toujours la
# derniere version en ligne, donc les mises a jour sont automatiques.
URL="https://ustify-a27ea.web.app/"

CHROME="/Applications/Google Chrome.app"
EDGE="/Applications/Microsoft Edge.app"
SAFARI="/Applications/Safari.app"

if [ -d "$CHROME" ]; then
  open -na "Google Chrome" --args --app="$URL" --window-size=1280,800
elif [ -d "$EDGE" ]; then
  open -na "Microsoft Edge" --args --app="$URL" --window-size=1280,800
else
  open "$URL"
fi

# Raccourci sur le Bureau (ouvre l'app en mode fenetre dediée)
osascript <<EOF
tell application "Finder"
  try
    make alias file to POSIX file "/Applications/Google Chrome.app" at desktop with properties {name:"Ustify.command"}
  end try
end tell
EOF

echo "Ustify lance ! Mises a jour automatiques depuis $URL"
