# Cockpit (modules cockpit/ et claude/)

Copie allégée du Cockpit d'origine : même look, même écran Claude, mêmes réglages de fond (file d'attente « place »,
tours dans leur propre unité systemd, rotation des comptes). 3 pages : **Claude**, **VPS** (adresse `#serveur`), **Jetons** ; sur téléphone, les 3 boutons se partagent toute la barre du bas, à côté du + rond.

## Comment ça marche
- `cockpit/serveur.py` (service `cockpit-web`) écoute `127.0.0.1:$PORT_COCKPIT` (9131) ; Tailscale le publie :
  `tailscale serve --bg --https=443 http://127.0.0.1:9131`. Il sert `www/` et fait proxy :
  `/jetons/…` → `127.0.0.1:$PORT_JETONS`, `/dictee/…` → `127.0.0.1:$PORT_DICTEE` (préfixe retiré, GET/POST/PUT/OPTIONS/HEAD,
  100 Mo, en-têtes CORS et X-… recopiés). `index.html` reçoit le prénom (`__PRENOM__`, `__INITIALE__` ← COCKPIT_PRENOM).
- `cockpit/claude_cockpit.py` : conversations dans `$COCKPIT_DATA/convs/<id>/` (meta.json, evenements.jsonl, images/, fichiers/).
  Chaque tour : `systemd-run --unit <COCKPIT_UNITE>-<id>-<n>` → `claude/lancer.py <id>` (dossier de travail `$COCKPIT_ESPACE`,
  `--add-dir /`, plafond mémoire 2,5 Go). Corbeille : `$COCKPIT_DATA/corbeille/` (rien n'est effacé).
- `claude/lancer.py` : appelle `claude/bin/claude -p --output-format stream-json`, consigne système neutre au prénom de la config
  (français, « 👉 À toi » + bloc ```choix, ligne « ⏱️ ≈ … » → « fini vers HH:MM », TaskCreate → barre d'avancement,
  point toutes les 3 min pendant qu'un assistant travaille). Hook « toujours en français » (`hook_francais.py`).
  En fin de tour : `titrer.py` (titre court, Haiku), `choix.py` (boutons de réponse si Claude n'en a pas mis).
- `claude/bin/claude` + `priorite.py` : rotation si `$COCKPIT_DATA/comptes/comptes.json` liste 2 comptes ou plus
  (format : `claude/COMPTES.md`), sinon passage direct à `$CLAUDE_VRAI`.
- `cockpit/collecte.py` (minuteur `cockpit-collecte`, 5 min) → `$COCKPIT_DATA/data.json` : processeur, mémoire, disque, charge,
  trafic, mises à jour, services en échec, services du Cockpit (`COCKPIT_SERVICES`, défaut : cockpit-web, cockpit-collecte.timer,
  jetons-web, jetons-collecte.timer, dictee, tailscaled), historique 7 jours, conteneurs Docker (seulement si Docker est installé,
  avec leur mémoire dans « Qui consomme »), vitesse Internet, place prise, état de la sauvegarde. Efface aussi les fichiers partagés
  de plus de 7 jours.
- Page VPS (`www/serveur.js`, `cockpit/vps.py`), comme chez l'original : onglets **Santé** (« Rien à faire » ou les actions avec
  « Demander à Claude », chiffres, qui consomme, 7 jours, « Le reste » : mises à jour, redémarrage, pannes, services, Docker,
  sauvegarde, Internet, trafic, ce qui prend de la place, la machine) et **Fichiers** (explorateur en lecture seule de /root, /opt,
  /etc, /srv, /home et `$COCKPIT_DATA` : tailles, recherche avec filtres, aperçu, téléchargement ; fichiers secrets — .env, clés,
  jetons, .credentials, /etc/cockpit, `$COCKPIT_DATA/comptes`, ou contenu qui ressemble à une clé — listés mais jamais ouverts).
  `vitesse.py` (minuteur `cockpit-vitesse`, toutes les 6 h, ou bouton « Mesurer maintenant », 10 min mini entre deux ; ~140 Mo
  échangés par mesure avec speed.cloudflare.com) ; `dossiers.py` (minuteur `cockpit-dossiers`, 5 h 15) : plus gros dossiers,
  caches, Docker récupérable. Bouton Redémarrer (taper « redémarrer »).
- Sauvegarde chiffrée vers Google Drive : **option désactivée par défaut**. `cockpit/sauvegarde/activer.sh` (mode d'emploi en tête :
  identifiant client Google à soi, `rclone authorize` sur l'ordinateur, puis restic + minuteur `cockpit-sauvegarde` à 3 h 30,
  14 j / 8 sem. / 6 mois). Réglages `/etc/cockpit/sauvegarde.env` + clé `/etc/cockpit/sauvegarde.cle` (chmod 600). Sans eux, la
  page dit « pas activée » avec « Activer avec Claude ». Voir `sauvegarde/LISEZ-MOI.md`.
- Liste des modèles : `cockpit/modeles.py` (minuteur `cockpit-modeles`, 3 h) lit `/v1/models` d'Anthropic avec le jeton d'un compte
  et écrit `$COCKPIT_DATA/modeles.json` (le plus récent de chaque famille = les 4 choix du menu ; lancer.py traduit l'alias).
- Fenêtre « Nouvelle conversation » (11/12) : le + rond (`#btn-idee`, toutes les pages) appelle `CK.nouvelleConv()` = `ouvrirNouvelle()`
  de `claude.js` (aussi « Nouvelle » de la liste sur téléphone) : `CK.ouvrirFeuille(composer(), "cl:nouvelle")` puis `brancherSaisie(envoyerNouvelle)`
  (la saisie de l'écran Claude sortie de `brancher()` : trombone, micro, modèle/effort/compte, collage long en .md), curseur posé dans le
  même toucher. `NOUV_F` : pendant ce temps l'écran Claude n'a pas de zone de saisie (mêmes id) ; brouillon de la conversation mis de côté
  (`NOUV_GARDE`) puis rendu par `finNouvelle()` ; un MutationObserver sur `#voile`/`#feuille` voit la fermeture (×, poignée, retour) et
  rouvre la fenêtre après une fenêtre de choix (`NOUV_CHOIX`). `envoyerNouvelle()` = POST `claude/message` sans id → `CK.allerVers("#claude:<id>")`.
  CSS `.feuille .cl-nf …` (zone de 132 px, 84 px clavier ouvert, `html.ck-clavier` pose la fenêtre sur le clavier).
- Plusieurs fenêtres (`www/fenetres.js`) : bouton en haut sur ordi, 1 à 8 conversations Claude côte à côte (chaque fenêtre = le
  Cockpit en `?panneau=1&fenetre=…`), dispositions, ⌥1…⌥8, vague verte/orange, « Actives », « + Fenêtre ».
- Liens (`www/liens.js`) : sites et images ouverts dans une fenêtre du Cockpit (`GET /lien/cadre?u=` dit si le site l'accepte).
- Recherche partout (`www/recherche.js`, loupe, ⌘K, « / ») : pages, conversations (titre + texte), fichiers du serveur.
- Captures dans le chat : Claude range une image dans `$COCKPIT_DATA/captures/`, servie sur `/captures/<nom>` et affichée sous le lien.
- Pas de notifications push (retirées exprès) ; la pastille sur l'icône de l'app installée reste.
- Parité détaillée avec l'original : `PARITE.md`.
- Réglages : `kitconf.py` lit l'environnement puis `/etc/cockpit/cockpit.env` (`COCKPIT_ENV` pour un autre fichier).

## « AirDrop maison »
`POST /claude/partage` : le fichier brut dans le corps (image, PDF, vidéo courte, texte…, sans limite de taille tant qu'il reste 3 Go libres), nom facultatif
`?nom=…` ou en-tête `X-Nom` (encodé URL). Anti-doublon : même taille et même contenu dans les 2 min → `{"doublon": true}`.
`GET /claude/partages` → `{partages: [{nom, le, type, taille, titre, image}]}` ; le bandeau de l'écran Claude montre une vignette
(images) ou une icône + le nom ; Joindre les met en pièces jointes du message (images → images, le reste → fichiers lus par
Claude sur le serveur), puis `POST /claude/partages/pris {noms}`.

## Adresses
Pages : `#claude` (défaut, `#claude:<id>` ouvre une conversation), `#serveur`, `#jetons`.
GET `/data.json`, `/version`, `/modeles.json`, `/lien/cadre?u=`, `/captures/<nom>`, `/claude/conversations`,
`/claude/conversation?id=&depuis=`, `/claude/etat`, `/claude/chercher?q=`, `/claude/resume`, `/claude/image`, `/claude/fichier`,
`/claude/partages`, `/claude/partage?f=`. POST `/claude/message`, `/arreter`, `/file`, `/supprimer`, `/restaurer`, `/renommer`,
`/epingler`, `/repartir`, `/vu`, `/partage`, `/partages/pris`, `/redemarrer`.
Page Serveur : GET `/fichiers`, `/fichiers/tailles`, `/fichiers/chercher`, `/fichiers/voir`, `/fichiers/telecharger` ; POST `/vitesse`, `/sauvegarde`.

## Retiré par rapport à l'original
Pages Accueil, Projets, Agents, Outils, Idées, Finances, onglet décisions ; projets/sujets/outils et leurs
conversations suivies, rangement par projet, résumé de la semaine, favoris enregistrés, agent de messagerie et son outil MCP (mcp.json vide),
lecteur de musique (blocs ```musique), « conversation la plus pertinente », résumé Touch Bar, carte « travaux » de l'accueil,
sauvegarde de la mémoire de l'agent de messagerie (remplacée par la sauvegarde Google Drive en option), offre et prix du VPS,
disque de stockage en plus, conteneurs « arrêtés exprès », panneau sur un outil, notifications push (notifications.py,
/notifs/*, clés VAPID, pywebpush), bouton « Noter », ↻ qui relance aussi le Token Tracker (simplifié : relit les mesures).

## Essai sans installer (ports de test)
```
export COCKPIT_ENV=/dev/null COCKPIT_HOME=<kit> COCKPIT_DATA=/tmp/kit-test/data COCKPIT_ESPACE=/tmp/kit-test/espace \
       COCKPIT_PRENOM=Test COCKPIT_UNITE=kit-claude PORT_JETONS=19130 PORT_DICTEE=19151 CLAUDE_BIN=<kit>/claude/bin/claude
python3 <kit>/cockpit/serveur.py 127.0.0.1 19131
```
`installer.sh` accepte `COCKPIT_ENV=<fichier>` et `SANS_SERVICES=1` (copie et données seulement, sans toucher à systemd).
