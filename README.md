# Ski 2026 · Menus et souvenirs

Appli de poche pour la semaine au ski, du samedi 19 au jeudi 24 décembre 2026 :

- **Menus** : midi et soir de chaque jour, avec qui cuisine, le plat, le nombre de personnes, la liste de courses et la recette.
- **Courses** : toutes les courses du séjour en une liste à cocher, à envoyer dans la conversation du groupe.
- **Souvenirs** : la page de tous nos voyages (ski, Strasbourg…). On choisit un voyage pour voir ses photos et en ajouter.

Tout est en direct entre les téléphones (Firebase, projet `strasbourg-noel`, le même que le site de Strasbourg, pour que les souvenirs soient tous au même endroit).

## Mise en route (une seule fois)

1. **Firebase › Authentication › Users › Add user** : `ski@strasbourg-noel.local`, avec le mot de passe à donner au groupe du ski.
   (Le mot de passe de la famille de Strasbourg fonctionne aussi.)
2. **Firebase › Firestore › Règles** : coller le contenu de `firestore.rules` puis **Publier**.
3. **GitHub › Settings › Pages** : *Deploy from a branch*, `main`, dossier `/ (root)`.

## Ajouter un prochain voyage aux souvenirs

Ajouter une ligne dans `TRIPS` (fichier `trips.js`) avec un nouveau `keyDoc` (par ex. `album-ete-2027`).
