#!/usr/bin/env bash
# Installe tout le Cockpit Kit sur un VPS Ubuntu/Debian, en root. On peut le relancer sans risque (rien n'est écrasé dans les données).
#
#   ./install.sh --prenom "Alex" [--url https://machine.tailnet.ts.net] [--forfait pro|max]
#   --forfait : ton abonnement Claude. pro (≈ 20 €, mode économe) ou max (≈ 100 € et plus). Se change plus tard : /opt/cockpit/forfait.sh
#   ./install.sh --verifier            (ne change rien : vérifie seulement)
#
# Les clés d'API (facultatives) se donnent par l'environnement, jamais en argument (elles finiraient dans l'historique) :
#   GROQ_API_KEY=… GOOGLE_API_KEY=… ./install.sh --prenom …
# Le guide INSTALLER-AVEC-CLAUDE.md explique à Claude dans quel ordre tout faire.
set -euo pipefail
KIT="$(cd "$(dirname "$0")" && pwd)"
CONF=/etc/cockpit/cockpit.env
SECRETS=/etc/cockpit/secrets.env
PRENOM=""; URL=""; FORFAIT=""; VERIF=0
while [ $# -gt 0 ]; do
  case "$1" in
    --prenom) PRENOM="$2"; shift 2 ;;
    --url) URL="${2%/}"; shift 2 ;;
    --forfait) FORFAIT="$2"; shift 2; case "$FORFAIT" in pro|max) ;; *) echo "--forfait : pro ou max"; exit 1 ;; esac ;;
    --whisper-local) shift ;;  # ancienne option : la dictée du serveur est installée d'office
    --verifier) VERIF=1; shift ;;
    -h|--help) sed -n 2,11p "$0"; exit 0 ;;
    *) echo "Option inconnue : $1"; exit 1 ;;
  esac
done

verifier() {
  local ko=0
  echo; echo "== Vérification"
  for v in /opt/cockpit/cockpit/verifier.sh /opt/cockpit/jetons/verifier.sh /opt/cockpit/dictee/verifier.sh; do
    if [ -x "$v" ]; then "$v" || ko=1; else echo "✗ $v absent (module pas installé)"; ko=1; fi
  done
  if command -v tailscale >/dev/null && tailscale serve status 2>/dev/null | grep -q "127.0.0.1:${PORT_COCKPIT:-9131}"; then
    echo "✓ Tailscale publie le Cockpit"
  else
    echo "✗ Tailscale ne publie pas encore le Cockpit (étape Tailscale du guide)"; ko=1
  fi
  [ $ko = 0 ] && echo "== Tout est bon." || echo "== Il reste des points ✗ ci-dessus."
  return $ko
}

[ "$(id -u)" = 0 ] || { echo "À lancer en root (sudo -i)."; exit 1; }
if [ $VERIF = 1 ]; then [ -f "$CONF" ] && set -a && . "$CONF" && set +a; verifier; exit $?; fi
command -v apt-get >/dev/null || { echo "Ce kit vise Ubuntu ou Debian (apt-get introuvable)."; exit 1; }
command -v systemctl >/dev/null && [ -d /run/systemd/system ] || { echo "systemd est nécessaire (VPS classique)."; exit 1; }

echo "== Paquets de base"
export DEBIAN_FRONTEND=noninteractive
manque=""
for p in python3 curl tmux ffmpeg git; do command -v $p >/dev/null || manque="$manque $p"; done
command -v pdftotext >/dev/null || manque="$manque poppler-utils"  # titre d'un PDF reçu sans nom
python3 -c "import zoneinfo" 2>/dev/null || manque="$manque tzdata"
[ -n "$manque" ] && { apt-get update -qq; apt-get install -y -qq $manque; }

# adresse : celle donnée, sinon celle de Tailscale si la machine est déjà reliée
if [ -z "$URL" ] && command -v tailscale >/dev/null; then
  nom=$(tailscale status --json 2>/dev/null | python3 -c "import json,sys; print(json.load(sys.stdin)['Self']['DNSName'].rstrip('.'))" 2>/dev/null || true)
  [ -n "$nom" ] && URL="https://$nom"
fi

echo "== Réglages ($CONF)"
mkdir -p /etc/cockpit; chmod 755 /etc/cockpit
if [ ! -f "$CONF" ]; then
  cat > "$CONF" <<EOF
COCKPIT_HOME=/opt/cockpit
COCKPIT_DATA=/var/lib/cockpit
COCKPIT_ESPACE=/root/espace-claude
COCKPIT_URL=$URL
COCKPIT_PRENOM=$PRENOM
PORT_COCKPIT=9131
PORT_JETONS=9130
PORT_DICTEE=9151
CLAUDE_BIN=/opt/cockpit/claude/bin/claude
CLAUDE_VRAI=/root/.local/bin/claude
EOF
fi
# une valeur donnée en argument remplace l'ancienne
regler() { grep -q "^$1=" "$CONF" && sed -i "s|^$1=.*|$1=$2|" "$CONF" || echo "$1=$2" >> "$CONF"; }
[ -n "$PRENOM" ] && regler COCKPIT_PRENOM "$PRENOM"
[ -n "$URL" ] && regler COCKPIT_URL "$URL"
if [ -z "$FORFAIT" ] && ! grep -q "^COCKPIT_FORFAIT=" "$CONF"; then  # pas dit : pro, sauf si plusieurs comptes tournent déjà
  n=$(python3 -c "import json;print(len(json.load(open('/var/lib/cockpit/comptes/comptes.json'))['comptes']))" 2>/dev/null || echo 1)
  if [ "$n" -gt 1 ]; then FORFAIT=max; else FORFAIT=pro; fi
fi
[ -n "$FORFAIT" ] && regler COCKPIT_FORFAIT "$FORFAIT"
touch "$SECRETS"; chmod 600 "$SECRETS"
secret() { [ -n "${2:-}" ] || return 0; grep -q "^$1=" "$SECRETS" && sed -i "s|^$1=.*|$1=$2|" "$SECRETS" || echo "$1=$2" >> "$SECRETS"; echo "  $1 enregistrée"; }
secret GROQ_API_KEY "${GROQ_API_KEY:-}"
secret GOOGLE_API_KEY "${GOOGLE_API_KEY:-}"
secret GRANOLA_API_KEY "${GRANOLA_API_KEY:-}"
set -a; . "$CONF"; set +a
[ -n "${COCKPIT_PRENOM:-}" ] || echo "⚠ Prénom vide : relance avec --prenom \"…\""

if [ ! -x "${CLAUDE_VRAI:-/root/.local/bin/claude}" ]; then
  echo "== Claude Code absent : installation officielle"
  curl -fsSL https://claude.ai/install.sh | bash
fi

echo "== Modules"
bash "$KIT/cockpit/installer.sh"
bash "$KIT/jetons/installer.sh"
bash "$KIT/dictee/installer.sh"
install -m 755 "$KIT/forfait.sh" "$COCKPIT_HOME/forfait.sh"
"$COCKPIT_HOME/forfait.sh" --regles "$KIT"
git -C "$KIT" rev-parse HEAD > "$COCKPIT_HOME/version-kit" 2>/dev/null || rm -f "$COCKPIT_HOME/version-kit"  # sert à mettre-a-jour.py

if command -v tailscale >/dev/null && tailscale status >/dev/null 2>&1; then
  echo "== Tailscale : le Cockpit sur https (tailnet seulement)"
  tailscale serve --bg --https=443 "http://127.0.0.1:${PORT_COCKPIT:-9131}" >/dev/null || echo "⚠ tailscale serve a échoué (HTTPS activé dans la console Tailscale ?)"
fi

systemctl start cockpit-collecte.service 2>/dev/null || true  # la page VPS voit tout de suite les services qui viennent de démarrer
verifier || true
echo
echo "Abonnement Claude : $(grep -oP "^COCKPIT_FORFAIT=\K.*" "$CONF")"
echo "Adresse du Cockpit : ${COCKPIT_URL:-(pas encore : relier Tailscale puis relancer ./install.sh)}"
