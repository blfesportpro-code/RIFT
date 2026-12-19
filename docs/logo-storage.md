# Stockage des logos d'équipe

Les logos envoyés dans les formulaires Discord RIFT sont stockés directement dans la base D1 déjà utilisée par le Worker. Aucun bucket R2, service externe, carte bancaire ou nouveau compte n'est nécessaire.

## Fonctionnement

- `/inscrire-equipe` : le champ Logo permet de joindre directement une image depuis Discord.
- `/modifier-equipe` : le responsable peut envoyer un nouveau logo ; laisser le champ vide conserve le logo actuel.
- Formats acceptés : PNG, JPG/JPEG et WebP.
- Taille maximale : 1 Mo par image.
- Les fichiers sont vérifiés côté Worker avant leur stockage.
- Les images sont servies par le Worker via `/media/team-logos/<identifiant>`.

## Limite

Les images sont conservées dans la base D1 de RIFT. La limite de 1 Mo permet de garder chaque enregistrement suffisamment compact pour le stockage en base. Aucun service de stockage supplémentaire n'est à configurer.
