import "dotenv/config";
import { Client, GatewayIntentBits, ChannelType, PermissionFlagsBits } from "discord.js";

const token = process.env.DISCORD_BOT_TOKEN;
const guildId = process.env.DISCORD_GUILD_ID || "1583635150883913870";
if (!token) throw new Error("Configuration manquante : DISCORD_BOT_TOKEN est requis.");

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

const roleDefinitions = [
  { name: "👑 Direction RIFT", color: 0xf1c40f },
  { name: "🛡️ Responsable", color: 0xe67e22 },
  { name: "🔨 Modérateur", color: 0xe74c3c },
  { name: "🎫 Support", color: 0x3498db },
  { name: "🏆 Responsable équipes", color: 0x9b59b6 },
  { name: "🎮 Capitaine", color: 0x2ecc71 },
  { name: "👥 Joueur", color: 0x95a5a6 },
  { name: "🌱 Nouveau membre", color: 0x7f8c8d }
];

const structure = [
  { category: "🚀・ACCUEIL", access: "public", channels: ["bienvenue", "reglement", "commencer-ici", "annonces", "nouveautes", "faq"] },
  { category: "📚・GUIDES RIFT", access: "public", channels: ["guide-du-site", "guide-des-profils", "guide-des-equipes", "guide-des-statistiques", "guide-de-la-boutique", "tutoriels"] },
  { category: "🎫・ASSISTANCE", access: "public", channels: ["ouvrir-un-ticket", "suivi-assistance", "signaler-un-bug", "suggestions"] },
  { category: "👥・COMMUNAUTÉ", access: "public", channels: ["discussion", "presentations", "recherche-de-joueurs", "clips-et-medias", "entraide"] },
  { category: "🏆・ÉQUIPES", access: "public", channels: ["creer-une-equipe", "recrutement", "gestion-des-effectifs", "calendrier-des-matchs", "resultats-des-matchs"] },
  { category: "🎉・VIE RIFT", access: "public", channels: ["activites-communautaires", "recompenses", "personnalisation", "sondages"] },
  { category: "🔒・ESPACE STAFF", access: "staff", channels: ["staff-chat", "tickets-staff", "signalements-prives", "logs-moderation", "administration"] }
];

const allowedCategoryNames = new Set(structure.map(item => item.category));
const allowedChannelNames = new Set(structure.flatMap(item => item.channels));

async function ensureRole(guild, definition) {
  let role = guild.roles.cache.find(item => item.name === definition.name);
  if (!role) {
    role = await guild.roles.create({
      name: definition.name,
      color: definition.color,
      permissions: [],
      reason: "Mise en place des rôles RIFT"
    });
    console.log("Rôle créé :", definition.name);
  } else {
    await role.edit({ color: definition.color, reason: "Mise à jour de la couleur du rôle RIFT" });
    console.log("Rôle conservé :", definition.name);
  }
  return role;
}

async function ensureCategory(guild, definition, roleMap) {
  const overwrites = [
    { id: guild.roles.everyone.id, allow: definition.access === "public" ? [PermissionFlagsBits.ViewChannel] : [], deny: definition.access === "public" ? [] : [PermissionFlagsBits.ViewChannel] }
  ];
  if (definition.access === "public") overwrites[0].allow.push(PermissionFlagsBits.ReadMessageHistory);
  if (definition.access === "staff") {
    for (const name of ["👑 Direction RIFT", "🛡️ Responsable", "🔨 Modérateur", "🎫 Support"]) {
      overwrites.push({ id: roleMap.get(name).id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.SendMessages] });
    }
  }
  let category = guild.channels.cache.find(item => item.type === ChannelType.GuildCategory && item.name === definition.category);
  if (!category) {
    category = await guild.channels.create({ name: definition.category, type: ChannelType.GuildCategory, permissionOverwrites: overwrites, reason: "Structure RIFT" });
    console.log("Catégorie créée :", definition.category);
  } else {
    await category.permissionOverwrites.set(overwrites, "Mise à jour des permissions de la catégorie RIFT");
  }
  return category;
}

const channelGuides = {
  "bienvenue": "Bienvenue sur RIFT !\n\nRIFT rassemble les joueurs Rocket League, les équipes et les personnes qui souhaitent rejoindre la communauté. Commence par lire #reglement, puis suis #commencer-ici.",
  "commencer-ici": "🚀 **Bien commencer sur RIFT**\n1. Lis #reglement et consulte #faq.\n2. Connecte ton compte Discord sur le site RIFT : https://blfesportpro-code.github.io/RIFT/\n3. Complète ton profil.\n4. Pour rejoindre une équipe, consulte #recherche-de-joueurs ou #recrutement.\n5. Pour créer et gérer une équipe, utilise les commandes RIFT disponibles sur Discord.\n6. Les équipes, effectifs et matchs validés sont affichés sur le site.",
  "reglement": "📜 **Règlement RIFT**\n• Respecte les membres et le staff.\n• Pas d'insultes, harcèlement, spam ou publicité non autorisée.\n• Pas de triche, usurpation ou faux résultats.\n• Utilise les salons adaptés et donne des informations exactes.\n• Respecte les décisions de modération ; contacte le support en cas de problème.\n• Les fonctionnalités RIFT sont communautaires : aucun pari ni mise d'argent.",
  "faq": "❓ **FAQ RIFT**\n**Comment me connecter ?** Utilise le bouton Discord sur le site.\n**Comment créer une équipe ?** Lie d'abord ton compte puis utilise la commande RIFT de création d'équipe.\n**Pourquoi mon équipe est-elle en attente ?** Elle doit être vérifiée par le staff.\n**Comment publier un résultat ?** Utilise la commande prévue après le match ; le résultat peut nécessiter une validation.\n**Un problème ?** Ouvre un ticket avec le bot de support installé sur ce serveur.",
  "guide-du-site": "🌐 **Guide du site**\nConnecte-toi avec Discord, complète ton profil, retrouve les équipes, consulte les rosters, les matchs, les résultats officiels et les statistiques. Les données d'équipe sont synchronisées depuis les actions validées sur Discord.",
  "guide-des-profils": "👤 **Guide des profils**\nConnecte ton Discord sur le site RIFT. Vérifie ton pseudo et ton avatar, puis complète ta bio et tes informations publiques. Ne partage jamais de mot de passe ni de jeton de connexion.",
  "guide-des-equipes": "🏆 **Guide des équipes**\n1. Connecte ton compte Discord au site.\n2. Utilise la commande RIFT de création d'équipe.\n3. Renseigne un nom et les informations demandées.\n4. Attends la vérification du staff.\n5. Le capitaine ou les membres autorisés peuvent ensuite gérer le roster selon leurs droits.",
  "guide-des-statistiques": "📊 **Guide des statistiques**\nLes statistiques du site sont calculées à partir des matchs et résultats enregistrés. Un résultat envoyé peut rester en attente jusqu'à sa validation. Seuls les résultats officiels doivent servir de référence.",
  "guide-de-la-boutique": "🎨 **Guide de la personnalisation**\nLes éléments cosmétiques et récompenses communautaires servent à personnaliser ton profil. Les points ne sont pas liés à des pronostics ou à des mises.",
  "ouvrir-un-ticket": "🎫 **Besoin d'aide ?**\nUtilise le panneau ou la commande du bot de tickets installé sur le serveur pour ouvrir une demande privée. Choisis la bonne catégorie et donne le maximum de détails. Ne publie jamais d'informations personnelles ou de codes secrets ici.",
  "suivi-assistance": "📨 Les demandes privées sont suivies dans les salons créés par le bot de tickets. Pour ajouter une information, réponds directement dans ton ticket.",
  "signaler-un-bug": "🐞 Décris le problème, les étapes pour le reproduire, la page concernée et le résultat attendu. N'envoie jamais de mot de passe, token ou donnée privée.",
  "suggestions": "💡 Propose une amélioration de RIFT en expliquant le besoin et le bénéfice pour la communauté. Reste constructif.",
  "creer-une-equipe": "🏆 **Créer une équipe RIFT**\nConnecte ton compte Discord au site puis utilise la commande RIFT de création d'équipe. Remplis les champs du formulaire. L'équipe sera créée dans RIFT et pourra être soumise à vérification. Ne crée pas de doublons.",
  "gestion-des-effectifs": "👥 La gestion du roster est réservée aux membres disposant des droits nécessaires dans leur équipe. Utilise la commande RIFT dédiée pour mettre à jour l'effectif.",
  "calendrier-des-matchs": "📅 Les matchs programmés et leur format sont consultables ici et sur le site. Vérifie les équipes, la date et le format avant de jouer.",
  "resultats-des-matchs": "🏁 Après un match, transmets le résultat avec la commande RIFT prévue. Le staff peut le vérifier avant publication comme résultat officiel.",
  "recherche-de-joueurs": "🎮 Pour trouver une équipe, indique ton rang, ton rôle, tes disponibilités et ce que tu recherches. Ne partage pas d'informations personnelles.",
  "recrutement": "📣 Les capitaines peuvent publier leurs besoins : rang recherché, rôle, niveau d'activité et critères de recrutement."
};
const channelTopics = {
  "ouvrir-un-ticket": "Ouvre une demande privée avec le bot de tickets du serveur.",
  "creer-une-equipe": "Guide et commandes RIFT pour créer une équipe.",
  "resultats-des-matchs": "Résultats transmis et validation des matchs RIFT.",
  "recherche-de-joueurs": "Trouver une équipe ou des coéquipiers."
};

async function ensureTextChannel(guild, name, parentId) {
  let channel = guild.channels.cache.find(item => item.type === ChannelType.GuildText && item.name === name && item.parentId === parentId);
  if (!channel) {
    channel = await guild.channels.create({ name, type: ChannelType.GuildText, parent: parentId, topic: channelTopics[name] || undefined, reason: "Structure RIFT" });
    console.log("Salon créé :", name);
  }
  if (channelTopics[name] && channel.topic !== channelTopics[name]) {
    await channel.setTopic(channelTopics[name], "Description des salons RIFT");
  }
  const guide = channelGuides[name];
  if (guide) {
    const marker = "<!-- RIFT_GUIDE:" + name + " -->";
    const recent = await channel.messages.fetch({ limit: 30 });
    if (!recent.some(message => message.author.id === client.user.id && message.content.includes(marker))) {
      const posted = await channel.send(marker + "\\n" + guide);
      await posted.pin().catch(() => {});
    }
  }
  return channel;
}

client.once("ready", async () => {
  try {
    const guild = await client.guilds.fetch(guildId);
    await guild.channels.fetch();
    await guild.roles.fetch();

    const roleMap = new Map();
    for (const definition of roleDefinitions) {
      roleMap.set(definition.name, await ensureRole(guild, definition));
    }

    for (const definition of structure) {
      const category = await ensureCategory(guild, definition, roleMap);
      for (const channelName of definition.channels) {
        await ensureTextChannel(guild, channelName, category.id);
      }
    }


    console.log("Structure RIFT et guides de démarrage appliqués. Aucun ancien salon, catégorie ou rôle n’est supprimé.");
  } catch (error) {
    console.error("Échec de la configuration RIFT :", error);
    process.exitCode = 1;
  } finally {
    client.destroy();
  }
});

client.login(token);
