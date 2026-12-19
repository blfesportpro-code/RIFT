import "dotenv/config";
import { Client, GatewayIntentBits, ChannelType } from "discord.js";

const token = process.env.DISCORD_BOT_TOKEN;
const guildId = process.env.DISCORD_GUILD_ID;
if (!token || !guildId) {
  throw new Error("Configuration manquante : DISCORD_BOT_TOKEN et DISCORD_GUILD_ID sont requis.");
}

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

const roles = ["Administrateur RIFT", "Modérateur RIFT", "Équipe vérifiée", "Membre"];
const structure = [
  {
    category: "RIFT — INFORMATIONS",
    channels: ["annonces", "classements", "résultats-pronostics"]
  },
  {
    category: "RIFT — ÉQUIPES",
    channels: ["inscription-equipe", "modifications-roster", "nouveaux-matchs", "resultats-matchs"]
  },
  {
    category: "RIFT — COMMUNAUTÉ",
    channels: ["général", "journal-automatisation", "signalements"]
  }
];

async function ensureRole(guild, name) {
  const existing = guild.roles.cache.find(role => role.name === name);
  if (existing) {
    console.log("Rôle déjà présent :", name);
    return existing;
  }
  const role = await guild.roles.create({ name, reason: "Configuration initiale du serveur RIFT" });
  console.log("Rôle créé :", name);
  return role;
}

async function ensureCategory(guild, name) {
  let category = guild.channels.cache.find(
    channel => channel.type === ChannelType.GuildCategory && channel.name === name
  );
  if (!category) {
    category = await guild.channels.create({
      name,
      type: ChannelType.GuildCategory,
      reason: "Configuration initiale du serveur RIFT"
    });
    console.log("Catégorie créée :", name);
  } else {
    console.log("Catégorie déjà présente :", name);
  }
  return category;
}

async function ensureTextChannel(guild, name, parentId) {
  const existing = guild.channels.cache.find(
    channel => channel.type === ChannelType.GuildText &&
      channel.name === name && channel.parentId === parentId
  );
  if (existing) {
    console.log("Salon déjà présent :", name);
    return existing;
  }
  const channel = await guild.channels.create({
    name,
    type: ChannelType.GuildText,
    parent: parentId,
    reason: "Configuration initiale du serveur RIFT"
  });
  console.log("Salon créé :", name);
  return channel;
}

client.once("ready", async () => {
  try {
    const guild = await client.guilds.fetch(guildId);
    await guild.channels.fetch();
    await guild.roles.fetch();

    for (const roleName of roles) await ensureRole(guild, roleName);

    for (const group of structure) {
      const category = await ensureCategory(guild, group.category);
      for (const channelName of group.channels) {
        await ensureTextChannel(guild, channelName, category.id);
      }
    }

    console.log("Configuration RIFT terminée. Aucun salon ou rôle existant n'a été supprimé.");
  } catch (error) {
    console.error("Échec de la configuration RIFT :", error);
    process.exitCode = 1;
  } finally {
    client.destroy();
  }
});

client.login(token);
