# RIFT — Contrat API (proposition)

Ce document prépare le branchement des Workers Cloudflare et de D1. Il ne signifie pas que l'API est déjà déployée.

## Règles générales

- Réponses JSON avec dates Unix en millisecondes UTC.
- Les routes publiques ne renvoient que des données publiables.
- Toute écriture vérifie la session, les permissions et la validation métier côté serveur.
- Les secrets Discord et les clés internes ne sont jamais envoyés au navigateur.
- Les points de pronostics sont virtuels : aucun paiement, dépôt ou retrait.
- Les opérations Discord doivent être idempotentes (un même événement ne doit pas créer deux enregistrements).

## Routes publiques

| Méthode | Route | Usage |
|---|---|---|
| GET | /api/health | État minimal de l'API |
| GET | /api/matches | Matchs filtrables par statut et période |
| GET | /api/matches/:id | Détail d'un match et résultat officiel |
| GET | /api/teams | Liste des équipes vérifiées |
| GET | /api/teams/:id | Détail public d'une équipe |
| GET | /api/rankings/teams | Classements officiels et ELO |
| GET | /api/rankings/predictors | Classements des pronostiqueurs |

## Routes authentifiées

| Méthode | Route | Usage |
|---|---|---|
| GET | /api/me | Profil du compte connecté |
| GET | /api/me/predictions | Historique des pronostics personnels |
| PUT | /api/matches/:id/prediction | Créer ou modifier un pronostic avant le verrouillage |
| POST | /api/teams | Demander l'inscription d'une équipe |
| PATCH | /api/teams/:id | Modifier une équipe si autorisé |
| PUT | /api/teams/:id/roster | Publier une nouvelle version du roster |
| POST | /api/matches | Publier un match depuis une équipe vérifiée |
| POST | /api/matches/:id/result | Soumettre un résultat à vérifier |

## Routes réservées au bot / à l'administration

Les routes internes ne sont pas accessibles au navigateur. Elles exigent une authentification serveur-à-serveur et des permissions dédiées.

- Synchroniser les événements Discord.
- Enregistrer les messages de résultats et dédupliquer leurs identifiants.
- Valider ou rejeter une équipe et un résultat.
- Corriger une donnée avec une entrée obligatoire dans `audit_log`.

## Règles métier à faire appliquer côté serveur

1. Un pronostic concerne une seule des deux équipes du match.
2. Le verrouillage intervient à l'heure exacte de début, comparée avec l'horloge serveur.
3. Un utilisateur ne peut avoir qu'un pronostic par match ; il peut le modifier avant le verrouillage.
4. Seuls les résultats officiels déclenchent les classements et les récompenses.
5. Les matchs amicaux sont inclus dans le classement équipe, conformément à la décision du projet.
6. Le classement officiel attribue 3 points par victoire ; le classement ELO reste séparé.
7. Une requête répétée avec le même identifiant Discord ne doit pas créer de doublon.

## Sécurité minimale

- OAuth Discord avec validation de `state`, URL de redirection strictement autorisée et session sécurisée côté serveur.
- Demander uniquement le scope Discord nécessaire à l'identification.
- Cookies `HttpOnly`, `Secure`, `SameSite` et protection CSRF adaptée.
- CORS limité au domaine officiel du site.
- Limitation de débit sur connexion, pronostics, inscriptions et soumissions de résultats.
- Requêtes SQL paramétrées, validation stricte des champs et limites de taille.
- Vérification des rôles et de l'appartenance à l'équipe à chaque opération.
- Journalisation des actions administratives sans stocker de jetons ni de secrets.
