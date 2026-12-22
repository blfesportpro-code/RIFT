# RIFT — Rocket League Hub

Site : https://blfesportpro-code.github.io/RIFT/

RIFT est une plateforme communautaire indépendante autour de Rocket League : équipes, rosters, matchs, résultats officiels, classements compétitifs, profils, actualités et échanges entre équipes.

## État du projet

Le dépôt contient :
- Une interface responsive avec navigation, recherche et thèmes clair/sombre.
- Un client API connecté aux données RIFT.
- Un Worker Cloudflare avec OAuth Discord, API, interactions Discord, gestion des équipes, résultats, communauté et administration.
- Les migrations D1/SQLite, les commandes Discord et les procédures de déploiement.
- Une base PWA avec manifeste, icône et cache hors ligne.

Les fonctions de pronostics et les récompenses personnelles financées par ces fonctions sont désactivées dans la branche communautaire. Les anciennes tables de base de données sont conservées provisoirement afin d'éviter une suppression irréversible de données ; elles ne sont pas exposées par l'API communautaire.

## Architecture

- Frontend : HTML, CSS, JavaScript.
- Hébergement : GitHub Pages.
- API et OAuth : Cloudflare Workers.
- Base de données : Cloudflare D1.
- Commandes Discord : endpoint d'interactions du Worker.
- Détection des résultats par messages : bot Gateway Node.js séparé.

## Fichiers importants

- `index.html`, `style.css`, `app.js` : interface.
- `config.js` : URL publique de l'API et invitation Discord (aucun secret).
- `api-client.js`, `features.js` : intégration des données et espaces connectés.
- `worker/src/index.js` : API, OAuth Discord, interactions et administration.
- `worker/migrations/` : migrations D1.
- `worker/register-commands.mjs` : enregistrement des commandes slash.
- `bot/` : bot Gateway pour les messages de résultats.
- `privacy.html` et `terms.html` : modèles légaux à compléter avant ouverture publique.
- `docs/` : contrat API, décisions et déploiement.
- `ROADMAP.md` : avancement et tâches restantes.

## Fonctionnalités communautaires

- Connexion et déconnexion via Discord.
- Profils personnalisables et équipe favorite.
- Création, vérification et gestion d'équipes.
- Historique des rosters.
- Synchronisation des annonces de matchs depuis #calendrier-matchs, résultats transmis une seule fois depuis #resultats-officiels et validation officielle.
- Classement officiel des équipes et classement ELO.
- Messagerie privée entre équipes.
- Amis, duels amicaux, commentaires, notifications et signalements.
- Administration, modération et journal d'audit.
- Personnalisation des équipes avec des points gagnés par les victoires officielles.

## Sécurité

- Aucun secret Discord, token ou clé privée dans le frontend ou le dépôt.
- Les secrets Worker doivent être enregistrés avec `wrangler secret put`.
- OAuth Discord demande uniquement le scope `identify`.
- Les signatures des interactions Discord sont vérifiées.
- Les opérations sensibles vérifient la session et les permissions côté serveur.
- Les résultats et les classements officiels sont enregistrés en base ; le navigateur n'est jamais la source officielle.

## État de validation

La branche `community-only` est une branche de travail. Elle n'est pas considérée comme déployée ni prête pour la production tant que les contrôles de syntaxe, les tests API, les migrations D1, OAuth Discord, les permissions et le rendu sur appareils réels n'ont pas été vérifiés.

Voir [docs/deployment.md](docs/deployment.md) pour le déploiement complet de GitHub Pages, D1, Workers et Discord.
