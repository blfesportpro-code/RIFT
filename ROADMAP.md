# RIFT — Feuille de route communautaire

Les cases cochées indiquent du code présent dans le dépôt. Elles ne signifient pas que les services Cloudflare/Discord sont déployés ou testés en production.

## 1. Site et interface
- [x] Accueil, matchs, équipes, classements, actualités et profil
- [x] Thèmes clair et sombre
- [x] Adaptation responsive initiale
- [x] Navigation clavier, attributs ARIA et réduction des animations
- [x] Fiches équipes, profil, communauté et administration
- [x] Client API connecté aux données serveur
- [x] Base PWA : manifeste, icône et service worker
- [x] Interface de matchs sans pronostics
- [ ] Audit visuel complet sur navigateurs et appareils réels
- [ ] Finaliser les logos et visuels réels

## 2. Backend et données
- [x] Schéma relationnel et migrations D1
- [x] Contrat API communautaire
- [x] Worker Cloudflare : routes publiques et authentifiées
- [x] OAuth Discord et gestion de session
- [x] Vérification d'origine, sessions sécurisées et secrets côté serveur
- [x] Équipes, rosters, matchs, résultats, communauté et administration
- [x] Désactivation serveur des anciennes routes de pronostics et de progression associée
- [x] Journalisation des validations officielles
- [ ] Créer la base D1 et appliquer/valider les migrations en production
- [ ] Configurer le domaine API et les secrets
- [ ] Ajouter le stockage objet pour les logos et médias
- [ ] Vérifier sauvegardes, limites, alertes et observabilité en production
- [ ] Décider du traitement à long terme des anciennes tables et données désactivées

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
- [x] Messagerie privée entre équipes et gestion des membres
- [x] Personnalisation des équipes avec récompenses de victoires officielles
- [ ] Connecter le stockage des logos
- [ ] Tester les permissions de tous les rôles
- [ ] Appliquer la migration D1 0003 et tester les nouvelles routes en production

## 5. Matchs et résultats
- [x] Création de match par équipe vérifiée
- [x] Formats BO3, BO5 et BO7
- [x] Soumission du résultat par commande Discord
- [x] Validation officielle par admin
- [x] Historique et déduplication des résultats officiels
- [ ] Bot Gateway pour les messages de résultats
- [ ] Finaliser la confirmation adverse, forfaits et contestations
- [ ] Tester les cas de match annulé et reporté

## 6. Comptes et profils
- [x] Connexion Discord OAuth
- [x] Profil personnalisable et équipe favorite
- [x] Déconnexion et suppression/anonymisation du compte côté API
- [ ] Tester les sessions sur domaine personnalisé et les navigateurs mobiles
- [ ] Finaliser le parcours de connexion/déconnexion en production
- [ ] Vérifier le parcours complet de suppression de compte

## 7. Classements
- [x] Classement officiel à 3 points par victoire
- [x] Classement ELO distinct (base 1500, K=32)
- [ ] Ajouter les départages définitifs et les filtres par compétition

## 8. Communauté
- [x] Amis, duels amicaux, commentaires et notifications dans l'API
- [x] Interface communauté et messagerie d'équipe
- [x] Signalements et outils de modération
- [ ] Ajouter des comparaisons de profils non liées aux pronostics
- [ ] Finaliser les réactions dans l'interface et les notifications Discord

## 9. Administration
- [x] Panel administrateur
- [x] Validation des équipes et résultats
- [x] Gestion des signalements
- [x] Liste des statistiques globales
- [x] API de suspension/réactivation, correction et rejet des résultats, avec journalisation
- [ ] Finaliser les contrôles d'administration depuis l'interface et tester les cas limites
- [x] Journal d'audit
- [ ] Ajouter des filtres au journal d'audit
- [ ] Sauvegardes et procédure de restauration testées

## 10. Tests et lancement
- [ ] Contrôle syntaxique des scripts JavaScript après conversion communautaire
- [x] Validation JSON du manifeste
- [x] Workflow GitHub Actions de contrôle et publication
- [ ] Tests automatisés des routes et permissions
- [ ] Tests OAuth, interactions Discord et bot Gateway
- [ ] Audit sécurité et test de charge
- [ ] Tests mobiles/PWA et lancement public
