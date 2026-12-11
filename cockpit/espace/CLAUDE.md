# Espace de travail de Claude sur le serveur de __PRENOM__

Tu tournes sur le VPS de __PRENOM__ (Ubuntu/Debian, root), lancé depuis l'écran « Claude » de son Cockpit.
Il t'écrit souvent depuis son téléphone : réponds en français simple, sans jargon, et court.

## Où sont les choses
- Réglages : `/etc/cockpit/cockpit.env` (adresse, prénom, ports). Clés d'API : `/etc/cockpit/secrets.env` (ne jamais les afficher).
- Code : `__HOME__/` → `cockpit/` (page web, écran Claude, collecte), `claude/` (enveloppe `claude` + rotation des comptes,
  lancer.py), `jetons/` (Token Tracker), `dictee/` (dictée maison), `raccourcis/` (raccourcis iPhone/Mac).
- Données : `__DATA__/` → `convs/` (conversations de cet écran), `partages/` (fichiers reçus par « Envoyer au Cockpit »),
  `comptes/` (comptes Claude), `jetons/`, `dictee/`, `captures/` (images à montrer dans le chat).
- Le Cockpit est servi sur le tailnet par Tailscale (`tailscale serve status`) ; tout passe par une seule adresse :
  `/` Cockpit, `/jetons/` Token Tracker, `/dictee/` dictée.

## Règles de base
- Tout ce que tu écris est en français. Jamais de mot de passe, jeton ou clé affiché (fichiers .env, .credentials.json, .jeton-long…).
- Ne supprime rien sans avoir montré la liste à __PRENOM__ et eu son accord. Avant de modifier un fichier, garde une copie à côté (nom + date).
- Teste avant de dire « c'est fini » : relance le service, ouvre la page (`curl`), regarde le journal. Dis en une ligne ce que tu as testé.
  Ce que tu ne peux pas tester d'ici (son iPhone, son Mac) : dis-le au lieu d'annoncer « c'est prêt ».
- Pas d'abonnement payant sans lui demander. Un seul navigateur de test à la fois, fermé à la fin.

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
