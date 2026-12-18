# RIFT — Feuille de route

Ce fichier suit l'avancement du projet. Les cases ne sont cochées qu'une fois la fonctionnalité réellement terminée et vérifiée.

## Phase 1 — Site et interface
- [x] Prototype initial : accueil, matchs, équipes, classements, actualités, profil et récompenses
- [x] Thème clair / sombre
- [x] Première adaptation mobile
- [x] Audit initial du front-end et correction des défauts évidents
- [ ] Audit visuel complet sur navigateurs et appareils réels
- [ ] Finaliser l'affichage mobile et tablette
- [ ] Ajouter les vrais visuels et logos
- [ ] Configurer et tester GitHub Pages
- [x] Ajouter une base PWA (icône SVG, manifeste, service worker et cache hors ligne)
- [ ] Tester l'installation PWA sur navigateurs et appareils réels
- [ ] Retirer les données fictives de la version publique

## Phase 2 — Backend et données
- [x] Rédiger une première version du schéma de base de données (`database/schema.sql`)\n- [x] Documenter le contrat API et les règles de sécurité (`docs/api-contract.md`)\n- [ ] Valider le schéma et les règles métier encore ouvertes
- [ ] Créer la base Cloudflare D1
- [ ] Développer l'API Cloudflare Workers
- [ ] Stocker les logos et médias
- [ ] Ajouter validation des données, permissions et journalisation
- [ ] Prévoir sauvegardes et gestion des erreurs

## Phase 3 — Bot Discord
- [ ] Créer le bot RIFT
- [ ] Créer les salons et rôles Discord
- [ ] Commande d'inscription d'équipe
- [ ] Commandes de modification d'équipe et de roster
- [ ] Publication des matchs
- [ ] Publication et validation des résultats
- [ ] Relier le bot à l'API

## Phase 4 — Équipes et joueurs
- [ ] Inscription et vérification des équipes
- [ ] Profils d'équipe
- [ ] Gestion des joueurs et rosters
- [ ] Historique des rosters
- [ ] Statistiques et palmarès

## Phase 5 — Matchs et résultats
- [ ] Calendrier des matchs
- [ ] Matchs à venir, en direct et terminés
- [ ] Formats BO3, BO5 et BO7
- [ ] Détection des résultats par message et commande
- [ ] Gestion des doublons, erreurs et contestations

## Phase 6 — Comptes et pronostics
- [ ] Connexion Discord sécurisée
- [ ] Profils utilisateurs
- [ ] Pronostics multi-matchs
- [ ] Modification avant fermeture
- [ ] Verrouillage à l'heure exacte du match
- [ ] Calcul des points selon la difficulté
- [ ] Historique et statistiques personnelles

## Phase 7 — Classements
- [ ] Classement officiel (+3 points par victoire)
- [ ] Classement ELO
- [ ] Classements mensuels
- [ ] Statistiques équipes et pronostiqueurs

## Phase 8 — Progression et communauté
- [ ] Niveaux, défis et badges
- [ ] Boutique virtuelle et éléments de profil
- [ ] Amis, comparaisons et duels
- [ ] Commentaires, réactions et notifications

## Phase 9 — Administration
- [ ] Panel administrateur
- [ ] Gestion des comptes et équipes
- [ ] Validation et correction des résultats
- [ ] Suspensions et signalements
- [ ] Journal des actions et sauvegardes

## Phase 10 — Tests et lancement
- [ ] Tests fonctionnels complets
- [ ] Tests mobile et navigateurs
- [ ] Audit de sécurité
- [ ] Tests de charge et de fiabilité
- [ ] Mise en production
