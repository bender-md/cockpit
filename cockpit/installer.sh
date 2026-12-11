#!/usr/bin/env bash
# Installe le Cockpit (écran Claude + suivi du serveur + cadre Jetons) et l'enveloppe claude/ (rotation des comptes).
# Appelé par le install.sh général, en root. Idempotent : peut être relancé sans rien casser (les données restent).
set -euo pipefail
ICI="$(cd "$(dirname "$0")" && pwd)"
KIT="$(dirname "$ICI")"
[ "$(id -u)" = 0 ] || { echo "À lancer en root."; exit 1; }

# réglages (fichier commun écrit par install.sh ; valeurs par défaut sinon)
CONF="${COCKPIT_ENV:-/etc/cockpit/cockpit.env}"
[ -f "$CONF" ] && set -a && . "$CONF" && set +a
COCKPIT_HOME="${COCKPIT_HOME:-/opt/cockpit}"
COCKPIT_DATA="${COCKPIT_DATA:-/var/lib/cockpit}"
COCKPIT_ESPACE="${COCKPIT_ESPACE:-/root/espace-claude}"
COCKPIT_PRENOM="${COCKPIT_PRENOM:-}"
CLAUDE_VRAI="${CLAUDE_VRAI:-/root/.local/bin/claude}"
if [ ! -f "$CONF" ]; then
  echo "⚠ $CONF absent : je le crée avec les valeurs par défaut (à compléter : COCKPIT_URL, COCKPIT_PRENOM)."
  mkdir -p "$(dirname "$CONF")"
  cat > "$CONF" <<CONF
COCKPIT_HOME=$COCKPIT_HOME
COCKPIT_DATA=$COCKPIT_DATA
COCKPIT_ESPACE=$COCKPIT_ESPACE
COCKPIT_URL=
COCKPIT_PRENOM=$COCKPIT_PRENOM
PORT_COCKPIT=9131
PORT_JETONS=9130
PORT_DICTEE=9151
CLAUDE_BIN=$COCKPIT_HOME/claude/bin/claude
CLAUDE_VRAI=$CLAUDE_VRAI
CONF
fi

echo "→ paquets"
export DEBIAN_FRONTEND=noninteractive
paquets=""
command -v python3 >/dev/null || paquets="$paquets python3"
[ -n "$paquets" ] && { apt-get update -qq && apt-get install -y -qq $paquets; }

echo "→ code dans $COCKPIT_HOME"
mkdir -p "$COCKPIT_HOME"
for m in cockpit claude; do
  rm -rf "$COCKPIT_HOME/$m.nouveau"
  cp -a "$KIT/$m" "$COCKPIT_HOME/$m.nouveau"
  find "$COCKPIT_HOME/$m.nouveau" -name __pycache__ -prune -exec rm -rf {} +
  rm -rf "$COCKPIT_HOME/$m"
  mv "$COCKPIT_HOME/$m.nouveau" "$COCKPIT_HOME/$m"
done
chmod +x "$COCKPIT_HOME/claude/bin/claude" "$COCKPIT_HOME/claude/"*.py "$COCKPIT_HOME/cockpit/"*.py

echo "→ données dans $COCKPIT_DATA"
mkdir -p "$COCKPIT_DATA"/{convs,corbeille,partages/pris,historique,sessions,captures}
mkdir -p "$COCKPIT_DATA/comptes" && chmod 700 "$COCKPIT_DATA/comptes"

echo "→ dossier de travail de Claude : $COCKPIT_ESPACE"
mkdir -p "$COCKPIT_ESPACE"
if [ ! -s "$COCKPIT_ESPACE/CLAUDE.md" ]; then
  sed -e "s|__PRENOM__|${COCKPIT_PRENOM:-toi}|g" -e "s|__HOME__|$COCKPIT_HOME|g" -e "s|__DATA__|$COCKPIT_DATA|g" -e "s|__PORT__|${PORT_COCKPIT:-9131}|g" \
      "$ICI/espace/CLAUDE.md" > "$COCKPIT_ESPACE/CLAUDE.md.tmp" && mv "$COCKPIT_ESPACE/CLAUDE.md.tmp" "$COCKPIT_ESPACE/CLAUDE.md"
else
  echo "  (CLAUDE.md déjà là : gardé tel quel)"
fi

if [ "${SANS_SERVICES:-}" = 1 ]; then echo "(SANS_SERVICES=1 : services non posés — essai)"; exit 0; fi
echo "→ services"
cp "$ICI"/systemd/cockpit-web.service "$ICI"/systemd/cockpit-collecte.service "$ICI"/systemd/cockpit-collecte.timer \
   "$ICI"/systemd/cockpit-modeles.service "$ICI"/systemd/cockpit-modeles.timer /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now cockpit-collecte.timer >/dev/null
systemctl start cockpit-collecte.service || true
# liste des modèles Claude (menu de l'écran Claude) : toutes les 3 h ; en échec tant qu'aucun compte n'est connecté (sans gravité)
systemctl enable --now cockpit-modeles.timer >/dev/null
systemctl start --no-block cockpit-modeles.service || true
# page Serveur : vitesse Internet (toutes les 6 h) et place prise par les dossiers (chaque nuit)
cp "$ICI"/systemd/cockpit-vitesse.service "$ICI"/systemd/cockpit-vitesse.timer \
   "$ICI"/systemd/cockpit-dossiers.service "$ICI"/systemd/cockpit-dossiers.timer /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now cockpit-vitesse.timer cockpit-dossiers.timer >/dev/null
systemctl start --no-block cockpit-dossiers.service || true
# sauvegarde chiffrée vers Google Drive : OPTION, pas activée ici (cockpit/sauvegarde/activer.sh, voir sauvegarde/LISEZ-MOI.md)
chmod +x "$COCKPIT_HOME/cockpit/sauvegarde/"*.sh
systemctl enable cockpit-web.service >/dev/null
systemctl restart cockpit-web.service

echo "✓ Cockpit installé (127.0.0.1:${PORT_COCKPIT:-9131}). Vérifier : $ICI/verifier.sh"
