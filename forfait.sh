#!/usr/bin/env bash
# Adapte le Cockpit à ton abonnement Claude.
#   /opt/cockpit/forfait.sh pro   ≈ 20 € : mode économe (Sonnet par défaut, conversations résumées plus tôt, moins d'IA de confort)
#   /opt/cockpit/forfait.sh max   ≈ 100 € et plus : Opus par défaut, plus de limites
#   /opt/cockpit/forfait.sh       dit où on en est
set -euo pipefail
CONF=/etc/cockpit/cockpit.env
set -a; . "$CONF"; set +a
COCKPIT_HOME="${COCKPIT_HOME:-/opt/cockpit}"; COCKPIT_ESPACE="${COCKPIT_ESPACE:-/root/espace-claude}"
SRC="$COCKPIT_HOME/cockpit/espace"
[ -f "$SRC/regles-pro.md" ] || { echo "Ce réglage demande la version 2 du Cockpit (METTRE-A-JOUR.md)."; exit 1; }
regles() {  # les règles d'économie vivent dans leur propre fichier : ton CLAUDE.md n'est jamais réécrit, il gagne seulement une ligne
  local f="$COCKPIT_ESPACE/regles-abonnement.md" md="$COCKPIT_ESPACE/CLAUDE.md"
  sed "s|__HOME__|$COCKPIT_HOME|g; s|__PRENOM__|${COCKPIT_PRENOM:-la personne}|g" "$SRC/regles-$1.md" > "$f.tmp" && mv "$f.tmp" "$f"
  [ -f "$md" ] && ! grep -q "regles-abonnement.md" "$md" && printf '\n## Abonnement Claude : ce qui passe avant le reste\n@%s\n' "$f" >> "$md"
  return 0
}
case "${1:-}" in
  "") echo "Abonnement réglé sur : ${COCKPIT_FORFAIT:-pro}"; exit 0 ;;
  --regles) regles "${COCKPIT_FORFAIT:-pro}"; exit 0 ;;
  pro|max) ;;
  *) sed -n 2,6p "$0"; exit 1 ;;
esac
if grep -q "^COCKPIT_FORFAIT=" "$CONF"; then sed -i "s|^COCKPIT_FORFAIT=.*|COCKPIT_FORFAIT=$1|" "$CONF"; else echo "COCKPIT_FORFAIT=$1" >> "$CONF"; fi
regles "$1"
systemctl restart cockpit-web dictee
echo "C'est réglé sur « $1 ». Recharge le Cockpit sur ton téléphone et ton ordinateur."
