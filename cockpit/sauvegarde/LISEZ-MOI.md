# Sauvegarde chiffrée vers Google Drive (option)

Désactivée à l'installation. Pour l'activer, demande à Claude : « active la sauvegarde vers mon Google Drive ».
Il suit le mode d'emploi en tête de `activer.sh` (identifiant client Google à toi, `rclone authorize` sur ton ordinateur,
puis `activer.sh`). Ça installe restic + rclone, crée un dépôt chiffré dans le dossier Drive « Sauvegarde-cockpit »
et pose le minuteur `cockpit-sauvegarde` (chaque nuit vers 3 h 30 ; garde 14 jours, 8 semaines, 6 mois).

- Quoi : /root, /etc, les données du Cockpit, /srv, /home, /opt/cockpit (sans caches, dépendances, vidéos ni sons).
  Autre liste : `SAUVEGARDE_CHEMINS=` dans /etc/cockpit/sauvegarde.env. Bases SQLite copiées proprement avant l'envoi.
- Clé : /etc/cockpit/sauvegarde.cle (chmod 600). **Garde-en une copie hors du serveur** : sans elle, la sauvegarde est illisible.
- Page Serveur : dernière sauvegarde, taille, erreur éventuelle, bouton « Sauvegarder maintenant ».
- Journal : $COCKPIT_DATA/sauvegarde/journal.log ; état : $COCKPIT_DATA/sauvegarde/etat.json.
- Arrêter : `activer.sh desactiver` (rien n'est effacé sur le Drive).

## Récupérer
```
set -a; . /etc/cockpit/sauvegarde.env; set +a; export HOME=/root
restic snapshots                                             # liste des sauvegardes
restic restore latest --target /tmp/recup --include /root/un-dossier   # à côté, jamais par-dessus
```
Sur un serveur neuf : `activer.sh client …` + `jeton` (même compte Google), remettre la clé dans /etc/cockpit/sauvegarde.cle,
puis `restic restore latest --target /`. Les bases : copier chaque `…/instantanes/<chemin>.copie` vers son chemin d'origine.
