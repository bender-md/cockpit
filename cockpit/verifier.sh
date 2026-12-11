#!/usr/bin/env bash
# Vérifie le Cockpit installé : sortie 0 si tout va bien, sinon dit en français ce qui manque.
[ -f /etc/cockpit/cockpit.env ] && set -a && . /etc/cockpit/cockpit.env && set +a
COCKPIT_HOME="${COCKPIT_HOME:-/opt/cockpit}"; COCKPIT_DATA="${COCKPIT_DATA:-/var/lib/cockpit}"
PORT="${PORT_COCKPIT:-9131}"; CLAUDE_VRAI="${CLAUDE_VRAI:-/root/.local/bin/claude}"
ko=0
pb(){ echo "✗ $*"; ko=1; }
ok(){ echo "✓ $*"; }

[ -f /etc/cockpit/cockpit.env ] && ok "réglages /etc/cockpit/cockpit.env" || pb "/etc/cockpit/cockpit.env manque (relance install.sh)"
[ -n "${COCKPIT_PRENOM:-}" ] || echo "  (COCKPIT_PRENOM vide : le Cockpit dira « Bonjour , … »)"
[ -f "$COCKPIT_HOME/cockpit/serveur.py" ] && [ -x "$COCKPIT_HOME/claude/bin/claude" ] && ok "code dans $COCKPIT_HOME" || pb "code absent de $COCKPIT_HOME (relance cockpit/installer.sh)"
[ -x "$CLAUDE_VRAI" ] && ok "Claude Code : $CLAUDE_VRAI" || pb "Claude Code introuvable en $CLAUDE_VRAI (curl -fsSL https://claude.ai/install.sh | bash)"
if [ -x "$CLAUDE_VRAI" ]; then
  if [ -f /root/.claude/.credentials.json ] || [ -f /root/.claude/.jeton-long ] || [ -s "$COCKPIT_DATA/comptes/comptes.json" ]; then
    ok "compte Claude connecté"
  else
    pb "aucun compte Claude connecté (étape 5 du guide : jetons/ajouter_compte.sh jeton \"Mon compte\")"
  fi
fi
systemctl is-active -q cockpit-web && ok "service cockpit-web actif" || pb "cockpit-web arrêté (journalctl -u cockpit-web -n 30)"
systemctl is-active -q cockpit-collecte.timer && ok "minuteur cockpit-collecte actif" || pb "cockpit-collecte.timer arrêté (systemctl enable --now cockpit-collecte.timer)"
code=$(curl -s -o /dev/null -w "%{http_code}" "http://127.0.0.1:$PORT/" || true)
[ "$code" = 200 ] && ok "la page répond sur 127.0.0.1:$PORT" || pb "la page ne répond pas sur 127.0.0.1:$PORT (code $code)"
curl -s "http://127.0.0.1:$PORT/data.json" | grep -q '"machine": {' && ok "mesures du serveur (data.json)" || pb "pas encore de mesures (systemctl start cockpit-collecte.service)"
curl -s "http://127.0.0.1:$PORT/claude/etat" | grep -q '"comptes"' && ok "écran Claude (/claude/etat)" || pb "/claude/etat ne répond pas"
systemctl is-active -q cockpit-modeles.timer && ok "minuteur cockpit-modeles actif (liste des modèles)" || echo "  (cockpit-modeles.timer arrêté : la liste intégrée des modèles sert)"
for t in cockpit-vitesse.timer cockpit-dossiers.timer; do
  systemctl is-active -q $t || echo "  ($t arrêté : la page Serveur n'aura pas la vitesse Internet ou la place prise — systemctl enable --now $t)"
done
if [ -f /etc/cockpit/sauvegarde.env ]; then
  systemctl is-active -q cockpit-sauvegarde.timer && ok "sauvegarde vers Google Drive activée" || pb "sauvegarde activée mais minuteur arrêté (systemctl enable --now cockpit-sauvegarde.timer)"
else
  echo "  (sauvegarde vers Google Drive pas activée : option, cockpit/sauvegarde/activer.sh)"
fi
for p in jetons dictee; do
  c=$(curl -s -o /dev/null -w "%{http_code}" "http://127.0.0.1:$PORT/$p/" || true)
  [ "$c" = 502 ] && echo "  (/$p/ : le service n'est pas lancé — module $p)"
done
[ "$ko" = 0 ] && echo "Tout va bien." || echo "Il reste des points à régler (✗ ci-dessus)."
exit $ko
