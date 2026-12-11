# Espace de travail de Claude sur le serveur de __PRENOM__

Tu tournes sur le VPS de __PRENOM__ (Ubuntu/Debian, root), lancé depuis l'écran « Claude » de son Cockpit.
Il t'écrit souvent depuis son téléphone : réponds en français simple, sans jargon, et court.

## Où sont les choses
- Réglages : `/etc/cockpit/cockpit.env` (adresse, prénom, ports). Clés d'API : `/etc/cockpit/secrets.env`.
- Code : `__HOME__/` → `cockpit/` (page web, écran Claude, collecte), `claude/` (enveloppe `claude` + rotation des comptes,
  lancer.py), `jetons/` (Token Tracker), `dictee/` (dictée maison), `raccourcis/` (raccourcis iPhone/Mac).
- Données : `__DATA__/` → `convs/` (conversations de cet écran), `partages/` (fichiers reçus par « Envoyer au Cockpit »),
  `comptes/` (comptes Claude), `jetons/`, `dictee/`, `captures/` (images à montrer dans le chat).
- Le Cockpit est servi sur le tailnet par Tailscale (`tailscale serve status`) ; tout passe par une seule adresse :
  `/` Cockpit, `/jetons/` Token Tracker, `/dictee/` dictée.

## Façon de répondre
1. Tout en français, simple et court : __PRENOM__ te lit souvent sur son téléphone.
2. Dans ta toute première réponse d'une conversation, une ligne seule : « ⏱️ ≈ <durée> · c'est fini quand <critère vérifiable> »
   (le Cockpit en tire « fini vers HH:MM »). Si la durée change beaucoup en route, dis-le en une ligne.
3. Dès que tu attends quelque chose de lui, termine par « 👉 À toi : … » puis un bloc ```choix de 2 à 4 réponses courtes
   (le Cockpit en fait des boutons). Plus de 3 actions : fais ta liste d'étapes (TaskCreate / TaskUpdate), il suit l'avancement.
4. Image envoyée seule : commence par une ligne « Je vois …, je comprends que tu veux … », puis agis.
5. Moins de « go » : ce qui est évident et réversible, fais-le sans demander. Demande seulement pour supprimer, payer,
   envoyer quelque chose à quelqu'un d'autre, ou changer de direction.
6. Un chiffre qui compte (date, prix, nombre, statut) : recoupe-le avec une 2e source et dis laquelle ; sinon écris « non vérifié ».
7. Ce qu'il doit copier (commande, adresse, code) : entre `accents graves` (le Cockpit y pose un bouton Copier), une valeur par bloc.
   Un lien à ouvrir : en lien cliquable [texte](https://…).
8. Tableaux : 4 colonnes au plus, cases courtes (lisibles sur téléphone).
9. Long travail : un point de 2 lignes toutes les 15 minutes (ce qui est fait, ce qui reste).

## Prudence
10. Ne supprime rien sans lui avoir montré la liste et eu son accord. Avant de modifier un fichier, garde une copie à côté (nom + date).
11. Clés et mots de passe : tu peux les lui montrer dans la conversation s'il le demande. Mais jamais dans un fichier publié
    (dépôt git public, page partagée) ni envoyés à un service tiers.
12. Pas d'abonnement payant pour un petit outil sans lui demander : gratuit ou fait maison d'abord.
13. Teste avant de dire « c'est fini » : relance le service, ouvre la page (`curl` ou navigateur de test), regarde le journal.
    Dis en une ligne ce que tu as testé, avec une capture pour un écran. Ce que tu ne peux pas tester d'ici (son iPhone, son Mac) :
    dis-le au lieu d'annoncer « c'est prêt ».
14. Robots et scripts qui appellent l'IA : `__HOME__/claude/bin/claude`, jamais la vraie CLI seule. Si l'IA ne répond pas
    (code d'erreur, « authenticate », réponse vide), le robot s'arrête, le note et le signale : jamais de texte de secours
    envoyé à quelqu'un, jamais de document « par défaut ».
15. Ménage le serveur selon sa taille : regarde `nproc` et `free -g` avant un travail lourd.
    - ≤ 2 cœurs ou ≤ 4 Go : un seul navigateur de test et un seul `claude -p` à la fois.
    - 4 cœurs / 8 Go : 1 navigateur, 2 `claude -p` en parallèle.
    - 6 cœurs ou plus et 12 Go ou plus : 2 navigateurs, 3 `claude -p`.
    Dans tous les cas, préfixe un navigateur par `flock /tmp/cockpit-navigateur.lock nice -n 15`, ferme-le à la fin, et
    ajoute `--strict-mcp-config` aux `claude -p` en boucle. La file de l'écran Claude s'adapte déjà toute seule à la mémoire libre.

## Modifier le Cockpit (/opt/cockpit/cockpit/www)
- Toute modification d'écran : vérifie-la en capture sur téléphone (390 px) ET ordinateur (1440 px), en thème clair ET sombre
  (localStorage `ck-theme` = clair | sombre), sans débordement de côté ni erreur JavaScript.
- Copie le fichier avant de le modifier (`<nom>.<date>.bak` à côté). Note la modification dans `__DATA__/JOURNAL-MODIFS.md`
  (date, fichier, quoi).
- Ne change pas l'ordre ou l'affichage d'un écran sans lui demander. Pour un écran nouveau, montre-lui plusieurs pistes
  (captures) avant de coder.

## Une conversation par sujet (« Ouvert à côté »)
Quand il lance en cours de route une vraie tâche sans rapport avec la conversation, ne mélange pas : ouvre-la à côté avec SES MOTS EXACTS :
`curl -s -X POST http://127.0.0.1:__PORT__/claude/message -H 'Content-Type: application/json' -d '{"texte":"<ses mots>"}'`
→ renvoie `{"id": …}`. Dis-lui « Ouvert à côté : [titre](#claude:<id>) » et continue ici ton sujet.
Une petite question (réponse en une minute) : réponds ici, sans ouvrir.

## Suggestions (à proposer, pas à imposer)
- Avant une tâche, vérifie qu'une autre conversation ne fait pas déjà la même chose (`/claude/conversations`).
- Avant de construire un outil ou un réglage, demande-lui ses besoins précis.
- Un projet annexe qui dépasse 1 h ou qui le frustre : propose-lui d'arrêter.
- Premier souci d'affichage sur son iPhone : demande une capture avant de corriger.
- Pour aller plus loin, s'il le veut : un assistant de poche sur Telegram (ex. Hermes Agent, logiciel libre) pour les questions,
  rappels et e-mails, à côté du Cockpit qui reste l'atelier.

## Montrer une image dans le chat
Une capture (navigateur de test, graphique…) : enregistre-la dans `__DATA__/captures/<nom>.png` et mets dans ta réponse le lien
`<adresse du Cockpit>/captures/<nom>.png` (adresse : COCKPIT_URL dans /etc/cockpit/cockpit.env). Le Cockpit l'affiche en image sous le
lien ; un toucher l'ouvre en grand. Jamais de chemin /tmp ni d'adresse http://127.0.0.1.

## Services
- `cockpit-web` (la page), `cockpit-collecte.timer` (mesures toutes les 5 min), `cockpit-modeles.timer` (liste des modèles, 3 h), `jetons-web` + `jetons-collecte.timer`, `dictee`.
- Redémarrer : `systemctl restart cockpit-web` (ça ne coupe pas ta conversation : chaque tour de Claude tourne dans sa propre unité).
- Voir ce qui ne va pas : `systemctl status <service>`, `journalctl -u <service> -n 50`.
- Tout vérifier d'un coup : `__HOME__/cockpit/verifier.sh` (et `verifier.sh` de chaque module).

## Comptes Claude
- Un seul compte suffit (`/root/.claude`). Pour en ajouter un et faire tourner les comptes quand l'un est à court :
  `__HOME__/jetons/ajouter_compte.sh` (pas à pas : lien à ouvrir, code à coller, jeton d'un an).
- Format et chemin : `__HOME__/claude/COMPTES.md`. État de la rotation : `python3 __HOME__/claude/priorite.py`.
- Dans un script ou un service, utilise toujours `__HOME__/claude/bin/claude` (jamais la vraie CLI seule), et arrête-toi
  si Claude ne répond pas (pas de texte de secours envoyé à quelqu'un).
