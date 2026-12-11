#!/bin/bash
# Active la sauvegarde chiffrée du serveur vers Google Drive (OPTION, désactivée à l'installation du Cockpit).
#
# Ce que ça pose (en root, idempotent : on peut le relancer) :
#   - restic (chiffrement, ne renvoie que ce qui a changé) et rclone (accès à Google Drive) ;
#   - un accès rclone nommé « drive », limité aux fichiers que rclone crée lui-même (scope drive.file) ;
#   - un dépôt restic dans le dossier Drive « Sauvegarde-cockpit », chiffré par une clé aléatoire gardée dans
#     /etc/cockpit/sauvegarde.cle (chmod 600) ; réglages dans /etc/cockpit/sauvegarde.env (chmod 600) ;
#   - le service + minuteur cockpit-sauvegarde : chaque nuit vers 3 h 30, garde 14 jours, 8 semaines, 6 mois.
# La page Serveur du Cockpit montre ensuite la dernière sauvegarde et un bouton « Sauvegarder maintenant ».
#
# Mode d'emploi (pour Claude, qui le lance quand l'utilisateur le demande) :
#   1. sauvegarde/activer.sh etat           → dit ce qui manque.
#   2. Accès Google Drive, sans navigateur sur le serveur (rclone ne fournit plus d'accès Google commun en 2026 :
#      il faut un « identifiant client » à soi, gratuit, 5 minutes). Guider l'utilisateur pas à pas :
#      a. https://console.cloud.google.com/ → en haut, « Nouveau projet » → nom « Sauvegarde serveur » → Créer.
#      b. Menu « API et services » → « Bibliothèque » → chercher « Google Drive API » → Activer.
#      c. « API et services » → « Écran de consentement OAuth » (Google Auth Platform) : type « Externe », nom de l'appli
#         « Sauvegarde serveur », son adresse e-mail (assistance et contact) → Enregistrer. Dans « Accès aux données »,
#         ajouter le champ d'application …/auth/drive.file. Dans « Audience » : « Publier l'application » (sinon l'accès
#         expire au bout de 7 jours ; l'avertissement « appli non validée » est normal : c'est la sienne).
#      d. « Identifiants » (Clients) → « Créer un identifiant » → « ID client OAuth » → type « Application de bureau »
#         → Créer : copier l'ID client (…apps.googleusercontent.com) et le code secret du client.
#      e. Sur le serveur : sauvegarde/activer.sh client '<ID client>' '<code secret>'
#         → affiche la commande `rclone authorize "drive" "…"` à faire taper sur SON ordinateur
#         (Mac : `brew install rclone` d'abord, ou https://rclone.org/downloads/). Le navigateur s'ouvre, il choisit son compte
#         Google, accepte (« Paramètres avancés → Accéder à Sauvegarde serveur » si Google avertit) ; le Terminal affiche un bloc
#         {"access_token":…} entre deux lignes « ---> » / « <--- » : il le copie et te le colle.
#      f. printf '%s' '<le bloc collé>' | sauvegarde/activer.sh jeton
#      (ne jamais réafficher l'ID secret ni ce bloc dans la conversation : ce sont des secrets).
#   3. sauvegarde/activer.sh                → installe, crée le dépôt, pose le minuteur, fait un essai de connexion.
#      Option : --premiere  lance tout de suite la première sauvegarde (en arrière-plan, unité cockpit-sauvegarde).
#      Option : --dossier NOM  autre dossier Drive que « Sauvegarde-cockpit ».
#   4. Dire à l'utilisateur de garder une copie de la clé HORS du serveur (sans elle, la sauvegarde est illisible) :
#      il tape lui-même `cat /etc/cockpit/sauvegarde.cle` dans un terminal et la range dans son gestionnaire de mots de passe.
#      Claude ne l'affiche jamais.
#   sauvegarde/activer.sh desactiver        → arrête le minuteur et met les réglages de côté (rien n'est effacé sur le Drive).
#
# Récupérer : voir LISEZ-MOI.md (restic snapshots / restic restore).
set -euo pipefail
ICI="$(cd "$(dirname "$0")" && pwd)"
[ "$(id -u)" = 0 ] || { echo "À lancer en root."; exit 1; }
[ -f /etc/cockpit/cockpit.env ] && set -a && . /etc/cockpit/cockpit.env && set +a
export HOME=/root
ENV=/etc/cockpit/sauvegarde.env
CLE=/etc/cockpit/sauvegarde.cle
CLIENT=/etc/cockpit/sauvegarde-google.json   # ID client Google de l'utilisateur (chmod 600)
DOSSIER_DRIVE="Sauvegarde-cockpit"
PREMIERE=0
ACTION="${1:-activer}"
case "$ACTION" in --*) ACTION=activer ;; esac
ARG2="${2:-}"; ARG3="${3:-}"
while [ $# -gt 0 ]; do
  case "$1" in
    --premiere) PREMIERE=1 ;;
    --dossier) shift; DOSSIER_DRIVE="${1:?nom de dossier manquant}" ;;
  esac
  shift || true
done
blob() {  # le 2e argument de « rclone authorize » : {client_id, client_secret, scope} en base64
  python3 -c "import json,base64,sys; d=json.load(open(sys.argv[1])); print(base64.urlsafe_b64encode(json.dumps({'client_id':d['client_id'],'client_secret':d['client_secret'],'scope':'drive.file'},separators=(',',':')).encode()).decode().rstrip('='))" "$CLIENT"
}
a_remote() { command -v rclone >/dev/null && rclone listremotes 2>/dev/null | grep -qx "drive:"; }

installer_outils() {
  export DEBIAN_FRONTEND=noninteractive
  manque=""
  command -v restic >/dev/null || manque="$manque restic"
  command -v rclone >/dev/null || manque="$manque rclone"
  if [ -n "$manque" ]; then
    echo "→ installation :$manque"
    apt-get update -qq && apt-get install -y -qq $manque
  fi
  restic self-update >/dev/null 2>&1 || true   # la version apt peut être ancienne ; sans effet si restic vient d'apt sans self-update
}

case "$ACTION" in
  etat)
    command -v restic >/dev/null && echo "✓ restic installé" || echo "✗ restic pas installé (activer.sh l'installe)"
    command -v rclone >/dev/null && echo "✓ rclone installé" || echo "✗ rclone pas installé (activer.sh l'installe)"
    [ -s "$CLIENT" ] && echo "✓ identifiant client Google enregistré" || echo "✗ identifiant client Google pas enregistré (étape 2 a-e)"
    a_remote && echo "✓ accès Google Drive « drive » configuré" || echo "✗ accès Google Drive pas configuré (étape 2 du mode d'emploi en tête de ce fichier)"
    [ -f "$ENV" ] && echo "✓ sauvegarde activée ($ENV)" || echo "✗ sauvegarde pas activée"
    systemctl is-enabled -q cockpit-sauvegarde.timer 2>/dev/null && echo "✓ minuteur de nuit actif" || echo "✗ minuteur de nuit pas posé"
    exit 0 ;;
  client)
    [ -n "$ARG2" ] && [ -n "$ARG3" ] || { echo "Usage : activer.sh client '<ID client>' '<code secret>'"; exit 1; }
    case "$ARG2" in *.apps.googleusercontent.com) ;; *) echo "✗ L'ID client finit par .apps.googleusercontent.com"; exit 1 ;; esac
    mkdir -p /etc/cockpit; umask 077
    python3 -c "import json,sys; json.dump({'client_id':sys.argv[1],'client_secret':sys.argv[2]}, open(sys.argv[3],'w'))" "$ARG2" "$ARG3" "$CLIENT"
    umask 022; chmod 600 "$CLIENT"
    echo "✓ Identifiant client enregistré. Sur ton ordinateur, dans le Terminal (rclone installé) :"
    echo "  rclone authorize \"drive\" \"$(blob)\""
    exit 0 ;;
  jeton)
    installer_outils
    [ -s "$CLIENT" ] || { echo "✗ Enregistre d'abord l'identifiant client : activer.sh client '<ID>' '<secret>'"; exit 1; }
    jeton="$(cat)"
    jeton="$(printf '%s' "$jeton" | tr -d '\r' | sed -n '/{/,/}/p' | tr -d '\n')"
    printf '%s' "$jeton" | python3 -c "import json,sys; d=json.load(sys.stdin); assert d.get('access_token') or d.get('refresh_token')" 2>/dev/null \
      || { echo "✗ Ce n'est pas le bloc {\"access_token\": …} affiché par rclone authorize."; exit 1; }
    rclone config delete drive >/dev/null 2>&1 || true
    cid="$(python3 -c "import json; print(json.load(open('$CLIENT'))['client_id'])")"
    csec="$(python3 -c "import json; print(json.load(open('$CLIENT'))['client_secret'])")"
    rclone config create drive drive client_id="$cid" client_secret="$csec" scope=drive.file token="$jeton" config_is_local=false --non-interactive >/dev/null
    rclone lsd drive: >/dev/null && echo "✓ Accès Google Drive enregistré (remote « drive »)." || { echo "✗ Google Drive refuse l'accès : refais rclone authorize."; exit 1; }
    exit 0 ;;
  desactiver)
    systemctl disable --now cockpit-sauvegarde.timer >/dev/null 2>&1 || true
    [ -f "$ENV" ] && mv "$ENV" "$ENV.desactive" && echo "✓ Sauvegarde désactivée (réglages gardés dans $ENV.desactive, rien n'est effacé sur le Drive)."
    exit 0 ;;
  activer) ;;
  *) echo "Usage : activer.sh [etat | client ID SECRET | jeton | desactiver | --premiere | --dossier NOM]"; exit 1 ;;
esac

installer_outils
if ! a_remote; then
  echo "✗ L'accès Google Drive n'est pas encore configuré."
  echo "  Suis l'étape 2 en tête de ce fichier : activer.sh client '<ID>' '<secret>', rclone authorize sur ton ordinateur,"
  echo "  puis : printf '%s' '<bloc>' | $0 jeton"
  exit 2
fi

mkdir -p /etc/cockpit
if [ ! -s "$CLE" ]; then
  echo "→ clé de chiffrement aléatoire dans $CLE"
  umask 077; head -c 48 /dev/urandom | base64 | tr -d '\n=' > "$CLE"; umask 022
fi
chmod 600 "$CLE"
if [ -f "$ENV.desactive" ] && [ ! -f "$ENV" ]; then mv "$ENV.desactive" "$ENV"; fi
if [ ! -f "$ENV" ]; then
  cat > "$ENV" <<CONF
# Sauvegarde chiffrée vers Google Drive (écrit par cockpit/sauvegarde/activer.sh)
RESTIC_REPOSITORY=rclone:drive:$DOSSIER_DRIVE
RESTIC_PASSWORD_FILE=$CLE
# Dossiers sauvegardés (séparés par des espaces) ; vide = /root /etc les données du Cockpit /srv /home /opt/cockpit
SAUVEGARDE_CHEMINS=
CONF
fi
chmod 600 "$ENV"
set -a; . "$ENV"; set +a

echo "→ dépôt restic ($RESTIC_REPOSITORY)"
if restic cat config >/dev/null 2>&1; then
  echo "  déjà créé"
else
  restic init >/dev/null && echo "  créé"
fi

echo "→ service et minuteur cockpit-sauvegarde (chaque nuit vers 3 h 30)"
HOME_KIT="${COCKPIT_HOME:-/opt/cockpit}"
SCRIPT="$HOME_KIT/cockpit/sauvegarde/sauvegarder.sh"
[ -f "$SCRIPT" ] || SCRIPT="$ICI/sauvegarder.sh"
cat > /etc/systemd/system/cockpit-sauvegarde.service <<UNIT
[Unit]
Description=Cockpit - sauvegarde chiffrée vers Google Drive (restic)
After=network-online.target

[Service]
Type=oneshot
EnvironmentFile=-/etc/cockpit/cockpit.env
Environment=HOME=/root
ExecStart=/bin/bash $SCRIPT
ExecStartPost=-/usr/bin/systemctl start --no-block cockpit-collecte.service
Nice=15
IOSchedulingClass=idle
UNIT
cat > /etc/systemd/system/cockpit-sauvegarde.timer <<UNIT
[Unit]
Description=Cockpit - sauvegarde de nuit

[Timer]
OnCalendar=*-*-* 03:30
RandomizedDelaySec=15min
Persistent=true

[Install]
WantedBy=timers.target
UNIT
systemctl daemon-reload
systemctl enable --now cockpit-sauvegarde.timer >/dev/null
systemctl start --no-block cockpit-collecte.service 2>/dev/null || true

if [ "$PREMIERE" = 1 ]; then
  systemctl start --no-block cockpit-sauvegarde.service && echo "→ première sauvegarde lancée en arrière-plan (journalctl -u cockpit-sauvegarde -f)"
fi
echo "✓ Sauvegarde activée. À faire par toi : garde une copie de la clé hors du serveur (cat $CLE dans ton terminal)."
