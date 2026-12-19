# RIFT — Feuille de route

Les cases cochées indiquent du code ajouté au dépôt. Elles ne signifient pas que les services Cloudflare/Discord sont déjà déployés ou testés en production.

## 1. Site et interface
- [x] Accueil, matchs, équipes, classements, actualités, profil et récompenses
- [x] Thèmes clair et sombre
- [x] Adaptation responsive initiale
- [x] Navigation clavier, attributs ARIA et réduction des animations
- [x] Fiches équipes, profil, communauté et administration (interface)
- [x] Client API et bascule entre données de démo et données serveur
- [x] Base PWA : manifeste, icône et service worker
- [ ] Audit visuel complet sur navigateurs et appareils réels
- [ ] Finaliser les logos et visuels réels
- [x] Déployer le site avec GitHub Actions sur GitHub Pages\n- [ ] Vérifier le rendu visuel sur navigateurs et appareils réels

## 2. Backend et données
- [x] Schéma relationnel et migrations D1
- [x] Contrat API et règles de sécurité
- [x] Worker Cloudflare : routes publiques et authentifiées
- [x] OAuth Discord et gestion de session
- [x] Vérification d'origine, sessions sécurisées et secrets côté serveur
- [x] Tables utilisateurs, équipes, rosters, matchs, résultats, pronostics, récompenses, communauté et administration
- [x] Journalisation des validations officielles
- [ ] Créer la base D1 et appliquer les migrations en production
- [ ] Configurer le domaine API et les secrets
- [ ] Ajouter le stockage objet pour les logos et médias
- [ ] Vérifier sauvegardes, limites, alertes et observabilité en production

## 3. Discord
- [x] Endpoint d'interactions Discord avec vérification de signature
- [x] Commandes inscription équipe, modification équipe/roster, nouveau match et résultat
- [x] Commandes administrateur de validation
- [x] Script d'enregistrement des commandes slash
- [ ] Créer le serveur, salons et rôles Discord
- [ ] Déployer le bot Gateway pour détecter les résultats publiés en message
- [ ] Configurer les identifiants de salons et tester les annonces
- [ ] Tester les doublons et les messages mal formés

## 4. Équipes et rosters
- [x] Inscription d'équipe avec statut en attente
- [x] Validation/refus par administrateur
- [x] Modification d'équipe par les responsables
- [x] Versions de roster datées et archivées
- [x] Fiche équipe et historique des matchs
- [ ] Connecter le stockage des logos
- [ ] Tester les permissions de tous les rôles

## 4 bis. Identité, gestion et messagerie des équipes
- [x] Couleur principale enregistrée lors de la création d'une équipe via Discord
- [x] Couleur modifiable via la commande Discord de modification d'équipe
- [x] Récupération des équipes liées au compte Discord connecté sur le site
- [x] Rôles propriétaire, manager et membre dans les autorisations API
- [x] API de consultation et gestion des membres d'équipe
- [x] Conversations privées entre deux équipes, accessibles uniquement à leurs membres
- [x] Interface de messagerie d'équipe et liste des conversations
- [x] Catalogue initial de badges, bannières, cadres et thèmes d'équipe
- [x] Attribution de 10 points de boutique à l'équipe gagnante après validation officielle (une seule fois par match)
- [x] Transfert de propriété par le propriétaire vers un membre actif (API + interface)
- [x] Afficher les cosmétiques équipés sur les fiches publiques
- [ ] Appliquer la migration D1 0003 et tester les nouvelles routes en production

## 5. Matchs et résultats
- [x] Création de match par équipe vérifiée
- [x] Formats BO3, BO5 et BO7
- [x] Soumission du résultat par commande Discord
- [x] Validation officielle par admin
- [x] Verrouillage des pronostics à l'heure exacte côté serveur
- [x] Historique et déduplication des résultats officiels
- [ ] Bot Gateway pour les messages de résultats
- [ ] Finaliser la confirmation adverse, forfaits et contestations
- [ ] Tester les cas de match annulé et reporté

## 6. Comptes et pronostics
- [x] Connexion Discord OAuth
- [x] Profil personnalisable et équipe favorite
- [x] Pronostic par match, modification avant fermeture
- [x] Historique et statistiques personnelles
- [x] Récompenses en points virtuels selon difficulté
- [ ] Tester les sessions sur domaine personnalisé et les navigateurs mobiles
- [ ] Finaliser le parcours de connexion/déconnexion en production

## 7. Classements
- [x] Classement officiel à 3 points par victoire
- [x] Classement ELO distinct (base 1500, K=32)
- [x] Classements mensuels équipes et pronostiqueurs
- [x] Statistiques de pronostics personnelles
- [ ] Ajouter les départages définitifs et les filtres par compétition

## 8. Progression et communauté
- [x] Niveaux 1 à 100 et expérience
- [x] Défis hebdomadaires de base
- [x] Badges de base et boutique virtuelle
- [x] Amis, duels, commentaires et notifications dans l'API
- [x] Interface communauté, progression et Hall of Fame
- [ ] Ajouter les comparaisons de profils et les réactions dans l'interface
- [ ] Finaliser les récompenses, défis et notifications Discord

## 9. Administration
- [x] Panel administrateur
- [x] Validation des équipes et résultats
- [x] Gestion des signalements en lecture
- [x] Liste des statistiques globales
- [x] API de suspension/réactivation, correction et rejet des résultats, avec journalisation des actions\n- [ ] Finaliser les contrôles d'administration depuis l'interface et tester les cas limites
- [x] API de consultation des 100 dernières entrées du journal d'audit\n- [x] Afficher les 100 dernières entrées du journal d'audit dans le panel\n- [ ] Ajouter des filtres au journal d'audit
- [ ] Sauvegardes et procédure de restauration testées

## 10. Tests et lancement
- [x] Contrôle syntaxique des scripts JavaScript
- [x] Validation JSON du manifeste
- [x] Workflow GitHub Actions de contrôle et publication
- [ ] Test d'exécution des migrations D1
- [ ] Tests automatisés des routes et permissions
- [ ] Tests OAuth, interactions Discord et bot Gateway
- [ ] Audit sécurité et test de charge
- [ ] Tests mobiles/PWA et lancement public
