# Installer le Cockpit — guide pour Claude

> **Pour la personne qui installe :** ouvre Claude Code (sur ton Mac, ou directement sur ton serveur) et écris :
> « Lis INSTALLER-AVEC-CLAUDE.md et installe-moi le Cockpit. » Claude te demandera ce qu'il faut, une chose à la fois.

---

**Claude, ce qui suit s'adresse à toi.** Tu installes le Cockpit pour la personne avec qui tu parles (« l'utilisateur ») :
un écran Claude Code dans son téléphone et son ordinateur, le suivi de son serveur, le Token Tracker (ses quotas Claude),
une dictée vocale maison et « Envoyer au Cockpit » (envoyer une capture ou un fichier depuis l'iPhone ou le Mac vers
une conversation). Tout tourne sur SON serveur ; rien ne part chez quelqu'un d'autre.

## Comment te comporter
- Écris en français simple, court, sans jargon. Il te lit peut-être sur son téléphone.
- **Une seule demande à la fois.** Explique en une phrase pourquoi tu en as besoin, attends sa réponse, vérifie, passe à la suite.
  Garde la liste des étapes (TaskCreate / TaskUpdate si tu l'as) pour qu'il voie où on en est.
- **Secrets :** une clé, un mot de passe, un code ne se répète jamais dans la conversation et ne s'écrit jamais dans un fichier
  du dépôt. Les clés vont dans `/etc/cockpit/secrets.env` (chmod 600). Si l'utilisateur te colle une clé, range-la et dis
  « clé rangée », sans la réafficher.
- **Teste chaque étape** avant de dire qu'elle est faite (commande, `curl`, `verifier.sh`), et dis en une ligne ce que tu as testé.
  Ce que tu ne peux pas voir (son iPhone, son Mac) : demande-lui ce qu'il voit, ou une capture.
- Ce qui est facultatif est marqué **(facultatif)** : propose-le, ne l'impose pas.
- Si une étape échoue deux fois, arrête-toi, cherche la vraie cause (journaux : `journalctl -u <service> -n 50`) et explique.

## Ce qu'il faut à la fin (critère de réussite)
1. `./install.sh --verifier` sur le serveur affiche « Tout est bon. »
2. Sur son iPhone, l'icône « Cockpit » est sur l'écran d'accueil : il écrit « Réponds juste OK » et reçoit la réponse.
3. Sur son Mac, le Cockpit s'ouvre comme une appli Chrome (icône dans le Dock).
4. Une dictée au micro de l'écran Claude donne un texte juste.
5. Une capture envoyée par « Envoyer au Cockpit » apparaît dans l'écran Claude (bandeau « Joindre »).
6. Le Token Tracker montre son quota Claude ; la page Serveur montre son processeur, sa mémoire et son disque.

---

## Étape 1 — Accès au serveur
- Demande-lui : as-tu un serveur (VPS) Ubuntu ou Debian ? Son adresse IP, et comment s'y connecter (utilisateur root,
  clé SSH ou mot de passe). S'il n'en a pas : un VPS à 2 cœurs / 4 Go / 40 Go suffit (Hetzner, OVH, Scaleway… ≈ 5-10 €/mois) ;
  aide-le à en choisir un, mais **c'est lui qui paie et crée le compte**.
- Si tu tournes sur son Mac : vérifie `ssh root@<ip> true`. Si ça demande un mot de passe à chaque fois, propose de poser
  sa clé (`ssh-copy-id root@<ip>`, il tape le mot de passe une fois lui-même). Ensuite, fais tout le reste par `ssh`.
- Si tu tournes déjà sur le serveur : passe à la suite.
- Vérifie : `cat /etc/os-release` (Ubuntu 22.04+ ou Debian 12+), `systemctl --version`, `id -u` = 0 (sinon `sudo -i`).
- Récupère le kit sur le serveur : `git clone https://github.com/bender-md/cockpit /root/cockpit-kit` (ou copie le dossier avec `scp -r`).

## Étape 2 — Son prénom
Demande comment il veut que le Cockpit l'appelle. Garde-le pour l'étape 4 (`--prenom`).

## Étape 3 — Tailscale (le réseau privé qui relie serveur, Mac et iPhone)
Pourquoi : le Cockpit n'est jamais ouvert sur Internet. Seuls ses appareils, reliés par Tailscale (gratuit), y accèdent,
avec une vraie adresse https (nécessaire pour le micro et l'appli iPhone).
1. Il crée un compte gratuit sur https://login.tailscale.com (Google, Apple ou GitHub) s'il n'en a pas.
2. Sur le serveur : `curl -fsSL https://tailscale.com/install.sh | sh` puis `tailscale up --ssh=false`
   → la commande affiche un lien `https://login.tailscale.com/a/…` : donne-le-lui (lien cliquable), il l'ouvre et accepte.
   Vérifie avec `tailscale status`.
3. Dans la console https://login.tailscale.com/admin/dns : il active **MagicDNS** et **HTTPS Certificates** (deux boutons).
   Vérifie : `tailscale cert $(tailscale status --json | python3 -c "import json,sys;print(json.load(sys.stdin)['Self']['DNSName'].rstrip('.'))")`
   ne renvoie pas d'erreur (puis tu peux effacer les fichiers .crt/.key créés dans le dossier courant).
4. Il installe l'appli **Tailscale** sur son iPhone (App Store) et sur son Mac (https://tailscale.com/download/mac),
   se connecte avec le même compte. Demande-lui de te dire quand c'est fait ; `tailscale status` doit montrer les 3 appareils.

## Étape 4 — Installer
```
cd /root/cockpit-kit && ./install.sh --prenom "<prénom>" --forfait pro
```
Demande-lui son abonnement Claude : ≈ 20 € par mois → `--forfait pro` (mode économe), ≈ 100 € et plus → `--forfait max`. Ça se change
plus tard avec `/opt/cockpit/forfait.sh pro|max`.
Le script installe Claude Code s'il manque, les 3 modules (Cockpit, Token Tracker, dictée), pose les services et publie le
Cockpit sur l'adresse Tailscale (https://<machine>.<tailnet>.ts.net). Les ✗ à la fin sont normaux tant que les étapes 5 et 6
ne sont pas faites. L'adresse est dans `/etc/cockpit/cockpit.env` (COCKPIT_URL) : donne-la-lui en lien cliquable.

## Étape 5 — Brancher son Claude (son abonnement Claude Pro / Max)
Pourquoi : chaque message de l'écran Claude lance Claude Code sur le serveur, avec SON compte.
```
/opt/cockpit/jetons/ajouter_compte.sh jeton "Mon compte"
```
→ affiche un lien : il l'ouvre, se connecte à son compte Claude, accepte, et la page donne un code. Il te colle le code :
```
/opt/cockpit/jetons/ajouter_compte.sh jeton-code "Mon compte" <CODE>
```
C'est une connexion d'un an (pas de reconnexion tous les mois). Vérifie : `/opt/cockpit/claude/bin/claude -p "Réponds juste OK"`.

**Plusieurs comptes (facultatif).** Demande-lui s'il a un 2e compte Claude. Si oui, pour chacun :
`ajouter_compte.sh jeton "Compte 2"` puis `jeton-code "Compte 2" <CODE>`. Dès 2 comptes, la rotation marche toute seule :
quand un compte approche de sa limite (92 %), le message suivant part sur le suivant, même au milieu d'une conversation.
L'ordre de priorité = l'ordre de `ajouter_compte.sh liste` (à changer dans `/var/lib/cockpit/comptes/comptes.json`).
Détails : `/opt/cockpit/claude/COMPTES.md`.

## Étape 6 — La dictée
Pourquoi : un micro dans l'écran Claude qui écrit proprement ce qu'il dit (sans « euh », ponctué, ses mots bien écrits).
1. **Rien à faire pour la base** : un moteur de dictée gratuit et sans limite (Parakeet) tourne sur le serveur s'il a 6 Go de mémoire ou plus.
   Vérifie : `/opt/cockpit/dictee/verifier.sh`.
   **Clé Groq (gratuite, facultative : un peu plus rapide ; nécessaire sur un petit serveur).** Il va sur https://console.groq.com/keys (compte gratuit), « Create API Key »,
   et te colle la clé (commence par `gsk_`). Range-la :
   `grep -q ^GROQ_API_KEY= /etc/cockpit/secrets.env && sed -i "s|^GROQ_API_KEY=.*|GROQ_API_KEY=<clé>|" /etc/cockpit/secrets.env || echo "GROQ_API_KEY=<clé>" >> /etc/cockpit/secrets.env`
   puis `systemctl restart dictee` et `/opt/cockpit/dictee/verifier.sh`.
2. **Clé Gemini (facultatif, relais gratuit si Groq est saturé).** https://aistudio.google.com/apikey → « Create API key » →
   `GOOGLE_API_KEY=…` dans le même fichier, puis `systemctl restart dictee`.
   Attention : Google refuse cette API depuis certains pays ou hébergeurs (erreur « User location is not supported ») ;
   dans ce cas, laisse tomber Gemini, Groq suffit.
3. **Ses mots à lui (facultatif, conseillé).** Lis `/opt/cockpit/dictee/contexte/LISEZ-MOI.md` et propose les sources une à une :
   son historique Wispr Flow s'il en avait un (dictionnaire + anciennes dictées), ses conversations Claude du serveur,
   Granola (notes de réunion), un fichier `mes-mots.md`, ou le prompt
   `/opt/cockpit/dictee/contexte/PROMPT-MES-MOTS.md` à coller dans son Claude.ai / ChatGPT (qui le connaît déjà) et qui lui
   sort sa liste de mots. Rien n'entre sans qu'il ait validé la liste.

Ce que la dictée fait toute seule ensuite : quand il corrige un mot avant d'envoyer, ou répond à « Tu voulais dire… ? »,
le mot est appris. Si une dictée se perd (téléphone mis de côté pendant l'envoi), un bandeau « Remettre » la rend.

## Étape 7 — Sur son iPhone
Fais-le pas à pas, en lui demandant ce qu'il voit à chaque fois.
1. Tailscale ouvert et connecté (étape 3).
2. **L'appli Cockpit :** il ouvre l'adresse du Cockpit dans **Safari** (pas Chrome) → bouton Partager → « Sur l'écran d'accueil »
   → Ajouter. Il ouvre le Cockpit depuis la nouvelle icône (plein écran, sans barre Safari).
3. **Micro :** dans l'écran Claude, il touche le micro → Safari demande l'accès au micro → Autoriser. S'il a refusé :
   Réglages → Apps → Safari → Micro → Demander/Autoriser.
4. **« Envoyer au Cockpit » (le raccourci) :** il ouvre `<adresse du Cockpit>/dictee/raccourci` dans Safari → « Ajouter le raccourci ».
   Puis, dans l'app Raccourcis : appui long sur « Envoyer au Cockpit » → Détails → coché « Afficher dans la feuille de partage ».
   Essai : il fait une capture d'écran → Partager → Envoyer au Cockpit. Au premier envoi, iPhone demande d'autoriser l'adresse :
   « Toujours autoriser ». Le bandeau « reçu · Joindre » apparaît dans l'écran Claude en quelques secondes.
   (Si le fichier du raccourci manque : `/opt/cockpit/raccourcis/fabriquer.sh "$COCKPIT_URL"` sur le serveur, il demande Internet.)
5. Essai final : il écrit « Réponds juste OK » dans une nouvelle conversation et reçoit « OK ».

## Étape 8 — Sur son Mac
1. Tailscale ouvert et connecté (étape 3).
2. **L'appli Cockpit, avec Google Chrome** (conseillé : vraie appli à part, avec son icône dans le Dock et dans Launchpad,
   qui s'ouvre dans sa propre fenêtre sans onglets ni barre d'adresse) :
   - Chrome installé (https://www.google.com/chrome/ s'il ne l'a pas) ;
   - il ouvre l'adresse du Cockpit dans Chrome → menu ⋮ (en haut à droite) → « Caster, enregistrer et partager »
     → « Installer la page en tant qu'appli… » → nom « Cockpit » → Installer.
     (Selon la version de Chrome, c'est aussi l'icône ⊕ « Installer » au bout de la barre d'adresse.)
   - Le Cockpit s'ouvre dans sa fenêtre : clic droit sur son icône dans le Dock → Options → « Garder dans le Dock ».
   - Si la page affiche une ancienne version après une mise à jour : ⌘⇧R dans la fenêtre du Cockpit.
   (Sans Chrome : Safari → menu Fichier → « Ajouter au Dock… ».)
   Sur un grand écran, le bouton « fenêtres » en haut permet d'ouvrir jusqu'à 8 conversations côte à côte (⌥1… pour passer de l'une à l'autre).
3. **Micro :** au premier toucher du micro, autoriser l'accès (Réglages Système → Confidentialité → Micro si besoin).
4. **« Envoyer au Cockpit » sur Mac :** il ouvre `<adresse du Cockpit>/dictee/raccourci` dans Chrome → le fichier se télécharge
   → il l'ouvre (double-clic dans Téléchargements) → l'app Raccourcis l'importe (« Ajouter le raccourci »).
   Dans Raccourcis : clic droit sur le raccourci → Détails → cocher « Utiliser comme action rapide » (et « Finder ») et
   « Afficher dans la feuille de partage ». Ensuite : clic droit sur un fichier dans le Finder → Actions rapides → Envoyer au Cockpit.

## Étape 9 — Sauvegarde vers Google Drive (facultatif)
Propose-la une fois tout le reste fini : une copie chiffrée du serveur chaque nuit sur son Google Drive. S'il la veut,
suis le mode d'emploi en tête de `/opt/cockpit/cockpit/sauvegarde/activer.sh` (≈ 10 min, il crée un accès Google à lui).

## Étape 10 — Fin
1. `cd /root/cockpit-kit && ./install.sh --verifier` → « Tout est bon. »
2. Montre-lui en 5 lignes ce qu'il a : écran Claude (choisir le modèle et l'effort en bas, joindre des fichiers, plusieurs
   fenêtres sur Mac), page Serveur, page Jetons, micro, « Envoyer au Cockpit ».
3. **Explique-lui « Ouvert à côté »** (avec un exemple) : quand il lance un nouveau sujet au milieu d'une conversation
   (« au fait, répare-moi la dictée »), son Claude ouvre tout seul une nouvelle conversation avec ses mots et lui répond
   « Ouvert à côté : [lien] », puis continue le sujet en cours. Chaque sujet garde son fil ; il n'a rien à faire.
4. Le dossier de travail des Claude du Cockpit est `/root/espace-claude` ; son `CLAUDE.md` contient les règles : façon de
   répondre (⏱️ durée, « 👉 À toi » + boutons, français court…), prudence (rien supprimé sans liste, tester avant de dire fini,
   ménager le serveur selon sa taille…), modifier le Cockpit, « Ouvert à côté », et quelques suggestions à activer s'il veut.
   Résume-les-lui en 4 lignes et dis-lui qu'il peut en ajouter, en retirer, ou te demander de le faire.

## En cas de souci
| Symptôme | Où regarder |
|---|---|
| La page ne s'ouvre pas | Tailscale connecté sur l'appareil ? `tailscale serve status`, `systemctl status cockpit-web` |
| Claude ne répond pas | `/opt/cockpit/claude/bin/claude -p "OK"`, `python3 /opt/cockpit/claude/priorite.py` (compte déconnecté ?) |
| Dictée en erreur | `/opt/cockpit/dictee/verifier.sh`, `journalctl -u dictee -n 50` (clé Groq ?) |
| Jetons vides | `systemctl status jetons-collecte.timer`, `/opt/cockpit/jetons/verifier.sh` (1re collecte ≈ 1 min) |
| Rien reçu de l'iPhone | adresse autorisée dans le raccourci ? `ls /var/lib/cockpit/partages/` |

Mettre à jour plus tard : `cd /root/cockpit-kit && git pull && python3 mettre-a-jour.py` (guide : METTRE-A-JOUR.md). Ne relance pas `install.sh` pour ça : il
remplacerait les pages que tu as modifiées.
