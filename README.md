# RIFT — Rocket League Hub

RIFT est un projet de plateforme communautaire Rocket League : équipes, matchs, pronostics et classements.

## État actuel

Le dépôt contient actuellement un **prototype front-end**. Il permet de parcourir les différentes rubriques et de tester l'interface, mais il ne s'agit pas encore de la plateforme connectée.

- Les équipes, matchs, scores, statistiques et classements affichés sont des données de démonstration.
- Les pronostics sont enregistrés uniquement dans le navigateur utilisé (localStorage).
- La connexion Discord, le bot, l'API et la base de données ne sont pas encore branchés.
- Aucune donnée de démonstration ne doit être présentée comme un résultat officiel.

## Fichiers

- `index.html` : structure et pages du site
- `style.css` : identité visuelle, thèmes et responsive
- `app.js` : interactions et données de démonstration
- `manifest.webmanifest` : configuration de la PWA
- `sw.js` : cache des ressources et mode hors ligne de base
- `icon.svg` : icône vectorielle
- `ROADMAP.md` : suivi des phases et tâches du projet\n- `database/schema.sql` : première version du schéma relationnel D1/SQLite\n- `docs/api-contract.md` : routes et règles de sécurité prévues\n- `docs/decisions.md` : décisions validées et sujets encore ouverts

## Tester localement

Ouvrir `index.html` dans un navigateur. Pour tester les fonctionnalités PWA, utiliser un serveur local ou un hébergement HTTPS.

## Publication avec GitHub Pages

1. Ouvrir le dépôt GitHub **RIFT**.
2. Aller dans **Settings → Pages**.
3. Dans **Build and deployment**, choisir **Deploy from a branch**.
4. Sélectionner la branche `main` et le dossier `/ (root)).
5. Enregistrer, puis attendre la fin du déploiement.
6. Ouvrir l'URL GitHub Pages indiquée dans cette même page.

Les fichiers du site doivent rester à la racine du dépôt pour cette configuration.

## Architecture prévue

- Front-end : HTML, CSS et JavaScript
- Hébergement du site : GitHub Pages
- API : Cloudflare Workers
- Base de données envisagée : Cloudflare D1
- Automatisation et commandes : bot Discord

Les services Cloudflare devront être configurés dans le compte du propriétaire du projet. Le schéma SQL et le contrat API sont préparatoires : aucune base D1 ni API n'est actuellement déployée.

## Sécurité

- Ne jamais ajouter de token Discord, clé API, mot de passe ou secret dans les fichiers front-end.
- Les opérations sensibles doivent être effectuées côté serveur.
- Vérifier les permissions côté API : masquer un bouton dans le navigateur ne constitue pas une protection.
- Ne pas considérer les données du navigateur comme une source officielle.

## Suivi

Consulter [ROADMAP.md](ROADMAP.md) pour l'avancement détaillé.

## Limites à connaître

- Les rencontres sont des fixtures de démonstration datées : elles ne proviennent pas d'un calendrier réel.
- Les pourcentages et volumes de participation sont fictifs.
- Les pronostics restent locaux à l'appareil et ne sont ni transmis ni comptabilisés dans un classement partagé.
- Le verrouillage horaire du prototype est une aide d'interface, pas une règle de sécurité : en production, l'API devra vérifier l'heure côté serveur.
- Le cache hors ligne améliore l'ouverture du site, mais ne rend pas les fonctionnalités connectées disponibles sans réseau.
- La PWA doit encore être testée sur les navigateurs et appareils cibles avant d'être annoncée comme validée.
