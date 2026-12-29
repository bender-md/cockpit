# Cockpit

Ton Claude Code dans ta poche : une appli web (iPhone, Mac, PC) qui tourne sur **ton** serveur.

- **Écran Claude** : toutes tes conversations Claude Code, avec pièces jointes, choix du modèle et de l'effort, file d'attente,
  plusieurs fenêtres côte à côte sur ordinateur et rotation automatique entre plusieurs comptes Claude.
- **Suivi du serveur** : processeur, mémoire, disque, services, historique, fichiers, Docker, test de vitesse.
- **Token Tracker** : tes quotas Claude (session 5 h, semaine) et ta consommation, compte par compte.
- **Dictée maison** : un micro qui écrit proprement ce que tu dis et apprend tes mots (gratuit et sans limite, sur ton serveur).
- **Adapté à ton abonnement** : mode économe pour Claude à 20 €, plus large à 100 € (`forfait.sh`).
- **Envoyer au Cockpit** : un raccourci iPhone/Mac pour envoyer une capture ou un fichier dans une conversation.

Tout reste chez toi : le Cockpit n'est accessible que par tes appareils, à travers [Tailscale](https://tailscale.com) (gratuit).

## Installer
Il te faut un serveur Ubuntu/Debian (2 cœurs, 8 Go conseillés), un abonnement Claude (Pro ou Max) et un iPhone ou un Mac.
Ouvre Claude Code et dis-lui :

> Lis INSTALLER-AVEC-CLAUDE.md de https://github.com/bender-md/cockpit et installe-moi le Cockpit.

Claude te demande ce qu'il faut, une chose à la fois (accès au serveur, Tailscale, ton compte Claude…),
installe tout, puis t'aide à mettre l'appli sur ton iPhone et ton Mac. Compte environ 30 minutes.

À la main : `sudo ./install.sh --prenom "Ton prénom"`, puis suis [INSTALLER-AVEC-CLAUDE.md](INSTALLER-AVEC-CLAUDE.md) à partir de l'étape 5.

## Mettre à jour
Dis à ton Claude : « Lis METTRE-A-JOUR.md et mets à jour mon Cockpit. » Tes pages, réglages et conversations sont gardés.

## Ce que contient le dépôt
| Dossier | Rôle |
|---|---|
| `cockpit/` | l'appli web, l'écran Claude, le suivi du serveur |
| `claude/` | lancement de Claude Code et rotation des comptes |
| `jetons/` | le Token Tracker |
| `dictee/` | la dictée et son contexte perso |
| `raccourcis/` | le raccourci « Envoyer au Cockpit » |

## Licence
Code sous licence MIT (fichier `LICENSE`). Police Outfit : SIL Open Font License 1.1 (https://fonts.google.com/specimen/Outfit).
