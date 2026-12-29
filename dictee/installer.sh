#!/usr/bin/env bash
# Installe la dictée maison (appelé par le install.sh général, en root, idempotent).
# La dictée marche sans clé grâce à Parakeet, gardé chaud sur le serveur (≈ 1 Go de disque, 6 Go de mémoire au moins). S'il ne peut
# pas être installé, l'installation continue et le dit : la dictée passe alors par Groq si GROQ_API_KEY est posée.
#   installer.sh   (l'ancienne option --whisper-local est acceptée et ignorée : Parakeet remplace Whisper)
set -euo pipefail
ICI="$(cd "$(dirname "$0")" && pwd)"
[ -f /etc/cockpit/cockpit.env ] && set -a && . /etc/cockpit/cockpit.env && set +a
COCKPIT_HOME="${COCKPIT_HOME:-/opt/cockpit}"
COCKPIT_DATA="${COCKPIT_DATA:-/var/lib/cockpit}"

echo "== Dictée : dépendances"
command -v ffmpeg >/dev/null || { apt-get update -qq && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq ffmpeg; }
command -v curl >/dev/null || DEBIAN_FRONTEND=noninteractive apt-get install -y -qq curl

echo "== Dictée : copie du code"
install -d "$COCKPIT_HOME/dictee/contexte" "$COCKPIT_HOME/dictee/local" "$COCKPIT_HOME/raccourcis" "$COCKPIT_DATA/dictee/audios" "$COCKPIT_DATA/raccourcis" \
  "$COCKPIT_DATA/dictee/contexte/granola" "$COCKPIT_DATA/dictee/contexte/wispr"
install -m 644 "$ICI/serveur.py" "$COCKPIT_HOME/dictee/serveur.py"
install -m 644 "$ICI/local/moteur.py" "$ICI/local/modele.py" "$ICI/local/exigences.txt" "$COCKPIT_HOME/dictee/local/"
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

installer_parakeet() {  # chaque étape ratée : une ligne claire, puis on continue sans lui
  local mem libre py="$COCKPIT_HOME/.venv/bin/python" modele="$COCKPIT_DATA/dictee/parakeet" port="${PORT_DICTEE_LOCAL:-9152}"
  mem=$(awk '/^MemTotal/{print int($2/1024)}' /proc/meminfo)
  if [ "$mem" -lt 5500 ]; then  # un serveur vendu « 6 Go » en montre ≈ 5 800
    echo "Dictée sur le serveur : pas installée, il a $mem Mo de mémoire et il en faut 6 Go."; return 1
  fi
  if ! python3 "$ICI/local/modele.py" "$modele" --verifier >/dev/null 2>&1; then
    libre=$(df -Pm "$COCKPIT_DATA" | awk 'NR==2{print $4}')
    if [ "$libre" -lt 2000 ]; then echo "Dictée sur le serveur : pas installée, il reste $libre Mo de disque et il en faut 2 000."; return 1; fi
  fi
  if ! python3 -c 'import sys; sys.exit(sys.version_info < (3, 12))'; then
    echo "Dictée sur le serveur : pas installée, il faut Python 3.12 ou plus récent (Ubuntu 24.04)."; return 1
  fi
  if [ ! -x "$COCKPIT_HOME/.venv/bin/pip" ]; then
    python3 -c "import ensurepip" 2>/dev/null || { apt-get update -qq; DEBIAN_FRONTEND=noninteractive apt-get install -y -qq python3-venv; }
    python3 -m venv "$COCKPIT_HOME/.venv" || { echo "Dictée sur le serveur : environnement Python impossible à créer."; return 1; }
  fi
  "$py" -m pip install -q --disable-pip-version-check --only-binary :all: -r "$ICI/local/exigences.txt" \
    || { echo "Dictée sur le serveur : ses bibliothèques Python n'ont pas pu être installées."; return 1; }
  echo "Modèle de dictée : téléchargement (660 Mo la première fois)"
  python3 "$ICI/local/modele.py" "$modele" || { echo "Dictée sur le serveur : modèle pas téléchargé."; return 1; }
  # quelques secondes de français, entendues avant chaque dictée : sans elles, Parakeet se trompe plus et peut basculer en anglais
  if [ ! -s "$modele/amorce.wav" ]; then
    command -v espeak-ng >/dev/null || DEBIAN_FRONTEND=noninteractive apt-get install -y -qq espeak-ng || true
    bash "$ICI/local/amorce.sh" "$modele/amorce.wav" || echo "ATTENTION : amorce française pas fabriquée (la dictée marche, un peu moins juste)."
  fi
  install -m 644 "$ICI/systemd/dictee-local.service" /etc/systemd/system/dictee-local.service
  systemctl daemon-reload
  systemctl enable -q dictee-local.service && systemctl restart dictee-local.service || { echo "Dictée sur le serveur : le service ne démarre pas."; return 1; }
  for _ in $(seq 60); do
    curl -fsS -m 2 "http://127.0.0.1:$port/sante" 2>/dev/null | grep -q '"pret": true' && { echo "Dictée sur le serveur : prête, sans clé et sans limite."; return 0; }
    sleep 1
  done
  echo "Dictée sur le serveur : installée mais pas encore prête (journalctl -u dictee-local -n 30)."; return 1
}
echo "== Dictée : moteur du serveur (Parakeet)"
if ! installer_parakeet; then
  [ -n "${GROQ_API_KEY:-}" ] || ! grep -qs '^GROQ_API_KEY=.' /etc/cockpit/secrets.env || GROQ_API_KEY=posee
  if [ -n "${GROQ_API_KEY:-}" ]; then echo "  La dictée passe par Groq en attendant. Pour réessayer : relancer dictee/installer.sh"
  else echo "ATTENTION : la dictée ne marchera pas sans une clé gratuite GROQ_API_KEY (console.groq.com) dans /etc/cockpit/secrets.env, ou relancer dictee/installer.sh"; fi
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
