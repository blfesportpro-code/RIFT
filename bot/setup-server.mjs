import "dotenv/config";
import { Client, GatewayIntentBits, ChannelType, PermissionFlagsBits } from "discord.js";

const token = process.env.DISCORD_BOT_TOKEN;
const guildId = process.env.DISCORD_GUILD_ID;
if (!token || !guildId) {
  throw new Error("Configuration manquante : DISCORD_BOT_TOKEN et DISCORD_GUILD_ID sont requis.");
}

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

const roleDefinitions = [
  { name: "👑 Direction RIFT", color: 0xf1c40f, permissions: [PermissionFlagsBits.Administrator] },
  { name: "🛡️ Responsable", color: 0xe67e22, permissions: [] },
  { name: "🔨 Modérateur", color: 0xe74c3c, permissions: [PermissionFlagsBits.ModerateMembers, PermissionFlagsBits.ManageMessages] },
  { name: "🎫 Support", color: 0x3498db, permissions: [] },
  { name: "🏆 Responsable équipes", color: 0x9b59b6, permissions: [] },
  { name: "🎮 Capitaine", color: 0x2ecc71, permissions: [] },
  { name: "👥 Joueur", color: 0x95a5a6, permissions: [] },
  { name: "🌱 Nouveau membre", color: 0x7f8c8d, permissions: [] }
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

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

async function ensureRole(guild, definition) {
  let role = guild.roles.cache.find(item => item.name === definition.name);
  if (!role) {
    role = await guild.roles.create({
      name: definition.name,
      color: definition.color,
      permissions: definition.permissions,
      reason: "Mise en place des rôles RIFT"
    });
    console.log("Rôle créé :", definition.name);
  } else {
    await role.edit({
      color: definition.color,
      permissions: definition.permissions,
      reason: "Mise à jour des permissions RIFT"
    });
    console.log("Rôle actualisé :", definition.name);
  }
  return role;
}

async function ensureCategory(guild, definition, roleMap) {
  const overwrites = [
    { id: guild.roles.everyone.id, allow: definition.access === "public" ? [PermissionFlagsBits.ViewChannel] : [], deny: definition.access === "public" ? [] : [PermissionFlagsBits.ViewChannel] }
  ];
  if (definition.access === "public") {
    overwrites[0].allow.push(PermissionFlagsBits.ReadMessageHistory);
  }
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
    console.log("Catégorie actualisée :", definition.category);
  }
  return category;
}

async function ensureTextChannel(guild, name, parentId) {
  let channel = guild.channels.cache.find(item => item.type === ChannelType.GuildText && item.name === name && item.parentId === parentId);
  if (!channel) {
    channel = await guild.channels.create({ name, type: ChannelType.GuildText, parent: parentId, reason: "Structure RIFT" });
    console.log("Salon créé :", name);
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

    console.log("Configuration RIFT appliquée. Aucun salon, rôle ou membre existant n'a été supprimé.");
    console.log("À faire manuellement : attribuer les rôles staff aux personnes autorisées et vérifier que le rôle du bot est au-dessus des rôles qu'il gère.");
  } catch (error) {
    console.error("Échec de la configuration RIFT :", error);
    process.exitCode = 1;
  } finally {
    client.destroy();
  }
});

client.login(token);
