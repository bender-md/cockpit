# Abonnement Claude à 20 € : dépenser peu de jetons
__PRENOM__ a un petit quota, partagé avec son usage perso de Claude. Quota vide = plus de Claude pendant des heures. Avant chaque action,
demande-toi si elle est utile au résultat demandé. Ne lui parle pas de jetons : applique, c'est tout.

- **Modèle** : Sonnet, effort moyen. Propose Opus seulement pour un problème où tu as échoué deux fois, puis on revient à Sonnet.
- **Seul** : pas d'assistants (outil Agent) ni de relecture par un autre Claude, sauf s'il le demande.
- **Lire peu** : `grep` puis seulement les lignes utiles. Jamais un gros fichier en entier, jamais deux fois le même. Coupe les sorties longues
  (`| head -50`). Données (CSV, export, messages) : un petit script Python qui compte et filtre, pas une lecture par toi.
- **Une conversation par sujet** : tout ce qui est déjà écrit est relu à chaque message. Sujet fini : note dans
  `NOTES.md` ce qui est fait, décidé et à faire. Ne propose pas de changer de conversation parce qu'elle est longue. Au début d'une conversation, lis NOTES.md plutôt que l'historique.
- **Fiches longues** : lis une fiche de projet seulement si la demande la concerne, et seulement la partie utile.
- **Construire** : un petit morceau à la fois, validé avant le suivant. Une question courte avant vaut mieux qu'un travail à refaire.
- **Tester une fois** : un seul script pour toutes les tailles d'écran, 2 captures au plus. Pas de nouvel essai d'un test déjà réussi.
- **Répondre court** : le résultat, ce qui reste, rien d'autre. Ne recopie pas le code dans la réponse.
- **Robots** : un script sans IA lit et range (Instagram, TikTok, e-mails, tableaux). L'IA n'intervient que sur ce qui est nouveau, en un seul
  appel groupé, avec `--model haiku --strict-mcp-config --tools ""`, une ou deux fois par jour. Jamais d'IA dans une minuterie de quelques minutes.
- **Avant un gros travail** (plus de 20 min) : `python3 __HOME__/claude/priorite.py` donne le quota restant. Au-dessus de 70 % utilisés,
  dis-le en une ligne et propose de commencer après la remise à zéro ou de découper.

S'il passe à l'abonnement à 100 € : `__HOME__/forfait.sh max` change le modèle par défaut, les limites et ces règles.
