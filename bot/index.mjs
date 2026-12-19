import "dotenv/config";
import { Client, GatewayIntentBits } from "discord.js";

const token=process.env.DISCORD_BOT_TOKEN;
const api=(process.env.RIFT_API_URL||"").replace(/\/$/,"");
const secret=process.env.RIFT_BOT_WEBHOOK_SECRET;
const guildId=process.env.DISCORD_GUILD_ID || "1583635150883913870";
let resultsChannelId=process.env.DISCORD_RESULTS_CHANNEL_ID || null;
if(!token||!api||!secret)throw new Error("Configuration bot incomplète. Consulte bot/.env.example.");

const client=new Client({intents:[GatewayIntentBits.Guilds,GatewayIntentBits.GuildMessages,GatewayIntentBits.MessageContent]});
const pattern=/^RIFT RESULT ([a-f0-9-]{36}) (\d+)-(\d+)$/i;

client.once("ready",async()=>{
  try {
    const guild=await client.guilds.fetch(guildId);
    const channels=await guild.channels.fetch();
    const current=resultsChannelId?channels.get(resultsChannelId):null;
    if(!current||current.name!=="resultats-officiels") {
      const replacement=channels.find(channel=>channel?.name==="resultats-officiels");
      resultsChannelId=replacement?.id||null;
    }
    console.log("RIFT bot connecté :",client.user.tag,"· salon résultats :",resultsChannelId||"introuvable");
  } catch(error) {
    console.error("Impossible de retrouver le salon résultats RIFT :",error);
  }
});
client.on("messageCreate",async message=>{
  if(message.author.bot||!resultsChannelId||message.channelId!==resultsChannelId)return;
  const match=message.content.trim().match(pattern);
  if(!match)return;
  const payload={
    match_id:match[1],
    score_a:Number(match[2]),
    score_b:Number(match[3]),
    discord_id:message.author.id,
    message_id:message.id,
    channel_id:message.channelId
  };
  try{
    const response=await fetch(api+"/internal/discord/results",{
      method:"POST",
      headers:{"content-type":"application/json","x-rift-bot-secret":secret},
      body:JSON.stringify(payload)
    });
    const data=await response.json().catch(()=>({}));
    if(response.ok){
      await message.react("✅");
      await message.reply(data.duplicate?"Ce message a déjà été pris en compte.":"Résultat reçu et transmis aux administrateurs pour validation.");
    }else{
      await message.react("⚠️");
      await message.reply("Résultat non enregistré : "+(data.error||"vérifie l'identifiant du match, le score et ton appartenance à l'équipe")+".");
    }
  }catch(error){
    console.error("Erreur d'envoi du résultat :",error);
    await message.react("⚠️").catch(()=>{});
  }
});
client.login(token);
