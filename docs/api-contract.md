# RIFT — Contrat API communautaire

Le Worker est codé dans `worker/src/index.js`. Les routes décrites ici sont implémentées dans le dépôt, mais elles ne sont disponibles qu'après déploiement et configuration de D1/Cloudflare.

## Généralités

- JSON en entrée/sortie.
- Horodatages Unix en millisecondes UTC.
- Sessions Discord signées côté Worker.
- Écritures authentifiées et contrôlées côté serveur.
- Les résultats restent en attente jusqu'à validation administrative.

## Routes publiques

| Méthode | Route | Fonction |
|---|---|---|
| GET | `/api/health` | Santé de l'API |
| GET | `/api/matches` | Calendrier et résultats officiels |
| GET | `/api/matches/:id` | Détail d'un match |
| GET | `/api/teams` | Équipes vérifiées |
| GET | `/api/teams/:id` | Fiche équipe, roster et matchs |
| GET | `/api/search?q=` | Recherche équipes, matchs et actualités |
| GET | `/api/news` | Actualités publiées |
| GET | `/api/rankings/teams?period=all|month` | Classement équipes |

## Routes de compte

| Méthode | Route | Fonction |
|---|---|---|
| GET | `/api/me` | Profil du compte connecté |
| PATCH | `/api/me/profile` | Pseudo, bio et équipe favorite |
| POST | `/api/auth/logout` | Déconnexion |
| DELETE | `/api/me` | Suppression et anonymisation du compte connecté |
| GET/POST | `/api/me/friends` | Liste et demande d'amis |
| POST | `/api/me/friends/accept` | Accepter une demande |
| GET/POST | `/api/me/duels` | Liste et création de défis amicaux |
| POST | `/api/me/duels/accept` | Accepter un défi |
| POST | `/api/me/reactions` | Réagir à un contenu |
| POST | `/api/me/reports` | Signaler un contenu |
| GET/POST | `/api/:type/:id/comments` | Lire et publier des commentaires |
| GET | `/api/team-conversations` | Conversations d'équipe |
| POST | `/api/team-conversations` | Ouvrir une conversation d'équipe |
| GET/POST | `/api/team-conversations/:id/messages` | Lire et envoyer des messages |

## Administration

Toutes les routes `/api/admin/*` nécessitent un compte présent dans le secret `ADMIN_DISCORD_IDS`.

- `GET /api/admin/overview` : indicateurs globaux.
- `GET /api/admin/teams` : équipes en attente.
- `POST /api/admin/teams/:id/verify` : vérifier ou refuser une équipe.
- `GET /api/admin/results` : résultats en attente.
- `POST /api/admin/results/:id/validate` : officialiser un résultat et calculer l'ELO.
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

1. Seuls les résultats officiels déclenchent les points d'équipe et les variations ELO.
2. Le classement officiel attribue 3 points par victoire.
3. L'ELO démarre à 1500 avec K=32.
4. Les actions de validation et de correction sont enregistrées dans `audit_log`.

## Fonctionnalités désactivées

Les anciennes routes de pronostics, de classement des pronostiqueurs, de progression personnelle et de boutique personnelle répondent avec le statut HTTP 410. Les données historiques restent en base pendant la transition, mais ne sont pas accessibles via l'API communautaire.

## Sécurité et limites connues

- OAuth utilise le scope Discord `identify`, un `state` signé et des cookies sécurisés.
- Les interactions Discord sont vérifiées avec la Public Key hexadécimale.
- CORS est limité à `SITE_ORIGIN`; les écritures navigateur contrôlent aussi l'origine.
- Les secrets ne sont jamais intégrés au frontend.
- Les limites de débit, l'observabilité, les sauvegardes et les tests de charge doivent encore être configurés en production.
- La confirmation adverse des matchs, les forfaits, les contestations et la suppression complète de compte restent à finaliser.
