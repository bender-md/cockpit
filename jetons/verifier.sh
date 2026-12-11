#!/usr/bin/env bash
# Vérifie le Token Tracker. Sortie 0 si tout va bien, sinon dit en français ce qui manque.
[ -r /etc/cockpit/cockpit.env ] && { set -a; . /etc/cockpit/cockpit.env; set +a; }
PORT="${PORT_JETONS:-9130}"; DATA="${COCKPIT_DATA:-/var/lib/cockpit}"; DEST="${COCKPIT_HOME:-/opt/cockpit}/jetons"
ko=0
pb() { echo "PROBLÈME : $*"; ko=1; }
ok() { echo "ok : $*"; }

for f in collecte.py serveur.py ajouter_compte.sh www/index.html; do
  [ -f "$DEST/$f" ] || pb "fichier manquant $DEST/$f (relancer jetons/installer.sh)"
done
systemctl is-active --quiet jetons-web.service && ok "service jetons-web actif" || pb "jetons-web ne tourne pas (journalctl -u jetons-web -n 30)"
systemctl is-active --quiet jetons-collecte.timer && ok "minuteur de collecte actif" || pb "jetons-collecte.timer arrêté (systemctl enable --now jetons-collecte.timer)"
code=$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$PORT/" || true)
[ "$code" = 200 ] && ok "page servie sur 127.0.0.1:$PORT" || pb "la page ne répond pas sur 127.0.0.1:$PORT (code $code)"
if [ -f "$DATA/jetons/data.json" ]; then
  python3 - "$DATA/jetons/data.json" <<'PY' || ko=1
import json, sys, time
from datetime import datetime
d = json.load(open(sys.argv[1]))
age = time.time() - datetime.fromisoformat(d["genere"]).timestamp()
ok = True
if age > 10 * 60:
    print(f"PROBLÈME : dernière collecte il y a {round(age / 60)} min (journalctl -u jetons-collecte -n 30)"); ok = False
else:
    print(f"ok : collecte il y a {round(age / 60)} min, {len(d.get('lignes', []))} lignes de consommation")
for c in d.get("comptes_claude", []):
    if c.get("etat") == "ok":
        print(f"ok : compte « {c['nom']} » lu ({', '.join(f['nom'] + ' ' + str(round(f['pct'])) + ' %' for f in c.get('fenetres', []))})")
    else:
        print(f"PROBLÈME : compte « {c['nom']} » : {c.get('etat')} (reconnecter : jetons/ajouter_compte.sh)"); ok = False
sys.exit(0 if ok else 1)
PY
else
  pb "pas encore de données ($DATA/jetons/data.json) : la 1re collecte tourne peut-être encore (systemctl status jetons-collecte)"
fi
d=$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$PORT/dictee-stats" || true)
[ "$d" = 200 ] && ok "carte Dictée : la dictée répond" || echo "info : la dictée ne répond pas, la carte Dictée reste cachée (normal si elle n'est pas installée)"
[ $ko = 0 ] && echo "Token Tracker : tout va bien." || echo "Token Tracker : à corriger (voir ci-dessus)."
exit $ko
