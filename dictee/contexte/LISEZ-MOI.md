# Contexte perso de la dictée — à lire par le Claude qui installe

But : que la dictée écrive juste les mots de l'utilisateur (noms de gens, clients, marques, outils, jargon). Le serveur de
dictée lit `$COCKPIT_DATA/dictee/contexte/mots.json` à chaque dictée (sans redémarrer) et donne ces mots :
- à Whisper (Groq, si la clé est posée), en indice, limité à ≈ 450 caractères (les mots appris des corrections d'abord, puis les plus fréquents) ;
- à l'IA qui corrige le texte (gpt-oss chez Groq ou Claude Haiku) : jusqu'à 300 mots avec leur courte description ;
- aux doutes « Tu voulais dire… ? » : un mot de la liste n'est plus demandé.

Commande unique (code dans `/opt/cockpit/dictee/contexte/`, données dans `/var/lib/cockpit/dictee/contexte/`) :

```
python3 /opt/cockpit/dictee/contexte/construire.py --sources claude,granola,fichier,wispr --proposer
python3 /opt/cockpit/dictee/contexte/construire.py --valider
```

**Rien n'entre sans validation.** `--proposer` écrit `mots-proposes.md` (groupé par source, chaque ligne `- [x] Mot : description`).
Montre ce fichier à l'utilisateur (résumé : nombre de mots par source + les 10-15 premiers, le reste sur demande), décoche
`[ ]` ce qu'il refuse, corrige l'orthographe qu'il te donne, puis lance `--valider`. Un mot refusé n'est plus jamais proposé.
Autres commandes : `--liste` (mots actifs), `--retirer "Mot"`.

## Brancher les sources : une à une, en demandant à l'utilisateur

Chaque source est facultative. Pour chacune : explique en une phrase ce qu'elle apporte, demande s'il la veut, branche-la,
lance `--proposer --sources <celle-là>`, montre la liste, `--valider`. Ne passe pas à la suivante sans sa réponse.

### a) Ses dictées corrigées — rien à faire
Quand il corrige un mot dicté avant d'envoyer, ou répond à « Tu voulais dire… ? », le mot est appris
(`dictionnaire.json`). C'est automatique ; `construire.py` s'en sert seulement pour ne pas reproposer ces mots.

### b) Ses conversations Claude Code du serveur
Ce qu'elle lit : ses messages à lui (pas les réponses de Claude, pas le code, pas les liens ni adresses) dans
`~/.claude/projects/**/*.jsonl` et `$COCKPIT_DATA/convs/*/evenements.jsonl`. Claude Haiku (`$CLAUDE_BIN`, son abonnement)
en tire les noms propres et mots rares, par lots de 15 000 caractères, 2 appels en même temps au plus, sans outils ni MCP.
- Demande-lui son accord (ses conversations passent par Claude Haiku de son propre compte).
- Premier passage : `--sources claude --max-lots 3 --proposer` (3 appels), montre le résultat ; s'il est content, relance sans
  `--max-lots 3` (10 lots par passage). Un message déjà lu n'est jamais relu (`lus.json`) : relancer ne coûte que le nouveau.
- Si Claude ne répond pas (compte déconnecté, quota), la commande le dit (PROBLÈME …) et ces lots seront relus la fois
  suivante : jamais de liste inventée.

### c) Granola (notes de réunion) — trois façons, de la plus simple à la plus complète
Demande-lui s'il utilise Granola, et laquelle de ces façons lui convient :
1. **API Granola** (offres Business et Enterprise) : dans l'appli Granola, Réglages → API (ou Connecteurs → Clés API) →
   créer une clé (commence par `grn_`, accès « notes personnelles »). Il te la donne : écris-la dans
   `/etc/cockpit/secrets.env` sous la forme `GRANOLA_API_KEY=…` (chmod 600, ne la répète jamais dans la conversation).
   `construire.py --sources granola --proposer` télécharge les notes des 90 derniers jours (`--jours`, `--granola-max 60`)
   dans `contexte/granola/api/` : titre, noms des participants, résumé (jamais d'e-mail ni de transcription), puis Haiku
   les lit. Doc : https://docs.granola.ai (API publique `https://public-api.granola.ai/v1`, `GET /notes`, `GET /notes/{id}`).
2. **MCP officiel de Granola** (toutes les offres, connexion par son compte dans le navigateur) : dans ton Claude Code,
   `claude mcp add granola --transport http https://mcp.granola.ai/mcp --scope user`, puis `/mcp` → granola → s'authentifier
   (il ouvre le lien sur son téléphone ou son Mac). Ensuite, à ta demande, lis ses réunions récentes avec les outils Granola et
   écris chaque réunion en `.md` (titre, noms des participants, résumé ; sans e-mail) dans
   `/var/lib/cockpit/dictee/contexte/granola/mcp/`. Puis `--sources granola --proposer`. À refaire quand il le demande.
3. **Exports à la main** : il copie le texte de ses notes (ou les envoie au Cockpit par « Envoyer au Cockpit ») ; range les
   fichiers `.md` / `.txt` dans `/var/lib/cockpit/dictee/contexte/granola/`, puis `--sources granola --proposer`.

### d) Le fichier `mes-mots.md` (à la main)
`/var/lib/cockpit/dictee/contexte/mes-mots.md`, une ligne par mot : `- Mot : courte description` (description facultative).
L'installation en pose un modèle vide. Il peut te dicter des mots : ajoute-les, puis `--sources fichier --proposer` et `--valider`.

### f) Son historique Wispr Flow (s'il utilise ou a utilisé Wispr Flow sur son Mac)
Ce qu'elle apporte : son dictionnaire Wispr (les mots qu'il y a lui-même ajoutés ou corrigés, proposés tels quels) et le
texte de ses anciennes dictées (lu par Haiku comme les conversations). Rien d'autre n'est lu (ni audio, ni captures, ni e-mail).
1. Demande-lui s'il a Wispr Flow sur son Mac et son accord pour en lire l'historique.
2. Sur son Mac, Wispr Flow **quitté** (menu de la barre → Quit), la base est
   `~/Library/Application Support/Wispr Flow/flow.sqlite`. Copie-la sur le serveur :
   - si tu tournes sur son Mac : `scp ~/Library/Application\ Support/Wispr\ Flow/flow.sqlite root@<serveur>:/var/lib/cockpit/dictee/contexte/wispr/`
   - sinon : il ouvre le Finder → Aller → Aller au dossier… → colle `~/Library/Application Support/Wispr Flow/` → envoie
     `flow.sqlite` par « Envoyer au Cockpit » (clic droit → Actions rapides) ; range le fichier reçu
     (`/var/lib/cockpit/partages/…flow.sqlite`) dans `/var/lib/cockpit/dictee/contexte/wispr/flow.sqlite`.
   Wispr ne garde parfois que les dictées récentes sur le Mac : c'est normal s'il y en a peu.
3. `construire.py --sources wispr --proposer` → montre la liste → `--valider`. Ensuite tu peux effacer la copie
   (`rm /var/lib/cockpit/dictee/contexte/wispr/flow.sqlite`) après lui avoir demandé : les mots validés restent.

### e) Le prompt « mes mots » pour son Claude.ai ou ChatGPT
Son assistant habituel le connaît déjà. Donne-lui le bloc de `PROMPT-MES-MOTS.md` à coller (en bloc de code, pour qu'il le
copie d'un toucher). Il reçoit un fichier `mes-mots.md` : il te l'envoie par « Envoyer au Cockpit » (il attend dans l'écran
Claude, bouton Joindre) ou colle le texte. Fusionne-le dans `mes-mots.md` (sans écraser ses lignes à lui), puis
`--sources fichier --proposer`, montre la liste, `--valider`.

## Vérifier
`--liste` montre les mots actifs. Pour un essai : demande-lui de dicter une phrase avec un nom de la liste ; il doit sortir
écrit exactement comme dans la liste. Le fichier `mots.json` peut être relu et corrigé à la main (format :
`{"mots": [{"mot", "description", "source", "poids"}]}`).

## Plus tard (seulement s'il le demande)
Relancer `--proposer` de temps en temps (ex. une fois par semaine) pour les nouvelles conversations et réunions. Ne pose pas
de minuterie sans son accord : la liste doit toujours être validée par lui.
