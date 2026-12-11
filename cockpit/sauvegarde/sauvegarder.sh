#!/bin/bash
# Sauvegarde chiffrée du serveur vers Google Drive (restic + rclone). OPTION : rien ne se passe tant que
# /etc/cockpit/sauvegarde.env n'existe pas (il est écrit par activer.sh, voir LISEZ-MOI.md).
# Lancée chaque nuit par cockpit-sauvegarde.timer, ou par le bouton « Sauvegarder maintenant » de la page Serveur.
# État écrit dans $COCKPIT_DATA/sauvegarde/etat.json (lu par collecte.py) ; journal dans $COCKPIT_DATA/sauvegarde/journal.log.
set -o pipefail
[ -f /etc/cockpit/cockpit.env ] && set -a && . /etc/cockpit/cockpit.env && set +a
[ -f /etc/cockpit/sauvegarde.env ] || { echo "Sauvegarde pas activée (lance sauvegarde/activer.sh)."; exit 0; }
set -a; . /etc/cockpit/sauvegarde.env; set +a
export HOME=/root GOMAXPROCS=2 RESTIC_PACK_SIZE=64   # gros paquets : moins de fichiers à créer sur Drive
DATA="${COCKPIT_DATA:-/var/lib/cockpit}"
DOSSIER="$DATA/sauvegarde"; mkdir -p "$DOSSIER"
INST="$DOSSIER/instantanes"   # copies propres des bases SQLite (une base copiée en pleine écriture peut être abîmée)
JOURNAL="$DOSSIER/journal.log"
log() { echo "$(date '+%d/%m %H:%M') $*" | tee -a "$JOURNAL"; }
etat() {  # etat <ok 0|1> <message> [taille]
  python3 - "$DOSSIER/etat.json" "$1" "$2" "${3:-}" <<'PY'
import json, sys, time, os
f, ok, msg, taille = sys.argv[1], sys.argv[2] == "1", sys.argv[3], sys.argv[4]
try: e = json.load(open(f))
except Exception: e = {}
e.update(t=time.time(), ok=ok, message=msg)
if ok: e.update(reussie=time.time(), taille=taille or e.get("taille"))
json.dump(e, open(f + ".tmp", "w")); os.replace(f + ".tmp", f)
PY
}
# un seul passage à la fois
exec 9>"$DOSSIER/.verrou"; flock -n 9 || { echo "Sauvegarde déjà en cours."; exit 0; }

# quoi sauvegarder : SAUVEGARDE_CHEMINS dans sauvegarde.env (séparés par des espaces), sinon ces dossiers s'ils existent
read -r -a CHEMINS <<< "${SAUVEGARDE_CHEMINS:-/root /etc $DATA /srv /home /opt/cockpit}"
EXIST=(); for c in "${CHEMINS[@]}"; do [ -e "$c" ] && EXIST+=("$c"); done
EXCLUS=(
  node_modules .cache cache __pycache__ '*.pyc' '*.mp4' '*.webm' '*.mkv' '*.mp3' '*.m4a' '*.opus' '*.wav'
  '*.db-wal' '*.db-shm' '*.sqlite-wal' '*.sqlite-shm' '*.lock' "$DOSSIER/journal.log"
  /root/.local/share/claude /root/.npm /root/.claude/projects/*/*.jsonl /root/.claude/shell-snapshots
  '.venv*' .next .turbo dist 'Code Cache' GPUCache 'Service Worker' CacheStorage 'Cache_Data'
)
log "début"
# 1. copies propres des bases SQLite
rm -rf "$INST"; mkdir -p "$INST"; : > "$DOSSIER/originaux-exclus.txt"
find "${EXIST[@]}" -xdev \( -name node_modules -o -name instantanes -o -name '.venv*' \) -prune -o -type f \
     \( -name '*.db' -o -name '*.sqlite' -o -name '*.sqlite3' \) -size +0 -print 2>/dev/null |
while read -r f; do
  d="$INST$f.copie"; mkdir -p "$(dirname "$d")"
  if timeout 120 python3 -c "import sqlite3,sys; s=sqlite3.connect('file:'+sys.argv[1]+'?mode=ro',uri=True,timeout=5); t=sqlite3.connect(sys.argv[2]); s.backup(t); t.close()" "$f" "$d" 2>/dev/null; then
    echo "$f" >> "$DOSSIER/originaux-exclus.txt"
  else
    rm -f "$d"; echo "base non copiée (envoyée telle quelle) : $f" >> "$JOURNAL"
  fi
done
EXCL_ARGS=(); for e in "${EXCLUS[@]}"; do EXCL_ARGS+=(--exclude "$e"); done
EXCL_ARGS+=(--exclude-file "$DOSSIER/originaux-exclus.txt")
crontab -l > "$INST/crontab.txt" 2>/dev/null; command -v docker >/dev/null && docker ps -a --format '{{.Names}} {{.Image}}' > "$INST/conteneurs.txt" 2>/dev/null

# 2. envoi chiffré (seul ce qui a changé part)
if nice -n 15 ionice -c2 -n7 restic backup --quiet --host "$(hostname)" "${EXCL_ARGS[@]}" "${EXIST[@]}" "$INST" >> "$JOURNAL" 2>&1; then
  ok=1
else
  code=$?; [ $code -eq 3 ] && ok=1 || ok=0   # 3 = quelques fichiers illisibles (en cours d'écriture), le reste est sauvé
fi
if [ $ok = 1 ]; then
  # 3. garder 14 jours, puis 8 semaines, puis 6 mois
  nice -n 15 restic forget --quiet --keep-daily 14 --keep-weekly 8 --keep-monthly 6 --prune >> "$JOURNAL" 2>&1
  taille=$(restic stats --quiet --mode raw-data 2>/dev/null | awk '/Total Size/{print $3, $4}')
  log "fin : sauvegarde OK ($taille sur le Drive)"
  etat 1 "ok" "$taille"
  rm -rf "$INST"
else
  log "ÉCHEC (code $code)"
  etat 0 "$(tail -n 3 "$JOURNAL" | tr '\n' ' ' | cut -c1-200)"
  exit 1
fi
