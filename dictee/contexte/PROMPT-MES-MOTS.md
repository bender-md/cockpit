# Prompt « mes mots » (à coller dans Claude.ai ou ChatGPT)

Ton assistant habituel (Claude.ai, ChatGPT) te connaît déjà : il peut sortir en une minute la liste des noms et mots que ta
dictée doit savoir écrire. Copie tout le bloc ci-dessous, colle-le dans une conversation, puis envoie le fichier obtenu au
Cockpit (raccourci « Envoyer au Cockpit ») ou colle le texte à ton Claude du serveur. Il le range dans
`/var/lib/cockpit/dictee/contexte/mes-mots.md` et te montre la liste avant qu'elle entre dans la dictée.

```
Je mets en place une dictée vocale qui doit savoir écrire les mots que j'utilise souvent et qu'un logiciel de dictée écrirait mal.
À partir de tout ce que tu sais de moi (nos conversations, ta mémoire, mes projets), fais la liste de ces mots :
- les prénoms et noms des personnes dont je parle (famille, amis, collègues, clients), avec leur orthographe exacte ;
- les entreprises, clients, marques, produits, applis et outils que j'utilise ou dont je parle, surtout les moins connus ;
- les lieux peu connus, les sigles et le jargon de mon métier, les mots anglais ou inventés que j'utilise.
Laisse de côté les mots courants et les noms que tout le monde écrit bien (Google, Paris, iPhone).
Ne mets aucune adresse e-mail, aucun numéro, aucun mot de passe, aucune donnée médicale ou bancaire.

Rends UNIQUEMENT un fichier texte nommé mes-mots.md, dans ce format exact, une ligne par mot, avec une description de 3 à 10 mots :

# Mes mots
- Prénom Nom : ce qu'est cette personne pour moi
- Marque : ce que c'est
- SIGLE : ce que ça veut dire

Entre 30 et 150 lignes. Si tu n'es pas sûr de l'orthographe d'un nom, ne le mets pas.
```

Après l'avoir reçu, relis la liste : retire ce que tu ne veux pas voir dans ta dictée. Rien n'entre sans ta validation.
