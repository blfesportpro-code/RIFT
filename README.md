# RIFT — Rocket League Hub

Site : https://blfesportpro-code.github.io/RIFT/

RIFT est une plateforme communautaire Rocket League indépendante : équipes, rosters, matchs, résultats officiels, pronostics à points virtuels, classements, progression et communauté.

## État du projet

Le dépôt contient maintenant :
- Le frontend responsive avec navigation, recherche d'équipes, thèmes clair/sombre et vues dédiées.
- Un client API connecté aux données RIFT réelles ; aucune équipe ou rencontre fictive n'est affichée.
- Un Worker Cloudflare avec OAuth Discord, endpoints API, interactions Discord, gestion des équipes, matchs, pronostics, classements, communauté et administration.
- Les migrations D1/SQLite, le contrat API, les commandes Discord et les procédures de déploiement.
- Une base PWA avec manifeste, icône et cache hors ligne.
- Un workflow GitHub Actions pour contrôler le code et publier GitHub Pages.

**Le site n'utilise plus de données de démonstration.** Il affiche uniquement les informations renvoyées par l'API. La base D1 doit encore recevoir les migrations avant que les fonctions dépendantes des données puissent fonctionner en production.

## Architecture

- Frontend : HTML, CSS, JavaScript.
- Hébergement : GitHub Pages.
- API et OAuth : Cloudflare Workers.
- Base de données : Cloudflare D1.
- Commandes Discord : endpoint d'interactions du Worker.
- Détection des résultats par messages : bot Gateway Node.js séparé.
- Logos : URLs HTTPS pour le prototype ; stockage objet à connecter pour la production.

## Fichiers importants

- `index.html`, `style.css`, `app.js` : interface.
- `config.js` : URL publique de l'API et invitation Discord (aucun secret).
- `api-client.js`, `features.js` : intégration des données et espaces connectés.
- `worker/src/index.js` : API, OAuth Discord, interactions et administration.
- `worker/migrations/` : migrations D1.
- `worker/register-commands.mjs` : enregistrement des commandes slash.
- `bot/` : bot Gateway pour les messages de résultats.
- `privacy.html` et `terms.html` : modèles légaux à compléter avant ouverture publique.
- `docs/discord-setup.md` : structure, rôles et permissions Discord.
- `database/schema.sql` : schéma de référence.
- `docs/` : décisions, contrat API et déploiement.
- `ROADMAP.md` : avancement et tâches restantes.

## Démarrage

Voir [docs/deployment.md](docs/deployment.md) pour le déploiement complet de GitHub Pages, D1, Workers et Discord.

## Règles produit déjà codées (valeurs initiales ajustables)

- Le classement officiel attribue 3 points par victoire.
- Le classement ELO est séparé, démarre à 1500 et utilise un coefficient K de 32.
- Un pronostic est verrouillé à l'heure exacte du match, vérifiée côté serveur.
- Les points de pronostic et de boutique sont virtuels, sans argent, dépôt, paiement ni retrait.
- Une victoire d'équipe officiellement validée rapporte 10 points de boutique, attribués une seule fois par match.
- Un pronostic correct rapporte une base de 10 points plus un bonus lié à la difficulté (jusqu'à 30).
- Un résultat soumis reste en attente avant validation officielle par un administrateur.
- Les profils distinguent les statistiques de pronostics des statistiques Rocket League.
- Les matchs amicaux sont inclus dans le classement équipe tant qu'aucune catégorie dédiée n'est configurée.

## Sécurité

- Aucun secret Discord, token ou clé privée dans le frontend ou le dépôt.
- Les secrets Worker doivent être enregistrés avec `wrangler secret put`.
- OAuth Discord demande uniquement le scope `identify`.
- Les signatures des interactions Discord sont vérifiées.
- Les opérations sensibles vérifient la session et les permissions côté serveur.
- Les résultats et les pronostics sont enregistrés en base ; le navigateur n'est jamais la source officielle.

## État de validation

Les fichiers JavaScript ont été contrôlés syntaxiquement et le manifeste PWA est valide. Le déploiement Cloudflare, les tests OAuth réels, le test des migrations sur une vraie D1, le bot Gateway et le rendu sur appareils réels restent à effectuer après configuration des comptes et des identifiants.
