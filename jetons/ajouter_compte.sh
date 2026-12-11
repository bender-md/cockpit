#!/usr/bin/env bash
# Connecte un compte Claude de plus (2e, 3e…) pour la rotation et le Token Tracker, en deux commandes,
# pour que Claude puisse le faire pas à pas (il ne peut pas taper dans une fenêtre interactive) :
#
#   ajouter_compte.sh lien  "Compte 2"          → lance la connexion dans tmux et affiche le LIEN à ouvrir
#   ajouter_compte.sh code  "Compte 2" <CODE>   → colle le code donné par la page, vérifie, ajoute à comptes.json
#
# Connexion d'un an (facultatif, conseillé : Anthropic coupe la connexion normale au bout d'environ 30 jours) :
#   ajouter_compte.sh jeton      "Compte 2"         → lance `claude setup-token` et affiche le lien
#   ajouter_compte.sh jeton-code "Compte 2" <CODE>  → colle le code, range le jeton dans <dossier>/.jeton-long (jamais affiché)
#   (« Mon compte » = /root/.claude, le compte connecté par `claude` normal, marche aussi)
#
#   ajouter_compte.sh liste                     → comptes connus, dans l'ordre de la rotation
#   ajouter_compte.sh annuler "Compte 2"        → arrête une connexion commencée
#
# Chaque compte vit dans son dossier ($COCKPIT_DATA/comptes/<nom>, CLAUDE_CONFIG_DIR) : n'affecte pas les autres.
# Format de comptes.json : claude/COMPTES.md.
set -euo pipefail
[ -r /etc/cockpit/cockpit.env ] && { set -a; . /etc/cockpit/cockpit.env; set +a; }
DATA="${COCKPIT_DATA:-/var/lib/cockpit}"
VRAI="${CLAUDE_VRAI:-/root/.local/bin/claude}"
COMPTES="$DATA/comptes/comptes.json"
ICI="$(cd "$(dirname "$0")" && pwd)"

ACTION="${1:-}"; NOM="${2:-}"; CODE="${3:-}"
usage() { sed -n '2,19p' "$0" | sed 's/^# \{0,1\}//'; exit 1; }
[ -n "$ACTION" ] || usage
command -v tmux >/dev/null || { echo "tmux manque : apt-get install -y tmux"; exit 1; }

slug() { echo "$1" | iconv -f utf-8 -t ascii//TRANSLIT 2>/dev/null | tr '[:upper:]' '[:lower:]' | tr -cs 'a-z0-9' '-' | sed 's/^-//;s/-$//'; }
dossier_de() {  # dossier d'un compte : celui de comptes.json s'il y est, sinon $DATA/comptes/<slug>
  local d
  d=$(python3 - "$COMPTES" "$1" <<'EOF' 2>/dev/null || true
import json, sys
try:
    for c in json.load(open(sys.argv[1]))["comptes"]:
        if c["nom"] == sys.argv[2]:
            print(c["dossier"])
except Exception:
    pass
EOF
)
  if [ -n "$d" ]; then echo "$d"; elif [ "$1" = "Mon compte" ]; then echo /root/.claude; else echo "$DATA/comptes/$(slug "$1")"; fi
}
session_de() { echo "ajout-$(slug "$1")${2:-}"; }
attendre_lien() {  # $1 = session tmux : affiche le lien dès qu'il apparaît (60 s max)
  local i lien
  for i in $(seq 1 60); do
    lien=$(tmux capture-pane -p -J -t "$1" -S -200 2>/dev/null | tr -d '\n' | grep -o 'https://[^ ]*oauth[^ ]*' | head -1 || true)
    if [ -n "$lien" ]; then echo "$lien"; return 0; fi
    sleep 1
  done
  return 1
}
ajouter_a_la_liste() {  # $1 nom, $2 dossier : ajoute à comptes.json (crée le fichier avec « Mon compte » en tête si besoin)
  mkdir -p "$DATA/comptes"; chmod 700 "$DATA/comptes"
  python3 - "$COMPTES" "$1" "$2" <<'EOF'
import json, os, sys
chemin, nom, dossier = sys.argv[1:]
try:
    cfg = json.load(open(chemin))
except Exception:
    cfg = {"seuil": 92, "comptes": []}
    if os.path.exists("/root/.claude/.credentials.json") or os.path.exists("/root/.claude/.jeton-long"):
        cfg["comptes"].append({"nom": "Mon compte", "dossier": "/root/.claude", "defaut": True})
comptes = cfg.setdefault("comptes", [])

def email(d):
    f = os.path.expanduser("~/.claude.json") if os.path.realpath(d) == os.path.realpath("/root/.claude") else os.path.join(d, ".claude.json")
    try:
        return (json.load(open(f)).get("oauthAccount") or {}).get("emailAddress")
    except Exception:
        return None

mail = email(dossier)
doublon = [c["nom"] for c in comptes if c.get("dossier") != dossier and mail and email(c["dossier"]) == mail]
if doublon:
    print(f"Attention : ce compte ({mail}) est déjà connecté sous « {doublon[0]} ». Ajouté quand même.")
if not any(c.get("dossier") == dossier for c in comptes):
    comptes.append({"nom": nom, "dossier": dossier})
tmp = chemin + ".tmp"
json.dump(cfg, open(tmp, "w"), indent=2, ensure_ascii=False)
os.replace(tmp, chemin)
print(f"Compte prêt : {nom} ({mail or 'e-mail inconnu'}), n°{[c['dossier'] for c in comptes].index(dossier) + 1} dans la rotation.")
EOF
}
rafraichir() {
  if systemctl cat jetons-collecte.service >/dev/null 2>&1; then
    systemctl start --no-block jetons-collecte.service && echo "Token Tracker : mise à jour lancée (≈ 1 min)."
  fi
}

case "$ACTION" in
  liste)
    if [ -f "$COMPTES" ]; then
      python3 -c "import json,sys;[print(f\"{i}. {c['nom']} → {c['dossier']}\") for i,c in enumerate(json.load(open(sys.argv[1]))['comptes'],1)]" "$COMPTES"
    else
      echo "1. Mon compte → /root/.claude (pas de comptes.json : un seul compte)"
    fi ;;

  lien)
    [ -n "$NOM" ] || usage
    D=$(dossier_de "$NOM"); S=$(session_de "$NOM")
    [ "$D" = /root/.claude ] && { echo "« Mon compte » se connecte avec \`claude\` puis /login."; exit 1; }
    mkdir -p "$D"; chmod 700 "$DATA/comptes" "$D"
    tmux kill-session -t "$S" 2>/dev/null || true
    # terminal très large : le lien tient sur une ligne
    tmux new-session -d -s "$S" -x 4000 -y 50 "env -u CLAUDE_CODE_OAUTH_TOKEN CLAUDE_CONFIG_DIR='$D' '$VRAI' auth login --claudeai; sleep 600"
    if LIEN=$(attendre_lien "$S"); then
      echo "Connexion du compte « $NOM »."
      echo "1. Ouvre ce lien (fenêtre privée si claude.ai est déjà connecté à un autre compte) et connecte-toi avec le compte à ajouter :"
      echo "$LIEN"
      echo "2. La page donne un code : lance  $0 code \"$NOM\" <CODE>"
    else
      echo "Le lien n'est pas apparu. Écran de la connexion :"; tmux capture-pane -p -t "$S" | tail -15; exit 1
    fi ;;

  code)
    [ -n "$NOM" ] && [ -n "$CODE" ] || usage
    D=$(dossier_de "$NOM"); S=$(session_de "$NOM")
    tmux has-session -t "$S" 2>/dev/null || { echo "Aucune connexion en cours pour « $NOM » : relance  $0 lien \"$NOM\""; exit 1; }
    tmux send-keys -t "$S" -l "$CODE"; sleep 0.5; tmux send-keys -t "$S" Enter
    for i in $(seq 1 60); do [ -s "$D/.credentials.json" ] && break; sleep 1; done
    if [ ! -s "$D/.credentials.json" ]; then
      echo "Connexion non terminée (code refusé ou expiré ?) : rien n'a été ajouté. Écran :"
      tmux capture-pane -p -t "$S" | grep -v '^\s*$' | tail -8
      echo "Pour réessayer :  $0 lien \"$NOM\" (nouveau lien), puis le nouveau code."
      exit 1
    fi
    tmux kill-session -t "$S" 2>/dev/null || true
    chmod 600 "$D/.credentials.json"
    ajouter_a_la_liste "$NOM" "$D"
    echo "Conseil : ajoute aussi la connexion d'un an :  $0 jeton \"$NOM\""
    rafraichir ;;

  jeton)
    [ -n "$NOM" ] || usage
    D=$(dossier_de "$NOM"); S=$(session_de "$NOM" -jeton)
    [ -d "$D" ] || ( umask 077; mkdir -p "$D" )   # compte neuf : la connexion d'un an suffit (lien/code facultatifs)
    tmux kill-session -t "$S" 2>/dev/null || true
    LOG="$D/.setup-token.log"; ( umask 077; : > "$LOG" )
    # la sortie va dans un fichier chmod 600 (le jeton n'apparaît jamais à l'écran de Claude)
    tmux new-session -d -s "$S" -x 4000 -y 50 "env -u CLAUDE_CODE_OAUTH_TOKEN CLAUDE_CONFIG_DIR='$D' script -q -f -c '$VRAI setup-token' '$LOG' >/dev/null; sleep 600"
    LIEN=""
    for i in $(seq 1 60); do
      LIEN=$(sed 's/\x1b\[[0-9;?]*[a-zA-Z]//g' "$LOG" | tr -d '\r\n' | grep -o 'https://[^ ]*oauth[^ ]*' | head -1 || true)
      [ -n "$LIEN" ] && break; sleep 1
    done
    [ -n "$LIEN" ] || { echo "Le lien n'est pas apparu."; exit 1; }
    echo "Connexion d'un an pour « $NOM »."
    echo "1. Ouvre ce lien et connecte-toi avec CE compte :"
    echo "$LIEN"
    echo "2. La page donne un code : lance  $0 jeton-code \"$NOM\" <CODE>" ;;

  jeton-code)
    [ -n "$NOM" ] && [ -n "$CODE" ] || usage
    D=$(dossier_de "$NOM"); S=$(session_de "$NOM" -jeton); LOG="$D/.setup-token.log"
    tmux has-session -t "$S" 2>/dev/null || { echo "Aucune connexion d'un an en cours : relance  $0 jeton \"$NOM\""; exit 1; }
    tmux send-keys -t "$S" -l "$CODE"; sleep 0.5; tmux send-keys -t "$S" Enter
    JETON=""
    for i in $(seq 1 60); do
      JETON=$(sed 's/\x1b\[[0-9;?]*[a-zA-Z]//g' "$LOG" | grep -o 'sk-ant-oat01-[A-Za-z0-9_-]*' | awk '{ if (length($0) > length(m)) m = $0 } END { print m }')
      [ -n "$JETON" ] && break; sleep 1
    done
    tmux kill-session -t "$S" 2>/dev/null || true
    rm -f "$LOG"
    [ -n "$JETON" ] || { echo "Jeton non trouvé (code refusé ou expiré ?) : rien n'a été changé."; exit 1; }
    echo "Test du jeton…"
    if CLAUDE_CODE_OAUTH_TOKEN="$JETON" CLAUDE_CONFIG_DIR="$D" timeout 90 "$VRAI" -p "Réponds juste: OK" --model haiku 2>&1 | grep -q OK; then
      ( umask 077; printf '%s\n' "$JETON" > "$D/.jeton-long" ); chmod 600 "$D/.jeton-long"
      date -d "+1 year" +%F > "$D/.jeton-long.expire"
      echo "Connexion d'un an en place pour « $NOM » (valable jusqu'au $(cat "$D/.jeton-long.expire"))."
      if [ "$D" != /root/.claude ] && ! grep -qF "\"$D\"" "$COMPTES" 2>/dev/null; then ajouter_a_la_liste "$NOM" "$D"; fi
      rafraichir
    else
      echo "Le jeton ne marche pas : rien n'a été changé."; exit 1
    fi
    unset JETON ;;

  annuler)
    [ -n "$NOM" ] || usage
    tmux kill-session -t "$(session_de "$NOM")" 2>/dev/null || true
    tmux kill-session -t "$(session_de "$NOM" -jeton)" 2>/dev/null || true
    rm -f "$(dossier_de "$NOM")/.setup-token.log"
    echo "Connexion annulée pour « $NOM »." ;;

  *) usage ;;
esac
