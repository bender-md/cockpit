#!/usr/bin/env bash
# Vérifie la dictée maison : sortie 0 si tout va bien, sinon dit en français ce qui manque.
[ -f /etc/cockpit/cockpit.env ] && set -a && . /etc/cockpit/cockpit.env && set +a
[ -f /etc/cockpit/secrets.env ] && set -a && . /etc/cockpit/secrets.env && set +a
PORT="${PORT_DICTEE:-9151}"
DATA="${COCKPIT_DATA:-/var/lib/cockpit}"
B="http://127.0.0.1:$PORT"
ok=0
pb() { echo "PROBLÈME : $*"; ok=1; }

command -v ffmpeg >/dev/null || pb "ffmpeg n'est pas installé (apt install ffmpeg)"
if [ -z "${SANS_SYSTEMD:-}" ]; then
  systemctl is-active --quiet dictee.service || pb "le service dictee ne tourne pas (journalctl -u dictee -n 30)"
fi
sante="$(curl -fsS -m 5 "$B/sante" 2>/dev/null)" || pb "la dictée ne répond pas sur $B"
parakeet="$(echo "$sante" | python3 -c 'import json,sys; print(json.load(sys.stdin).get("parakeet",""))' 2>/dev/null)"
case "$parakeet" in
  pret|charge) echo "Dictée sur le serveur (Parakeet) : en marche, sans clé et sans limite" ;;
  eteint) pb "la dictée du serveur est arrêtée (systemctl restart dictee-local ; journalctl -u dictee-local -n 30)" ;;
  absent) if [ -n "${GROQ_API_KEY:-}${GOOGLE_API_KEY:-}" ]; then echo "Dictée sur le serveur (Parakeet) : pas installée, elle passe par la clé posée"
          else pb "aucun moteur de dictée : relancer dictee/installer.sh, ou poser GROQ_API_KEY (gratuit) dans /etc/cockpit/secrets.env"; fi ;;
esac
[ -n "$sante" ] && echo "Moteurs : $(echo "$sante" | python3 -c 'import json,sys; print(", ".join(json.load(sys.stdin)["moteurs"]) or "aucun")')"
curl -fsS -m 5 "$B/stats" 2>/dev/null | python3 -c 'import json,sys; d=json.load(sys.stdin); assert "jour" in d and "quotas" in d' 2>/dev/null \
  || pb "/stats ne répond pas comme prévu (carte Dictée du Token Tracker)"
[ -f "$DATA/dictee/dictionnaire.json" ] || pb "dictionnaire absent ($DATA/dictee/dictionnaire.json)"
f="$DATA/raccourcis/Envoyer au Cockpit.shortcut"
if [ ! -f "$f" ]; then pb "raccourci « Envoyer au Cockpit » pas fabriqué (raccourcis/fabriquer.sh \$COCKPIT_URL)"
elif [ "$(head -c 4 "$f")" != "AEA1" ]; then pb "raccourci « Envoyer au Cockpit » pas signé"
else curl -fsS -m 5 -o /dev/null "$B/raccourci" || pb "GET /raccourci ne sert pas le raccourci « Envoyer au Cockpit »"; fi
curl -fsS -m 5 "$B/oubliees" 2>/dev/null | grep -q '"dictees"' || pb "/oubliees ne répond pas (rattrapage des dictées, bandeau « Remettre »)"
# contexte perso (facultatif) : le script est là, et la liste validée, si elle existe, est lisible
CODE="${COCKPIT_HOME:-/opt/cockpit}"
[ -n "${SANS_SYSTEMD:-}" ] || [ -f "$CODE/dictee/contexte/construire.py" ] || pb "contexte/construire.py absent de $CODE/dictee"
CTX="$DATA/dictee/contexte/mots.json"
if [ -f "$CTX" ]; then
  n="$(python3 -c 'import json,sys; print(len(json.load(open(sys.argv[1]))["mots"]))' "$CTX" 2>/dev/null)" \
    && echo "Contexte perso : $n mot(s) validé(s)" || pb "contexte perso illisible ($CTX)"
else
  echo "Contexte perso : pas encore branché (facultatif, voir dictee/contexte/LISEZ-MOI.md)"
fi
[ -f "$DATA/dictee/contexte/mots-proposes.md" ] && echo "À faire : des mots attendent la validation de l'utilisateur ($DATA/dictee/contexte/mots-proposes.md)"

# vrai essai de bout en bout, dès qu'un moteur existe (dictée de test : ne compte pas dans les chiffres)
if [ -n "${GROQ_API_KEY:-}" ] || [ "$parakeet" = pret ] || [ "$parakeet" = charge ]; then
  T="$(mktemp -d)"
  if command -v espeak-ng >/dev/null; then
    espeak-ng -v fr -s 150 -w "$T/a.wav" "Bonjour, ceci est un essai de la dictée." 2>/dev/null
    attendu="essai"
  else  # pas de voix de synthèse : un bip, il doit au moins passer sans erreur
    ffmpeg -nostdin -loglevel error -f lavfi -i "sine=frequency=440:duration=2" "$T/a.wav"
    attendu=""
  fi
  r="$(curl -sS -m 120 -w '\n%{http_code}' --data-binary @"$T/a.wav" -H 'Content-Type: audio/wav' "$B/transcrire?source=verif&test=1")"
  code="${r##*$'\n'}"; corps="${r%$'\n'*}"
  rm -rf "$T"
  if [ "$code" != 200 ]; then pb "essai de dictée raté ($code) : $corps"
  elif [ -n "$attendu" ] && ! echo "$corps" | grep -qi "$attendu"; then pb "essai de dictée : texte inattendu : $corps"
  else echo "Essai de dictée : ok ($(echo "$corps" | python3 -c 'import json,sys; d=json.load(sys.stdin); print(d["moteur"], d["ms"], "ms :", d["texte"][:80])'))"; fi
else
  echo "Aucun moteur en marche : essai de dictée sauté."
fi
[ $ok = 0 ] && echo "Dictée : tout va bien."
exit $ok
