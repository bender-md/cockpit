#!/usr/bin/env bash
# Installe le Token Tracker du Cockpit (appelé par le install.sh général, en root ; on peut le relancer sans risque).
# Copie dans /opt/cockpit/jetons, pose jetons-web (page sur 127.0.0.1:$PORT_JETONS) et jetons-collecte (+ minuteur 2 min).
set -euo pipefail
ICI="$(cd "$(dirname "$0")" && pwd)"
[ "$(id -u)" = 0 ] || { echo "À lancer en root."; exit 1; }
[ -r /etc/cockpit/cockpit.env ] || { echo "/etc/cockpit/cockpit.env manque (il est créé par le install.sh général)."; exit 1; }
set -a; . /etc/cockpit/cockpit.env; set +a
HOME_C="${COCKPIT_HOME:-/opt/cockpit}"; DATA="${COCKPIT_DATA:-/var/lib/cockpit}"
DEST="$HOME_C/jetons"

echo "== Token Tracker : installation dans $DEST"
command -v python3 >/dev/null || { apt-get update -qq && apt-get install -y -qq python3; }
command -v tmux >/dev/null || { apt-get update -qq && apt-get install -y -qq tmux; }   # ajouter_compte.sh
python3 -c "import zoneinfo" 2>/dev/null || { apt-get install -y -qq tzdata; }

mkdir -p "$DEST/www" "$DATA/jetons"
chmod 700 "$DATA/jetons"
install -m 644 "$ICI/collecte.py" "$ICI/serveur.py" "$ICI/config.exemple.json" "$ICI/NOTES.md" "$DEST/"
install -m 755 "$ICI/ajouter_compte.sh" "$ICI/verifier.sh" "$DEST/"
cp -r "$ICI/www/." "$DEST/www/"
find "$DEST" -name '__pycache__' -prune -exec rm -rf {} +

# les services lisent /opt/cockpit/jetons : si COCKPIT_HOME est ailleurs, on corrige le chemin
for u in jetons-web.service jetons-collecte.service jetons-collecte.timer; do
  sed "s|/opt/cockpit/jetons|$DEST|g" "$ICI/systemd/$u" > "/etc/systemd/system/$u"
done
systemctl daemon-reload
systemctl enable --now jetons-web.service jetons-collecte.timer
systemctl restart jetons-web.service
systemctl start --no-block jetons-collecte.service   # 1re collecte tout de suite (≈ 1 min selon l'historique)
echo "== Token Tracker installé : http://127.0.0.1:${PORT_JETONS:-9130}/ (dans le Cockpit : /jetons/)"
