import "dotenv/config";
import { Client, GatewayIntentBits, ChannelType, PermissionFlagsBits } from "discord.js";

const token = process.env.DISCORD_BOT_TOKEN;
const guildId = process.env.DISCORD_GUILD_ID || "1583635150883913870";
if (!token) throw new Error("DISCORD_BOT_TOKEN manquant.");

const client = new Client({ intents: [GatewayIntentBits.Guilds] });
const roles = [
  ["Direction RIFT", 0xf1c40f],
  ["Responsable", 0xe67e22],
  ["Modérateur", 0xe74c3c],
  ["Support", 0x3498db],
  ["Responsable équipes", 0x9b59b6],
  ["Membre", 0x2ecc71],
  ["Intérêt • Équipes", 0x5865f2],
  ["Intérêt • Compétition", 0xeb459e],
  ["Intérêt • Communauté", 0x57f287],
  ["Intérêt • Actualités", 0xfee75c]
];
const groups = [
  {name:"🚪・ARRIVÉE", kind:"gate", channels:["bienvenue","reglement","choisir-mes-interets"]},
  {name:"📢・INFORMATIONS", kind:"member", channels:["annonces","nouveautes","faq"]},
  {name:"📚・GUIDES", kind:"member", channels:["guide-rift","guide-profils","guide-equipes","guide-matchs-statistiques","guide-personnalisation"]},
  {name:"👥・COMMUNAUTÉ", kind:"community", channels:["discussion","presentations","entraide","clips-medias"]},
  {name:"🏆・ÉQUIPES", kind:"teams", channels:["creer-une-equipe","recrutement","recherche-de-joueurs","gestion-des-effectifs"]},
  {name:"🎮・COMPÉTITION", kind:"competition", channels:["calendrier-matchs","resultats-officiels","evenements"]},
  {name:"🎨・PERSONNALISATION", kind:"member", channels:["recompenses-cosmetiques","idees-personnalisation"]},
  {name:"🛟・ASSISTANCE", kind:"member", channels:["ouvrir-un-ticket","signaler-un-bug","suggestions"]},
  {name:"🔒・STAFF", kind:"staff", channels:["staff-chat","tickets-staff","signalements","logs","administration"]}
];
const descriptions = {
  bienvenue:"Point de départ des nouveaux membres : lis les étapes d'arrivée, puis rends-toi dans #reglement. Aucun autre salon n'est accessible avant l'acceptation du règlement.",
  reglement:"Règlement obligatoire. Lis toutes les règles avant de cliquer sur le bouton d'acceptation. L'accès aux autres catégories dépend de cette validation.",
  "choisir-mes-interets":"Après avoir accepté le règlement, sélectionne les catégories que tu veux voir. Tu peux choisir plusieurs thèmes et modifier ta sélection à tout moment.",
  annonces:"Communications officielles de l'équipe RIFT : décisions, informations importantes et annonces à ne pas manquer.",
  nouveautes:"Historique des nouveautés : évolutions du site, nouvelles fonctions, changements Discord et correctifs importants.",
  faq:"Réponses aux questions fréquentes sur la connexion, les profils, les équipes, les matchs, les résultats et l'assistance.",
  "guide-rift":"Guide général pour découvrir RIFT, comprendre les espaces du site et savoir dans quel ordre utiliser les fonctionnalités.",
  "guide-profils":"Guide de création et de mise à jour du profil : connexion Discord, pseudonyme, biographie, avatar et informations publiques.",
  "guide-equipes":"Guide complet des équipes : inscription, vérification, rôles de gestion, recrutement et synchronisation avec le site.",
  "guide-matchs-statistiques":"📊 **GUIDE — MATCHS, RÉSULTATS ET CLASSEMENTS**\n\n**Programmer une rencontre**\nUn responsable d'équipe vérifiée peut utiliser **/nouveau-match** et remplir le formulaire. Le bot contrôle les droits, les deux équipes, la date future et le format BO3, BO5 ou BO7.\n\n**Publication directe dans Discord**\nDans #calendrier-matchs, le responsable peut aussi publier une ligne au format exact :\n`RIFT MATCH ID_EQUIPE_A ID_EQUIPE_B 2027-01-15T20:00:00+01:00 BO5`\nLa date doit contenir un fuseau horaire. Les identifiants sont disponibles dans l'espace de gestion des rosters sur le site. Une annonce valide est synchronisée automatiquement.\n\n**Transmettre le résultat**\nUtilise **/resultat-match** ou publie dans #resultats-officiels :\n`RIFT RESULT ID_DU_MATCH 3-1`\nLe score doit respecter le format de la rencontre. Un même message ne sera pas traité deux fois.\n\n**Validation et classement**\nLe résultat est transmis au staff et reste en attente. Seul un score validé devient officiel et met à jour les statistiques et le classement des équipes. En cas d'erreur, contacte le staff au lieu de publier plusieurs scores.",
  "guide-personnalisation":"🎨 **GUIDE — BOUTIQUE ET COSMÉTIQUES D'ÉQUIPE**\n\nLa boutique se trouve sur le site RIFT, dans la page **Boutique équipes**. Elle est destinée aux équipes et à leurs responsables autorisés.\n\n**Personnalisation automatique**\nLes visuels d'équipe sont construits à partir des informations de l'équipe, notamment son logo et sa couleur : badges, bannières et cadres de profil selon les éléments disponibles.\n\n**Acheter et équiper**\n1. Connecte ton compte Discord au site.\n2. Ouvre l'espace de ton équipe puis la boutique.\n3. Sélectionne l'équipe concernée et consulte les aperçus et prix en points d'équipe.\n4. Un responsable autorisé peut acheter un élément et l'équiper selon les droits affichés.\n\nLes points de boutique ne sont pas liés à des pronostics, paris ou mises. Si un élément manque ou si l'aperçu est incorrect, signale-le dans #signaler-un-bug.",
  discussion:"Salon de discussion générale pour échanger sur Rocket League, RIFT et les sujets communautaires dans le respect de tous.",
  presentations:"Présente-toi aux autres membres et explique ce que tu aimes dans Rocket League, ton expérience et ce que tu recherches.",
  entraide:"Pose une question précise ou aide un autre membre. Décris ton problème, ce que tu as déjà essayé et ce que tu souhaites comprendre.",
  "clips-medias":"Partage tes clips Rocket League, captures, montages et créations. Ajoute un court contexte et respecte les droits des créateurs.",
  "creer-une-equipe":"Procédure officielle pour proposer une nouvelle équipe RIFT. La demande est envoyée au système et doit être vérifiée avant publication.",
  recrutement:"Espace des équipes qui recrutent. Une annonce doit préciser le rang visé, le poste, les disponibilités, les attentes et le moyen de contact.",
  "recherche-de-joueurs":"Espace des joueurs sans équipe. Publie ton rang, ton rôle préféré, tes disponibilités, tes objectifs et le type de projet recherché.",
  "gestion-des-effectifs":"Informations pour les responsables autorisés : gestion du roster, ajout ou retrait de membres et vérification des droits avant toute modification.",
  "calendrier-matchs":"📅 **CALENDRIER — CRÉER ET CONSULTER LES MATCHS**\n\nCe salon centralise les rencontres programmées et les confirmations du bot. Les matchs enregistrés apparaissent également sur le site RIFT.\n\n**Méthode 1 — formulaire Discord :** un responsable autorisé lance **/nouveau-match**, renseigne son équipe, l'adversaire, la date ISO avec fuseau et le format BO3/BO5/BO7, puis envoie le formulaire.\n\n**Méthode 2 — message structuré :** publie une seule ligne :\n`RIFT MATCH ID_EQUIPE_A ID_EQUIPE_B 2027-01-15T20:00:00+01:00 BO5`\nRemplace les deux identifiants par les vrais IDs des équipes. Le bot vérifie les droits, la validation des équipes et la date. Il réagit ✅ si le match est enregistré ou ⚠️ en cas de refus.\n\nNe publie pas une annonce en double. Pour une modification ou une annulation, contacte le staff. Un match programmé n'est pas un résultat officiel.",
  "resultats-officiels":"🏁 **TRANSMETTRE UN SCORE — RÉSULTATS OFFICIELS**\n\nAprès la rencontre, un membre de l'une des deux équipes peut transmettre le score.\n\n**Méthode 1 — formulaire Discord :** lance **/resultat-match**, copie l'identifiant du match affiché sur RIFT, puis renseigne le nombre de manches gagnées par chaque équipe.\n\n**Méthode 2 — message structuré :** publie une seule ligne :\n`RIFT RESULT ID_DU_MATCH 3-1`\nRemplace l'identifiant et le score par les valeurs réelles. Le bot associe le résultat au match et réagit pour indiquer si le message a été reçu.\n\n**Important :** le score reste en attente de validation par le staff. Il ne modifie les classements qu'après validation officielle. Ne republie pas le même score et ne présente jamais un résultat en attente comme définitif. Pour une correction, contacte le staff.",
  evenements:"Annonces des événements communautaires RIFT : modalités de participation, calendrier, règles spécifiques et informations pratiques.",
  "recompenses-cosmetiques":"Découvre les éléments cosmétiques disponibles et les conditions d'obtention. Les points éventuels proviennent d'activités communautaires non liées aux pronostics.",
  "idees-personnalisation":"Propose des idées concrètes de bannières, badges, thèmes ou améliorations visuelles. Explique leur utilité et leur fonctionnement souhaité.",
  "ouvrir-un-ticket":"🎫 **SUPPORT PRIVÉ — PANNEAU DE TICKETS**\n\nCe salon est réservé au panneau du bot de tickets externe. Si le panneau n'est pas présent, contacte le staff dans #entraide : l'intégration de tickets doit être installée séparément.\n\nChoisis la catégorie adaptée : connexion/profil, équipe/roster, match/résultat, modération ou autre demande. Dans le ticket, décris le problème et joins uniquement les éléments nécessaires. Ne communique jamais de mot de passe, token ou code de connexion. Le staff doit fermer le ticket une fois la demande résolue.",
  "signaler-un-bug":"Déclare un dysfonctionnement du site ou du Discord avec la page concernée, les étapes de reproduction et le résultat attendu. Masque les données privées.",
  suggestions:"Propose une amélioration du site ou du serveur. Décris le besoin, le bénéfice attendu et, si possible, un exemple concret.",
  "staff-chat":"Espace privé de coordination quotidienne du staff. Réserve les échanges aux décisions, tâches, priorités et informations internes nécessaires.",
  "tickets-staff":"Suivi interne des tickets ouverts par les membres. Assure-toi qu'une demande est prise en charge, documentée puis clôturée proprement.",
  signalements:"Traitement confidentiel des signalements. Partage uniquement les éléments nécessaires à l'examen et limite leur diffusion au staff concerné.",
  logs:"Journal technique et de modération. Consulte les événements pour comprendre une action ; ne modifie pas et ne diffuse pas les informations inutilement.",
  administration:"Espace réservé aux responsables habilités pour coordonner la configuration du serveur, les rôles, les permissions et les services RIFT."
};
const channelMessages = {
  annonces:"📢 **À quoi sert ce salon ?**\nCe salon regroupe les communications officielles de RIFT. Tu y trouveras les décisions importantes, les changements d'organisation, les informations de service et les annonces destinées à l'ensemble des membres.\n\n**Comment l'utiliser ?**\n• Consulte les publications avant de poser une question.\n• Vérifie la date et les éventuelles mises à jour d'une annonce.\n• Pour demander une précision, utilise #entraide ou le support.\n\nLes annonces officielles sont publiées par l'équipe RIFT. Ne réponds pas en créant une nouvelle annonce.",
  nouveautes:"🆕 **À quoi sert ce salon ?**\nToutes les évolutions de RIFT sont présentées ici : nouvelles fonctions, améliorations, corrections de bugs et changements sur le site ou le Discord.\n\n**Pour chaque nouveauté, regarde :**\n• Ce qui change concrètement.\n• Qui peut utiliser la fonction.\n• Les éventuelles étapes à effectuer.\n• Les limites connues ou problèmes encore en cours.\n\nSi tu rencontres un souci après une mise à jour, donne les détails dans #signaler-un-bug.",
  faq:"❔ **FAQ — réponses rapides**\n\n**Se connecter au site :** utilise la connexion Discord sur le site RIFT et autorise la demande Discord officielle. Si ton profil reste en visiteur, déconnecte-toi puis reconnecte-toi ; si le problème persiste, ouvre un ticket.\n\n**Créer une équipe :** connecte ton compte Discord au site, puis utilise /inscrire-equipe. La demande doit être vérifiée avant que l'équipe soit considérée comme validée.\n\n**Modifier une équipe ou un roster :** seules les personnes autorisées (propriétaire, capitaine ou gestionnaire selon l'action) peuvent utiliser les commandes correspondantes.\n\n**Match et score :** les matchs sont programmés par les responsables autorisés. Un score transmis peut rester en attente de validation avant de devenir officiel.\n\n**Besoin d'aide :** explique le problème dans #entraide ou ouvre un ticket privé. Ne communique jamais ton mot de passe ou un token.",
  "guide-rift":"🌐 **GUIDE — DÉCOUVRIR RIFT**\n\nRIFT rassemble les joueurs Rocket League, les équipes et les membres de la communauté. Le site sert à consulter les profils, équipes, effectifs, matchs programmés et résultats officiels. Le Discord sert à échanger, s'organiser et utiliser les commandes du bot.\n\n**Premiers pas :**\n1. Accepte le règlement du serveur.\n2. Choisis tes centres d'intérêt pour afficher les catégories utiles.\n3. Connecte ton compte Discord sur le site RIFT.\n4. Complète ton profil avec des informations publiques adaptées.\n5. Rejoins les espaces qui correspondent à ton objectif.\n\n**À retenir :** les données officielles doivent être transmises par les fonctions prévues et peuvent nécessiter une validation. N'envoie jamais de secret de connexion dans Discord.",
  "guide-profils":"👤 **GUIDE — TON PROFIL RIFT**\n\n**1. Connexion**\nOuvre le site RIFT et choisis la connexion Discord. Vérifie que tu utilises le bon compte Discord et autorise la connexion.\n\n**2. Vérification**\nAprès connexion, ouvre ton espace profil. Ton compte ne doit plus apparaître comme visiteur. Si ce n'est pas le cas, essaie une reconnexion puis contacte le support si le problème continue.\n\n**3. Informations**\nComplète uniquement les champs proposés : nom affiché, biographie et équipe favorite si cette option est disponible. Relis ton texte avant de l'enregistrer.\n\n**4. Confidentialité**\nN'inscris aucune adresse, numéro, mot de passe, token ou information privée dans ta biographie. Utilise un pseudo que tu acceptes de rendre public.\n\n**5. Profil public**\nLes autres membres peuvent consulter les informations rendues publiques. Ne publie que ce que tu souhaites partager.",
  "guide-equipes":"🏆 **GUIDE — CRÉER ET GÉRER UNE ÉQUIPE**\n\n**Créer une équipe**\n1. Connecte ton compte Discord au site RIFT.\n2. Vérifie que ton profil est bien connecté et non en mode visiteur.\n3. Dans Discord, lance /inscrire-equipe et complète tous les champs demandés.\n4. Vérifie l'orthographe du nom, le tag et les informations de l'équipe avant l'envoi.\n5. Attends la vérification du staff : une demande envoyée n'est pas automatiquement une équipe validée.\n\n**Après validation**\nLes responsables autorisés peuvent modifier les informations avec /modifier-equipe et gérer les membres avec /modifier-roster. Les commandes vérifient les droits associés au compte.\n\n**Recrutement**\nPublie une annonce claire dans #recrutement avec le niveau recherché, les rôles, les disponibilités et les attentes.\n\n**Problème**\nSi une commande refuse une action, vérifie d'abord ton rôle dans l'équipe et le statut de validation. N'essaie pas de contourner les permissions : demande au staff.",
  "guide-matchs-statistiques":"📊 **GUIDE — MATCHS, RÉSULTATS ET STATISTIQUES**\n\n**Programmer une rencontre**\nUn responsable d'équipe autorisé utilise /nouveau-match et renseigne les équipes, la date, l'heure et le format proposé. Vérifie toutes les informations avant validation.\n\n**Consulter le calendrier**\nLes rencontres programmées apparaissent dans #calendrier-matchs et sur le site lorsqu'elles sont disponibles. Une rencontre planifiée n'est pas un résultat final.\n\n**Transmettre un score**\nAprès la rencontre, une personne autorisée utilise /resultat-match ou le mécanisme officiel prévu. Le score peut être mis en attente jusqu'à vérification par le staff.\n\n**Résultat officiel**\nSeul un résultat validé doit être considéré comme officiel. Les annonces finales sont publiées dans #resultats-officiels. En cas d'erreur, contacte le staff avec l'identifiant ou les détails de la rencontre.\n\n**Statistiques**\nLes statistiques dépendent des données enregistrées et validées. Elles peuvent être incomplètes si une rencontre n'a pas encore été confirmée.",
  "guide-personnalisation":"🎨 **GUIDE — PERSONNALISER TON ESPACE**\n\nRIFT peut proposer des éléments visuels pour distinguer ton profil : bannières, badges ou autres cosmétiques selon les fonctions réellement disponibles sur le site.\n\n**Comment procéder ?**\n1. Consulte les éléments affichés dans ton espace de personnalisation.\n2. Lis les conditions indiquées pour chaque élément.\n3. Sélectionne uniquement les options disponibles pour ton compte.\n4. Vérifie le rendu de ton profil après modification.\n\nLes fonctionnalités peuvent évoluer : si un élément n'apparaît pas sur ton compte, il n'est peut-être pas encore disponible. Les récompenses communautaires ne sont pas obtenues par des pronostics, mises ou paris. Pour proposer un nouveau visuel, utilise #idees-personnalisation.",
  discussion:"💬 **BIENVENUE DANS LA DISCUSSION GÉNÉRALE**\n\nCe salon est fait pour discuter librement avec les membres autour de Rocket League, de RIFT et de la vie de la communauté.\n\n**Tu peux notamment :**\n• Poser une question générale ou lancer une conversation.\n• Échanger sur les mises à jour et l'actualité du jeu.\n• Faire connaissance avec les autres membres.\n\n**Quelques règles simples :** reste respectueux, évite le spam, ne diffuse pas les informations personnelles d'autrui et déplace les demandes précises dans le salon adapté. Pour une aide technique, utilise #entraide.",
  presentations:"👋 **PRÉSENTE-TOI À LA COMMUNAUTÉ**\n\nTu peux utiliser ce modèle, sans obligation de donner des informations privées :\n• **Pseudo :** le nom que tu souhaites utiliser sur RIFT.\n• **Rocket League :** depuis quand tu joues et ton mode préféré.\n• **Niveau :** ton rang si tu souhaites le partager.\n• **Objectif :** progresser, trouver une équipe, jouer pour le plaisir, aider la communauté…\n• **Disponibilités :** uniquement si tu souhaites les indiquer.\n\nNe partage pas ton âge exact, ton adresse, ton numéro ou tes identifiants. Tu peux répondre aux présentations des autres avec bienveillance.",
  entraide:"🤝 **COMMENT OBTENIR DE L'AIDE**\n\nAvant de poster, choisis un sujet clair et vérifie si la réponse existe dans #faq ou dans les guides.\n\n**Pour expliquer ton problème, indique :**\n1. La fonction concernée (site, profil, équipe, commande Discord…).\n2. Ce que tu essayais de faire.\n3. Ce qui s'est passé à la place.\n4. Le message d'erreur exact, si tu en as un.\n5. Ce que tu as déjà essayé.\n\nNe publie jamais de mot de passe, token, code privé ou capture contenant des données personnelles. Pour un problème confidentiel, ouvre un ticket.",
  "clips-medias":"🎬 **PARTAGE TES CLIPS ET CRÉATIONS**\n\nCe salon accueille les clips Rocket League, captures, montages, miniatures et autres créations liées au jeu ou à RIFT.\n\n**Pour accompagner ton partage :**\n• Ajoute un titre ou une courte description.\n• Précise si tu recherches un avis ou si tu souhaites simplement partager.\n• Crédite les personnes qui ont réalisé le contenu lorsque c'est nécessaire.\n• Vérifie que ton lien est accessible et ne mène pas vers un contenu dangereux ou trompeur.\n\nRespecte le travail des autres créateurs : ne republie pas leur contenu en prétendant en être l'auteur.",
  "creer-une-equipe":"🏆 **CRÉER UNE ÉQUIPE SUR RIFT — ÉTAPES DÉTAILLÉES**\n\n**Avant de commencer :** ton compte Discord doit être connecté au site RIFT. Si le site t'affiche encore comme visiteur, règle d'abord la connexion dans #guide-profils.\n\n**Inscription :**\n1. Lance la commande Discord **/inscrire-equipe**.\n2. Renseigne le nom de l'équipe et les informations demandées.\n3. Vérifie soigneusement le tag et les pseudos.\n4. Envoie la demande une seule fois.\n5. Consulte les retours du staff et complète les informations si nécessaire.\n\n**Après l'envoi :** la demande peut être en attente. L'équipe n'est considérée comme vérifiée qu'après validation. Une fois validée, les commandes de gestion deviennent accessibles aux responsables autorisés.\n\n**Important :** ne crée pas plusieurs demandes pour contourner un délai de vérification. Si tu as fait une erreur, explique-la au staff.",
  recrutement:"📣 **ÉQUIPES : PUBLIER UNE ANNONCE DE RECRUTEMENT**\n\nUne annonce utile permet aux joueurs de comprendre immédiatement si le projet leur correspond.\n\n**Modèle conseillé :**\n• **Équipe :** nom et statut de validation si pertinent.\n• **Recherche :** poste ou rôle recherché.\n• **Niveau :** rang minimum ou expérience souhaitée.\n• **Disponibilités :** jours et horaires habituels, sans information personnelle.\n• **Objectif :** détente, progression, entraînement ou compétition organisée.\n• **Contact :** méthode de contact autorisée sur le serveur.\n\nMets à jour ou retire ton annonce lorsque le recrutement est terminé. Pas de spam ni de promesses trompeuses.",
  "recherche-de-joueurs":"🎮 **JOUEURS SANS ÉQUIPE : PUBLIER TON PROFIL DE RECHERCHE**\n\nTu cherches une équipe ? Présente clairement ce que tu peux apporter et ce que tu attends du groupe.\n\n**Modèle conseillé :**\n• **Pseudo :** ton identifiant de jeu.\n• **Rang :** ton niveau actuel et, si utile, ton expérience.\n• **Rôle :** poste ou style de jeu préféré.\n• **Disponibilités :** créneaux habituels.\n• **Objectif :** progresser, jouer régulièrement, participer à des événements…\n• **Type d'équipe :** ambiance et organisation recherchées.\n\nNe publie pas de coordonnées privées. Pense à modifier ton message lorsque tu as trouvé une équipe.",
  "gestion-des-effectifs":"👥 **GESTION DES ROSTERS — RESPONSABLES D'ÉQUIPE**\n\nCe salon explique où gérer l'effectif officiel d'une équipe RIFT. Les modifications passent par les commandes du bot et sont soumises aux vérifications de droits.\n\n**Commande :** utilise **/modifier-roster** si ton compte possède le rôle de gestion autorisé pour cette équipe.\n\n**Avant toute modification :**\n1. Vérifie que tu as sélectionné la bonne équipe.\n2. Contrôle l'identifiant ou le pseudo du joueur concerné.\n3. Assure-toi que le joueur a donné son accord pour être ajouté ou retiré.\n4. Relis la modification avant de l'envoyer.\n\nSi la commande refuse l'action, vérifie tes responsabilités dans l'équipe ou contacte le staff. Ne partage pas de données privées des joueurs.",
  "calendrier-matchs":"📅 **CALENDRIER DES MATCHS**\n\nCe salon sert à consulter les rencontres planifiées : équipes concernées, date, heure et format lorsqu'ils sont renseignés.\n\n**Pour les joueurs :** vérifie les informations publiées et contacte ton responsable d'équipe en cas d'erreur ou de changement de disponibilité.\n\n**Pour les responsables autorisés :** utilise **/nouveau-match**, sélectionne les équipes prévues, renseigne la date et l'heure futures ainsi que le format demandé, puis vérifie le récapitulatif.\n\nUne rencontre affichée ici est programmée, pas nécessairement jouée. Les scores finaux sont traités séparément dans #resultats-officiels.",
  "resultats-officiels":"🏁 **RÉSULTATS OFFICIELS — FONCTIONNEMENT**\n\nCe salon centralise les scores qui ont été transmis et confirmés par le système RIFT. Il permet de retrouver les résultats de manière claire et cohérente.\n\n**Après un match :**\n1. Le responsable autorisé transmet le score avec **/resultat-match** ou le mécanisme RIFT prévu.\n2. Le système vérifie la rencontre et les informations fournies.\n3. Le résultat peut être placé en attente de validation.\n4. Après confirmation, l'annonce officielle est publiée ici et les statistiques peuvent être mises à jour.\n\nNe présente pas un score en attente comme définitif. Si une annonce comporte une erreur, signale-la au staff avec les détails du match. N'envoie pas plusieurs résultats contradictoires.",
  evenements:"🎉 **ÉVÉNEMENTS RIFT**\n\nRetrouve ici les événements organisés pour la communauté : rencontres, activités collectives et animations annoncées par l'équipe.\n\nChaque annonce doit préciser, lorsque nécessaire :\n• Le but et le déroulement de l'événement.\n• Les conditions de participation.\n• La date, l'heure et la durée prévue.\n• Les éventuelles règles particulières.\n• La manière de s'inscrire ou de demander de l'aide.\n\nLis l'annonce complète avant de participer. En cas de doute, pose ta question dans #entraide ou contacte l'organisation.",
  "recompenses-cosmetiques":"🎨 **RÉCOMPENSES ET COSMÉTIQUES**\n\nCe salon présente les options visuelles proposées par RIFT : éléments de profil, bannières, badges ou autres personnalisations lorsqu'elles sont disponibles.\n\n**Avant de choisir :** lis la description, vérifie les conditions d'obtention et assure-toi que l'élément est bien disponible sur ton compte. Les options peuvent évoluer au fil des mises à jour.\n\nLes éventuels points communautaires doivent provenir d'activités positives et non liées à des pronostics, paris ou mises. Aucun achat ou paiement n'est demandé dans ce salon. Pour suggérer un élément, utilise #idees-personnalisation.",
  "idees-personnalisation":"✨ **PROPOSER UNE IDÉE DE PERSONNALISATION**\n\nTu peux proposer une bannière, un badge, un thème, une amélioration d'interface ou une autre idée visuelle pour RIFT.\n\n**Pour que l'idée soit facile à étudier, indique :**\n1. Le nom de ton idée.\n2. À quoi elle servirait.\n3. Où elle apparaîtrait (profil, équipe, page du site…).\n4. Comment les membres pourraient l'obtenir ou l'utiliser, si cela s'applique.\n5. Un exemple ou une référence visuelle que tu as le droit de partager.\n\nReste constructif : une proposition peut être étudiée sans être forcément intégrée.",
  "ouvrir-un-ticket":"🎫 **BESOIN D'UNE AIDE PRIVÉE ? OUVRE UN TICKET**\n\nCe salon est réservé au panneau du bot de tickets externe qui sera installé séparément. Utilise son panneau pour créer une demande privée et choisir la catégorie adaptée.\n\n**Quel sujet choisir ?**\n• Connexion ou profil : problème d'accès au site ou compte visiteur.\n• Équipe : inscription, vérification ou gestion du roster.\n• Match ou résultat : erreur de programmation ou de score.\n• Modération : signalement nécessitant un échange confidentiel.\n• Autre : question qui ne peut pas être traitée publiquement.\n\nDans ton ticket, explique le problème avec des faits et joins uniquement les captures nécessaires. Ne donne jamais ton mot de passe, token ou code de connexion. Ferme le ticket lorsque la demande est résolue.",
  "signaler-un-bug":"🐞 **SIGNALER UN BUG SUR RIFT**\n\nUn signalement précis aide l'équipe à reproduire et corriger le problème.\n\n**Copie ce modèle :**\n• **Page ou fonction :** où le problème apparaît.\n• **Appareil/navigateur :** informations générales utiles.\n• **Étapes :** ce que tu fais, dans l'ordre.\n• **Résultat obtenu :** ce qui se passe réellement.\n• **Résultat attendu :** ce qui aurait dû se passer.\n• **Erreur :** texte exact affiché, si présent.\n\nAjoute une capture uniquement si elle ne révèle aucune information privée. Pour un bug lié à ton compte, privilégie un ticket privé. Ne publie jamais de token ou de mot de passe.",
  suggestions:"💡 **PROPOSER UNE AMÉLIORATION**\n\nLes suggestions servent à faire évoluer le site, le Discord et les outils de la communauté.\n\n**Présente ton idée ainsi :**\n1. Quel problème ou besoin as-tu remarqué ?\n2. Quelle amélioration proposes-tu ?\n3. Comment fonctionnerait-elle ?\n4. Qui en bénéficierait ?\n5. Quel serait le résultat attendu ?\n\nUne suggestion claire et réaliste est plus facile à étudier. Vérifie qu'une idée similaire n'a pas déjà été proposée et reste ouvert aux retours.",
  "staff-chat":"🔒 **STAFF — COORDINATION INTERNE**\n\nUtilise cet espace pour organiser le travail quotidien : répartition des tâches, décisions à prendre, suivi des actions et informations utiles à l'équipe.\n\n**Bonnes pratiques :**\n• Garde un sujet par discussion lorsque c'est possible.\n• Indique clairement qui prend en charge une tâche et son état.\n• Distingue les faits vérifiés des suppositions.\n• Ne partage les données d'un membre que si c'est nécessaire à la mission.\n• Les décisions importantes doivent être consignées dans le bon espace interne.",
  "tickets-staff":"🎫 **STAFF — SUIVI DES TICKETS**\n\nCe salon sert à coordonner le traitement des demandes ouvertes via le bot de tickets externe.\n\nPour chaque demande :\n1. Vérifie qu'un membre du staff en est responsable.\n2. Lis le contexte avant de demander au membre de répéter les informations.\n3. Note les actions effectuées et les éléments encore manquants.\n4. Transmets le dossier à la personne compétente si nécessaire.\n5. Confirme la résolution avant la fermeture.\n\nRespecte la confidentialité : ne copie pas le contenu d'un ticket dans un salon public et limite l'accès aux personnes concernées.",
  signalements:"🚨 **STAFF — TRAITEMENT DES SIGNALEMENTS**\n\nCet espace est réservé à l'examen des signalements et incidents communautaires.\n\n**Méthode de traitement :**\n1. Prends connaissance du signalement sans tirer de conclusion immédiate.\n2. Vérifie les éléments disponibles et leur contexte.\n3. Évite de diffuser les captures ou informations au-delà du staff concerné.\n4. Applique les règles et les mesures de modération de façon cohérente.\n5. Consigne la décision et les suites utiles dans les espaces prévus.\n\nNe règle pas un conflit par des attaques personnelles. En cas de situation incertaine, demande l'avis d'un responsable.",
  logs:"📋 **STAFF — JOURNAL ET TRAÇABILITÉ**\n\nCe salon permet de consulter les événements techniques ou de modération qui y sont automatiquement consignés. Il sert à comprendre ce qui s'est passé et à faciliter le suivi.\n\n**À respecter :**\n• Ne supprime pas et ne modifie pas les traces nécessaires à une vérification.\n• Ne partage pas les logs hors du staff habilité.\n• Ne conclus pas à une faute sur la base d'une ligne isolée sans contexte.\n• Si tu repères une anomalie, transmets-la à un responsable.",
  administration:"⚙️ **STAFF — ADMINISTRATION RIFT**\n\nEspace réservé aux personnes disposant des responsabilités adaptées. Il sert à coordonner les réglages du serveur, les rôles, les permissions et les services reliés à RIFT.\n\n**Avant toute modification :**\n1. Identifie précisément le besoin.\n2. Vérifie les conséquences sur les membres et les intégrations.\n3. Préviens les responsables concernés.\n4. Effectue une modification à la fois et vérifie son résultat.\n5. Documente les changements importants.\n\nNe partage jamais de token, mot de passe, secret GitHub ou clé API dans ce salon. Les opérations sensibles doivent rester limitées aux administrateurs autorisés."
};
const welcomeText = "👋 **Bienvenue sur RIFT !**\n\nRIFT rassemble les joueurs Rocket League, les équipes et la communauté.\n\n**Pour commencer :**\n1. Lis intégralement #reglement.\n2. Clique sur **J'accepte le règlement**.\n3. Choisis ensuite tes centres d'intérêt dans #choisir-mes-interets.\n\nLes autres catégories resteront invisibles tant que tu n'auras pas accepté le règlement.";
const rulesText = "📜 **RÈGLEMENT RIFT**\n\n1. Respecte tous les membres. Aucun harcèlement, insulte discriminatoire ou intimidation.\n2. Pas de spam, publicité non autorisée, flood ou contenu inapproprié.\n3. Pas de triche, usurpation, faux résultats ou tentative de perturber les services.\n4. Utilise les salons adaptés et respecte les consignes des responsables.\n5. Protège tes données : ne partage jamais de mot de passe, token ou information privée.\n6. Les décisions de modération peuvent être contestées via le support, sans agressivité.\n7. Les fonctionnalités RIFT sont communautaires : aucun pari, mise ou pronostic rémunéré.\n\nEn cliquant sur le bouton ci-dessous, tu confirmes avoir lu et accepté ces règles.";
const interestText = "✨ **PERSONNALISE TON ESPACE RIFT**\n\nChoisis les thèmes que tu souhaites voir. Tu peux sélectionner plusieurs options et modifier tes choix plus tard.\n\n• Équipes : création, recrutement et rosters.\n• Compétition : matchs, résultats et événements.\n• Communauté : discussions, entraide et clips.\n• Actualités : annonces et nouveautés.";
const interestOptions = [
  {label:"Équipes & recrutement",value:"teams",description:"Créer ou rejoindre une équipe"},
  {label:"Compétition & matchs",value:"competition",description:"Calendrier, résultats et événements"},
  {label:"Communauté",value:"community",description:"Discussions, entraide et clips"},
  {label:"Actualités RIFT",value:"news",description:"Annonces et nouveautés"}
];

async function deleteOldStructure(guild) {
  await guild.channels.fetch();
  const channels = [...guild.channels.cache.values()];
  for (const channel of channels) {
    await channel.delete("Reconstruction complète du serveur RIFT").catch(error => {
      throw new Error("Impossible de supprimer le salon " + channel.name + " : " + error.message);
    });
  }
  await guild.roles.fetch();
  const customRoles = [...guild.roles.cache.values()]
    .filter(role => role.id !== guild.id && !role.managed);
  for (const role of customRoles) {
    await role.delete("Reconstruction complète des rôles RIFT").catch(error => {
      throw new Error("Impossible de supprimer le rôle " + role.name + " : " + error.message);
    });
  }
}
async function createRole(guild, [name,color]) {
  return guild.roles.create({name,color,permissions:[],reason:"Nouvelle organisation RIFT"});
}
async function sendPanel(channel, content, components) {
  const marker = "RIFT_ONBOARDING_PANEL";
  const recent = await channel.messages.fetch({limit:30});
  if (recent.some(message => message.author.id === client.user.id && message.content.includes(marker))) return;
  await channel.send({content:marker + "\n" + content,components});
}
client.once("ready", async () => {
  try {
    const guild = await client.guilds.fetch(guildId);
    await deleteOldStructure(guild);
    const roleMap = new Map();
    for (const definition of roles) roleMap.set(definition[0],await createRole(guild,definition));
    const everyone = guild.roles.everyone;
    const staffNames = ["Direction RIFT","Responsable","Modérateur","Support","Responsable équipes"];
    const interestRole = {teams:"Intérêt • Équipes",competition:"Intérêt • Compétition",community:"Intérêt • Communauté",news:"Intérêt • Actualités"};
    const categoryMap = new Map();
    for (const group of groups) {
      const overwrites = [{id:everyone.id,deny:[PermissionFlagsBits.ViewChannel]},{id:client.user.id,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.ReadMessageHistory,PermissionFlagsBits.SendMessages,PermissionFlagsBits.EmbedLinks,PermissionFlagsBits.AttachFiles,PermissionFlagsBits.ManageMessages]}];
      if (group.kind === "gate") overwrites[0] = {id:everyone.id,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.ReadMessageHistory],deny:[PermissionFlagsBits.SendMessages]};
      if (group.kind === "member") overwrites.push({id:roleMap.get("Membre").id,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.ReadMessageHistory,PermissionFlagsBits.SendMessages]});
      if (group.kind === "community" || group.kind === "teams" || group.kind === "competition") {
        const key = group.kind === "community" ? "community" : group.kind === "teams" ? "teams" : "competition";
        overwrites.push({id:roleMap.get(interestRole[key]).id,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.ReadMessageHistory,PermissionFlagsBits.SendMessages]});
      }
      for (const name of staffNames) overwrites.push({id:roleMap.get(name).id,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.ReadMessageHistory,PermissionFlagsBits.SendMessages]});
      const category = await guild.channels.create({name:group.name,type:ChannelType.GuildCategory,permissionOverwrites:overwrites,reason:"Nouvelle organisation RIFT"});
      categoryMap.set(group.name,category);
      for (const channelName of group.channels) {
        const channel = await guild.channels.create({
          name:channelName,type:ChannelType.GuildText,parent:category.id,
          topic:descriptions[channelName] || "Espace RIFT : respecte le règlement et reste dans le sujet.",
          reason:"Nouvelle organisation RIFT"
        });
        // Synchronise explicitement les permissions de chaque salon avec sa catégorie.
        // Sans cette étape, les salons créés via l'API peuvent ne pas hériter des overwrites.
        await channel.lockPermissions();
      }
    }

    // Tous les salons existent maintenant : on peut convertir les références #salon
    // en vraies mentions Discord, même lorsque le salon cible a été créé plus tard.
    const channelMap = new Map(
      [...guild.channels.cache.values()]
        .filter(channel => channel.type === ChannelType.GuildText)
        .map(channel => [channel.name, channel])
    );
    const linkChannelReferences = content => content.replace(/#([a-z0-9-]+)/g, (match, slug) => {
      const target = channelMap.get(slug);
      return target ? `<#${target.id}>` : match;
    });

    for (const group of groups) {
      for (const channelName of group.channels) {
        const channel = channelMap.get(channelName);
        if (!channel) throw new Error("Salon introuvable après création : " + channelName);
        if (channelName === "bienvenue") await channel.send(linkChannelReferences(welcomeText));
        else if (channelName === "reglement") await sendPanel(channel,linkChannelReferences(rulesText),[{type:1,components:[{type:2,style:3,label:"J'accepte le règlement",custom_id:"rift:accept_rules"}]}]);
        else if (channelName === "choisir-mes-interets") await sendPanel(channel,linkChannelReferences(interestText),[{type:1,components:[{type:3,custom_id:"rift:interests",placeholder:"Choisis tes centres d'intérêt",min_values:0,max_values:4,options:interestOptions}]}]);
        else await channel.send(linkChannelReferences(channelMessages[channelName] || "Bienvenue dans ce salon RIFT. Respecte le règlement et reste dans le sujet."));
      }
    }
    const rulesChannel = guild.channels.cache.find(c=>c.name==="reglement");
    const interestChannel = guild.channels.cache.find(c=>c.name==="choisir-mes-interets");
    console.log("RIFT reconstruit. Salons:",groups.reduce((n,g)=>n+g.channels.length,0),"Rôles:",roles.length,"Règlement:",rulesChannel?.id,"Intérêts:",interestChannel?.id);
  } catch (error) {
    console.error("Échec de la reconstruction RIFT :",error);
    process.exitCode = 1;
  } finally { client.destroy(); }
});
client.login(token);
