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

async function ensureTextChannel(guild, name, parentId) {
  let channel = guild.channels.cache.find(item => item.type === ChannelType.GuildText && item.name === name && item.parentId === parentId);
  if (!channel) {
    channel = await guild.channels.create({ name, type: ChannelType.GuildText, parent: parentId, reason: "Structure RIFT" });
    console.log("Salon créé :", name);
  }
  return channel;
}

async function cleanObsoleteChannels(guild) {
  // Retire les anciens salons/catégories qui ne figurent pas dans la nouvelle structure.
  // Les messages des salons supprimés seront définitivement perdus.
  const channels = [...guild.channels.cache.values()];
  for (const channel of channels) {
    if (channel.type === ChannelType.GuildCategory) continue;
    if (allowedChannelNames.has(channel.name)) continue;
    try {
      await channel.delete("Nettoyage de l'ancienne organisation RIFT");
      console.log("Ancien salon supprimé :", channel.name);
    } catch (error) {
      console.error("Impossible de supprimer le salon :", channel.name, error.message);
    }
  }

  for (const category of [...guild.channels.cache.values()].filter(item => item.type === ChannelType.GuildCategory)) {
    if (allowedCategoryNames.has(category.name)) continue;
    try {
      await category.delete("Nettoyage de l'ancienne organisation RIFT");
      console.log("Ancienne catégorie supprimée :", category.name);
    } catch (error) {
      console.error("Impossible de supprimer la catégorie :", category.name, error.message);
    }
  }
}

async function cleanObsoleteRoles(guild) {
  const allowed = new Set(roleDefinitions.map(item => item.name));
  for (const role of [...guild.roles.cache.values()]) {
    if (role.id === guild.roles.everyone.id || role.managed || allowed.has(role.name)) continue;
    // Do not strip roles from members automatically; report them for a deliberate manual decision.
    if (role.members.size > 0) {
      console.log("Ancien rôle conservé car attribué à des membres :", role.name, "(", role.members.size, ")");
      continue;
    }
    try {
      await role.delete("Nettoyage des anciens rôles RIFT inutilisés");
      console.log("Ancien rôle supprimé :", role.name);
    } catch (error) {
      console.error("Impossible de supprimer le rôle :", role.name, error.message);
    }
  }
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

    await guild.channels.fetch();
    await guild.roles.fetch();
    await cleanObsoleteChannels(guild);
    await cleanObsoleteRoles(guild);

    console.log("Nouvelle organisation RIFT appliquée. Les membres sont conservés.");
    console.log("Les anciens salons supprimés perdent définitivement leurs messages. Les anciens rôles encore attribués à des membres sont conservés.");
  } catch (error) {
    console.error("Échec de la configuration RIFT :", error);
    process.exitCode = 1;
  } finally {
    client.destroy();
  }
});

client.login(token);
