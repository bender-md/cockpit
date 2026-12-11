# Dictée maison (façon Wispr Flow) + raccourci « Envoyer au Cockpit »

## Ce que c'est
`serveur.py` (bibliothèque standard Python + ffmpeg) écoute `127.0.0.1:$PORT_DICTEE` (9151). Le Cockpit le sert sous
`$COCKPIT_URL/dictee/` (le serveur accepte le chemin avec ou sans le préfixe `/dictee`). Service : `dictee.service`.
Données : `$COCKPIT_DATA/dictee/` → `journal.jsonl` (chaque dictée), `appels.jsonl` (chaque appel à un moteur, pour les quotas),
`audios/` (original de chaque dictée, effacé après 30 jours), `dictionnaire.json` (part VIDE, apprend des corrections),
`contexte/` (les mots de l'utilisateur, voir plus bas).

## Moteurs (dans l'ordre)
1. **Groq Whisper large-v3** (`GROQ_API_KEY`, gratuit, console.groq.com) : audio compacté (blancs > 1 s ramenés à 0,6 s), coupé
   aux silences en morceaux de ≈ 45 s envoyés en parallèle ; 2e oreille Whisper turbo ; puis **nettoyage Claude Haiku**
   par `$CLAUDE_BIN -p --model haiku` (abonnement, sans outils ni MCP) qui fusionne les deux versions. Secours du nettoyage :
   gpt-oss-120b chez Groq. Si tout nettoyage échoue : le texte de Whisper tel quel (vrai texte entendu).
2. **Gemini Flash** (`GOOGLE_API_KEY`) : seulement si la clé est posée (sinon sauté sans erreur). Sert de relais et de 2e avis.
   Google refuse certaines adresses de serveur (400 « User location is not supported ») : visible dans `appels.jsonl`.
3. **Whisper small local** : seulement si installé (`installer.sh --whisper-local`, faster-whisper dans `/opt/cockpit/.venv`, ≈ 1 Go).
Aucun moteur ne répond → erreur claire (502 + message en français), jamais de texte inventé. Audio silencieux → aucun moteur appelé.
Filtres gardés : génériques inventés par Whisper (« Sous-titres… », « Merci d'avoir regardé… »), phrases d'assistant
(« Bien sûr, voici… »), réponse en boucle, correction qui perd plus de 20 % des mots refusée, marques DOUTE `{{a|b}}`.

## Adresses
| Adresse | Pour quoi |
|---|---|
| `POST /dictee/transcrire?source=cockpit[&test=1]` | audio brut → `{id, texte, ms, moteur, doutes}` |
| `POST /dictee/correction {id, final}` | le dictionnaire apprend des mots corrigés |
| `POST /dictee/doute {id, choisi, autres}` | réponse à « Tu voulais dire… ? » |
| `POST /dictee/prechauffer` | le micro est touché : un Haiku démarre pendant qu'on parle (≈ 1 s gagnée) |
| `GET /dictee/stats` | carte « Dictée » du Token Tracker (même format que l'original + `moteurs` et `actif` par quota) |
| `GET /dictee/oubliees`, `POST /dictee/vue` | dictées écrites mais jamais arrivées à l'écran (bandeau « Remettre » du Cockpit) |
| `GET /dictee/raccourci` | raccourci « Envoyer au Cockpit » signé (`/raccourci/envoyer` : même fichier) |
| `GET /dictee/sante` | `{"ok": true, "moteurs": […]}` |

## Raccourci Apple (dossier ../raccourcis)
- `envoyer.cherri` (« Envoyer au Cockpit », l'AirDrop maison) : dans Partager (images, fichiers, PDF, vidéos, texte, liens) et en
  Action rapide du Finder ; lancé seul, il propose « Dernière capture d'écran » ou « Choisir des fichiers ». Chaque élément part
  en corps brut sur `POST $COCKPIT_URL/claude/partage?nom=<nom.ext>` (texte et lien → petit fichier `texte.txt` / `lien.txt`).
  Notification « Envoyé au Cockpit ✓ » ; si le Cockpit répond `{"erreur": …}`, une alerte « Pas envoyé » avec le message.
- `fabriquer.sh <COCKPIT_URL> [dossier]` : télécharge Cherri v2.3.0 (release officielle GitHub, empreinte sha256 vérifiée) dans
  `raccourcis/bin/`, remplace `__COCKPIT_URL__`, compile, puis `signer.py` signe par HubSign (RoutineHub, même service que
  `cherri --hubsign`, il faut Internet). Sortie : `$COCKPIT_DATA/raccourcis/Envoyer au Cockpit.shortcut` (commence par AEA1),
  à ouvrir sur l'iPhone ou le Mac depuis `$COCKPIT_URL/dictee/raccourci`. À relancer si l'adresse du Cockpit change.
- `signer.py` corrige un défaut de Cherri v2.3.0 : `const r = rawAction(…)` perd l'identifiant de l'action (l'envoi du fichier
  brut demande une action brute, `fileRequest()` de Cherri n'acceptant qu'un dictionnaire).
- Sur le Mac, les mêmes fichiers `.shortcut` s'ouvrent dans l'app Raccourcis. « Envoyer au Cockpit » apparaît dans Partager ; pour
  l'avoir dans le Finder (clic droit → Actions rapides), ouvrir le raccourci → ⓘ Détails → cocher « Utiliser comme action rapide »
  (et « Finder ») si ce n'est pas déjà coché. Au premier envoi, iPhone et Mac demandent d'autoriser l'adresse du Cockpit : « Toujours autoriser ».

## Rattrapage et doutes (gardés)
- Dictée écrite mais jamais arrivée à l'écran (iPhone mis de côté pendant l'attente) : `GET /oubliees` liste les dictées du
  Cockpit d'au moins 20 s des dernières 24 h jamais reçues ; l'écran Claude affiche le bandeau « Remettre » et répond `POST /vue`.
- « Tu voulais dire… ? » : le moteur marque `{{meilleure|autre}}` (2 au plus), l'écran Claude propose les choix, `POST /doute`
  apprend la réponse (un mot de la liste ou du contexte perso n'est plus demandé).

## Contexte perso (dossier `contexte/`, facultatif)
Les mots de l'utilisateur (noms de gens, clients, marques, jargon), validés par lui, dans `$COCKPIT_DATA/dictee/contexte/mots.json`.
Le serveur les relit à chaque changement (sans redémarrer) : indice Whisper (≈ 450 caractères, mots des corrections d'abord),
consigne de Haiku (300 mots au plus, avec description), doutes. Sources, chacune facultative : dictées corrigées (automatique),
conversations Claude Code (Haiku par lots, 2 en parallèle, `--strict-mcp-config`, déjà lu = jamais relu), Granola (API publique
avec `GRANOLA_API_KEY`, ou MCP officiel lu par son Claude, ou exports .md/.txt), `mes-mots.md` à la main, et
`PROMPT-MES-MOTS.md` à coller dans son Claude.ai/ChatGPT. `construire.py --sources claude,granola,fichier --proposer` écrit
`mots-proposes.md` (à montrer), `--valider` fait entrer les lignes `[x]`. Notice pour son Claude : `contexte/LISEZ-MOI.md`.

## Retiré par rapport à l'original
WARP/proxy pour Gemini, boucle d'apprentissage du matin et banc d'essai, dépôt de gros fichiers (`PUT /depot`) et son alerte,
outils de comparaison des moteurs, export Wispr, dictionnaire et consignes personnelles (la consigne prend `COCKPIT_PRENOM`),
réglage « Gemini d'abord » (ici Groq + Haiku d'abord : gratuit et quota large ; Gemini en relais s'il a une clé),
adresses pour l'appli Mac OpenWhispr (`/v1/audio/transcriptions`, `/v1/models`) et raccourci iPhone « Dictée »
(`dictee.cherri`, envoi en base64, réponse `format=texte`) : la dictée se fait dans l'écran Claude du Cockpit.

## Installer / vérifier
`installer.sh [--whisper-local]` : ffmpeg, copie dans `/opt/cockpit/{dictee,raccourcis}`, dictionnaire vide si absent, service,
contexte perso (code + `mes-mots.md` modèle), puis `fabriquer.sh $COCKPIT_URL`. `verifier.sh` : service, `/sante`, `/stats`,
`/oubliees`, raccourci « Envoyer au Cockpit » signé et servi, contexte perso lisible, et si
`GROQ_API_KEY` est posée un vrai essai (voix espeak-ng si présente, sinon un bip) en mode test (ne compte pas dans les chiffres).
