# Token Tracker (module jetons/)

Version allégée du Token Tracker d'origine : même page, même look, mêmes calculs de quota.

## Ce qu'il montre
- Le compte Claude en cours et ce qui reste (session 5 h, semaine, heure de remise à zéro), pour 1 à N comptes,
  dans l'ordre de la rotation (`$COCKPIT_DATA/comptes/comptes.json`, format : `claude/COMPTES.md`).
  Pas de fichier : un seul compte, `/root/.claude`, nommé « Mon compte ».
- La consommation lue dans les journaux de Claude Code (`<dossier du compte>/projects/**/*.jsonl`) : jetons,
  coût estimé (prix de l'API pour les mêmes jetons, pas une dépense), jours actifs, conversations,
  carte des jours, coût par modèle, modèles, conversations les plus gourmandes. Périodes 24 h → Total, filtre par compte.
- La carte « Dictée » si la dictée répond (`GET http://127.0.0.1:$PORT_DICTEE/stats`, relayé en `dictee-stats`) ;
  sinon la carte reste cachée.
- Thème clair/sombre : suit `localStorage["ck-theme"]` (partagé avec le Cockpit), sinon le réglage de l'appareil.

## Comment ça marche
- `collecte.py construire` (service `jetons-collecte`, minuteur toutes les 2 min) écrit `$COCKPIT_DATA/jetons/data.json`.
  Quota : `/api/oauth/usage` avec la connexion normale ; si elle est coupée (≈ 30 jours), jeton d'un an
  (`.jeton-long`, appel d'un jeton, cache 9 min). Jeton bientôt expiré : renouvelé par la vraie CLI (`claude mcp list`).
  `archive.json` garde ce que Claude Code efface au bout de 30 jours (sinon « 6 mois », « 1 an », « Total » se videraient).
- `serveur.py` (service `jetons-web`) écoute `127.0.0.1:$PORT_JETONS`. Le Cockpit le sert sous `/jetons/` (chemins relatifs).
  - `GET /` page · `GET /data.json` · `GET /dictee-stats` (204 si pas de dictée) · `POST /actualiser` (relance la collecte).
- Réglages : `/etc/cockpit/cockpit.env` (COCKPIT_DATA, PORT_JETONS, PORT_DICTEE, COCKPIT_PRENOM, CLAUDE_VRAI, COCKPIT_TZ facultatif).
- `JETONS_LECTURE_SEULE=1` : n'écrit rien dans les dossiers des comptes (essais).

## Ajouter un compte (pas à pas, faisable par Claude)
```
/opt/cockpit/jetons/ajouter_compte.sh lien "Compte 2"          # affiche le lien à ouvrir
/opt/cockpit/jetons/ajouter_compte.sh code "Compte 2" <CODE>   # colle le code, ajoute à comptes.json
/opt/cockpit/jetons/ajouter_compte.sh jeton "Compte 2"         # connexion d'un an (conseillé), puis :
/opt/cockpit/jetons/ajouter_compte.sh jeton-code "Compte 2" <CODE>
/opt/cockpit/jetons/ajouter_compte.sh liste
```
La connexion tourne dans tmux ; le jeton d'un an n'est jamais affiché (rangé dans `<dossier>/.jeton-long`, chmod 600).

## Retiré par rapport à l'original
Fournisseurs d'IA autres que Claude (solde, relevés), budget et abonnements, coût du serveur, crédits API (Admin API),
notifications Web Push et alertes, bouton « Demander à Claude » sur un compte en erreur (remplacé par une phrase d'aide),
imports d'autres machines, lecture des bots, auto-réparation et journal d'enquête des connexions, noms et ordre de comptes en dur,
service worker. Ce qui reste n'a plus que la bibliothèque standard de Python.
