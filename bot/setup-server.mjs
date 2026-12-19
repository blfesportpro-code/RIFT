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
  ["Nouveau membre", 0x95a5a6],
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
  bienvenue:"Bienvenue sur RIFT. Lis le règlement puis accepte-le pour accéder au serveur.",
  reglement:"Lis les règles de la communauté. Le bouton d'acceptation est publié ci-dessous.",
  "choisir-mes-interets":"Après avoir accepté le règlement, choisis les sujets qui t'intéressent. Tu pourras modifier tes choix.",
  annonces:"Annonces officielles de RIFT. Salon réservé au staff pour publier.",
  nouveautes:"Nouveautés du site, du serveur et des fonctionnalités RIFT.",
  "creer-une-equipe":"Connecte ton compte Discord au site puis utilise la commande /inscrire-equipe.",
  recrutement:"Les équipes présentent ici leurs recherches de joueurs.",
  "gestion-des-effectifs":"Commandes RIFT pour gérer les rosters, selon les droits de ton équipe.",
  "calendrier-matchs":"Matchs programmés. La publication passe par les commandes RIFT.",
  "resultats-officiels":"Résultats confirmés et annonces officielles des matchs.",
  "ouvrir-un-ticket":"Ouvre une demande privée avec le bot de tickets externe installé sur le serveur."
};
const channelMessages = {
  "annonces":"📢 **Annonces officielles**\nLes informations importantes et décisions de RIFT seront publiées ici par l'équipe.",
  "nouveautes":"🆕 **Nouveautés RIFT**\nRetrouve ici les mises à jour du site, du Discord et des fonctionnalités.",
  "faq":"❔ **Questions fréquentes**\nPour te connecter, utilise le bouton Discord du site. Pour créer une équipe, lie ton compte puis utilise /inscrire-equipe. Les résultats peuvent nécessiter une validation du staff. Pour un problème, ouvre un ticket.",
  "guide-rift":"🌐 **Utiliser RIFT**\nConnecte ton Discord sur le site, complète ton profil, puis retrouve les équipes, rosters, matchs et résultats officiels.",
  "guide-profils":"👤 **Profils**\nConnecte ton compte Discord au site. Complète ta bio et tes informations publiques. Ne partage jamais de mot de passe ni de token.",
  "guide-equipes":"🏆 **Équipes**\nUtilise /inscrire-equipe pour proposer une équipe. Après vérification, les responsables peuvent modifier l'équipe et le roster avec les commandes RIFT autorisées.",
  "guide-matchs-statistiques":"📊 **Matchs et statistiques**\nLes matchs programmés et résultats officiels alimentent les statistiques. Un résultat transmis peut rester en attente de validation.",
  "guide-personnalisation":"🎨 **Personnalisation**\nDécouvre les éléments cosmétiques et les options de profil disponibles sur RIFT. Les points communautaires ne sont pas liés à des pronostics ou à des mises.",
  "discussion":"💬 Échange avec les membres dans le respect du règlement. Utilise les salons spécialisés pour les demandes précises.",
  "presentations":"👋 Présente-toi : ton pseudo, ton rang Rocket League, tes objectifs et ce que tu recherches.",
  "entraide":"🤝 Pose tes questions et aide les autres membres. Reste bienveillant et précis.",
  "clips-medias":"🎬 Partage tes clips, créations et contenus liés à Rocket League et à RIFT.",
  "creer-une-equipe":"🏆 Pour créer une équipe, connecte ton compte Discord sur le site puis utilise /inscrire-equipe. Ta demande sera soumise à vérification.",
  "recrutement":"📣 Les capitaines peuvent publier le rang recherché, le rôle, les disponibilités et les conditions de recrutement.",
  "recherche-de-joueurs":"🎮 Joueurs : indique ton rang, ton rôle, tes disponibilités et le type d'équipe recherché.",
  "gestion-des-effectifs":"👥 Les responsables d'équipe peuvent utiliser /modifier-roster. Seuls les membres autorisés peuvent modifier l'effectif.",
  "calendrier-matchs":"📅 Les matchs programmés sont annoncés ici et consultables sur le site. Les responsables autorisés utilisent /nouveau-match.",
  "resultats-officiels":"🏁 Les résultats officiels et validations seront annoncés ici. Pour transmettre un score, utilise /resultat-match ou le format RIFT prévu.",
  "evenements":"🎉 Les événements communautaires RIFT seront annoncés ici. Consulte les règles propres à chaque événement.",
  "recompenses-cosmetiques":"🎨 Les récompenses communautaires servent à personnaliser ton profil. Aucun gain n'est lié à des pronostics.",
  "idees-personnalisation":"✨ Propose des idées de bannières, badges et éléments cosmétiques pour améliorer RIFT.",
  "ouvrir-un-ticket":"🎫 Utilise le panneau du bot de tickets externe pour ouvrir une demande privée. Choisis la bonne catégorie et donne les détails utiles.",
  "signaler-un-bug":"🐞 Indique la page concernée, les étapes pour reproduire le bug et le résultat attendu. N'envoie aucune information secrète.",
  "suggestions":"💡 Décris l'amélioration souhaitée et le problème qu'elle résout. Les propositions constructives sont les bienvenues.",
  "staff-chat":"Espace réservé à la coordination de l'équipe RIFT.",
  "tickets-staff":"Suivi des demandes transmises au staff et coordination avec le bot de tickets.",
  "signalements":"Traitement privé des signalements et incidents.",
  "logs":"Journal interne des opérations de modération.",
  "administration":"Espace de gestion du serveur et des services RIFT."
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
      const overwrites = [{id:everyone.id,deny:[PermissionFlagsBits.ViewChannel]}];
      if (group.kind === "gate") overwrites[0] = {id:everyone.id,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.ReadMessageHistory],deny:[PermissionFlagsBits.SendMessages]};
      if (group.kind === "member") overwrites.push({id:roleMap.get("Membre").id,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.ReadMessageHistory,PermissionFlagsBits.SendMessages]});
      if (group.kind === "community" || group.kind === "teams" || group.kind === "competition") {
        const key = group.kind === "community" ? "community" : group.kind === "teams" ? "teams" : "competition";
        overwrites.push({id:roleMap.get(interestRole[key]).id,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.ReadMessageHistory,PermissionFlagsBits.SendMessages]});
      }
      if (group.kind === "staff" || group.kind !== "gate") {
        for (const name of staffNames) overwrites.push({id:roleMap.get(name).id,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.ReadMessageHistory,PermissionFlagsBits.SendMessages]});
      }
      const category = await guild.channels.create({name:group.name,type:ChannelType.GuildCategory,permissionOverwrites:overwrites,reason:"Nouvelle organisation RIFT"});
      categoryMap.set(group.name,category);
      for (const channelName of group.channels) {
        const channel = await guild.channels.create({
          name:channelName,type:ChannelType.GuildText,parent:category.id,
          topic:descriptions[channelName] || "Espace RIFT : respecte le règlement et reste dans le sujet.",
          reason:"Nouvelle organisation RIFT"
        });
        if (channelName === "bienvenue") await channel.send(welcomeText);
        else if (channelName === "reglement") await sendPanel(channel,rulesText,[{type:1,components:[{type:2,style:3,label:"J'accepte le règlement",custom_id:"rift:accept_rules"}]}]);
        else if (channelName === "choisir-mes-interets") await sendPanel(channel,interestText,[{type:1,components:[{type:3,custom_id:"rift:interests",placeholder:"Choisis tes centres d'intérêt",min_values:0,max_values:4,options:interestOptions}]}]);
        else await channel.send(channelMessages[channelName] || "Bienvenue dans ce salon RIFT. Respecte le règlement et reste dans le sujet.");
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
