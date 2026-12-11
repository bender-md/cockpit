# Comptes Claude — format partagé (défini par le module claude/, lu par le Token Tracker)

## Chemin
`$COCKPIT_DATA/comptes/comptes.json`  (par défaut `/var/lib/cockpit/comptes/comptes.json`).
Fichier ABSENT ou liste d'un seul compte → pas de rotation : l'enveloppe `claude/bin/claude` passe directement à `$CLAUDE_VRAI`.
Sans fichier, tout le monde (enveloppe, Cockpit, Token Tracker) considère un seul compte : `{"nom": "Mon compte", "dossier": "/root/.claude", "defaut": true}`.

## Format
```json
{
  "seuil": 92,
  "comptes": [
    {"nom": "Mon compte", "dossier": "/root/.claude", "defaut": true},
    {"nom": "Compte 2",  "dossier": "/var/lib/cockpit/comptes/compte-2"}
  ]
}
```
- `comptes` : liste dans l'ORDRE de priorité (le 1er disponible est pris à chaque appel). L'ordre = l'ordre de la liste,
  pas de champ séparé. Le Token Tracker affiche les comptes dans ce même ordre (ne jamais trier par quota).
- `nom` (obligatoire) : nom affiché, unique. Sert aussi à forcer un compte : `CLAUDE_COMPTE="Compte 2" claude -p …`.
- `dossier` (obligatoire) : valeur de `CLAUDE_CONFIG_DIR` du compte (contient `.credentials.json`, et en option `.jeton-long`).
- `defaut` (facultatif, un seul à true) : le compte du dossier `/root/.claude` ; pour lui l'enveloppe ne pose pas `CLAUDE_CONFIG_DIR`.
- `seuil` (facultatif, défaut 92) : % consommé (fenêtre 5 h ou semaine) au-delà duquel le compte est sauté.
- Champs inconnus : ignorés (le Token Tracker peut ajouter les siens, ex. `nom_tableau`).

## Fichiers voisins (écrits par l'enveloppe/priorite.py, lecture seule pour les autres)
- `$COCKPIT_DATA/comptes/etat.json` (même format que la rotation d'origine) :
  `{"<nom>": {"jauges": [{"kind", "groupe": "session"|"weekly"|"verrou", "pct", "reset": epoch, "modele": null|"Fable"…}],
  "lu_a": epoch, "erreur"?, "non_connecte"?: true, "panne_jusqua"?: epoch, "panne_raison"?}, "_actif": {"nom", "raison", "a"}}`
  Lu par GET /claude/etat (statuts dispo | epuise | en_panne | non_connecte).
- `$COCKPIT_DATA/comptes/journal.jsonl` : une ligne par appel `{"t", "compte", "dossier", "modele", "raison", "appelant"}`
  (seulement quand il y a rotation, 2 comptes ou plus).
- Dossiers des comptes ajoutés : `$COCKPIT_DATA/comptes/<slug>/` (chmod 700).
- `<dossier>/.jeton-long` (facultatif) : jeton d'un an (`claude setup-token`) ; s'il existe, l'enveloppe le passe en
  `CLAUDE_CODE_OAUTH_TOKEN`. Le quota se lit alors par un appel d'1 jeton (en-têtes), cache 9 min dans
  `<dossier>/.quota-jeton-long.json` (`{"t": epoch, "brut": {"limits": [...]}}`, partagé avec le Token Tracker).

## Ajouter un compte
Le plus simple : `/opt/cockpit/jetons/ajouter_compte.sh` (module jetons/, pas à pas : lien, code, jeton d'un an).
À la main : `CLAUDE_CONFIG_DIR=/var/lib/cockpit/comptes/compte-2 /root/.local/bin/claude` → `/login`, puis ajouter l'entrée
dans comptes.json (le compte /root/.claude doit y être aussi, en premier, avec `"defaut": true`).
