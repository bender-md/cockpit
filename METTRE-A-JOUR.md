# Mettre à jour le Cockpit : guide pour Claude

Tu mets à jour le Cockpit de la personne avec qui tu parles. Français simple, court. Ses conversations, comptes, clés, réglages, et les pages
qu'elle a ajoutées ou modifiées doivent rester. N'utilise ni assistants ni longues lectures : ce guide suffit.

1. `cd /root/cockpit-kit && git status --short`. S'il y a des fichiers modifiés, `git stash` et dis-le-lui.
   Puis `git pull --ff-only`.
2. `python3 mettre-a-jour.py --voir` : la liste de ce qui sera gardé ou mélangé. Rien ne change encore.
   « À régler à la main » : ouvre seulement les passages marqués dans les fichiers indiqués, garde les ajouts du serveur ET la nouveauté, puis recommence.
3. Demande son abonnement Claude s'il ne l'a pas dit, puis lance en dehors de ta conversation, pour qu'une coupure n'arrête rien :
   `systemd-run --unit=cockpit-maj --collect -p WorkingDirectory=/root/cockpit-kit -E HOME=/root sh -c 'python3 mettre-a-jour.py --forfait pro > /root/cockpit-maj.log 2>&1; echo "FIN $?" >> /root/cockpit-maj.log'`
   (`--forfait max` pour l'abonnement à 100 € et plus). Compte 3 à 10 min : le moteur de dictée fait 660 Mo.
   Attends la ligne FIN : `timeout 580 sh -c 'until grep -q ^FIN /root/cockpit-maj.log; do sleep 5; done'; tail -25 /root/cockpit-maj.log`
4. `FIN 0` = réussi. `FIN 1` = l'ancienne version a été remise toute seule : lis la fin du journal et explique. `FIN 2` = retour à l'étape 2.
5. Vérifie : `/opt/cockpit/cockpit/verifier.sh`, `/opt/cockpit/dictee/verifier.sh`, et que ses propres pages s'ouvrent encore.
6. Dis-lui de fermer puis rouvrir le Cockpit sur son téléphone et son ordinateur, puis d'essayer le micro.

Revenir en arrière : `python3 /root/cockpit-kit/mettre-a-jour.py --revenir`.
Changer d'abonnement : `/opt/cockpit/forfait.sh max` (ou `pro`).

## Ce que la version 2 apporte (décembre 2026)
- **Dictée** gratuite et sans limite sur le serveur (Parakeet) : elle écrit pendant qu'on parle, ne perd plus un vocal si la connexion coupe, et
  surligne un mot douteux au lieu d'ouvrir une fenêtre.
- **Plusieurs fenêtres** sur ordinateur : une nouvelle conversation s'ouvre vide dans sa fenêtre, plus par-dessus une ancienne ; toutes les conversations rangées par état ; moins de batterie.
- **Conversations** : message affiché dès l'envoi, assistants plus coupés, anneau qui montre la place prise, « Repartir à neuf » d'un toucher.
- **Fichiers** : tous les types, sans limite de taille ; un PDF s'ouvre au lieu de se télécharger.
- **Plus rapide** : l'appli s'ouvre tout de suite, même en réseau faible. Quotas relus en quelques secondes.
- **Abonnement** : mode économe à 20 € (Sonnet par défaut, conversations résumées plus tôt), réglage à 100 € prêt.
