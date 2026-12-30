# Parité avec le Cockpit d'origine (partie Claude, menu, recherche, thème)

Inventaire fait fonction par fonction le 11/12/2026 sur les fichiers d'origine : `www/claude.js` (146 fonctions), `claude_cockpit.py` (53),
`lancer.py` (42), `titrer.py`, `choix.py`, `bin/claude`, `priorite.py`, `www/index.html` (59 fonctions, partie Claude/menu/recherche/thème),
`www/liens.js`, `www/fenetres.js`, `www/sw.js`, `modeles.py`, et les routes de `serveur.py`.
Règle : tout ce qui sert l'écran Claude est là, à l'identique (même code, même CSS). Absent seulement : ce qui dépend des projets/sujets,
de l'agent de messagerie, de la musique, de la Touch Bar, des favoris enregistrés, de « ma semaine », et les notifications push (retirées exprès).

## Écran Claude (claude.js, claude_cockpit.py, lancer.py)
| Fonction | Origine | Kit | Si absent, pourquoi |
|---|---|---|---|
| Liste des conversations : Épinglées, Attend ta réponse, En cours, Nouvelles réponses, Archives (> 7 j, repliées), filtres Toutes/À toi/En cours/Archives | oui | oui | |
| Rangement de la liste par thème puis projet, « Ranger dans… », rangement automatique par Haiku (titrer.py) | oui | non | dépend des projets/sujets ; remplacé par « Récentes » (7 jours, la plus récente en haut) |
| Recherche dans la liste (titre + texte des messages, `/claude/chercher`), croix pour effacer | oui | oui | |
| Renommer, épingler, mettre à la corbeille, restaurer (`/claude/renommer`, `/epingler`, `/supprimer`, `/restaurer`), sélection multiple | oui | oui | |
| Glisser une conversation (téléphone, comme Mail) | oui | oui | |
| Lu / pas lu synchronisé ordi ↔ téléphone (`/claude/vu`, vus.json) | oui | oui | |
| Nouvelle conversation, idées de départ, « Bonjour <prénom> » | oui | oui | prénom lu dans COCKPIT_PRENOM |
| Tours dans leur propre unité systemd (survivent à un redémarrage du Cockpit), plafond mémoire 2,5 Go, priorité basse | oui | oui | |
| Reprise de conversation (`--resume`, sessions communes à tous les comptes) | oui | oui | |
| File d'attente adaptative « place » (`raison_attente`, ordonnanceur, 1 départ / 20 s, mémoire et pression du noyau) | oui | oui | |
| Message glissé pendant que Claude travaille, file des messages, « Arrêter et envoyer » | oui | oui | |
| Modes (auto, manuel, modifs, plan, ignorer), « Autoriser » un outil refusé pour ce message | oui | oui | |
| Choix du modèle par conversation (Opus, Fable, Sonnet, Haiku, « Plus de modèles ») et de l'effort (Faible → Max) | oui | oui | |
| Liste des modèles tenue à jour toute seule (`modeles.py`, minuteur 3 h, `/modeles.json`, alias → dernier modèle dans lancer.py) | oui | oui | message « nouveau modèle » sur la messagerie retiré (pas d'agent de messagerie) |
| Compte : rotation ou compte forcé, réserve de chaque compte (fenêtre « Compte ») | oui | oui | |
| Rotation sans accroc : compte qui tombe en plein tour → mis de côté 10 min, la conversation repart seule sur le suivant | oui | oui | |
| Jeton d'un an (`.jeton-long`), lecture du quota par un appel d'1 jeton, connexion normale coupée → longue durée | oui | oui | |
| Connecteurs claude.ai (`CLAUDE_CONNEXIONS=1`, repli longue durée si refus) | oui | oui | |
| Jetons des scripts visibles dans le Token Tracker (`journaliser_conso` de l'enveloppe) | oui | oui | |
| Repli DeepSeek quand tous les comptes sont pleins | oui | non | propre à l'installation d'origine ; la vraie erreur de quota s'affiche |
| Pièces jointes : images (réduites à 2000 px), fichiers (50 Mo, 50 par message), coller / glisser, long texte collé → .md joint | oui | oui | limite de fichier 20 → 50 Mo dans le kit |
| Dictée dans la saisie (bille, annuler, Entrée = transcrire et envoyer, correction qui enrichit le dictionnaire) et bandeau « Remettre » des dictées ratées | oui | oui | service de dictée du kit (dictee/), servi par le Cockpit sur /dictee/ |
| « AirDrop maison » : fichiers reçus du raccourci iPhone/Mac, bandeau + Joindre (`/claude/partage(s)`) | oui | oui | tout type de fichier (élargi ici le 11/12, reporté dans l'origine le 16/12) ; raccourci lancé seul : « Ce que j'ai copié ». Origine seulement (16/12) : fichier sans nom renommé d'après son contenu (nommer_partage, Haiku), et sans limite de taille (réception en flux, Joindre par référence, trombone > 20 Mo par /claude/partage?pris=1), à reporter ici |
| Réponses rapides : bloc ```choix, ligne « 👉 À toi », boutons de secours (`choix.py`) | oui | oui | |
| Titre automatique (Haiku), revérifié au 10e, au 30e, puis tous les 30 messages, jamais si renommé à la main (`titrer.py`) | oui | oui | |
| « ⏱️ ≈ … » → « fini vers HH:MM », dépassement signalé | oui | oui | |
| Barre d'avancement TaskCreate/TaskUpdate fondue dans « Claude travaille · … » | oui | oui | |
| Point des assistants toutes les 3 min (pastille vivante), reprise auto des équipes coupées | oui | oui | |
| Conversation qui pèse le plus sur le serveur (mémoire, processeur) | oui | oui | |
| Contexte utilisé (pastille %) et « Repartir à neuf » (`/claude/repartir`) | oui | oui | |
| Bouton « Copier » sous chaque réponse, « deux pages » sur chaque valeur à copier | oui | oui | |
| Tableaux markdown compacts sur téléphone | oui | oui | |
| Captures montrées dans le chat (lien vers une image du Cockpit → image sous le lien) | oui (www/captures) | oui | `$COCKPIT_DATA/captures`, servi sur `/captures/` |
| Aperçu des liens et images dans une fenêtre du Cockpit (liens.js, `/lien/cadre`), zoom sur image, téléchargement, Safari sur iPhone | oui | oui | |
| Hook « toujours en français » | oui | oui | |
| Consigne système (français, À toi, choix, ⏱️, TaskCreate, assistants) | oui | oui | sans projets/sujets/outils, ni « ma semaine », ni musique, ni agent de messagerie |
| Conversation de chantier / sujet / outil (`ch-`, `su-`, `os-`), carte d'étapes ```etapes, lien vers la fiche | oui | non | dépend des projets |
| Lecteur d'extraits ```musique (`/claude/extrait`) | oui | non | musique exclue |
| « Conversation la plus pertinente » pour un outil (`/claude/pertinente`) | oui | non | dépend de la page Outils |
| Résumé Touch Bar (`/claude/resume?tb=`) | oui | non | Touch Bar exclue ; `/claude/resume` (état en quelques octets) reste |
| Carte « travaux en direct » de l'accueil | oui | non | pas d'accueil |
| Notifications push « Claude a fini / t'attend » (notifications.py, `/notifs/*`, clés VAPID, pywebpush, appel en fin de tour) | oui | non | retirées exprès (pas utilisées) ; la pastille sur l'icône de l'app reste |

## Plusieurs fenêtres (fenetres.js)
| Fonction | Origine | Kit | Si absent, pourquoi |
|---|---|---|---|
| Bouton en haut sur ordi, 1 à 8 fenêtres, « + Fenêtre » (nouvelle conversation vide), × | oui | oui | |
| Dispositions (côte à côte, pile, colonnes, grille, 1 grande + n, 2 rangées), poignées à glisser, ⤢ / double-clic, « en grand » | oui | oui | |
| Glisser un titre sur une autre fenêtre pour échanger, Échap, ⌥1 … ⌥8 | oui | oui | |
| Vague verte / orange, pastilles en haut, « Actives », taille du texte A− / A+ | oui | oui | |
| Menu ⌄ : « Nouvelle conversation Claude », recherche (titre + texte), conversations récentes | oui | oui | |
| Volet ouvert dans une fenêtre → l'agrandit ; liens ouverts par-dessus tout le Cockpit | oui | oui | |
| Sous le titre : chantier / sujet / outil de la conversation | oui | non | « Conversation libre » ou « Épinglée » (pas de projets) |

## Menu, recherche, thème (index.html)
| Fonction | Origine | Kit | Si absent, pourquoi |
|---|---|---|---|
| Menu de côté sur ordi (réductible, ⌘1…), barre du bas sur téléphone, pastilles | oui | oui | 3 pages : Claude, Serveur, Jetons |
| Recherche partout (loupe, ⌘K, « / », ↑ ↓ Entrée) | oui | oui | pages, conversations Claude (titre + texte), fichiers du serveur ; sans projets/idées/agents/applis |
| Thème clair / sombre en un toucher, suit l'appareil | oui | oui | |
| Fenêtres par ouvrirFeuille (poignée, ×, animations iPhone), bandeau « Annuler » | oui | oui | |
| « Nouvelle version · Recharger », ouverture instantanée hors ligne, service worker | oui | oui | |
| Mode `?panneau`, `?fenetre`, `&tete=1` | oui | oui | |
| Bouton + flottant | Noter une idée | Nouvelle conversation | pas de boîte à idées |
| ↻ : relance Token Tracker + collecte, avec temps restant (`/actualiser`) | oui | simplifié | relit les mesures ; le Token Tracker a son propre « Actualiser » |
| Pages Accueil, Projets, Agents, Outils, Idées, Argent, « Plus », Noter, notifications | oui | non | hors périmètre du kit |

## Page Serveur (serveur.js, collecte.py, vps.py)
| Fonction | Origine | Kit | Si absent, pourquoi |
|---|---|---|---|
| Processeur, mémoire, disque, charge, réseau, « choses à faire », qui consomme, historique, mises à jour, redémarrage | oui | oui | |
| Services en panne, services du Cockpit, conteneurs Docker (si installé), ce qui prend de la place | oui | oui | |
| Explorateur de fichiers (tailles, recherche, aperçu, téléchargement, secrets jamais affichés) | oui | oui | |
| Test de vitesse (minuteur + « Mesurer maintenant ») | oui | oui | |
| Sauvegarde chiffrée vers Google Drive (restic + rclone) | oui | en option | désactivée par défaut, `sauvegarde/activer.sh` |
| Offre et prix du VPS, disque de stockage en plus, sauvegarde de l'agent de messagerie | oui | non | propres à l'installation d'origine |
