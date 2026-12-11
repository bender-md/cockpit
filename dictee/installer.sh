#!/usr/bin/env bash
# Installe la dictée maison (appelé par le install.sh général, en root, idempotent).
#   installer.sh [--whisper-local]   (--whisper-local : ajoute Whisper small sur le serveur, secours sans Internet, ≈ 1 Go)
set -euo pipefail
ICI="$(cd "$(dirname "$0")" && pwd)"
[ -f /etc/cockpit/cockpit.env ] && set -a && . /etc/cockpit/cockpit.env && set +a
COCKPIT_HOME="${COCKPIT_HOME:-/opt/cockpit}"
COCKPIT_DATA="${COCKPIT_DATA:-/var/lib/cockpit}"
WHISPER=0; [ "${1:-}" = "--whisper-local" ] && WHISPER=1

echo "== Dictée : dépendances"
command -v ffmpeg >/dev/null || { apt-get update -qq && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq ffmpeg; }
command -v curl >/dev/null || DEBIAN_FRONTEND=noninteractive apt-get install -y -qq curl

echo "== Dictée : copie du code"
install -d "$COCKPIT_HOME/dictee/contexte" "$COCKPIT_HOME/raccourcis" "$COCKPIT_DATA/dictee/audios" "$COCKPIT_DATA/raccourcis" \
  "$COCKPIT_DATA/dictee/contexte/granola" "$COCKPIT_DATA/dictee/contexte/wispr"
install -m 644 "$ICI/serveur.py" "$COCKPIT_HOME/dictee/serveur.py"
install -m 755 "$ICI/verifier.sh" "$COCKPIT_HOME/dictee/verifier.sh"
install -m 755 "$ICI/contexte/construire.py" "$COCKPIT_HOME/dictee/contexte/construire.py"
install -m 644 "$ICI/contexte/LISEZ-MOI.md" "$ICI/contexte/PROMPT-MES-MOTS.md" "$COCKPIT_HOME/dictee/contexte/"
# contexte perso : un mes-mots.md modèle au premier passage seulement (ensuite c'est le sien : ne jamais l'écraser)
[ -f "$COCKPIT_DATA/dictee/contexte/mes-mots.md" ] || install -m 644 "$ICI/contexte/mes-mots.modele.md" "$COCKPIT_DATA/dictee/contexte/mes-mots.md"
RAC="$ICI/../raccourcis"
install -m 644 "$RAC/envoyer.cherri" "$COCKPIT_HOME/raccourcis/"
install -m 755 "$RAC/fabriquer.sh" "$RAC/signer.py" "$COCKPIT_HOME/raccourcis/"
# restes d'une ancienne version (raccourci « Dictée » retiré)
rm -f "$COCKPIT_HOME/raccourcis/dictee.cherri" "$COCKPIT_DATA/raccourcis/Dictée.shortcut"
# dictionnaire vide au premier passage seulement (il apprend ensuite des corrections : ne jamais l'écraser)
[ -f "$COCKPIT_DATA/dictee/dictionnaire.json" ] || install -m 644 "$ICI/dictionnaire.json" "$COCKPIT_DATA/dictee/dictionnaire.json"

if [ "$WHISPER" = 1 ]; then
  echo "== Dictée : Whisper local (faster-whisper, modèle small)"
  command -v python3 >/dev/null && python3 -c "import venv" 2>/dev/null || DEBIAN_FRONTEND=noninteractive apt-get install -y -qq python3-venv
  [ -x "$COCKPIT_HOME/.venv/bin/python" ] || python3 -m venv "$COCKPIT_HOME/.venv"
  "$COCKPIT_HOME/.venv/bin/pip" install -q faster-whisper numpy
  # télécharge le modèle une fois (sinon la première dictée de secours attendrait le téléchargement)
  HOME=/root "$COCKPIT_HOME/.venv/bin/python" -c "from faster_whisper import WhisperModel; WhisperModel('small', device='cpu', compute_type='int8')"
fi

echo "== Dictée : service"
install -m 644 "$ICI/systemd/dictee.service" /etc/systemd/system/dictee.service
systemctl daemon-reload
systemctl enable --now dictee.service
systemctl restart dictee.service

if [ -n "${COCKPIT_URL:-}" ]; then
  echo "== Raccourci Apple « Envoyer au Cockpit »"
  COCKPIT_DATA="$COCKPIT_DATA" bash "$COCKPIT_HOME/raccourcis/fabriquer.sh" "$COCKPIT_URL" "$COCKPIT_DATA/raccourcis" \
    || echo "ATTENTION : raccourci pas fabriqué (relancer : $COCKPIT_HOME/raccourcis/fabriquer.sh $COCKPIT_URL)"
else
  echo "ATTENTION : COCKPIT_URL absent de /etc/cockpit/cockpit.env : raccourci pas fabriqué"
fi
echo "Dictée installée. Contexte perso (facultatif) : voir $COCKPIT_HOME/dictee/contexte/LISEZ-MOI.md"
