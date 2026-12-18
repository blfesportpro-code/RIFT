# RIFT — Contrat API

Le Worker est codé dans `worker/src/index.js`. Les routes décrites ici sont implémentées dans le dépôt, mais elles ne sont disponibles qu'après déploiement et configuration de D1/Cloudflare.

## Généralités

- JSON en entrée/sortie.
- Horodatages Unix en millisecondes UTC.
- Sessions Discord signées côté Worker.
- Écritures authentifiées et contrôlées côté serveur.
- Les points RIFT sont strictement virtuels, sans valeur monétaire.
- Les résultats restent en attente jusqu'à validation administrative.

## Routes publiques

| Méthode | Route | Fonction |
|---|---|---|
| GET | `/api/health` | Santé de l'API |
| GET | `/api/matches` | Calendrier et résultats |
| GET | `/api/matches/:id` | Détail d'un match |
| GET | `/api/teams` | Équipes vérifiées |
| GET | `/api/teams/:id` | Fiche équipe, roster et matchs |
| GET | `/api/search?q=` | Recherche équipes, matchs et actualités |
| GET | `/api/news` | Actualités publiées |
| GET | `/api/shop` | Articles de la boutique virtuelle |
| GET | `/api/rankings/teams?period=all|month` | Classement équipes |
| GET | `/api/rankings/predictors?period=all|month` | Classement pronostiqueurs |
| GET | `/api/users/:id/public-profile` | Statistiques publiques de pronostics |

## Routes de compte

| Méthode | Route | Fonction |
|---|---|---|
| GET | `/api/me` | Profil, progression et statistiques |
| PATCH | `/api/me/profile` | Pseudo, bio et équipe favorite |
| POST | `/api/auth/logout` | Déconnexion |
| DELETE | `/api/me` | Suppression et anonymisation du compte connecté |
| GET | `/api/me/predictions` | Historique personnel |
| PUT | `/api/matches/:id/prediction` | Créer/modifier un pronostic avant fermeture |
| GET | `/api/me/notifications` | Notifications |
| GET | `/api/me/progression` | XP, niveaux, badges, défis, inventaire |
| POST | `/api/me/challenges/:id/claim` | Récupérer une récompense de défi |
| POST | `/api/me/shop/purchase` | Acheter un élément virtuel |
| GET/POST | `/api/me/friends` | Liste et demande d'amis |
| POST | `/api/me/friends/accept` | Accepter une demande |
| GET/POST | `/api/me/duels` | Liste et création de défis |
| POST | `/api/me/duels/accept` | Accepter un défi |
| POST | `/api/me/reactions` | Réagir à un contenu |
| POST | `/api/me/reports` | Signaler un contenu |
| GET/POST | `/api/:type/:id/comments` | Lire et publier des commentaires |

## Administration

Toutes les routes `/api/admin/*` nécessitent un compte présent dans le secret `ADMIN_DISCORD_IDS`.

- `GET /api/admin/overview` : indicateurs globaux.
- `GET /api/admin/teams` : équipes en attente.
- `POST /api/admin/teams/:id/verify` : vérifier ou refuser une équipe.
- `GET /api/admin/results` : résultats en attente.
- `POST /api/admin/results/:id/validate` : officialiser un résultat, calculer ELO et récompenses.
- `PATCH /api/admin/results/:id` : corriger un résultat non officiel.
- `POST /api/admin/results/:id/reject` : refuser un résultat en attente.
- `PATCH /api/admin/matches/:id/status` : programmer, passer en direct ou annuler un match.
- `GET /api/admin/reports` et `POST /api/admin/reports/:id/resolve` : modération.
- `POST /api/admin/users/:id/suspend` : suspendre/réactiver un compte.
- `GET /api/admin/audit` : journal des actions.
- `POST /api/admin/news` et `POST /api/admin/news/:id/publish` : rédiger et publier une actualité.

## Discord

- OAuth : `GET /auth/discord` puis `GET /auth/discord/callback`.
- Interactions slash : `POST /discord/interactions`, signature Ed25519 vérifiée.
- Résultats par message : `POST /internal/discord/results`, protégé par `RIFT_BOT_WEBHOOK_SECRET` et limité au salon configuré.
- Le bot Gateway vérifie l'identité Discord liée, l'appartenance à l'une des équipes, le score et l'identifiant de message.

## Règles métier

1. Un utilisateur ne peut avoir qu'un pronostic par match ; il peut le modifier avant le verrouillage.
2. Le Worker compare l'heure exacte de début avec son horloge serveur.
3. Les pronostics portent sur le vainqueur, pas sur un pari en argent.
4. Seuls les résultats officiels déclenchent les points, le classement et les variations ELO.
5. Le classement officiel attribue 3 points par victoire.
6. L'ELO démarre à 1500 avec K=32.
7. Le bonus de pronostic dépend de la difficulté communautaire : 10 points de base + jusqu'à 20 points.
8. Les actions de validation et de correction sont enregistrées dans `audit_log`.

## Sécurité et limites connues

- OAuth utilise le scope Discord `identify`, un `state` signé et des cookies sécurisés.
- Les interactions Discord sont vérifiées avec la Public Key hexadécimale.
- CORS est limité à `SITE_ORIGIN`; les écritures navigateur contrôlent aussi l'origine.
- Les secrets ne sont jamais intégrés au frontend.
- Les requêtes D1 sont paramétrées et les tailles JSON limitées.
- Les limites de débit, l'observabilité, les sauvegardes et les tests de charge doivent encore être configurés en production.
- La confirmation adverse des matchs, les forfaits, les contestations et la suppression complète de compte restent à finaliser.
