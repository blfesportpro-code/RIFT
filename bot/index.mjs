import "dotenv/config";
import { Client, GatewayIntentBits } from "discord.js";

const token=process.env.DISCORD_BOT_TOKEN;
const api=(process.env.RIFT_API_URL||"").replace(/\/$/,"");
const secret=process.env.RIFT_BOT_WEBHOOK_SECRET;
const guildId=process.env.DISCORD_GUILD_ID || "1583635150883913870";
let resultsChannelId=process.env.DISCORD_RESULTS_CHANNEL_ID || null;
let matchesChannelId=process.env.DISCORD_MATCHES_CHANNEL_ID || null;
if(!token||!api||!secret)throw new Error("Configuration bot incomplète. Consulte bot/.env.example.");

const client=new Client({intents:[GatewayIntentBits.Guilds,GatewayIntentBits.GuildMessages,GatewayIntentBits.MessageContent]});
const matchPattern=/^RIFT MATCH\s+([a-f0-9-]{36})\s+([a-f0-9-]{36})\s+(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:\d{2}))\s+(BO3|BO5|BO7)(?:\s+(.{1,120}))?$/i;
const resultPattern=/^RIFT RESULT\s+([a-f0-9-]{36})\s+(\d+)-(\d+)$/i;

async function sendToApi(path,payload){
  const response=await fetch(api+path,{method:"POST",headers:{"content-type":"application/json","x-rift-bot-secret":secret},body:JSON.stringify(payload)});
  const data=await response.json().catch(()=>({}));
  return {response,data};
}
client.once("ready",async()=>{
  try{
    const guild=await client.guilds.fetch(guildId);
    const channels=await guild.channels.fetch();
    const match=matchesChannelId?channels.get(matchesChannelId):null;
    if(!match||match.name!=="calendrier-matchs")matchesChannelId=channels.find(channel=>channel?.name==="calendrier-matchs")?.id||null;
    const result=resultsChannelId?channels.get(resultsChannelId):null;
    if(!result||result.name!=="resultats-officiels")resultsChannelId=channels.find(channel=>channel?.name==="resultats-officiels")?.id||null;
    console.log("RIFT bot connecté :",client.user.tag,"· matchs :",matchesChannelId||"introuvable","· résultats :",resultsChannelId||"introuvable");
  }catch(error){console.error("Impossible de retrouver les salons RIFT :",error);}
});
client.on("messageCreate",async message=>{
  if(message.author.bot)return;
  const content=message.content.trim();
  try{
    if(matchesChannelId&&message.channelId===matchesChannelId){
      const match=content.match(matchPattern);
      if(!match)return;
      const {response,data}=await sendToApi("/internal/discord/matches",{
        team_a_id:match[1],team_b_id:match[2],scheduled_at:match[3],format:match[4].toUpperCase(),
        event_name:match[5]||"",discord_id:message.author.id,message_id:message.id,channel_id:message.channelId
      });
      if(response.ok){await message.react("✅");await message.reply(data.duplicate?"Cette annonce a déjà été enregistrée.":"Match enregistré sur RIFT. Identifiant : "+data.match_id);}
      else{await message.react("⚠️");await message.reply("Match non enregistré : "+(data.error||"vérifie les identifiants des équipes, la date, le format et tes droits")+".");}
      return;
    }
    if(resultsChannelId&&message.channelId===resultsChannelId){
      const result=content.match(resultPattern);
      if(!result)return;
      const {response,data}=await sendToApi("/internal/discord/results",{
        match_id:result[1],score_a:Number(result[2]),score_b:Number(result[3]),
        discord_id:message.author.id,message_id:message.id,channel_id:message.channelId
      });
      if(response.ok){await message.react("✅");await message.reply(data.duplicate?"Ce résultat a déjà été pris en compte.":"Résultat reçu et transmis au staff pour validation.");}
      else{await message.react("⚠️");await message.reply("Résultat non enregistré : "+(data.error||"vérifie l'identifiant du match, le score et ton appartenance à l'équipe")+".");}
    }
  }catch(error){console.error("Erreur de synchronisation Discord → RIFT :",error);await message.react("⚠️").catch(()=>{});}
});
client.login(token);
