# RIFT — Décisions produit

## Décisions validées au départ

- Les changements de roster sont publiés via une commande Discord avec formulaire.
- Toutes les équipes vérifiées peuvent publier des matchs.
- Les résultats peuvent être détectés par message au format défini et par commande Discord.
- Les pronostics ferment à l'heure exacte du match.
- Les récompenses utilisent un système de points virtuels évolutif selon la difficulté.
- Les matchs amicaux comptent dans le classement des équipes.
- Le classement officiel donne 3 points par victoire ; l'ELO est un classement séparé.
- Le profil utilisateur affiche les statistiques de pronostics, pas les statistiques Rocket League individuelles.
- RIFT est indépendant de BLFesport.

## Valeurs initiales actuellement codées (ajustables)

- ELO initial : 1500 ; coefficient K : 32.
- Pronostic correct : 10 points de base + un bonus de difficulté allant jusqu'à 20 points.
- Difficulté calculée à partir de la part des pronostiqueurs ayant choisi le vainqueur : difficulté = 1 - part de pronostics corrects.
- Expérience : 100 XP par pronostic correct ; niveaux de 1 à 100.
- Défis hebdomadaires de base : 5 pronostics et 3 pronostics corrects.
- Les équipes nouvellement inscrites sont en attente de vérification.
- Les résultats soumis sont en attente de validation admin avant de devenir officiels.
- Les points RIFT sont virtuels : aucun pari en argent, dépôt, paiement ou retrait.

## Points encore à confirmer

Ces règles sont volontairement isolées pour pouvoir être modifiées après la première version complète :

- Confirmation obligatoire de l'adversaire avant publication ou simple possibilité de contestation.
- Règles des forfaits, abandons, reports et matchs annulés.
- Départages définitifs des classements (différence de manches, victoires, confrontation directe, etc.).
- Nombre d'administrateurs et matrice détaillée des rôles.
- Différenciation statistique entre matchs amicaux et compétitifs.
- Formule finale des points, des niveaux et des récompenses.
- Durée de conservation, suppression des comptes et politique de confidentialité.
- Règles de modération, d'âge minimum et de signalement.

## Notes techniques

- Les matchs créés par commande Discord sont enregistrés avec une confirmation adverse à l'état `pending`. Le parcours de confirmation reste à finaliser.
- Le schéma garde les versions de rosters et les identifiants Discord pour éviter de perdre l'historique.
- Les changements admin doivent être journalisés dans `audit_log`.
