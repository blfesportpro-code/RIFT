# RIFT — Décisions produit

## Périmètre communautaire

RIFT est une plateforme communautaire Rocket League indépendante. Le périmètre de cette version comprend les équipes, rosters, matchs, résultats officiels, classements, profils, actualités, messagerie et modération.

Les fonctionnalités de pronostics et les récompenses personnelles qui en dépendaient sont désactivées. Les anciennes données de ces fonctionnalités ne sont pas exposées par l'API communautaire. Les tables historiques sont conservées provisoirement pour éviter une suppression irréversible pendant la transition.

## Règles compétitives

- Les changements de roster sont publiés via une commande Discord avec formulaire.
- Toutes les équipes vérifiées peuvent publier des matchs.
- Les résultats peuvent être détectés par message au format défini et par commande Discord.
- Les résultats soumis restent en attente jusqu'à validation administrative.
- Les matchs amicaux comptent dans le classement des équipes tant qu'aucune catégorie dédiée n'est configurée.
- Le classement officiel donne 3 points par victoire.
- L'ELO est un classement séparé, initialisé à 1500 avec un coefficient K de 32.
- Les équipes nouvellement inscrites sont en attente de vérification.
- Une victoire d'équipe officiellement validée peut attribuer une récompense de personnalisation à l'équipe, une seule fois par match.

## Communauté et administration

- Les utilisateurs peuvent personnaliser leur profil et choisir une équipe favorite.
- Les équipes peuvent gérer leurs membres et leurs conversations privées.
- Les utilisateurs peuvent ajouter des amis, lancer des duels amicaux, commenter et signaler des contenus.
- Les actions d'administration sensibles sont contrôlées côté serveur et journalisées.

## Points à finaliser

- Confirmation adverse des matchs, forfaits, reports et contestations.
- Départages définitifs des classements.
- Nombre d'administrateurs et matrice détaillée des rôles.
- Durées de conservation, suppression des comptes et politique de confidentialité.
- Règles de modération, d'âge minimum et de signalement.
- Tests de sécurité, de charge et de permissions en production.

## Notes techniques

- Les matchs créés par commande Discord sont enregistrés avec une confirmation adverse à l'état `pending`. Le parcours de confirmation reste à finaliser.
- Le schéma garde les versions de rosters et les identifiants Discord pour préserver l'historique.
- Les changements administratifs doivent être journalisés dans `audit_log`.
