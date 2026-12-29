# Dictée maison (façon Wispr Flow) + raccourci « Envoyer au Cockpit »

## Ce que c'est
`serveur.py` (bibliothèque standard Python + ffmpeg) écoute `127.0.0.1:$PORT_DICTEE` (9151). Le Cockpit le sert sous
`$COCKPIT_URL/dictee/` (le serveur accepte le chemin avec ou sans le préfixe `/dictee`). Service : `dictee.service`.
Données : `$COCKPIT_DATA/dictee/` → `journal.jsonl` (chaque dictée), `appels.jsonl` (chaque appel à un moteur, pour les quotas),
`audios/` (original de chaque dictée, effacé après 30 jours), `dictionnaire.json` (part VIDE, apprend des corrections),
`contexte/` (les mots de l'utilisateur, voir plus bas).

## Moteurs (rien de payant)
**Écoute**
1. **Parakeet v3 int8 sur ce serveur** (`local/moteur.py`, service `dictee-local`, `127.0.0.1:$PORT_DICTEE_LOCAL`, 9152 par défaut) :
   sans clé, sans limite, rien ne sort du serveur. Gardé chaud en mémoire (plafond du service : 2,5 Go). Il faut 6 Go de mémoire au
   moins, Python 3.12 et 2 Go de disque libre ; sinon `installer.sh` le dit et continue. Versions pip figées (`local/exigences.txt`).
2. **Whisper chez Groq** si `GROQ_API_KEY` est posée (gratuit, ≈ 100 envois par jour et par modèle) : il écoute d'abord, UN envoi par
   dictée (un par morceau de 45 s au-delà d'une minute, un de plus si un passage paraît sauté), Parakeet sert de 2e oreille. Réserve
   vide, ou dictée courte quand elle baisse : Parakeet seul.
3. **Gemini Flash** si `GOOGLE_API_KEY` est posée : dernier relais. Google refuse certaines adresses de serveur (voir `appels.jsonl`).

**Correction** (`corriger()`, selon `COCKPIT_FORFAIT`)
- « pro » (économe) : dictée de moins de 8 s ou de 12 mots au plus, sans mot douteux → nettoyage simple sans IA (« euh », petits mots
  répétés, corrections apprises, majuscule et point). Sinon gpt-oss-120b chez Groq si la clé existe, puis Claude Haiku. Jamais Sonnet.
  Mot douteux : les deux écoutes diffèrent, ou un mot ressemble à un mot de la liste sans l'être, ou a déjà été corrigé selon la phrase.
- « max » : Claude Haiku, Sonnet s'il est en panne, puis gpt-oss-120b.
- Tout échoue : nettoyage simple (vrai texte entendu). Changer de forfait : redémarrer le service `dictee`.

Aucun moteur ne répond → erreur claire (502 + message en français, enregistrement gardé), jamais de texte inventé. Audio silencieux →
aucun moteur appelé. Garde-fous : blancs de plus d'1 s ramenés à 0,6 s, génériques inventés (« Sous-titres… », « Merci d'avoir
regardé… »), phrases d'assistant (« Bien sûr, voici… »), réponse en boucle, correction refusée si elle perd plus de 20 % des mots ou si elle
répond à la personne au lieu de corriger, marques DOUTE `{{a|b}}`.

**Modèle** (`local/modele.py`) : `huggingface.co/istupakov/parakeet-tdt-0.6b-v3-onnx`, révision et empreintes sha256 figées, reprise si
coupé, fichier différent jamais gardé ; dans `$COCKPIT_DATA/dictee/parakeet` (660 Mo). Modèle d'origine : NVIDIA
`parakeet-tdt-0.6b-v3`, licence CC-BY-4.0.
**Amorce française** (`local/amorce.sh`, `parakeet/amorce.wav`) : ≈ 4 s de voix de synthèse espeak-ng, entendues avant chaque morceau puis
retirées grâce au minutage. Parakeet devine la langue seul : sans elle, il fait plus de fautes et peut basculer en anglais. Ne pas retirer.
Parfois, derrière l'amorce, le moteur saute une phrase : si le texte a moins d'un mot par seconde, il réécoute sans elle.
**Mesures** (128 vraies dictées, 3 500 mots, écart avec le texte validé) : sans amorce 14,6 %, amorce espeak 13,8 %, amorce espeak + réécoute
13,3 %, soit autant qu'avec une vraie voix (13,3 %) ; aucune phrase passée en anglais dans les quatre cas.
Sur 2 processeurs, sans clé : 10 s de parole → 2,4 s d'écoute (4,7 s avec Haiku) ; 40 s → 8,3 s (11 s avec Haiku), ou 4,5 s si le son est
arrivé pendant la parole. Mémoire : 1,6 Go au repos, 2,0 Go au plus fort.

## Écrire pendant qu'on parle, liaison coupée
- Le Cockpit envoie le son par paquets (`POST /avance?ref=X&de=<octets déjà reçus>`) ; chaque passage fini (7 s au moins, coupé à un silence)
  est écrit tout de suite par Parakeet. À l'arrêt, `/transcrire?ref=X` (son complet) n'a plus que la fin à écrire. Paquet perdu, son
  différent ou trop peu de mots : tout est refait normalement.
- `GET /resultat?ref=X` : la liaison a cassé pendant l'attente, le Cockpit redemande le texte. Le même `ref` n'est jamais transcrit deux fois.
- `journal.jsonl` : `avance` (secondes prêtes à l'arrêt), `avance_ratee`, `ms_ecoute` (le reste de `ms` = correction), `correcteur`
  (simple, gpt-oss, haiku, sonnet), `refus` (dernière correction refusée ou en panne).

## Ce que la dictée retient
Réponse à « Tu voulais dire… ? » ou retouche avant l'envoi : un mot jamais employé (« Upspot ») devient une règle (`corrections`) ; un mot qui
existe est retenu avec sa phrase (`choix`), l'IA s'en sert seulement si le sujet est le même. Même réponse dans 2 dictées = plus demandé.
Tout se fait au moment de la réponse, aucune tâche de nuit.

## Adresses
| Adresse | Pour quoi |
|---|---|
| `POST /dictee/transcrire?source=cockpit[&ref=X][&test=1]` | audio brut → `{id, texte, ms, moteur, doutes}` |
| `POST /dictee/avance?ref=X&de=N`, `GET /dictee/resultat?ref=X` | écrire pendant qu'on parle ; retrouver une dictée après une coupure |
| `POST /dictee/correction {id, final}` | le dictionnaire apprend des mots corrigés |
| `POST /dictee/doute {id, choisi, autres}` | réponse à « Tu voulais dire… ? » |
| `POST /dictee/prechauffer` | le micro est touché : Haiku démarre pendant qu'on parle (en « pro » : seulement quand la dictée s'allonge, et sans clé Groq) |
| `GET /dictee/stats` | carte « Dictée » du Token Tracker (`quotas` : groq, groq_turbo, parakeet, haiku, sonnet, gpt_oss, local, gemini3, gemini_avis) |
| `GET /dictee/oubliees`, `POST /dictee/vue` | dictées écrites mais jamais arrivées à l'écran (bandeau « Remettre » du Cockpit) |
| `GET /dictee/raccourci` | raccourci « Envoyer au Cockpit » signé (`/raccourci/envoyer` : même fichier) |
| `GET /dictee/sante` | `{"ok", "moteurs": […], "parakeet": pret/charge/eteint/absent, "econome"}` |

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
Le serveur les relit à chaque changement (sans redémarrer) : indice Whisper (Groq, ≈ 450 caractères, mots des corrections d'abord),
consigne de la correction (300 mots au plus, avec description), doutes. Sources, chacune facultative : dictées corrigées (automatique),
conversations Claude Code (Haiku par lots, 2 en parallèle, `--strict-mcp-config`, déjà lu = jamais relu), Granola (API publique
avec `GRANOLA_API_KEY`, ou MCP officiel lu par son Claude, ou exports .md/.txt), `mes-mots.md` à la main, et
`PROMPT-MES-MOTS.md` à coller dans son Claude.ai/ChatGPT. `construire.py --sources claude,granola,fichier --proposer` écrit
`mots-proposes.md` (à montrer), `--valider` fait entrer les lignes `[x]`. Notice pour son Claude : `contexte/LISEZ-MOI.md`.

## Retiré par rapport à l'original
Boucle d'apprentissage du matin et banc d'essai, dépôt de gros fichiers (`PUT /depot`) et son alerte,
outils de comparaison des moteurs, export Wispr, dictionnaire et consignes personnelles (la consigne prend `COCKPIT_PRENOM`),
Whisper small local (remplacé par Parakeet),
adresses pour l'appli Mac OpenWhispr (`/v1/audio/transcriptions`, `/v1/models`) et raccourci iPhone « Dictée »
(`dictee.cherri`, envoi en base64, réponse `format=texte`) : la dictée se fait dans l'écran Claude du Cockpit.

## Installer / vérifier
`installer.sh` : ffmpeg, Parakeet (bibliothèques, modèle, amorce, service `dictee-local`), copie dans `/opt/cockpit/{dictee,raccourcis}`, dictionnaire vide si absent, service,
contexte perso (code + `mes-mots.md` modèle), puis `fabriquer.sh $COCKPIT_URL`. `verifier.sh` : service, `/sante`, `/stats`,
`/oubliees`, raccourci « Envoyer au Cockpit » signé et servi, contexte perso lisible, et dès
qu'un moteur est en marche un vrai essai (voix espeak-ng si présente, sinon un bip) en mode test (ne compte pas dans les chiffres).
