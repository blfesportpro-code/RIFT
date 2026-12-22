const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff", "referrer-policy": "strict-origin-when-cross-origin", "x-frame-options": "DENY", "permissions-policy": "camera=(), microphone=(), geolocation=()", ...headers }
});
const now = () => Date.now();
const id = () => crypto.randomUUID();
const enc = new TextEncoder();
const b64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/")+"=".repeat((4-s.length%4)%4)),c=>c.charCodeAt(0));
async function hmac(secret, value) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), {name:"HMAC",hash:"SHA-256"}, false, ["sign","verify"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC",key,enc.encode(value)));
}
async function sign(value, secret) { return b64(enc.encode(value))+"."+b64(await hmac(secret,value)); }
async function unsign(token, secret) {
  if(!token || !token.includes(".")) return null;
  const [payload,mac]=token.split(".");
  try {
    const value=new TextDecoder().decode(unb64(payload));
    const key=await crypto.subtle.importKey("raw",enc.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["verify"]);
    return await crypto.subtle.verify("HMAC",key,unb64(mac),enc.encode(value))?value:null;
  } catch { return null; }
}
function fromHex(value) { return Uint8Array.from((value.match(/.{1,2}/g)||[]).map(part=>parseInt(part,16))); }
function cookie(request,name) {
  const raw=request.headers.get("Cookie")||"";
  const part=raw.split(";").map(x=>x.trim()).find(x=>x.startsWith(name+"="));
  if(!part) return null;
  try { return decodeURIComponent(part.slice(name.length+1)); } catch { return null; }
}
function cookieHeader(name,value,maxAge,sameSite="Lax") {
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; SameSite=${sameSite}; Max-Age=${maxAge}`;
}
function cors(request,env) {
  const origin=request.headers.get("Origin");
  const allowed=env.SITE_ORIGIN||"";
  if(origin && origin!==allowed) return null;
  return {"access-control-allow-origin":origin||allowed,"access-control-allow-credentials":"true","vary":"Origin"};
}
async function body(request,max=12000) {
  const declared=Number(request.headers.get("Content-Length")||0);
  if(Number.isFinite(declared)&&declared>max) throw Object.assign(new Error("payload_too_large"),{status:413});
  if(!request.body) return {};
  const reader=request.body.getReader(),chunks=[]; let total=0;
  try {
    while(true) { const item=await reader.read(); if(item.done) break; total+=item.value.byteLength;
      if(total>max) { await reader.cancel(); throw Object.assign(new Error("payload_too_large"),{status:413}); }
      chunks.push(item.value);
    }
  } finally { reader.releaseLock(); }
  if(!total) return {};
  const bytes=new Uint8Array(total); let offset=0;
  for(const chunk of chunks) { bytes.set(chunk,offset); offset+=chunk.byteLength; }
  let parsed;
  try { parsed=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes)); }
  catch { throw Object.assign(new Error("invalid_json"),{status:400}); }
  if(!parsed||typeof parsed!=="object"||Array.isArray(parsed)) throw Object.assign(new Error("invalid_json"),{status:400});
  return parsed;
}
async function boundedText(request,max=65536) {
  const declared=Number(request.headers.get("Content-Length")||0);
  if(Number.isFinite(declared)&&declared>max) throw Object.assign(new Error("payload_too_large"),{status:413});
  if(!request.body) return "";
  const reader=request.body.getReader(),chunks=[]; let total=0;
  try {
    while(true) {
      const item=await reader.read();
      if(item.done) break;
      total+=item.value.byteLength;
      if(total>max) { await reader.cancel(); throw Object.assign(new Error("payload_too_large"),{status:413}); }
      chunks.push(item.value);
    }
  } finally { reader.releaseLock(); }
  const bytes=new Uint8Array(total); let offset=0;
  for(const chunk of chunks) { bytes.set(chunk,offset); offset+=chunk.byteLength; }
  try { return new TextDecoder("utf-8",{fatal:true}).decode(bytes); }
  catch { throw Object.assign(new Error("invalid_utf8"),{status:400}); }
}
async function session(request,env) {
  const authorization=request.headers.get("Authorization")||"";
  const bearer=authorization.startsWith("Bearer ")?authorization.slice(7):null;
  const raw=await unsign(bearer||cookie(request,"rift_session"),env.SESSION_SECRET||"");
  if(!raw) return null;
  try {
    const data=JSON.parse(raw),timestamp=now();
    if(typeof data.uid!=="string"||!data.uid||!Number.isSafeInteger(data.exp)||data.exp<=timestamp||data.exp>timestamp+31*24*60*60*1000) return null;
    return await env.DB.prepare("SELECT id,discord_id,username,display_name,bio,favorite_team_id,avatar_url,is_suspended FROM users WHERE id=?").bind(data.uid).first();
  } catch { return null; }
}
function safeHttpsUrl(value){try{const url=new URL(String(value));return url.protocol==="https:"?url.toString():null;}catch{return null;}}
function requireUser(user) { if(!user) throw Object.assign(new Error("authentication_required"),{status:401}); if(user.is_suspended) throw Object.assign(new Error("account_suspended"),{status:403}); }
function isAdmin(user,env) { return !!user && (String(env.ADMIN_DISCORD_IDS||"").split(",").map(x=>x.trim()).includes(user.discord_id)); }
async function discordMessage(env,content,preferredChannel="resultats-officiels"){
  if(!env.DISCORD_BOT_TOKEN)return;
  const headers={"authorization":"Bot "+env.DISCORD_BOT_TOKEN,"content-type":"application/json"};
  const payload=JSON.stringify({content:String(content).slice(0,1900)});
  try {
    if(env.DISCORD_ANNOUNCEMENTS_CHANNEL_ID) {
      const sent=await fetch("https://discord.com/api/v10/channels/"+env.DISCORD_ANNOUNCEMENTS_CHANNEL_ID+"/messages",{method:"POST",headers,body:payload});
      if(sent.ok)return;
    }
    if(!env.DISCORD_GUILD_ID)return;
    const list=await fetch("https://discord.com/api/v10/guilds/"+env.DISCORD_GUILD_ID+"/channels",{headers:{"authorization":"Bot "+env.DISCORD_BOT_TOKEN}});
    if(!list.ok)return;
    const channels=await list.json();
    const target=channels.find(channel=>channel.name===preferredChannel&&channel.type===0)
      ||channels.find(channel=>channel.name==="annonces"&&channel.type===0);
    if(target)await fetch("https://discord.com/api/v10/channels/"+target.id+"/messages",{method:"POST",headers,body:payload});
  } catch {}
}
async function discordFetch(path,options={}) {
  return fetch("https://discord.com/api/v10"+path,options);
}
async function duplicateAlert(env,content) {
  if(!env.DISCORD_BOT_TOKEN||!env.DISCORD_GUILD_ID)return;
  try {
    const headers={authorization:"Bot "+env.DISCORD_BOT_TOKEN,"content-type":"application/json"};
    const listed=await discordFetch("/guilds/"+env.DISCORD_GUILD_ID+"/channels",{headers});
    if(!listed.ok)return;
    const channels=await listed.json();
    const channel=(env.DUPLICATE_ALERTS_CHANNEL_ID&&channels.find(x=>x.id===env.DUPLICATE_ALERTS_CHANNEL_ID))
      ||channels.find(x=>x.name==="alertes-doublons"&&x.type===0)
      ||channels.find(x=>x.name==="staff-chat"&&x.type===0)
      ||channels.find(x=>x.name==="administration"&&x.type===0);
    if(!channel)return;
    const rolesResponse=await discordFetch("/guilds/"+env.DISCORD_GUILD_ID+"/roles",{headers});
    const roles=rolesResponse.ok?await rolesResponse.json():[];
    const adminRole=String(env.ADMIN_ROLE_ID||roles.find(x=>x.name==="Direction RIFT")?.id||roles.find(x=>x.name==="Responsable")?.id||"").trim();
    const adminUsers=String(env.ADMIN_DISCORD_IDS||"").split(",").map(x=>x.trim()).filter(Boolean);
    const mentions=[adminRole?"<@&"+adminRole+">":"",...adminUsers.map(x=>"<@"+x+">")].filter(Boolean).join(" ");
    await discordFetch("/channels/"+channel.id+"/messages",{method:"POST",headers,body:JSON.stringify({
      content:(mentions?mentions+" ":"")+"⚠️ **Doublon RIFT détecté**\n"+content,
      allowed_mentions:{parse:[],roles:adminRole?[adminRole]:[],users:adminUsers}
    })});
  } catch(error) { console.error("RIFT duplicate alert failed:",error?.message||error); }
}
function bytesToBase64(bytes) {
  let binary="";
  for(let offset=0;offset<bytes.length;offset+=0x8000) binary+=String.fromCharCode(...bytes.subarray(offset,Math.min(offset+0x8000,bytes.length)));
  return btoa(binary);
}
async function storeTeamLogo(env, attachment, requestUrl) {
  if(!attachment) return null;
  const maxBytes=1024*1024,size=Number(attachment.size||0);
  if(!Number.isFinite(size)||size<1||size>maxBytes) throw Object.assign(new Error("logo_invalid_size"),{status:400});
  let source;
  try { source=new URL(attachment.url); } catch { throw Object.assign(new Error("logo_invalid_url"),{status:400}); }
  if(source.protocol!=="https:"||!["cdn.discordapp.com","media.discordapp.net"].includes(source.hostname)) throw Object.assign(new Error("logo_invalid_source"),{status:400});
  const response=await fetch(source.toString(),{redirect:"manual"});
  if(!response.ok) throw Object.assign(new Error("logo_download_failed"),{status:502});
  const bytes=new Uint8Array(await response.arrayBuffer());
  if(bytes.byteLength<1||bytes.byteLength>maxBytes) throw Object.assign(new Error("logo_invalid_size"),{status:400});
  const signature=bytes.subarray(0,12),isPng=signature.length>=8&&[137,80,78,71,13,10,26,10].every((v,i)=>signature[i]===v),isJpeg=signature.length>=3&&signature[0]===255&&signature[1]===216&&signature[2]===255,isWebp=signature.length>=12&&String.fromCharCode(...signature.slice(0,4))==="RIFF"&&String.fromCharCode(...signature.slice(8,12))==="WEBP";
  const type=isPng?"image/png":isJpeg?"image/jpeg":isWebp?"image/webp":"";
  if(!type) throw Object.assign(new Error("logo_invalid_file"),{status:400});
  const logoId=crypto.randomUUID();
  await env.DB.prepare("INSERT INTO team_logos(id,data_base64,content_type,created_at) VALUES(?,?,?,?)").bind(logoId,bytesToBase64(bytes),type,now()).run();
  return new URL("/media/team-logos/"+logoId,requestUrl).toString();
}
async function authStart(request,env) {
  if(!env.DISCORD_CLIENT_ID||!env.DISCORD_CLIENT_SECRET||!env.SESSION_SECRET) return json({error:"oauth_not_configured"},503);
  const state=b64(crypto.getRandomValues(new Uint8Array(32)));
  const digest=await crypto.subtle.digest("SHA-256",enc.encode(state));
  const stateHash=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
  await env.DB.prepare("INSERT INTO oauth_states(state_hash,expires_at) VALUES(?,?)").bind(stateHash,now()+600000).run();
  const url=new URL("https://discord.com/oauth2/authorize");
  url.searchParams.set("client_id",env.DISCORD_CLIENT_ID);
  url.searchParams.set("redirect_uri",env.OAUTH_REDIRECT_URI);
  url.searchParams.set("response_type","code");
  url.searchParams.set("scope","identify");
  url.searchParams.set("state",state);
  return new Response(null,{status:302,headers:{location:url.toString(),"cache-control":"no-store"}});
}
async function authCallback(request,env) {
  const u=new URL(request.url),code=u.searchParams.get("code"),state=u.searchParams.get("state");
  if(!code||!state||state.length>128) return json({error:"invalid_oauth_state"},400);
  const digest=await crypto.subtle.digest("SHA-256",enc.encode(state));
  const stateHash=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
  const validState=await env.DB.prepare("DELETE FROM oauth_states WHERE state_hash=? AND expires_at>? RETURNING state_hash").bind(stateHash,now()).first();
  if(!validState) return json({error:"invalid_oauth_state"},400);
  const tokenRes=await discordFetch("/oauth2/token",{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams({client_id:env.DISCORD_CLIENT_ID,client_secret:env.DISCORD_CLIENT_SECRET,grant_type:"authorization_code",code,redirect_uri:env.OAUTH_REDIRECT_URI})});
  if(!tokenRes.ok) return json({error:"discord_token_exchange_failed"},502);
  const token=await tokenRes.json();
  const meRes=await discordFetch("/users/@me",{headers:{authorization:"Bearer "+token.access_token}});
  if(!meRes.ok) return json({error:"discord_identity_failed"},502);
  const me=await meRes.json(),timestamp=now(),uid="discord:"+me.id;
  const avatar=me.avatar? "https://cdn.discordapp.com/avatars/"+me.id+"/"+me.avatar+".png?size=128":null;
  await env.DB.prepare("INSERT INTO users(id,discord_id,username,avatar_url,created_at,updated_at) VALUES(?,?,?,?,?,?) ON CONFLICT(discord_id) DO UPDATE SET username=excluded.username,avatar_url=excluded.avatar_url,updated_at=excluded.updated_at").bind(uid,me.id,me.global_name||me.username,avatar,timestamp,timestamp).run();
  await env.DB.prepare("INSERT OR IGNORE INTO user_progress(user_id,updated_at) VALUES(?,?)").bind(uid,timestamp).run();
  await env.DB.prepare("INSERT OR IGNORE INTO user_badges(user_id,badge_id,earned_at) VALUES(?,?,?)").bind(uid,"community-member",timestamp).run();
  const handoff=crypto.randomUUID()+crypto.randomUUID(),handoffDigest=await crypto.subtle.digest("SHA-256",enc.encode(handoff));
  const handoffHash=Array.from(new Uint8Array(handoffDigest),b=>b.toString(16).padStart(2,"0")).join("");
  await env.DB.prepare("INSERT INTO auth_handoffs(code_hash,user_id,expires_at) VALUES(?,?,?)").bind(handoffHash,uid,timestamp+60000).run();
  const siteBase=env.SITE_URL||env.SITE_ORIGIN,siteUrl=siteBase.endsWith("/")?siteBase.slice(0,-1):siteBase;
  const headers=new Headers({location:siteUrl+"/#rift_code="+encodeURIComponent(handoff),"cache-control":"no-store","referrer-policy":"no-referrer"});
  headers.append("set-cookie","rift_oauth_state=; Path=/; Secure; HttpOnly; SameSite=None; Max-Age=0");
  return new Response(null,{status:302,headers});
}
async function verifyDiscord(request,env,raw) {
  const sig=request.headers.get("X-Signature-Ed25519"),timestamp=request.headers.get("X-Signature-Timestamp");
  if(!sig||!timestamp||!env.DISCORD_PUBLIC_KEY) return false;
  const timestampSeconds=Number(timestamp);
  if(!Number.isSafeInteger(timestampSeconds)||Math.abs(now()-timestampSeconds*1000)>5*60*1000) return false;
  try {
    const key=await crypto.subtle.importKey("raw",fromHex(env.DISCORD_PUBLIC_KEY),{name:"Ed25519"},false,["verify"]);
    return await crypto.subtle.verify({name:"Ed25519"},key,fromHex(sig),enc.encode(timestamp+raw));
  } catch { return false; }
}
function interactionResponse(type,data={}) { return json({type,data}); }
async function discordInteraction(request,env,ctx) {
  const raw=await boundedText(request,65536);
  if(!await verifyDiscord(request,env,raw)) return new Response("invalid request signature",{status:401});
  let interaction;
  try { interaction=JSON.parse(raw); }
  catch { return new Response("invalid request body",{status:400}); }
  if(!interaction||typeof interaction!=="object"||Array.isArray(interaction)) return new Response("invalid request body",{status:400});
  if(interaction.type===1) return json({type:1});
  if(interaction.type===3) {
    const guildId=env.DISCORD_GUILD_ID;
    const discordId=interaction.member?.user?.id;
    if(!guildId||!env.DISCORD_BOT_TOKEN||interaction.guild_id!==guildId||!discordId) {
      return interactionResponse(4,{content:"Configuration du serveur RIFT indisponible.",flags:64});
    }
    const customId=interaction.data?.custom_id;
    if(customId==="rift:match:pick-own") {
      const teamA=interaction.data.values?.[0];
      const user=await env.DB.prepare("SELECT id,is_suspended FROM users WHERE discord_id=?").bind(discordId).first();
      const own=await env.DB.prepare("SELECT t.id,t.name FROM teams t JOIN team_memberships tm ON tm.team_id=t.id WHERE t.id=? AND tm.user_id=? AND tm.left_at IS NULL AND tm.role IN ('owner','manager','captain') AND t.verification_status='verified'").bind(teamA,user?.id||"").first();
      if(!own||user?.is_suspended)return interactionResponse(4,{content:"Tu n'as pas les droits pour publier un match avec cette équipe.",flags:64});
      const opponents=await env.DB.prepare("SELECT id,name FROM teams WHERE verification_status='verified' AND id<>? ORDER BY name LIMIT 25").bind(teamA).all();
      const options=[...(opponents.results||[]).map(t=>({label:t.name.slice(0,100),value:t.id})),{label:"Équipe externe (hors RIFT)",value:"external"}];

      return interactionResponse(7,{content:"**2/2 — Choisis l'équipe adverse.** Tu peux choisir une équipe RIFT ou une équipe externe.",flags:64,components:[{type:1,components:[{type:3,custom_id:"rift:match:pick-opponent:"+teamA,placeholder:"Sélectionner l'adversaire",min_values:1,max_values:1,options}]}]});
    }
    if(customId?.startsWith("rift:match:pick-opponent:")) {
      const teamA=customId.slice("rift:match:pick-opponent:".length),teamB=interaction.data.values?.[0];
      if(!teamB||teamA===teamB)return interactionResponse(4,{content:"Choix d'équipe invalide.",flags:64});
      const user=await env.DB.prepare("SELECT id,is_suspended FROM users WHERE discord_id=?").bind(discordId).first();
      const own=await env.DB.prepare("SELECT 1 FROM team_memberships tm JOIN teams t ON t.id=tm.team_id WHERE tm.team_id=? AND tm.user_id=? AND tm.left_at IS NULL AND tm.role IN ('owner','manager','captain') AND t.verification_status='verified'").bind(teamA,user?.id||"").first();
      if(!own||user?.is_suspended)return interactionResponse(4,{content:"Tu n'as plus les droits pour publier ce match.",flags:64});
      if(teamB==="external")return interactionResponse(9,{title:"Match contre une équipe externe",custom_id:"rift:match:create-external:"+teamA,components:[
        {type:18,label:"Nom de l'équipe adverse",component:{type:4,custom_id:"external_name",style:1,required:true,max_length:60,placeholder:"Nom de l'équipe"}},
        {type:18,label:"Logo (facultatif)",description:"Image PNG, JPG ou WebP · 1 Mo maximum",component:{type:19,custom_id:"external_logo_file",required:false,min_values:0,max_values:1,file_types:["image"]}},
        {type:18,label:"Date et heure (avec fuseau)",component:{type:4,custom_id:"scheduled_at",style:1,required:true,max_length:40,placeholder:"2027-01-15T20:00:00+01:00"}},
        {type:18,label:"Format",component:{type:4,custom_id:"format",style:1,required:true,max_length:3,placeholder:"BO3, BO5 ou BO7"}}
      ]});
      const opponent=await env.DB.prepare("SELECT 1 FROM teams WHERE id=? AND verification_status='verified'").bind(teamB).first();
      if(!opponent)return interactionResponse(4,{content:"Équipe adverse non vérifiée.",flags:64});
      return interactionResponse(9,{title:"Détails du match",custom_id:"rift:match:create:"+teamA+":"+teamB,components:[
        {type:18,label:"Date et heure (avec fuseau)",component:{type:4,custom_id:"scheduled_at",style:1,required:true,max_length:40,placeholder:"2027-01-15T20:00:00+01:00"}},
        {type:18,label:"Format",component:{type:4,custom_id:"format",style:1,required:true,max_length:3,placeholder:"BO3, BO5 ou BO7"}}
      ]});
    }
    const rolesResponse=await discordFetch("/guilds/"+guildId+"/roles",{headers:{authorization:"Bot "+env.DISCORD_BOT_TOKEN}});
    if(!rolesResponse.ok) return interactionResponse(4,{content:"Impossible de vérifier les rôles RIFT. Contacte le staff.",flags:64});
    const roles=await rolesResponse.json();
    const roleByName=name=>roles.find(role=>role.name===name);
    const memberRole=roleByName("Membre");
    const interestNames={
      teams:"Intérêt • Équipes",
      competition:"Intérêt • Compétition",
      community:"Intérêt • Communauté",
      news:"Intérêt • Actualités"
    };
    if(customId==="rift:accept_rules") {
      if(!memberRole) return interactionResponse(4,{content:"Le rôle Membre est introuvable. Préviens le staff.",flags:64});
      const add=await discordFetch("/guilds/"+guildId+"/members/"+discordId+"/roles/"+memberRole.id,{method:"PUT",headers:{authorization:"Bot "+env.DISCORD_BOT_TOKEN}});
      if(!add.ok) return interactionResponse(4,{content:"Je n'ai pas pu attribuer le rôle Membre. Le staff doit vérifier les permissions du bot.",flags:64});
      return interactionResponse(4,{content:"✅ Règlement accepté ! Tes salons sont maintenant accessibles. Choisis tes centres d'intérêt dans #choisir-mes-interets.",flags:64});
    }
    if(customId==="rift:interests") {
      const member=await discordFetch("/guilds/"+guildId+"/members/"+discordId,{headers:{authorization:"Bot "+env.DISCORD_BOT_TOKEN}});
      if(!member.ok) return interactionResponse(4,{content:"Impossible de vérifier ton accès au serveur.",flags:64});
      const memberData=await member.json();
      if(!memberRole||!memberData.roles.includes(memberRole.id)) return interactionResponse(4,{content:"Accepte d'abord le règlement dans #reglement.",flags:64});
      const selected=new Set((interaction.data.values||[]).filter(value=>Object.hasOwn(interestNames,value)));
      for(const [key,name] of Object.entries(interestNames)) {
        const role=roleByName(name);
        if(!role) continue;
        const method=selected.has(key)?"PUT":"DELETE";
        const changed=await discordFetch("/guilds/"+guildId+"/members/"+discordId+"/roles/"+role.id,{method,headers:{authorization:"Bot "+env.DISCORD_BOT_TOKEN}});
        if(!changed.ok) return interactionResponse(4,{content:"Un choix n'a pas pu être enregistré. Vérifie les permissions du bot avec le staff.",flags:64});
      }
      return interactionResponse(4,{content:"✨ Tes centres d'intérêt ont été mis à jour. Tu peux modifier tes choix quand tu veux.",flags:64});
    }
    return interactionResponse(4,{content:"Interaction RIFT inconnue.",flags:64});
  }
  if(interaction.type===2) {
    const command=interaction.data.name;
    if(command==="verifier-equipe"||command==="valider-resultat"){
      const discordId=interaction.member?.user?.id||interaction.user?.id;
      const admin=await env.DB.prepare("SELECT * FROM users WHERE discord_id=?").bind(discordId).first();
      if(!admin||admin.is_suspended||!isAdmin(admin,env))return interactionResponse(4,{content:"Commande réservée aux administrateurs RIFT.",flags:64});
      const options=Object.fromEntries((interaction.data.options||[]).map(o=>[o.name,o.value]));
      const token=await sign(JSON.stringify({uid:admin.id,exp:now()+60000}),env.SESSION_SECRET);
      const target=command==="verifier-equipe"?"/api/admin/teams/"+encodeURIComponent(options.team_id)+"/verify":"/api/admin/results/"+encodeURIComponent(options.result_id)+"/validate";
      const request=new Request("https://internal"+target,{method:"POST",headers:{"content-type":"application/json","cookie":"rift_session="+encodeURIComponent(token)},body:JSON.stringify(command==="verifier-equipe"?{status:options.status}:{})});
      const response=await api(request,env,new URL(request.url));
      const data=await response.json();
      return interactionResponse(4,{content:response.ok?(command==="verifier-equipe"?"Décision équipe enregistrée.":"Résultat validé et classement actualisé."):"Action refusée : "+(data.error||"erreur"),flags:64});
    }
    const modal=(title,custom_id,components)=>interactionResponse(9,{title,custom_id,components});
    const textField=(custom_id,label,style=1,required=true,placeholder="")=>({type:18,label,component:{type:4,custom_id,style,required,max_length:style===2?1000:100,placeholder}});
    const fileField=(custom_id,label,required=false)=>({type:18,label,description:"Image PNG, JPG ou WebP · 1 Mo maximum",component:{type:19,custom_id,required,min_values:required?1:0,max_values:1,file_types:["image"]}});
    if(command==="inscrire-equipe") return modal("Inscrire une équipe","rift:team:create",[textField("name","Nom de l'équipe"),fileField("logo_file","Logo de l'équipe"),textField("color","Couleur HEX (ex. #7657FF)")]);
    if(command==="modifier-equipe") return modal("Modifier une équipe","rift:team:update",[textField("team_id","Identifiant de l'équipe"),textField("name","Nouveau nom",1,false),fileField("logo_file","Nouveau logo (facultatif)"),textField("color","Couleur HEX (ex. #7657FF)",1,false)]);
    if(command==="modifier-roster") return interactionResponse(4,{content:"La gestion des rosters se fait maintenant sur le site RIFT : https://blfesportpro-code.github.io/RIFT/ — ouvre ton espace équipe pour créer et modifier plusieurs rosters.",flags:64});
    if(command==="nouveau-match") {
      const discordId=interaction.member?.user?.id||interaction.user?.id;
      const user=await env.DB.prepare("SELECT id,is_suspended FROM users WHERE discord_id=?").bind(discordId).first();
      if(!user||user.is_suspended)return interactionResponse(4,{content:"Connecte ton compte Discord au site RIFT avant de publier un match.",flags:64});
      const teams=await env.DB.prepare("SELECT t.id,t.name FROM teams t JOIN team_memberships tm ON tm.team_id=t.id WHERE tm.user_id=? AND tm.left_at IS NULL AND tm.role IN ('owner','manager','captain') AND t.verification_status='verified' ORDER BY t.name LIMIT 25").bind(user.id).all();
      const options=(teams.results||[]).map(t=>({label:t.name.slice(0,100),value:t.id}));
      if(!options.length)return interactionResponse(4,{content:"Tu n'as pas encore d'équipe vérifiée dont tu es responsable.",flags:64});
      return interactionResponse(4,{content:"**1/2 — Choisis ton équipe.**",flags:64,components:[{type:1,components:[{type:3,custom_id:"rift:match:pick-own",placeholder:"Sélectionner ton équipe",min_values:1,max_values:1,options}]}]});
    }
    if(command==="resultat-match") return modal("Soumettre un résultat","rift:result:submit",[textField("match_id","Identifiant du match"),textField("score_a","Manches de l'équipe A"),textField("score_b","Manches de l'équipe B")]);
    return interactionResponse(4,{content:"Commande RIFT inconnue.",flags:64});
  }
  if(interaction.type===5) {
    if(interaction.data?.custom_id==="rift:roster:update") {
      const modalComponents=interaction.data.components.flatMap(item=>item.component?[item.component]:(item.components||[]));
      const fields=Object.fromEntries(modalComponents.filter(component=>component.custom_id&&component.value!==undefined).map(component=>[component.custom_id,component.value]));
      const discordId=interaction.member?.user?.id||interaction.user?.id;
      const appId=interaction.application_id||env.DISCORD_CLIENT_ID;
      const finish=async content=>{
        if(!appId||!interaction.token)return;
        const response=await fetch("https://discord.com/api/v10/webhooks/"+appId+"/"+interaction.token+"/messages/@original",{
          method:"PATCH",
          headers:{"content-type":"application/json"},
          body:JSON.stringify({content,allowed_mentions:{parse:[]}})
        });
        if(!response.ok) console.error("RIFT roster response update failed:",response.status,await response.text());
      };
      const work=async()=>{
        try {
          const user=await env.DB.prepare("SELECT * FROM users WHERE discord_id=?").bind(discordId).first();
          if(!user||user.is_suspended)return finish("Connecte d'abord ton compte Discord sur le site RIFT.");
          const membership=await env.DB.prepare("SELECT 1 FROM team_memberships WHERE team_id=? AND user_id=? AND left_at IS NULL AND role IN ('owner','captain','manager')").bind(fields.team_id,user.id).first();
          if(!membership&&!isAdmin(user,env))return finish("Tu n'as pas les droits pour modifier ce roster.");
          const players=[...new Map((fields.players||"").split(/\\r?\\n/).map(value=>value.trim()).filter(Boolean).map(tag=>[tag.toLowerCase(),tag])).values()].slice(0,8);
          if(!fields.team_id||!players.length)return finish("Ajoute au moins un joueur et vérifie l'identifiant de l'équipe.");
          const team=await env.DB.prepare("SELECT id FROM teams WHERE id=?").bind(fields.team_id).first();
          if(!team)return finish("Identifiant d'équipe introuvable. Copie l'identifiant exact depuis RIFT.");
          const latest=await env.DB.prepare("SELECT COALESCE(MAX(version_number),0) AS v FROM roster_versions WHERE team_id=?").bind(fields.team_id).first();
          const version=Number(latest?.v||0)+1,rosterId=id(),timestamp=now();
          const statements=[env.DB.prepare("INSERT INTO roster_versions(id,team_id,version_number,effective_at,created_by_user_id,created_at) VALUES(?,?,?,?,?,?)").bind(rosterId,fields.team_id,version,timestamp,user.id,timestamp)];
          for(const tag of players) {
            const normalized=tag.toLowerCase().replace(/[^a-z0-9_-]/g,"").slice(0,48);
            if(!normalized)return finish("Un pseudo contient des caractères non valides. Vérifie la liste des joueurs.");
            const playerId="tag:"+normalized;
            statements.push(env.DB.prepare("INSERT OR IGNORE INTO users(id,discord_id,username,created_at,updated_at) VALUES(?,?,?,?,?)").bind(playerId,playerId,tag,timestamp,timestamp));
            statements.push(env.DB.prepare("INSERT INTO roster_version_members(roster_version_id,user_id,player_tag) VALUES(?,?,?)").bind(rosterId,playerId,tag));
          }
          await env.DB.batch(statements);
          return finish("✅ Roster version "+version+" enregistré avec "+players.length+" joueur(s).");
        } catch(error) {
          console.error("RIFT roster update failed:",error?.message||error);
          return finish("Erreur lors de l'enregistrement du roster. Le staff doit consulter les journaux du Worker.");
        }
      };
      const deferredResponse=interactionResponse(5,{flags:64});
      if(ctx?.waitUntil) {
        ctx.waitUntil(Promise.resolve()
          .then(()=>new Promise(resolve=>setTimeout(resolve,1200)))
          .then(work)
          .catch(error=>{console.error("RIFT roster background task failed:",error?.message||error);}));
      } else {
        console.error("RIFT roster update skipped: execution context unavailable.");
      }
      return deferredResponse;
    }
    const modalComponents=interaction.data.components.flatMap(item=>item.component?[item.component]:(item.components||[]));
    const fields=Object.fromEntries(modalComponents.filter(c=>c.custom_id&&c.value!==undefined).map(c=>[c.custom_id,c.value]));
    const logoAttachmentId=modalComponents.find(c=>c.custom_id==="logo_file")?.values?.[0]||null;
    const logoAttachment=logoAttachmentId?interaction.data.resolved?.attachments?.[logoAttachmentId]:null;
    const externalLogoAttachmentId=modalComponents.find(c=>c.custom_id==="external_logo_file")?.values?.[0]||null;
    const externalLogoAttachment=externalLogoAttachmentId?interaction.data.resolved?.attachments?.[externalLogoAttachmentId]:null;
    const discordId=interaction.member?.user?.id||interaction.user?.id;
    const user=await env.DB.prepare("SELECT * FROM users WHERE discord_id=?").bind(discordId).first();
    if(!user||user.is_suspended) return interactionResponse(4,{content:"Connecte d'abord ton compte Discord sur le site RIFT.",flags:64});
    const timestamp=now(),name=interaction.data.custom_id;
    try {
      if(name==="rift:team:create") {
        const teamId=id(),slug=fields.name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,48)+"-"+teamId.slice(0,6);
        const logoUrl=await storeTeamLogo(env,logoAttachment,request.url);
        await env.DB.prepare("INSERT INTO teams(id,slug,name,logo_url,primary_color,verification_status,created_by_user_id,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)").bind(teamId,slug,fields.name.trim(),logoUrl,/^#[0-9a-fA-F]{6}$/.test(fields.color||"")?fields.color.toUpperCase():"#7657FF","pending",user.id,timestamp,timestamp).run();
        await env.DB.prepare("INSERT INTO team_memberships(id,team_id,user_id,role,joined_at) VALUES(?,?,?,?,?)").bind(id(),teamId,user.id,"owner",timestamp).run();
        return interactionResponse(4,{content:"Demande d'inscription créée. Identifiant : "+teamId+". Elle attend la vérification d'un administrateur.",flags:64});
      }
      if(name==="rift:team:update") {
        const membership=await env.DB.prepare("SELECT 1 FROM team_memberships WHERE team_id=? AND user_id=? AND left_at IS NULL AND role IN ('owner','captain','manager')").bind(fields.team_id,user.id).first();
        if(!membership&&!isAdmin(user,env)) return interactionResponse(4,{content:"Tu n'as pas les droits pour modifier cette équipe.",flags:64});
        const logoUrl=await storeTeamLogo(env,logoAttachment,request.url);
        await env.DB.prepare("UPDATE teams SET name=COALESCE(NULLIF(?,''),name),logo_url=COALESCE(NULLIF(?,''),logo_url),primary_color=CASE WHEN ? GLOB '#[0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f]' THEN upper(?) ELSE primary_color END,updated_at=? WHERE id=?").bind((fields.name||"").trim(),logoUrl||"",fields.color||"",fields.color||"",timestamp,fields.team_id).run();
        return interactionResponse(4,{content:"Équipe mise à jour.",flags:64});
      }
      if(name==="rift:roster:update") {
        const membership=await env.DB.prepare("SELECT 1 FROM team_memberships WHERE team_id=? AND user_id=? AND left_at IS NULL AND role IN ('owner','captain','manager')").bind(fields.team_id,user.id).first();
        if(!membership&&!isAdmin(user,env)) return interactionResponse(4,{content:"Tu n'as pas les droits pour modifier ce roster.",flags:64});
        const players=fields.players.split("\n").map(x=>x.trim()).filter(Boolean).slice(0,8);
        if(!players.length) return interactionResponse(4,{content:"Ajoute au moins un joueur.",flags:64});
        const latest=await env.DB.prepare("SELECT COALESCE(MAX(version_number),0) AS v FROM roster_versions WHERE team_id=?").bind(fields.team_id).first();
        const version=Number(latest.v)+1,rosterId=id();
        await env.DB.prepare("INSERT INTO roster_versions(id,team_id,version_number,effective_at,created_by_user_id,created_at) VALUES(?,?,?,?,?,?)").bind(rosterId,fields.team_id,version,timestamp,user.id,timestamp).run();
        for(const tag of players) {
          const playerId="tag:"+tag.toLowerCase().replace(/[^a-z0-9_-]/g,"").slice(0,48);
          await env.DB.prepare("INSERT OR IGNORE INTO users(id,discord_id,username,created_at,updated_at) VALUES(?,?,?,?,?)").bind(playerId,playerId,tag,timestamp,timestamp).run();
          await env.DB.prepare("INSERT INTO roster_version_members(roster_version_id,user_id,player_tag) VALUES(?,?,?)").bind(rosterId,playerId,tag).run();
        }
        return interactionResponse(4,{content:"Roster version "+version+" enregistré avec "+players.length+" joueur(s).",flags:64});
      }
      if(name.startsWith("rift:match:create:")||name.startsWith("rift:match:create-external:")) {
        const external=name.startsWith("rift:match:create-external:");
        const teamA=external?name.slice("rift:match:create-external:".length):name.split(":")[3];
        const teamB=external?"rift-external-opponent":name.split(":")[4];
        const externalName=external?String(fields.external_name||"").trim():"";
        const externalLogo=external?await storeTeamLogo(env,externalLogoAttachment,request.url):null;
        const scheduled=Date.parse(fields.scheduled_at),format=(fields.format||"").toUpperCase();
        if(!Number.isFinite(scheduled)||scheduled<=timestamp||!["BO3","BO5","BO7"].includes(format))return interactionResponse(4,{content:"Date future ISO avec fuseau et format BO3/BO5/BO7 requis.",flags:64});
        if(external&&(!externalName||externalName.length>60))return interactionResponse(4,{content:"Nom requis (60 caractères maximum) et logo HTTPS valide si renseigné.",flags:64});
        const own=await env.DB.prepare("SELECT 1 FROM team_memberships tm JOIN teams t ON t.id=tm.team_id WHERE tm.team_id=? AND tm.user_id=? AND tm.left_at IS NULL AND tm.role IN ('owner','manager','captain') AND t.verification_status='verified'").bind(teamA,user.id).first();
        if(!own)return interactionResponse(4,{content:"Seule une équipe vérifiée dont tu es responsable peut publier un match.",flags:64});
        if(!external){const opponent=await env.DB.prepare("SELECT id FROM teams WHERE id=? AND verification_status='verified'").bind(teamB).first();if(!opponent||teamA===teamB)return interactionResponse(4,{content:"Équipe adverse non vérifiée ou choix invalide.",flags:64});}
        const matchId=id();
        await env.DB.prepare("INSERT INTO matches(id,team_a_id,team_b_id,external_opponent_name,external_opponent_logo_url,scheduled_at,format,status,opponent_confirmation,created_by_user_id,created_at,updated_at) VALUES(?,?,?,?,?,?,?,'scheduled',?,?,?,?)").bind(matchId,teamA,teamB,external?externalName:null,external?externalLogo:null,scheduled,format,external?'not_required':'pending',user.id,timestamp,timestamp).run();
        const teamNames=await env.DB.prepare("SELECT a.name AS team_a,COALESCE(m.external_opponent_name,b.name) AS team_b FROM matches m JOIN teams a ON a.id=m.team_a_id JOIN teams b ON b.id=m.team_b_id WHERE m.id=?").bind(matchId).first();
        const duplicates=external?await env.DB.prepare("SELECT id FROM matches WHERE id<>? AND status<>'cancelled' AND team_a_id=? AND team_b_id=? AND lower(external_opponent_name)=lower(?) AND ABS(scheduled_at-?)<=900000").bind(matchId,teamA,teamB,externalName,scheduled).all():await env.DB.prepare("SELECT id FROM matches WHERE id<>? AND status<>'cancelled' AND ((team_a_id=? AND team_b_id=?) OR (team_a_id=? AND team_b_id=?)) AND ABS(scheduled_at-?)<=900000").bind(matchId,teamA,teamB,teamB,teamA,scheduled).all();
        if((duplicates.results||[]).length)await duplicateAlert(env,"**Match potentiellement en double**\\n"+teamNames.team_a+" vs "+teamNames.team_b+" · "+format+" · "+fields.scheduled_at+"\\nNouveau ID : "+matchId+"\\nMatch(s) déjà présent(s) : "+duplicates.results.map(x=>x.id).join(", "));
        await discordMessage(env,"Nouveau match RIFT : "+teamNames.team_a+" vs "+teamNames.team_b+" · "+format+" · "+fields.scheduled_at+" · ID : "+matchId,"calendrier-matchs");
        return interactionResponse(4,{content:"Match créé : "+matchId+"."+(external?" Équipe externe : elle ne sera pas classée.":" La confirmation de l'adversaire reste en attente.")+(duplicates.results?.length?" ⚠️ Doublon signalé aux administrateurs.":""),flags:64});
      }
      if(name==="rift:result:submit") {
        const match=await env.DB.prepare("SELECT * FROM matches WHERE id=?").bind(fields.match_id).first();
        if(!match||!["scheduled","live"].includes(match.status)) return interactionResponse(4,{content:"Match introuvable ou terminé.",flags:64});
        const member=await env.DB.prepare("SELECT 1 FROM team_memberships WHERE team_id IN (?,?) AND user_id=? AND left_at IS NULL").bind(match.team_a_id,match.team_b_id,user.id).first();
        if(!member&&!isAdmin(user,env)) return interactionResponse(4,{content:"Seuls les membres des équipes concernées peuvent soumettre le résultat.",flags:64});
        const sa=Number(fields.score_a),sb=Number(fields.score_b);
        const maxWins=match.format==="BO3"?2:match.format==="BO5"?3:4;if(!Number.isInteger(sa)||!Number.isInteger(sb)||sa<0||sb<0||sa===sb||sa>maxWins||sb>maxWins) return interactionResponse(4,{content:"Scores invalides.",flags:64});
        const previous=await env.DB.prepare("SELECT id,team_a_score,team_b_score,status FROM match_results WHERE match_id=?").bind(match.id).first();
        if(previous) {
          const names=await env.DB.prepare("SELECT a.name AS team_a,COALESCE(m.external_opponent_name,b.name) AS team_b FROM matches m JOIN teams a ON a.id=m.team_a_id JOIN teams b ON b.id=m.team_b_id WHERE m.id=?").bind(match.id).first();
          await duplicateAlert(env,"**Deuxième soumission de résultat pour le même match**\n"+names.team_a+" vs "+names.team_b+" · Match `"+match.id+"`\nRésultat déjà enregistré : "+previous.team_a_score+"–"+previous.team_b_score+" ("+previous.status+")\nNouvelle soumission : "+sa+"–"+sb+"\nRésultat existant ID : `"+previous.id+"`\nVérifier et supprimer/corriger si nécessaire dans Administration → Doublons.");
          return interactionResponse(4,{content:"Un résultat existe déjà pour ce match. Les administrateurs ont été alertés pour vérifier les deux soumissions.",flags:64});
        }
        const inserted=await env.DB.prepare("INSERT OR IGNORE INTO match_results(id,match_id,team_a_score,team_b_score,status,submitted_by_user_id,source,created_at,updated_at) VALUES(?,?,?,?,'pending_review',?,'discord',?,?)").bind(id(),match.id,sa,sb,user.id,timestamp,timestamp).run();
        if(!inserted.meta.changes)return interactionResponse(4,{content:"Un résultat vient d'être enregistré simultanément. Les administrateurs doivent vérifier le doublon.",flags:64});
        const sibling=await env.DB.prepare("SELECT m.id,r.id AS result_id,r.team_a_score,r.team_b_score FROM matches m LEFT JOIN match_results r ON r.match_id=m.id WHERE m.id<>? AND m.status<>'cancelled' AND ((m.team_a_id=? AND m.team_b_id=?) OR (m.team_a_id=? AND m.team_b_id=?)) AND ABS(m.scheduled_at-?)<=900000 ORDER BY m.created_at DESC LIMIT 5").bind(match.id,match.team_a_id,match.team_b_id,match.team_b_id,match.team_a_id,match.scheduled_at).all();
        const withResults=(sibling.results||[]).filter(x=>x.result_id);
        if(withResults.length) await duplicateAlert(env,"**Résultats liés à des matchs potentiellement en double**\nMatch déclaré : `"+match.id+"` · score "+sa+"–"+sb+"\nMatch(s) proche(s) : "+withResults.map(x=>"`"+x.id+"` (résultat `"+x.result_id+"` : "+x.team_a_score+"–"+x.team_b_score+")").join(", ")+"\nVérifier et supprimer le doublon si nécessaire dans Administration → Doublons.");
        return interactionResponse(4,{content:"Résultat soumis et placé en attente de validation."+(withResults.length?" ⚠️ Les administrateurs ont été alertés d'un possible doublon.":""),flags:64});
      }
    } catch(error) {
      const messages={
        logo_storage_not_configured:"Le stockage des logos n'est pas encore configuré. Préviens le staff.",
        logo_invalid_file:"Logo refusé : envoie une image PNG, JPG ou WebP valide.",
        logo_invalid_url:"Le fichier envoyé par Discord est introuvable. Réessaie en sélectionnant à nouveau le logo.",
        logo_invalid_source:"Le fichier ne provient pas de la pièce jointe Discord attendue.",
        logo_invalid_size:"Logo trop volumineux : 1 Mo maximum.",
        logo_download_failed:"Discord n'a pas permis de récupérer le fichier. Réessaie avec une autre image."
      };
      console.error("RIFT modal submission failed:",error?.message||error);
      return interactionResponse(4,{content:messages[error?.message]||"Erreur lors de l’enregistrement de l’équipe. Le staff doit consulter les journaux du Worker.",flags:64});
    }
  }
  return interactionResponse(4,{content:"Interaction non prise en charge.",flags:64});
}
async function api(request,env,url) {
  const method=request.method,path=url.pathname;
  // RIFT community edition: prediction and prediction-funded reward routes are disabled.
  if(
    path==="/api/rankings/predictors" ||
    path==="/api/shop" ||
    path==="/api/me/predictions" ||
    path==="/api/me/progression" ||
    path==="/api/me/shop/purchase" ||
    path==="/api/me/shop/equip" ||
    /^\/api\/me\/challenges\/[^/]+\/claim$/.test(path) ||
    /^\/api\/matches\/[^/]+\/prediction$/.test(path) ||
    /^\/api\/users\/[^/]+\/public-profile$/.test(path)
  ) return json({error:"feature_disabled",message:"Cette fonctionnalité n'est pas disponible dans RIFT Communauté."},410);
  if(method==="POST"&&path==="/api/auth/exchange"){
    const data=await body(request,2048),handoff=typeof data.code==="string"?data.code:"";
    if(!/^[0-9a-f-]{72}$/.test(handoff))return json({error:"invalid_or_expired_login_code"},401);
    const digest=await crypto.subtle.digest("SHA-256",enc.encode(handoff));
    const hash=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
    const row=await env.DB.prepare("DELETE FROM auth_handoffs WHERE code_hash=? AND expires_at>? RETURNING user_id").bind(hash,now()).first();
    if(!row)return json({error:"invalid_or_expired_login_code"},401);
    const signed=await sign(JSON.stringify({uid:row.user_id,exp:now()+2592000000}),env.SESSION_SECRET);
    return json({token:signed});
  }
  if(method==="POST"&&path==="/internal/discord/matches"){
    if(!env.RIFT_BOT_WEBHOOK_SECRET||request.headers.get("X-RIFT-BOT-SECRET")!==env.RIFT_BOT_WEBHOOK_SECRET)return json({error:"bot_auth_failed"},401);
    const data=await body(request,4096);
    const author=await env.DB.prepare("SELECT id,is_suspended FROM users WHERE discord_id=?").bind(data.discord_id).first();
    if(!author||author.is_suspended)return json({error:"discord_account_not_linked_or_suspended"},403);
    const teamA=String(data.team_a_id||""),teamB=String(data.team_b_id||"");
    const format=String(data.format||"").toUpperCase();
    const scheduled=Date.parse(String(data.scheduled_at||""));
    if(!/^[a-f0-9-]{36}$/i.test(teamA)||!/^[a-f0-9-]{36}$/i.test(teamB)||teamA===teamB)return json({error:"invalid_teams"},400);
    if(!["BO3","BO5","BO7"].includes(format)||!Number.isFinite(scheduled)||scheduled<=now())return json({error:"invalid_schedule_or_format"},400);
    const own=await env.DB.prepare("SELECT 1 FROM team_memberships tm JOIN teams t ON t.id=tm.team_id WHERE tm.team_id=? AND tm.user_id=? AND tm.left_at IS NULL AND tm.role IN ('owner','manager','captain') AND t.verification_status='verified'").bind(teamA,author.id).first();
    if(!own)return json({error:"not_team_manager"},403);
    const teams=await env.DB.prepare("SELECT a.id AS team_a_id,a.name AS team_a_name,b.id AS team_b_id,b.name AS team_b_name FROM teams a JOIN teams b ON b.id=? WHERE a.id=? AND a.verification_status='verified' AND b.verification_status='verified'").bind(teamB,teamA).first();
    if(!teams)return json({error:"verified_teams_not_found"},404);
    const existing=await env.DB.prepare("SELECT id FROM matches WHERE discord_event_id=?").bind(data.message_id).first();
    if(existing)return json({ok:true,duplicate:true,match_id:existing.id});
    const matchId=id(),timestamp=now();
    await env.DB.prepare("INSERT INTO matches(id,team_a_id,team_b_id,scheduled_at,format,status,opponent_confirmation,event_name,created_by_user_id,discord_event_id,created_at,updated_at) VALUES(?,?,?,?,?,'scheduled','pending',?,?,?,?,?)").bind(matchId,teamA,teamB,scheduled,format,String(data.event_name||"").slice(0,120)||null,author.id,data.message_id,timestamp,timestamp).run();
    await discordMessage(env,"Nouveau match enregistré : "+teams.team_a_name+" vs "+teams.team_b_name+" · "+format+" · "+new Date(scheduled).toLocaleString("fr-FR",{timeZone:"Europe/Paris"})+" · ID : "+matchId,"calendrier-matchs");
    return json({ok:true,match_id:matchId,status:"scheduled"},201);
  }
  if(method==="POST"&&path==="/internal/discord/results"){
    if(!env.RIFT_BOT_WEBHOOK_SECRET||request.headers.get("X-RIFT-BOT-SECRET")!==env.RIFT_BOT_WEBHOOK_SECRET)return json({error:"bot_auth_failed"},401);
    const data=await body(request);
    if(!env.DISCORD_RESULTS_CHANNEL_ID||data.channel_id!==env.DISCORD_RESULTS_CHANNEL_ID)return json({error:"wrong_results_channel"},403);
    const match=await env.DB.prepare("SELECT * FROM matches WHERE id=?").bind(data.match_id).first();
    if(!match||!["scheduled","live"].includes(match.status))return json({error:"match_not_available"},404);
    const author=await env.DB.prepare("SELECT id,is_suspended FROM users WHERE discord_id=?").bind(data.discord_id).first();
    if(!author||author.is_suspended)return json({error:"discord_account_not_linked_or_suspended"},403);
    const member=await env.DB.prepare("SELECT 1 FROM team_memberships WHERE team_id IN (?,?) AND user_id=? AND left_at IS NULL").bind(match.team_a_id,match.team_b_id,author.id).first();
    if(!member)return json({error:"not_a_team_member"},403);
    const a=Number(data.score_a),b=Number(data.score_b),max=match.format==="BO3"?2:match.format==="BO5"?3:4;
    if(!Number.isInteger(a)||!Number.isInteger(b)||a<0||b<0||a===b||a>max||b>max)return json({error:"invalid_score"},400);
    const timestamp=now(),result=await env.DB.prepare("INSERT OR IGNORE INTO match_results(id,match_id,team_a_score,team_b_score,status,submitted_by_user_id,discord_message_id,source,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)").bind(id(),match.id,a,b,"pending_review",author.id,data.message_id,"discord",timestamp,timestamp).run();
    if(!result.meta.changes)return json({ok:true,duplicate:true});
    await env.DB.prepare("INSERT INTO audit_log(id,actor_user_id,action,entity_type,entity_id,details_json,created_at) VALUES(?,?,?,?,?,?,?)").bind(id(),author.id,"submit_result_message","match_result",match.id,JSON.stringify({message_id:data.message_id}),timestamp).run();
    return json({ok:true,status:"pending_review"},201);
  }
  if(method==="GET"&&path==="/api/health") return json({ok:true,service:"rift-api",time:now()});
  if(method==="GET"&&path==="/api/search"){
    const q=(url.searchParams.get("q")||"").trim().replace(/[%_]/g,"").slice(0,60);if(q.length<2)return json({teams:[],matches:[],news:[]});const like="%"+q+"%";
    const [teams,matches,news,members]=await Promise.all([
      env.DB.prepare("SELECT id,name,logo_url FROM teams WHERE verification_status='verified' AND name LIKE ? LIMIT 8").bind(like).all(),
      env.DB.prepare("SELECT m.id,m.scheduled_at,m.format,a.name AS team_a_name,COALESCE(m.external_opponent_name,b.name) AS team_b_name FROM matches m JOIN teams a ON a.id=m.team_a_id JOIN teams b ON b.id=m.team_b_id WHERE m.status IN ('scheduled','live') AND (a.name LIKE ? OR COALESCE(m.external_opponent_name,b.name) LIKE ? OR m.event_name LIKE ?) ORDER BY m.scheduled_at LIMIT 8").bind(like,like,like).all(),
      env.DB.prepare("SELECT id,title,summary FROM news WHERE published=1 AND (title LIKE ? OR summary LIKE ?) ORDER BY published_at DESC LIMIT 5").bind(like,like).all(),
      env.DB.prepare("SELECT id,username,display_name,avatar_url FROM users WHERE is_suspended=0 AND discord_id NOT LIKE 'deleted:%' AND id NOT LIKE 'tag:%' AND (username LIKE ? OR display_name LIKE ?) ORDER BY COALESCE(display_name,username) LIMIT 8").bind(like,like).all()
    ]);return json({teams:teams.results,matches:matches.results,news:news.results,members:members.results});
  }
  if(method==="GET"&&path==="/api/matches") {
    const rows=await env.DB.prepare("SELECT m.*,a.name AS team_a_name,a.logo_url AS team_a_logo,COALESCE(m.external_opponent_name,b.name) AS team_b_name,COALESCE(m.external_opponent_logo_url,b.logo_url) AS team_b_logo,CASE WHEN m.external_opponent_name IS NOT NULL THEN 1 ELSE 0 END AS team_b_external,r.team_a_score,r.team_b_score,r.status AS result_status FROM matches m JOIN teams a ON a.id=m.team_a_id JOIN teams b ON b.id=m.team_b_id LEFT JOIN match_results r ON r.match_id=m.id WHERE m.status IN ('scheduled','live','completed') ORDER BY m.scheduled_at ASC LIMIT 100").all();
    return json({matches:rows.results});
  }
  if(method==="GET"&&path==="/api/teams") {
    const rows=await env.DB.prepare("SELECT t.*,COUNT(DISTINCT CASE WHEN tm.left_at IS NULL THEN tm.user_id END) AS player_count FROM teams t LEFT JOIN team_memberships tm ON tm.team_id=t.id WHERE t.verification_status='verified' GROUP BY t.id ORDER BY t.name LIMIT 200").all();
    return json({teams:rows.results});
  }
  const publicTeam=path.match(/^\/api\/teams\/([^/]+)$/);
  if(method==="GET"&&publicTeam){
    const team=await env.DB.prepare("SELECT t.*,COUNT(DISTINCT CASE WHEN tm.left_at IS NULL THEN tm.user_id END) AS player_count,COALESCE((SELECT SUM(CASE WHEN r.status='official' AND ((m.team_a_id=t.id AND r.team_a_score>r.team_b_score) OR (m.team_b_id=t.id AND r.team_b_score>r.team_a_score)) THEN 3 ELSE 0 END) FROM matches m LEFT JOIN match_results r ON r.match_id=m.id WHERE m.team_a_id=t.id OR m.team_b_id=t.id),0) AS points,CASE WHEN EXISTS(SELECT 1 FROM roster_versions rv WHERE rv.team_id=t.id) THEN COALESCE((SELECT rating_after FROM team_rating_history th WHERE th.team_id=t.id ORDER BY created_at DESC LIMIT 1),1500) ELSE NULL END AS elo,COALESCE((SELECT SUM(CASE WHEN r.status='official' AND ((m.team_a_id=t.id AND r.team_a_score>r.team_b_score) OR (m.team_b_id=t.id AND r.team_b_score>r.team_a_score)) THEN 1 ELSE 0 END) FROM matches m LEFT JOIN match_results r ON r.match_id=m.id WHERE m.team_a_id=t.id OR m.team_b_id=t.id),0) AS wins,COALESCE((SELECT COUNT(*) FROM match_results r JOIN matches m ON m.id=r.match_id WHERE r.status='official' AND (m.team_a_id=t.id OR m.team_b_id=t.id)),0) AS played FROM teams t LEFT JOIN team_memberships tm ON tm.team_id=t.id WHERE t.id=? AND t.verification_status='verified' GROUP BY t.id").bind(publicTeam[1]).first();
    if(!team)return json({error:"team_not_found"},404);
    const [members,roster,matches,cosmetics]=await Promise.all([
      env.DB.prepare("SELECT u.id,u.username,u.display_name,u.avatar_url,tm.role,tm.joined_at FROM team_memberships tm JOIN users u ON u.id=tm.user_id WHERE tm.team_id=? AND tm.left_at IS NULL ORDER BY CASE tm.role WHEN 'owner' THEN 0 WHEN 'manager' THEN 1 ELSE 2 END,tm.joined_at").bind(team.id).all(),
      env.DB.prepare("SELECT rvm.player_tag FROM roster_versions rv JOIN roster_version_members rvm ON rvm.roster_version_id=rv.id WHERE rv.team_id=? AND rv.id=(SELECT id FROM roster_versions WHERE team_id=? ORDER BY version_number DESC LIMIT 1) ORDER BY rvm.player_tag").bind(team.id,team.id).all(),
      env.DB.prepare("SELECT m.id,m.scheduled_at,m.format,m.status,a.name AS team_a_name,COALESCE(m.external_opponent_name,b.name) AS team_b_name,r.team_a_score,r.team_b_score,r.status AS result_status FROM matches m JOIN teams a ON a.id=m.team_a_id JOIN teams b ON b.id=m.team_b_id LEFT JOIN match_results r ON r.match_id=m.id AND r.status='official' WHERE (m.team_a_id=? OR (m.team_b_id=? AND m.external_opponent_name IS NULL)) AND m.status IN ('scheduled','live','completed') ORDER BY m.scheduled_at DESC LIMIT 8").bind(team.id,team.id).all(),
      env.DB.prepare("SELECT i.id,i.name,i.description,i.item_type,i.asset_key,i.variant_key,inv.equipped_at FROM team_inventory inv JOIN team_shop_items i ON i.id=inv.item_id WHERE inv.team_id=? AND inv.equipped_at IS NOT NULL ORDER BY i.item_type").bind(team.id).all()
    ]);
    const rosterRows=await env.DB.prepare("SELECT tr.id,tr.name,rv.id AS version_id,rv.version_number FROM team_rosters tr LEFT JOIN roster_versions rv ON rv.roster_id=tr.id AND rv.version_number=(SELECT MAX(v.version_number) FROM roster_versions v WHERE v.roster_id=tr.id) WHERE tr.team_id=? ORDER BY tr.created_at,tr.name").bind(team.id).all();
    const rosters=[];
    for(const item of rosterRows.results){const players=item.version_id?await env.DB.prepare("SELECT player_tag FROM roster_version_members WHERE roster_version_id=? ORDER BY rowid").bind(item.version_id).all():{results:[]};rosters.push({id:item.id,name:item.name,version_number:item.version_number||0,players:players.results.map(p=>p.player_tag).filter(Boolean)});}
    return json({team,members:members.results,roster:roster.results,rosters,matches:matches.results,cosmetics:cosmetics.results});
  }
  if(method==="GET"&&path==="/api/rankings/teams") {
    const period=url.searchParams.get("period"),since=period==="month"?new Date(Date.UTC(new Date().getUTCFullYear(),new Date().getUTCMonth(),1)).getTime():0;
    const rows=await env.DB.prepare("SELECT t.id,t.name,t.logo_url,COALESCE(SUM(CASE WHEN r.status='official' AND ((m.team_a_id=t.id AND r.team_a_score>r.team_b_score) OR (m.team_b_id=t.id AND r.team_b_score>r.team_a_score)) THEN 3 ELSE 0 END),0) AS points,COUNT(r.id) AS played,SUM(CASE WHEN r.status='official' AND ((m.team_a_id=t.id AND r.team_a_score>r.team_b_score) OR (m.team_b_id=t.id AND r.team_b_score>r.team_a_score)) THEN 1 ELSE 0 END) AS wins,SUM(CASE WHEN r.status='official' AND ((m.team_a_id=t.id AND r.team_a_score<r.team_b_score) OR (m.team_b_id=t.id AND r.team_b_score<r.team_a_score)) THEN 1 ELSE 0 END) AS losses,SUM(CASE WHEN r.status='official' THEN CASE WHEN m.team_a_id=t.id THEN r.team_a_score-r.team_b_score ELSE r.team_b_score-r.team_a_score END ELSE 0 END) AS diff,CASE WHEN EXISTS(SELECT 1 FROM roster_versions rv WHERE rv.team_id=t.id) THEN COALESCE((SELECT rating_after FROM team_rating_history th WHERE th.team_id=t.id ORDER BY created_at DESC LIMIT 1),1500) ELSE NULL END AS elo FROM teams t LEFT JOIN matches m ON (m.team_a_id=t.id OR m.team_b_id=t.id) LEFT JOIN match_results r ON r.match_id=m.id AND r.status='official' WHERE t.verification_status='verified' AND (m.scheduled_at IS NULL OR m.scheduled_at>=?) GROUP BY t.id ORDER BY points DESC,played DESC").bind(since).all();
    return json({teams:rows.results,period:period==="month"?"month":"all"});
  }
  const publicMember=path.match(/^\/api\/members\/([^/]+)$/);
  if(method==="GET"&&publicMember){
    const member=await env.DB.prepare("SELECT id,username,display_name,bio,favorite_team_id,avatar_url FROM users WHERE id=? AND is_suspended=0 AND discord_id NOT LIKE 'deleted:%' AND id NOT LIKE 'tag:%'").bind(decodeURIComponent(publicMember[1])).first();
    if(!member)return json({error:"member_not_found"},404);
    const [favorite,teams]=await Promise.all([
      member.favorite_team_id?env.DB.prepare("SELECT id,name,logo_url FROM teams WHERE id=? AND verification_status='verified'").bind(member.favorite_team_id).first():Promise.resolve(null),
      env.DB.prepare("SELECT t.id,t.name,t.logo_url,tm.role FROM team_memberships tm JOIN teams t ON t.id=tm.team_id WHERE tm.user_id=? AND tm.left_at IS NULL AND t.verification_status='verified' ORDER BY t.name").bind(member.id).all()
    ]);
    return json({member:{id:member.id,username:member.username,display_name:member.display_name,bio:member.bio,avatar_url:member.avatar_url,favorite_team:favorite,teams:teams.results}});
  }
  const user=await session(request,env);
  if(method==="GET"&&path==="/api/me") { if(!user||user.is_suspended)return json({user:null,suspended:!!user?.is_suspended}); const safeUser={id:user.id,username:user.username,display_name:user.display_name,bio:user.bio,favorite_team_id:user.favorite_team_id,avatar_url:user.avatar_url}; return json({user:safeUser,is_admin:isAdmin(user,env)}); }
  if(method==="POST"&&path==="/api/auth/logout") return json({ok:true},200,{"set-cookie":"rift_session=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0"});
  if(method==="DELETE"&&path==="/api/me"){requireUser(user);const timestamp=now();await env.DB.batch([env.DB.prepare("DELETE FROM predictions WHERE user_id=?").bind(user.id),env.DB.prepare("DELETE FROM friendships WHERE requester_id=? OR addressee_id=?").bind(user.id,user.id),env.DB.prepare("DELETE FROM duels WHERE challenger_id=? OR opponent_id=?").bind(user.id,user.id),env.DB.prepare("DELETE FROM comments WHERE user_id=?").bind(user.id),env.DB.prepare("DELETE FROM notifications WHERE user_id=?").bind(user.id),env.DB.prepare("DELETE FROM user_badges WHERE user_id=?").bind(user.id),env.DB.prepare("DELETE FROM user_inventory WHERE user_id=?").bind(user.id),env.DB.prepare("DELETE FROM user_challenges WHERE user_id=?").bind(user.id),env.DB.prepare("DELETE FROM user_progress WHERE user_id=?").bind(user.id),env.DB.prepare("DELETE FROM admin_roles WHERE user_id=?").bind(user.id),env.DB.prepare("DELETE FROM roster_version_members WHERE user_id=?").bind(user.id),env.DB.prepare("UPDATE team_memberships SET left_at=? WHERE user_id=? AND left_at IS NULL").bind(timestamp,user.id),env.DB.prepare("UPDATE match_results SET submitted_by_user_id=NULL WHERE submitted_by_user_id=?").bind(user.id),env.DB.prepare("UPDATE match_results SET verified_by_user_id=NULL WHERE verified_by_user_id=?").bind(user.id),env.DB.prepare("UPDATE audit_log SET actor_user_id=NULL WHERE actor_user_id=?").bind(user.id),env.DB.prepare("UPDATE users SET discord_id='deleted:'||id,username='Compte supprimé',display_name=NULL,bio=NULL,avatar_url=NULL,favorite_team_id=NULL,is_suspended=1,updated_at=? WHERE id=?").bind(timestamp,user.id)]);return json({ok:true},200,{"set-cookie":"rift_session=; Path=/; Secure; HttpOnly; SameSite=None; Max-Age=0"});}
  if(method==="PATCH"&&path==="/api/me/profile"){requireUser(user);const data=await body(request);const display=typeof data.display_name==="string"?data.display_name.trim().slice(0,32):"";const bio=typeof data.bio==="string"?data.bio.trim().slice(0,160):"";let favorite=null;if(data.favorite_team_id){favorite=await env.DB.prepare("SELECT id FROM teams WHERE id=? AND verification_status='verified'").bind(data.favorite_team_id).first();if(!favorite)return json({error:"favorite_team_not_found"},400);}await env.DB.prepare("UPDATE users SET display_name=?,bio=?,favorite_team_id=?,updated_at=? WHERE id=?").bind(display||null,bio||null,favorite?.id||null,now(),user.id).run();return json({ok:true});}
  if(method==="POST"&&path==="/api/teams") {
    requireUser(user);const data=await body(request);if(typeof data.name!=="string"||data.name.trim().length<2||data.name.length>60)return json({error:"invalid_team_name"},400);
    const teamId=id(),timestamp=now(),slug=data.name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,48)+"-"+teamId.slice(0,6);
    await env.DB.prepare("INSERT INTO teams(id,slug,name,logo_url,primary_color,verification_status,created_by_user_id,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)").bind(teamId,slug,data.name.trim(),safeHttpsUrl(data.logo_url),/^#[0-9a-fA-F]{6}$/.test(data.primary_color||"")?data.primary_color.toUpperCase():"#7657FF","pending",user.id,timestamp,timestamp).run();
    await env.DB.prepare("INSERT INTO team_memberships(id,team_id,user_id,role,joined_at) VALUES(?,?,?,?,?)").bind(id(),teamId,user.id,"owner",timestamp).run();
    return json({team_id:teamId,status:"pending"},201);
  }

  if(method==="GET"&&path==="/api/me/teams"){
    requireUser(user);
    const rows=await env.DB.prepare("SELECT t.id,t.slug,t.name,t.logo_url,t.primary_color,t.verification_status,t.team_points,tm.role,tm.joined_at FROM team_memberships tm JOIN teams t ON t.id=tm.team_id WHERE tm.user_id=? AND tm.left_at IS NULL ORDER BY tm.joined_at").bind(user.id).all();
    return json({teams:rows.results});
  }

  const teamRosters=path.match(/^\/api\/teams\/([^/]+)\/rosters$/);
  if(teamRosters){
    requireUser(user);
    const teamId=teamRosters[1];
    const access=await env.DB.prepare("SELECT tm.role,t.name FROM team_memberships tm JOIN teams t ON t.id=tm.team_id WHERE tm.team_id=? AND tm.user_id=? AND tm.left_at IS NULL").bind(teamId,user.id).first();
    if(!access)return json({error:"team_membership_required"},403);
    if(method==="GET"){
      const rosters=await env.DB.prepare("SELECT tr.id,tr.name,tr.created_at,tr.updated_at,rv.id AS latest_version_id,rv.version_number FROM team_rosters tr LEFT JOIN roster_versions rv ON rv.roster_id=tr.id AND rv.version_number=(SELECT MAX(v.version_number) FROM roster_versions v WHERE v.roster_id=tr.id) WHERE tr.team_id=? ORDER BY tr.created_at,tr.name").bind(teamId).all();
      const result=[];
      for(const roster of rosters.results){
        const members=roster.latest_version_id?await env.DB.prepare("SELECT player_tag FROM roster_version_members WHERE roster_version_id=? ORDER BY rowid").bind(roster.latest_version_id).all():{results:[]};
        result.push({...roster,players:members.results.map(x=>x.player_tag).filter(Boolean)});
      }
      return json({team:{id:teamId,name:access.name},rosters:result});
    }
    if(method==="POST"){
      if(!["owner","captain","manager"].includes(access.role))return json({error:"team_manager_required"},403);
      const data=await body(request),name=typeof data.name==="string"?data.name.trim():"";
      const players=Array.isArray(data.players)?[...new Set(data.players.map(x=>String(x||"").trim()).filter(Boolean).map(x=>x.slice(0,48)))]:[];
      if(name.length<1||name.length>40)return json({error:"invalid_roster_name"},400);
      if(!players.length||players.length>8)return json({error:"invalid_roster_players"},400);
      if(players.some(x=>!/^[A-Za-z0-9 _.-]{1,48}$/.test(x)))return json({error:"invalid_player_tag"},400);
      const rosterId=id(),versionId=id(),timestamp=now();
      const latest=await env.DB.prepare("SELECT COALESCE(MAX(version_number),0) AS v FROM roster_versions WHERE team_id=?").bind(teamId).first();
      const version=Number(latest?.v||0)+1;
      const statements=[
        env.DB.prepare("INSERT INTO team_rosters(id,team_id,name,created_by_user_id,created_at,updated_at) VALUES(?,?,?,?,?,?)").bind(rosterId,teamId,name,user.id,timestamp,timestamp),
        env.DB.prepare("INSERT INTO roster_versions(id,team_id,roster_id,version_number,effective_at,created_by_user_id,created_at) VALUES(?,?,?,?,?,?,?)").bind(versionId,teamId,rosterId,version,timestamp,user.id,timestamp)
      ];
      for(const tag of players){const playerId="tag:"+tag.toLowerCase().replace(/[^a-z0-9_-]/g,"").slice(0,48);statements.push(env.DB.prepare("INSERT OR IGNORE INTO users(id,discord_id,username,created_at,updated_at) VALUES(?,?,?,?,?)").bind(playerId,playerId,tag,timestamp,timestamp));statements.push(env.DB.prepare("INSERT INTO roster_version_members(roster_version_id,user_id,player_tag) VALUES(?,?,?)").bind(versionId,playerId,tag));}
      try{await env.DB.batch(statements);}catch(error){if(String(error?.message||"").includes("idx_team_rosters_name"))return json({error:"roster_name_exists"},409);throw error;}
      await env.DB.prepare("INSERT INTO audit_log(id,actor_user_id,action,entity_type,entity_id,details_json,created_at) VALUES(?,?,?,?,?,?,?)").bind(id(),user.id,"create_roster","team_roster",rosterId,JSON.stringify({team_id:teamId,name,players:players.length}),timestamp).run();
      return json({ok:true,id:rosterId,version},201);
    }
    return json({error:"method_not_allowed"},405);
  }
  const rosterRoute=path.match(/^\/api\/rosters\/([^/]+)$/);
  if(rosterRoute&&method==="PATCH"){
    requireUser(user);
    const data=await body(request),roster=await env.DB.prepare("SELECT tr.*,tm.role FROM team_rosters tr JOIN team_memberships tm ON tm.team_id=tr.team_id AND tm.user_id=? AND tm.left_at IS NULL WHERE tr.id=?").bind(user.id,rosterRoute[1]).first();
    if(!roster)return json({error:"roster_not_found"},404);
    if(!["owner","captain","manager"].includes(roster.role))return json({error:"team_manager_required"},403);
    const name=typeof data.name==="string"?data.name.trim():"";
    if(name.length<1||name.length>40)return json({error:"invalid_roster_name"},400);
    try{await env.DB.prepare("UPDATE team_rosters SET name=?,updated_at=? WHERE id=?").bind(name,now(),roster.id).run();}
    catch(error){if(String(error?.message||"").includes("idx_team_rosters_name"))return json({error:"roster_name_exists"},409);throw error;}
    return json({ok:true});
  }
  const rosterVersions=path.match(/^\/api\/rosters\/([^/]+)\/versions$/);
  if(rosterVersions&&method==="POST"){
    requireUser(user);
    const data=await body(request),roster=await env.DB.prepare("SELECT tr.*,tm.role FROM team_rosters tr JOIN team_memberships tm ON tm.team_id=tr.team_id AND tm.user_id=? AND tm.left_at IS NULL WHERE tr.id=?").bind(user.id,rosterVersions[1]).first();
    if(!roster)return json({error:"roster_not_found"},404);
    if(!["owner","captain","manager"].includes(roster.role))return json({error:"team_manager_required"},403);
    const players=Array.isArray(data.players)?[...new Set(data.players.map(x=>String(x||"").trim()).filter(Boolean).map(x=>x.slice(0,48)))]:[];
    if(!players.length||players.length>8)return json({error:"invalid_roster_players"},400);
    if(players.some(x=>!/^[A-Za-z0-9 _.-]{1,48}$/.test(x)))return json({error:"invalid_player_tag"},400);
    const timestamp=now(),versionId=id(),latest=await env.DB.prepare("SELECT COALESCE(MAX(version_number),0) AS v FROM roster_versions WHERE team_id=?").bind(roster.team_id).first(),version=Number(latest?.v||0)+1;
    const statements=[env.DB.prepare("INSERT INTO roster_versions(id,team_id,roster_id,version_number,effective_at,created_by_user_id,created_at) VALUES(?,?,?,?,?,?,?)").bind(versionId,roster.team_id,roster.id,version,timestamp,user.id,timestamp)];
    for(const tag of players){const playerId="tag:"+tag.toLowerCase().replace(/[^a-z0-9_-]/g,"").slice(0,48);statements.push(env.DB.prepare("INSERT OR IGNORE INTO users(id,discord_id,username,created_at,updated_at) VALUES(?,?,?,?,?)").bind(playerId,playerId,tag,timestamp,timestamp));statements.push(env.DB.prepare("INSERT INTO roster_version_members(roster_version_id,user_id,player_tag) VALUES(?,?,?)").bind(versionId,playerId,tag));}
    await env.DB.batch(statements);
    await env.DB.prepare("UPDATE team_rosters SET updated_at=? WHERE id=?").bind(timestamp,roster.id).run();
    await env.DB.prepare("INSERT INTO audit_log(id,actor_user_id,action,entity_type,entity_id,details_json,created_at) VALUES(?,?,?,?,?,?,?)").bind(id(),user.id,"update_roster","team_roster",roster.id,JSON.stringify({version,players:players.length}),timestamp).run();
    return json({ok:true,version});
  }
  const teamMembers=path.match(/^\/api\/teams\/([^/]+)\/members$/);
  if(method==="GET"&&teamMembers){
    const rows=await env.DB.prepare("SELECT u.id,u.username,u.display_name,u.avatar_url,tm.role,tm.joined_at FROM team_memberships tm JOIN users u ON u.id=tm.user_id WHERE tm.team_id=? AND tm.left_at IS NULL ORDER BY CASE tm.role WHEN 'owner' THEN 0 WHEN 'manager' THEN 1 ELSE 2 END,tm.joined_at").bind(teamMembers[1]).all();
    return json({members:rows.results});
  }
  if(method==="POST"&&teamMembers){
    requireUser(user);const data=await body(request);
    const manager=await env.DB.prepare("SELECT role FROM team_memberships WHERE team_id=? AND user_id=? AND left_at IS NULL").bind(teamMembers[1],user.id).first();
    if(!manager||!["owner","manager"].includes(manager.role))return json({error:"team_manager_required"},403);
    const target=await env.DB.prepare("SELECT id FROM users WHERE discord_id=? AND is_suspended=0").bind(String(data.discord_id||"").trim()).first();
    if(!target)return json({error:"discord_user_must_login_first"},404);
    const existing=await env.DB.prepare("SELECT id FROM team_memberships WHERE team_id=? AND user_id=? AND left_at IS NULL").bind(teamMembers[1],target.id).first();
    if(existing)return json({error:"already_team_member"},409);
    const timestamp=now();await env.DB.prepare("INSERT INTO team_memberships(id,team_id,user_id,role,joined_at) VALUES(?,?,?,?,?)").bind(id(),teamMembers[1],target.id,"player",timestamp).run();await env.DB.prepare("INSERT INTO audit_log(id,actor_user_id,action,entity_type,entity_id,details_json,created_at) VALUES(?,?,?,?,?,?,?)").bind(id(),user.id,"add_team_member","team",teamMembers[1],JSON.stringify({target_user_id:target.id}),timestamp).run();
    return json({ok:true},201);
  }
  const teamTransfer=path.match(/^\/api\/teams\/([^/]+)\/transfer-ownership$/);
  if(method==="POST"&&teamTransfer){
    requireUser(user);
    const data=await body(request),targetId=String(data.user_id||"");
    if(!targetId||targetId===user.id)return json({error:"invalid_new_owner"},400);
    const owner=await env.DB.prepare("SELECT id FROM team_memberships WHERE team_id=? AND user_id=? AND role='owner' AND left_at IS NULL").bind(teamTransfer[1],user.id).first();
    if(!owner)return json({error:"team_owner_required"},403);
    const target=await env.DB.prepare("SELECT id FROM team_memberships WHERE team_id=? AND user_id=? AND left_at IS NULL").bind(teamTransfer[1],targetId).first();
    if(!target)return json({error:"new_owner_must_be_team_member"},404);
    const timestamp=now(),transfer=await env.DB.batch([
      env.DB.prepare("UPDATE team_memberships SET role='manager' WHERE team_id=? AND user_id=? AND role='owner' AND left_at IS NULL AND EXISTS(SELECT 1 FROM team_memberships WHERE team_id=? AND user_id=? AND left_at IS NULL)").bind(teamTransfer[1],user.id,teamTransfer[1],targetId),
      env.DB.prepare("UPDATE team_memberships SET role='owner' WHERE team_id=? AND user_id=? AND left_at IS NULL AND changes()=1").bind(teamTransfer[1],targetId)
    ]);
    if(!transfer[0]?.meta?.changes||!transfer[1]?.meta?.changes)return json({error:"ownership_transfer_conflict"},409);
    await env.DB.prepare("INSERT INTO audit_log(id,actor_user_id,action,entity_type,entity_id,details_json,created_at) VALUES(?,?,?,?,?,?,?)").bind(id(),user.id,"transfer_team_ownership","team",teamTransfer[1],JSON.stringify({new_owner_id:targetId}),timestamp).run();
    return json({ok:true,new_owner_id:targetId});
  }
  const teamRole=path.match(/^\/api\/teams\/([^/]+)\/members\/([^/]+)\/role$/);
  if(method==="PATCH"&&teamRole){
    requireUser(user);const data=await body(request);
    const actor=await env.DB.prepare("SELECT role FROM team_memberships WHERE team_id=? AND user_id=? AND left_at IS NULL").bind(teamRole[1],user.id).first();
    if(!actor||actor.role!=="owner")return json({error:"team_owner_required"},403);
    if(!["manager","player"].includes(data.role)||teamRole[2]===user.id)return json({error:"invalid_team_role"},400);
    const changed=await env.DB.prepare("UPDATE team_memberships SET role=? WHERE team_id=? AND user_id=? AND left_at IS NULL AND role<>'owner'").bind(data.role,teamRole[1],teamRole[2]).run();if(changed.meta.changes)await env.DB.prepare("INSERT INTO audit_log(id,actor_user_id,action,entity_type,entity_id,details_json,created_at) VALUES(?,?,?,?,?,?,?)").bind(id(),user.id,"change_team_role","team",teamRole[1],JSON.stringify({target_user_id:teamRole[2],role:data.role}),now()).run();
    return changed.meta.changes?json({ok:true}):json({error:"team_member_not_found"},404);
  }
  const teamLeave=path.match(/^\/api\/teams\/([^/]+)\/members\/([^/]+)$/);
  if(method==="DELETE"&&teamLeave){
    requireUser(user);
    const actor=await env.DB.prepare("SELECT role FROM team_memberships WHERE team_id=? AND user_id=? AND left_at IS NULL").bind(teamLeave[1],user.id).first();
    if(!actor||(!["owner","manager"].includes(actor.role)&&teamLeave[2]!==user.id))return json({error:"team_permission_denied"},403);
    if(teamLeave[2]===user.id&&actor.role==="owner")return json({error:"transfer_ownership_before_leaving"},409);
    const timestamp=now(),changed=await env.DB.prepare("UPDATE team_memberships SET left_at=? WHERE team_id=? AND user_id=? AND left_at IS NULL AND role<>'owner'").bind(timestamp,teamLeave[1],teamLeave[2]).run();if(changed.meta.changes)await env.DB.prepare("INSERT INTO audit_log(id,actor_user_id,action,entity_type,entity_id,details_json,created_at) VALUES(?,?,?,?,?,?,?)").bind(id(),user.id,teamLeave[2]===user.id?"leave_team":"remove_team_member","team",teamLeave[1],JSON.stringify({target_user_id:teamLeave[2]}),timestamp).run();
    return changed.meta.changes?json({ok:true}):json({error:"team_member_not_found"},404);
  }
  if(method==="GET"&&path==="/api/team-conversations"){
    requireUser(user);
    const rows=await env.DB.prepare("SELECT c.id,c.created_at,a.id AS team_a_id,a.name AS team_a_name,a.primary_color AS team_a_color,b.id AS team_b_id,b.name AS team_b_name,b.primary_color AS team_b_color,(SELECT body FROM team_messages m WHERE m.conversation_id=c.id ORDER BY m.created_at DESC LIMIT 1) AS last_message,(SELECT created_at FROM team_messages m WHERE m.conversation_id=c.id ORDER BY m.created_at DESC LIMIT 1) AS last_message_at FROM team_conversations c JOIN teams a ON a.id=c.team_a_id JOIN teams b ON b.id=c.team_b_id WHERE EXISTS(SELECT 1 FROM team_memberships tm WHERE tm.team_id IN (c.team_a_id,c.team_b_id) AND tm.user_id=? AND tm.left_at IS NULL) ORDER BY COALESCE(last_message_at,c.created_at) DESC").bind(user.id).all();
    return json({conversations:rows.results});
  }
  if(method==="POST"&&path==="/api/team-conversations"){
    requireUser(user);const data=await body(request),own=String(data.team_id||""),other=String(data.other_team_id||"");
    if(!own||!other||own===other)return json({error:"invalid_teams"},400);
    const membership=await env.DB.prepare("SELECT role FROM team_memberships WHERE team_id=? AND user_id=? AND left_at IS NULL").bind(own,user.id).first();
    if(!membership||!["owner","manager"].includes(membership.role))return json({error:"team_manager_required"},403);
    const opponent=await env.DB.prepare("SELECT id FROM teams WHERE id=? AND verification_status='verified'").bind(other).first();
    if(!opponent)return json({error:"opponent_team_not_found"},404);
    const pair=[own,other].sort(),existing=await env.DB.prepare("SELECT id FROM team_conversations WHERE team_a_id=? AND team_b_id=?").bind(pair[0],pair[1]).first();
    if(existing)return json({id:existing.id,existing:true});
    const conversationId=id();await env.DB.prepare("INSERT INTO team_conversations(id,team_a_id,team_b_id,created_by_user_id,created_at) VALUES(?,?,?,?,?)").bind(conversationId,pair[0],pair[1],user.id,now()).run();
    return json({id:conversationId},201);
  }
  const conversationMessages=path.match(/^\/api\/team-conversations\/([^/]+)\/messages$/);
  if(method==="GET"&&conversationMessages){
    requireUser(user);
    const conversation=await env.DB.prepare("SELECT * FROM team_conversations WHERE id=? AND EXISTS(SELECT 1 FROM team_memberships tm WHERE tm.team_id IN (team_a_id,team_b_id) AND tm.user_id=? AND tm.left_at IS NULL)").bind(conversationMessages[1],user.id).first();
    if(!conversation)return json({error:"conversation_not_found"},404);
    const rows=await env.DB.prepare("SELECT m.id,m.body,m.created_at,m.sender_team_id,t.name AS sender_team_name,t.primary_color,u.username AS sender_name FROM team_messages m JOIN teams t ON t.id=m.sender_team_id JOIN users u ON u.id=m.sender_user_id WHERE m.conversation_id=? ORDER BY m.created_at DESC LIMIT 100").bind(conversation.id).all();
    return json({messages:rows.results.reverse()});
  }
  if(method==="POST"&&conversationMessages){
    requireUser(user);const data=await body(request,5000),message=typeof data.body==="string"?data.body.trim():"";
    if(!message||message.length>2000)return json({error:"invalid_message"},400);
    const conversation=await env.DB.prepare("SELECT * FROM team_conversations WHERE id=?").bind(conversationMessages[1]).first();
    if(!conversation)return json({error:"conversation_not_found"},404);
    const membership=await env.DB.prepare("SELECT team_id FROM team_memberships WHERE team_id IN (?,?) AND user_id=? AND left_at IS NULL ORDER BY CASE WHEN team_id=? THEN 0 ELSE 1 END LIMIT 1").bind(conversation.team_a_id,conversation.team_b_id,user.id,data.team_id||conversation.team_a_id).first();
    if(!membership)return json({error:"conversation_access_denied"},403);
    const timestamp=now(),recent=await env.DB.prepare("SELECT created_at FROM team_messages WHERE sender_user_id=? ORDER BY created_at DESC LIMIT 1").bind(user.id).first();if(recent&&timestamp-recent.created_at<2000)return json({error:"message_rate_limited",retry_after_ms:2000-(timestamp-recent.created_at)},429);const messageId=id();await env.DB.prepare("INSERT INTO team_messages(id,conversation_id,sender_user_id,sender_team_id,body,created_at) VALUES(?,?,?,?,?,?)").bind(messageId,conversation.id,user.id,membership.team_id,message,timestamp).run();
    return json({ok:true,id:messageId},201);
  }
  const teamCosmetics=path.match(/^\/api\/teams\/([^/]+)\/cosmetics$/);
  if(method==="GET"&&teamCosmetics){
    requireUser(user);
    const teamId=teamCosmetics[1];
    const membership=await env.DB.prepare("SELECT role FROM team_memberships WHERE team_id=? AND user_id=? AND left_at IS NULL").bind(teamId,user.id).first();
    if(!membership||!["owner","manager","captain"].includes(membership.role))return json({error:"team_manager_required"},403);
    const team=await env.DB.prepare("SELECT id,name,logo_url,primary_color FROM teams WHERE id=?").bind(teamId).first();
    if(!team)return json({error:"team_not_found"},404);
    const designs=[
      ["badge","crest","Écusson classique",100],["badge","shield","Bouclier compétitif",125],["badge","hex","Hexagone signature",150],["badge","star","Étoile champion",175],
      ["banner","slash","Bannière diagonale",180],["banner","arena","Bannière arena",220],["banner","pulse","Bannière pulse",250],["banner","royal","Bannière royale",300],
      ["frame","orbit","Cadre orbit",140],["frame","circuit","Cadre circuit",165],["frame","crown","Cadre couronne",190],["frame","prism","Cadre prism",220]
    ];
    const inserts=designs.map(([type,key,name,cost])=>env.DB.prepare("INSERT OR IGNORE INTO team_shop_items(id,name,description,item_type,asset_key,cost_points,team_id,variant_key,active) VALUES(?,?,?,?,?,?,?, ?,1)").bind("cos-"+teamId+"-"+key,team.name+" · "+name,"Création exclusive générée avec le logo et les couleurs de "+team.name+".",type,"generated-"+key,cost,teamId,key));
    await env.DB.batch(inserts);
    const rows=await env.DB.prepare("SELECT id,name,description,item_type,asset_key,cost_points,variant_key FROM team_shop_items WHERE team_id=? AND active=1 ORDER BY CASE item_type WHEN 'badge' THEN 1 WHEN 'banner' THEN 2 ELSE 3 END,cost_points").bind(teamId).all();
    return json({items:rows.results,team});
  }
  if(method==="GET"&&path==="/api/team-shop"){
    const rows=await env.DB.prepare("SELECT id,name,description,item_type,asset_key,cost_points FROM team_shop_items WHERE active=1 ORDER BY cost_points").all();
    return json({items:rows.results});
  }
  const teamInventory=path.match(/^\/api\/teams\/([^/]+)\/inventory$/);
  if(method==="GET"&&teamInventory){
    const rows=await env.DB.prepare("SELECT i.id,i.name,i.description,i.item_type,i.asset_key,inv.purchased_at,inv.equipped_at FROM team_inventory inv JOIN team_shop_items i ON i.id=inv.item_id WHERE inv.team_id=?").bind(teamInventory[1]).all();
    return json({inventory:rows.results});
  }
  const teamPurchase=path.match(/^\/api\/teams\/([^/]+)\/shop\/purchase$/);
  if(method==="POST"&&teamPurchase){
    requireUser(user);const data=await body(request),membership=await env.DB.prepare("SELECT role FROM team_memberships WHERE team_id=? AND user_id=? AND left_at IS NULL").bind(teamPurchase[1],user.id).first();
    if(!membership||!["owner","manager"].includes(membership.role))return json({error:"team_manager_required"},403);
    const item=await env.DB.prepare("SELECT * FROM team_shop_items WHERE id=? AND active=1 AND (team_id IS NULL OR team_id=?)").bind(data.item_id,teamPurchase[1]).first();
    if(!item)return json({error:"shop_item_not_found"},404);
    const team=await env.DB.prepare("SELECT team_points FROM teams WHERE id=?").bind(teamPurchase[1]).first();
    if(!team||team.team_points<item.cost_points)return json({error:"insufficient_team_points"},409);
    const already=await env.DB.prepare("SELECT 1 FROM team_inventory WHERE team_id=? AND item_id=?").bind(teamPurchase[1],item.id).first();
    if(already)return json({error:"item_already_owned"},409);
    const purchase=await env.DB.batch([env.DB.prepare("UPDATE teams SET team_points=team_points-? WHERE id=? AND team_points>=? AND NOT EXISTS(SELECT 1 FROM team_inventory WHERE team_id=? AND item_id=?)").bind(item.cost_points,teamPurchase[1],item.cost_points,teamPurchase[1],item.id),env.DB.prepare("INSERT OR IGNORE INTO team_inventory(team_id,item_id,purchased_at) SELECT ?,?,? WHERE changes()=1").bind(teamPurchase[1],item.id,now())]);
    if(!purchase[1]?.meta?.changes)return json({error:"insufficient_points_or_item_already_owned"},409);
    return json({ok:true});
  }
  const teamEquip=path.match(/^\/api\/teams\/([^/]+)\/shop\/equip$/);
  if(method==="POST"&&teamEquip){
    requireUser(user);const data=await body(request),membership=await env.DB.prepare("SELECT role FROM team_memberships WHERE team_id=? AND user_id=? AND left_at IS NULL").bind(teamEquip[1],user.id).first();
    if(!membership||!["owner","manager"].includes(membership.role))return json({error:"team_manager_required"},403);
    const item=await env.DB.prepare("SELECT item_type,team_id FROM team_shop_items WHERE id=? AND (team_id IS NULL OR team_id=?)").bind(data.item_id).first();
    if(!item)return json({error:"shop_item_not_found"},404);
    const owned=await env.DB.prepare("SELECT 1 FROM team_inventory WHERE team_id=? AND item_id=?").bind(teamEquip[1],data.item_id).first();
    if(!owned)return json({error:"item_not_owned"},404);
    await env.DB.batch([env.DB.prepare("UPDATE team_inventory SET equipped_at=NULL WHERE team_id=? AND item_id IN (SELECT id FROM team_shop_items WHERE item_type=?)").bind(teamEquip[1],item.item_type),env.DB.prepare("UPDATE team_inventory SET equipped_at=? WHERE team_id=? AND item_id=?").bind(now(),teamEquip[1],data.item_id)]);
    return json({ok:true});
  }
  if(method==="POST"&&path==="/api/me/notifications/read"){requireUser(user);const data=await body(request);if(data.id)await env.DB.prepare("UPDATE notifications SET read_at=? WHERE id=? AND user_id=?").bind(now(),data.id,user.id).run();else await env.DB.prepare("UPDATE notifications SET read_at=? WHERE user_id=? AND read_at IS NULL").bind(now(),user.id).run();return json({ok:true});}
  if(method==="GET"&&path==="/api/me/notifications") {requireUser(user);const rows=await env.DB.prepare("SELECT * FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT 50").bind(user.id).all();return json({notifications:rows.results});}
   if(method==="POST"&&path==="/api/me/friends"){requireUser(user);const data=await body(request),target=await env.DB.prepare("SELECT id FROM users WHERE (id=? OR discord_id=?) AND is_suspended=0").bind(String(data.user_id||""),String(data.discord_id||"")).first();if(!target||target.id===user.id)return json({error:"invalid_friend"},400);const timestamp=now(),recent=await env.DB.prepare("SELECT COUNT(*) AS n FROM friendships WHERE requester_id=? AND created_at>?").bind(user.id,timestamp-60*60*1000).first();if(recent.n>=10)return json({error:"friend_request_rate_limited"},429);const existing=await env.DB.prepare("SELECT requester_id,addressee_id,status FROM friendships WHERE (requester_id=? AND addressee_id=?) OR (requester_id=? AND addressee_id=?)").bind(user.id,target.id,target.id,user.id).first();if(existing)return json({error:existing.status==="accepted"?"already_friends":"friend_request_exists"},409);await env.DB.prepare("INSERT INTO friendships(requester_id,addressee_id,status,created_at,updated_at) VALUES(?,?,'pending',?,?)").bind(user.id,target.id,timestamp,timestamp).run();await env.DB.prepare("INSERT INTO notifications(id,user_id,kind,title,body,created_at) VALUES(?,?,?,?,?,?)").bind(id(),target.id,"friend_request","Nouvelle demande d’ami",user.username+" souhaite t’ajouter.",timestamp).run();return json({ok:true},201);}
   if(method==="POST"&&path==="/api/me/friends/accept"){
     requireUser(user);const data=await body(request),requester=String(data.user_id||"");
     if(!requester||requester===user.id)return json({error:"invalid_friend"},400);
     const accepted=await env.DB.prepare("UPDATE friendships SET status='accepted',updated_at=? WHERE requester_id=? AND addressee_id=? AND status='pending'").bind(now(),requester,user.id).run();
     if(!accepted.meta.changes)return json({error:"friend_request_not_found"},404);
     await env.DB.prepare("INSERT INTO notifications(id,user_id,kind,title,body,created_at) VALUES(?,?,?,?,?,?)").bind(id(),requester,"friend_accepted","Demande acceptée",user.username+" a accepté ta demande d’ami.",now()).run();
     return json({ok:true});
   }
   if(method==="POST"&&path==="/api/me/reactions"){
     requireUser(user);const data=await body(request);
     if(!["comment","match","news"].includes(data.target_type)||typeof data.target_id!=="string"||!["like","fire","gg"].includes(data.reaction))return json({error:"invalid_reaction"},400);
     let target=null;
     if(data.target_type==="comment")target=await env.DB.prepare("SELECT id FROM comments WHERE id=? AND deleted_at IS NULL").bind(data.target_id).first();
     if(data.target_type==="match")target=await env.DB.prepare("SELECT id FROM matches WHERE id=?").bind(data.target_id).first();
     if(data.target_type==="news")target=await env.DB.prepare("SELECT id FROM news WHERE id=? AND published=1").bind(data.target_id).first();
     if(!target)return json({error:"reaction_target_not_found"},404);
     const saved=await env.DB.prepare("INSERT OR IGNORE INTO reactions(user_id,target_type,target_id,reaction,created_at) VALUES(?,?,?,?,?)").bind(user.id,data.target_type,data.target_id,data.reaction,now()).run();
     return json({ok:true,created:saved.meta.changes>0});
   }
  const comments=path.match(/^\/api\/(matches|teams|news)\/([^/]+)\/comments$/);
  if(method==="GET"&&comments){const rows=await env.DB.prepare("SELECT c.id,c.body,c.created_at,u.username,u.avatar_url FROM comments c JOIN users u ON u.id=c.user_id WHERE c.target_type=? AND c.target_id=? AND c.deleted_at IS NULL ORDER BY c.created_at DESC LIMIT 100").bind(({matches:"match",teams:"team",news:"news"})[comments[1]],comments[2]).all();return json({comments:rows.results});}
  if(method==="POST"&&comments){requireUser(user);const data=await body(request);if(typeof data.body!=="string"||data.body.trim().length<1||data.body.length>1000)return json({error:"invalid_comment"},400);const timestamp=now(),recent=await env.DB.prepare("SELECT created_at FROM comments WHERE user_id=? ORDER BY created_at DESC LIMIT 1").bind(user.id).first();if(recent&&timestamp-recent.created_at<10000)return json({error:"comment_rate_limited",retry_after_ms:10000-(timestamp-recent.created_at)},429);await env.DB.prepare("INSERT INTO comments(id,user_id,target_type,target_id,body,created_at,updated_at) VALUES(?,?,?,?,?,?,?)").bind(id(),user.id,({matches:"match",teams:"team",news:"news"})[comments[1]],comments[2],data.body.trim(),timestamp,timestamp).run();return json({ok:true},201);}
  if(method==="GET"&&path==="/api/news"){const rows=await env.DB.prepare("SELECT id,title,summary,published_at FROM news WHERE published=1 ORDER BY published_at DESC LIMIT 50").all();return json({news:rows.results});}
  if(method==="GET"&&path==="/api/me/friends"){requireUser(user);const rows=await env.DB.prepare("SELECT u.id,u.username,u.avatar_url,f.status,f.requester_id FROM friendships f JOIN users u ON u.id=CASE WHEN f.requester_id=? THEN f.addressee_id ELSE f.requester_id END WHERE f.requester_id=? OR f.addressee_id=? ORDER BY f.updated_at DESC LIMIT 100").bind(user.id,user.id,user.id).all();return json({friends:rows.results});}
  if(method==="GET"&&path==="/api/me/duels"){requireUser(user);const rows=await env.DB.prepare("SELECT d.*,a.username AS challenger,b.username AS opponent FROM duels d JOIN users a ON a.id=d.challenger_id JOIN users b ON b.id=d.opponent_id WHERE d.challenger_id=? OR d.opponent_id=? ORDER BY d.created_at DESC LIMIT 50").bind(user.id,user.id).all();return json({duels:rows.results});}
  if(method==="POST"&&path==="/api/me/duels"){requireUser(user);const data=await body(request),opponent=await env.DB.prepare("SELECT id FROM users WHERE id=?").bind(data.opponent_id).first();if(!opponent||opponent.id===user.id)return json({error:"invalid_opponent"},400);const friend=await env.DB.prepare("SELECT 1 FROM friendships WHERE status='accepted' AND ((requester_id=? AND addressee_id=?) OR (requester_id=? AND addressee_id=?))").bind(user.id,opponent.id,opponent.id,user.id).first();if(!friend)return json({error:"friendship_required"},403);const duelId=id(),timestamp=now();await env.DB.prepare("INSERT INTO duels(id,challenger_id,opponent_id,match_id,created_at,updated_at) VALUES(?,?,?,NULL,?,?)").bind(duelId,user.id,opponent.id,timestamp,timestamp).run();await env.DB.prepare("INSERT INTO notifications(id,user_id,kind,title,body,created_at) VALUES(?,?,?,?,?,?)").bind(id(),opponent.id,"duel_request","Nouveau défi RIFT",user.username+" te défie.",timestamp).run();return json({ok:true,id:duelId},201);}
  if(method==="POST"&&path==="/api/me/duels/accept"){requireUser(user);const data=await body(request);const result=await env.DB.prepare("UPDATE duels SET status='accepted',updated_at=? WHERE id=? AND opponent_id=? AND status='pending'").bind(now(),data.duel_id,user.id).run();return json({ok:result.meta.changes>0});}
   if(method==="POST"&&path==="/api/me/reports"){requireUser(user);const data=await body(request),reason=typeof data.reason==="string"?data.reason.trim():"";if(!["match","team","news","comment","user"].includes(data.target_type)||typeof data.target_id!=="string"||!data.target_id.trim()||!reason||reason.length>500)return json({error:"invalid_report"},400);const timestamp=now(),recent=await env.DB.prepare("SELECT COUNT(*) AS n FROM reports WHERE reporter_user_id=? AND created_at>?").bind(user.id,timestamp-60*60*1000).first();if(recent.n>=5)return json({error:"report_rate_limited"},429);const duplicate=await env.DB.prepare("SELECT id FROM reports WHERE reporter_user_id=? AND target_type=? AND target_id=? AND status='open'").bind(user.id,data.target_type,data.target_id).first();if(duplicate)return json({error:"report_already_open"},409);await env.DB.prepare("INSERT INTO reports(id,reporter_user_id,target_type,target_id,reason,created_at) VALUES(?,?,?,?,?,?)").bind(id(),user.id,data.target_type,data.target_id,reason,timestamp).run();return json({ok:true},201);}
  if(path.startsWith("/api/admin/")) {
    requireUser(user);if(!isAdmin(user,env))return json({error:"admin_required"},403);
    if(method==="GET"&&path==="/api/admin/overview"){const [teams,matches,results,reports,users]=await Promise.all(["SELECT COUNT(*) n FROM teams","SELECT COUNT(*) n FROM matches","SELECT COUNT(*) n FROM match_results WHERE status='pending_review'","SELECT COUNT(*) n FROM reports WHERE status='open'","SELECT COUNT(*) n FROM users"].map(q=>env.DB.prepare(q).first()));return json({teams:teams.n,matches:matches.n,pending_results:results.n,open_reports:reports.n,users:users.n});}
    if(method==="GET"&&path==="/api/admin/teams"){const rows=await env.DB.prepare("SELECT t.*,u.username AS creator FROM teams t JOIN users u ON u.id=t.created_by_user_id WHERE t.verification_status='pending' ORDER BY t.created_at LIMIT 100").all();return json({teams:rows.results});}
    if(method==="GET"&&path==="/api/admin/results"){const rows=await env.DB.prepare("SELECT r.*,m.scheduled_at,m.format,a.name AS team_a_name,COALESCE(m.external_opponent_name,b.name) AS team_b_name FROM match_results r JOIN matches m ON m.id=r.match_id JOIN teams a ON a.id=m.team_a_id JOIN teams b ON b.id=m.team_b_id WHERE r.status='pending_review' ORDER BY r.created_at LIMIT 100").all();return json({results:rows.results});}
    if(method==="GET"&&path==="/api/admin/duplicates"){
      const rows=await env.DB.prepare("SELECT m1.id AS match_a,m2.id AS match_b,m1.scheduled_at,m1.format,a.name AS team_a_name,COALESCE(m1.external_opponent_name,b.name) AS team_b_name,r1.id AS result_a,r2.id AS result_b,r1.team_a_score AS score_a1,r1.team_b_score AS score_b1,r2.team_a_score AS score_a2,r2.team_b_score AS score_b2 FROM matches m1 JOIN matches m2 ON m1.id<m2.id AND ((m1.team_a_id=m2.team_a_id AND m1.team_b_id=m2.team_b_id AND COALESCE(lower(m1.external_opponent_name),'')=COALESCE(lower(m2.external_opponent_name),'')) OR (m1.team_a_id=m2.team_b_id AND m1.team_b_id=m2.team_a_id)) AND ABS(m1.scheduled_at-m2.scheduled_at)<=900000 AND m1.status<>'cancelled' AND m2.status<>'cancelled' JOIN teams a ON a.id=m1.team_a_id JOIN teams b ON b.id=m1.team_b_id LEFT JOIN match_results r1 ON r1.match_id=m1.id LEFT JOIN match_results r2 ON r2.match_id=m2.id ORDER BY m1.scheduled_at DESC LIMIT 100").all();
      return json({duplicates:rows.results});
    }
    const deleteMatch=path.match(/^\/api\/admin\/matches\/([^/]+)$/);
    if(method==="DELETE"&&deleteMatch){
      const target=await env.DB.prepare("SELECT id FROM matches WHERE id=?").bind(deleteMatch[1]).first();
      if(!target)return json({error:"match_not_found"},404);
      const timestamp=now();
      await env.DB.prepare("DELETE FROM matches WHERE id=?").bind(target.id).run();
      await env.DB.prepare("INSERT INTO audit_log(id,actor_user_id,action,entity_type,entity_id,created_at) VALUES(?,?,?,?,?,?)").bind(id(),user.id,"delete_duplicate_match","match",target.id,timestamp).run();
      return json({ok:true,deleted:target.id});
    }
    const deleteResult=path.match(/^\/api\/admin\/results\/([^/]+)$/);
    if(method==="DELETE"&&deleteResult){
      const target=await env.DB.prepare("SELECT id FROM match_results WHERE id=?").bind(deleteResult[1]).first();
      if(!target)return json({error:"result_not_found"},404);
      const timestamp=now();
      await env.DB.prepare("DELETE FROM match_results WHERE id=?").bind(target.id).run();
      await env.DB.prepare("INSERT INTO audit_log(id,actor_user_id,action,entity_type,entity_id,created_at) VALUES(?,?,?,?,?,?)").bind(id(),user.id,"delete_duplicate_result","match_result",target.id,timestamp).run();
      return json({ok:true,deleted:target.id});
    }
    const matchStatus=path.match(/^\/api\/admin\/matches\/([^/]+)\/status$/);
    if(method==="PATCH"&&matchStatus){const data=await body(request);if(!["scheduled","live","cancelled"].includes(data.status))return json({error:"invalid_match_status"},400);const timestamp=now(),updated=await env.DB.prepare("UPDATE matches SET status=?,updated_at=? WHERE id=? AND status<>'completed' AND status<>?").bind(data.status,timestamp,matchStatus[1],data.status).run();if(!updated.meta.changes)return json({error:"match_not_found_or_status_unchanged"},409);await env.DB.prepare("INSERT INTO audit_log(id,actor_user_id,action,entity_type,entity_id,created_at) VALUES(?,?,?,?,?,?)").bind(id(),user.id,"match_status_"+data.status,"match",matchStatus[1],timestamp).run();return json({ok:true,status:data.status});}
    const verify=path.match(/^\/api\/admin\/teams\/([^/]+)\/verify$/);
    if(method==="POST"&&verify){const data=await body(request);if(!["verified","rejected"].includes(data.status))return json({error:"invalid_team_status"},400);const status=data.status,timestamp=now(),updated=await env.DB.prepare("UPDATE teams SET verification_status=?,updated_at=? WHERE id=? AND verification_status='pending'").bind(status,timestamp,verify[1]).run();if(!updated.meta.changes)return json({error:"team_not_found_or_already_reviewed"},409);await env.DB.prepare("INSERT INTO audit_log(id,actor_user_id,action,entity_type,entity_id,created_at) VALUES(?,?,?,?,?,?)").bind(id(),user.id,"team_"+status,"team",verify[1],timestamp).run();return json({ok:true,status});}
    const correction=path.match(/^\/api\/admin\/results\/([^/]+)$/);
    if(method==="PATCH"&&correction){const data=await body(request),res=await env.DB.prepare("SELECT r.id,m.format FROM match_results r JOIN matches m ON m.id=r.match_id WHERE r.id=?").bind(correction[1]).first();if(!res)return json({error:"result_not_found"},404);const max=res.format==="BO3"?2:res.format==="BO5"?3:4,a=Number(data.score_a),b=Number(data.score_b);if(!Number.isInteger(a)||!Number.isInteger(b)||a<0||b<0||a===b||a>max||b>max)return json({error:"invalid_score"},400);const timestamp=now();await env.DB.prepare("UPDATE match_results SET team_a_score=?,team_b_score=?,status='pending_review',updated_at=? WHERE id=?").bind(a,b,timestamp,res.id).run();await env.DB.prepare("INSERT INTO audit_log(id,actor_user_id,action,entity_type,entity_id,details_json,created_at) VALUES(?,?,?,?,?,?,?)").bind(id(),user.id,"correct_result","match_result",res.id,JSON.stringify({score_a:a,score_b:b}),timestamp).run();return json({ok:true,status:"pending_review"});}
    const reject=path.match(/^\/api\/admin\/results\/([^/]+)\/reject$/);
    if(method==="POST"&&reject){const timestamp=now(),updated=await env.DB.prepare("UPDATE match_results SET status='rejected',updated_at=? WHERE id=? AND status='pending_review'").bind(timestamp,reject[1]).run();if(!updated.meta.changes)return json({error:"result_not_found_or_not_pending"},409);await env.DB.prepare("INSERT INTO audit_log(id,actor_user_id,action,entity_type,entity_id,created_at) VALUES(?,?,?,?,?,?)").bind(id(),user.id,"reject_result","match_result",reject[1],timestamp).run();return json({ok:true});}
    const result=path.match(/^\/api\/admin\/results\/([^/]+)\/validate$/);
    if(method==="POST"&&result){
      const res=await env.DB.prepare("SELECT r.*,m.team_a_id,m.team_b_id,m.external_opponent_name FROM match_results r JOIN matches m ON m.id=r.match_id WHERE r.id=?").bind(result[1]).first();
      if(!res)return json({error:"result_not_found"},404);
      const timestamp=now();
      const winner=res.team_a_score>res.team_b_score?res.team_a_id:(res.external_opponent_name?null:res.team_b_id);
      const ratingA=await env.DB.prepare("SELECT COALESCE((SELECT rating_after FROM team_rating_history WHERE team_id=? ORDER BY created_at DESC LIMIT 1),1500) AS rating").bind(res.team_a_id).first();
      const ratingB=res.external_opponent_name?{rating:1500}:await env.DB.prepare("SELECT COALESCE((SELECT rating_after FROM team_rating_history WHERE team_id=? ORDER BY created_at DESC LIMIT 1),1500) AS rating").bind(res.team_b_id).first();
      const aWon=res.team_a_score>res.team_b_score,expectedA=1/(1+Math.pow(10,(ratingB.rating-ratingA.rating)/400));
      const nextA=res.external_opponent_name?ratingA.rating:Math.round(ratingA.rating+32*((aWon?1:0)-expectedA));
      const nextB=res.external_opponent_name?null:Math.round(ratingB.rating+32*((aWon?0:1)-(1-expectedA)));
      const finalized=await env.DB.batch([
        env.DB.prepare("UPDATE match_results SET status='official',verified_by_user_id=?,updated_at=? WHERE id=? AND status='pending_review'").bind(user.id,timestamp,res.id),
        env.DB.prepare("UPDATE matches SET status='completed',updated_at=? WHERE id=? AND changes()=1").bind(timestamp,res.match_id),
        env.DB.prepare("INSERT OR IGNORE INTO team_rating_history(id,team_id,match_id,rating_before,rating_after,created_at) SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM match_results WHERE id=? AND status='official' AND verified_by_user_id=? AND updated_at=?)").bind(id(),res.team_a_id,res.match_id,ratingA.rating,nextA,timestamp,res.id,user.id,timestamp),
        ...(res.external_opponent_name?[]:[env.DB.prepare("INSERT OR IGNORE INTO team_rating_history(id,team_id,match_id,rating_before,rating_after,created_at) SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM match_results WHERE id=? AND status='official' AND verified_by_user_id=? AND updated_at=?)").bind(id(),res.team_b_id,res.match_id,ratingB.rating,nextB,timestamp,res.id,user.id,timestamp)]),
      ]);
      if(!finalized[0]?.meta?.changes)return json({error:res.status==="official"?"already_official":"result_not_pending"},409);
      const teamAward=await env.DB.batch([
        ...(winner?[env.DB.prepare("INSERT OR IGNORE INTO team_point_awards(team_id,match_id,points_awarded,awarded_at) VALUES(?,?,10,?)").bind(winner,res.match_id,timestamp),env.DB.prepare("UPDATE teams SET team_points=team_points+10 WHERE id=? AND changes()=1").bind(winner)]:[])
      ]);
      await env.DB.prepare("INSERT INTO audit_log(id,actor_user_id,action,entity_type,entity_id,created_at) VALUES(?,?,?,?,?,?)").bind(id(),user.id,"validate_result","match_result",res.id,timestamp).run();
      const teamNames=await env.DB.prepare("SELECT a.name AS team_a,COALESCE(m.external_opponent_name,b.name) AS team_b FROM matches m JOIN teams a ON a.id=m.team_a_id JOIN teams b ON b.id=m.team_b_id WHERE m.id=?").bind(res.match_id).first();await discordMessage(env,"Résultat officiel RIFT : "+teamNames.team_a+" "+res.team_a_score+"–"+res.team_b_score+" "+teamNames.team_b+". Classements et ELO mis à jour.");
      return json({ok:true,elo:{team_a:nextA,team_b:nextB}});
    }
    const suspend=path.match(/^\/api\/admin\/users\/([^/]+)\/suspend$/);
    if(method==="POST"&&suspend){const data=await body(request);if(typeof data.suspended!=="boolean")return json({error:"invalid_suspension_status"},400);if(suspend[1]===user.id&&data.suspended)return json({error:"cannot_suspend_self"},409);const value=data.suspended?1:0,timestamp=now(),updated=await env.DB.prepare("UPDATE users SET is_suspended=?,updated_at=? WHERE id=? AND is_suspended<>?").bind(value,timestamp,suspend[1],value).run();if(!updated.meta.changes)return json({error:"user_not_found_or_status_unchanged"},404);await env.DB.prepare("INSERT INTO audit_log(id,actor_user_id,action,entity_type,entity_id,created_at) VALUES(?,?,?,?,?,?)").bind(id(),user.id,value?"suspend_user":"unsuspend_user","user",suspend[1],timestamp).run();return json({ok:true,suspended:!!value});}
    const resolve=path.match(/^\/api\/admin\/reports\/([^/]+)\/resolve$/);
    if(method==="POST"&&resolve){const data=await body(request);if(!["resolved","dismissed"].includes(data.status))return json({error:"invalid_report_status"},400);const status=data.status,timestamp=now(),updated=await env.DB.prepare("UPDATE reports SET status=?,resolved_at=? WHERE id=? AND status='open'").bind(status,timestamp,resolve[1]).run();if(!updated.meta.changes)return json({error:"report_not_found_or_already_closed"},404);await env.DB.prepare("INSERT INTO audit_log(id,actor_user_id,action,entity_type,entity_id,created_at) VALUES(?,?,?,?,?,?)").bind(id(),user.id,"report_"+status,"report",resolve[1],timestamp).run();return json({ok:true,status});}
    if(method==="GET"&&path==="/api/admin/audit"){const rows=await env.DB.prepare("SELECT a.*,u.username AS actor FROM audit_log a LEFT JOIN users u ON u.id=a.actor_user_id ORDER BY a.created_at DESC LIMIT 100").all();return json({events:rows.results});}
    if(method==="POST"&&path==="/api/admin/news"){const data=await body(request);if(typeof data.title!=="string"||typeof data.summary!=="string"||typeof data.body!=="string"||data.title.length>120||data.summary.length>300||data.body.length>10000)return json({error:"invalid_news"},400);const newsId=id();const timestamp=now();await env.DB.prepare("INSERT INTO news(id,title,summary,body,author_user_id,created_at,updated_at) VALUES(?,?,?,?,?,?,?)").bind(newsId,data.title.trim(),data.summary.trim(),data.body.trim(),user.id,timestamp,timestamp).run();await env.DB.prepare("INSERT INTO audit_log(id,actor_user_id,action,entity_type,entity_id,created_at) VALUES(?,?,?,?,?,?)").bind(id(),user.id,"create_news","news",newsId,timestamp).run();return json({id:newsId},201);}
    const publish=path.match(/^\/api\/admin\/news\/([^/]+)\/publish$/);
    if(method==="POST"&&publish){const timestamp=now(),updated=await env.DB.prepare("UPDATE news SET published=1,published_at=?,updated_at=? WHERE id=? AND published=0").bind(timestamp,timestamp,publish[1]).run();if(!updated.meta.changes)return json({error:"news_not_found_or_already_published"},404);await env.DB.prepare("INSERT INTO audit_log(id,actor_user_id,action,entity_type,entity_id,created_at) VALUES(?,?,?,?,?,?)").bind(id(),user.id,"publish_news","news",publish[1],timestamp).run();return json({ok:true});}
    if(method==="GET"&&path==="/api/admin/reports"){const rows=await env.DB.prepare("SELECT * FROM reports WHERE status='open' ORDER BY created_at LIMIT 100").all();return json({reports:rows.results});}
  }
  return json({error:"not_found"},404);
}
export default {
 async scheduled(){ /* No prediction challenges in the community edition. */ },
 async fetch(request,env,ctx) {
  const url=new URL(request.url),origin=cors(request,env)||{};
  if(["POST","PUT","PATCH","DELETE"].includes(request.method)&&request.headers.get("Origin")&&request.headers.get("Origin")!==env.SITE_ORIGIN)return json({error:"origin_not_allowed"},403);
  if(request.method==="OPTIONS")return new Response(null,{status:204,headers:{...origin,"access-control-allow-methods":"GET,POST,PUT,PATCH,DELETE,OPTIONS","access-control-allow-headers":"Content-Type, Authorization","access-control-max-age":"86400"}});
  try {
   if(url.pathname==="/auth/discord"&&request.method==="GET")return authStart(request,env);
   if(url.pathname==="/auth/discord/callback"&&request.method==="GET")return authCallback(request,env);
   if(url.pathname==="/discord/interactions"&&request.method==="POST")return discordInteraction(request,env,ctx);
   const logoMedia=url.pathname.match(/^\/media\/team-logos\/([a-f0-9-]+)$/);
   if(request.method==="GET"&&logoMedia) {
     const logo=await env.DB.prepare("SELECT data_base64,content_type FROM team_logos WHERE id=?").bind(logoMedia[1]).first();
     if(!logo)return new Response("Not found",{status:404});
     const binary=atob(logo.data_base64),bytes=new Uint8Array(binary.length);
     for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
     return new Response(bytes,{headers:{"content-type":logo.content_type,"cache-control":"public, max-age=31536000, immutable","x-content-type-options":"nosniff","content-security-policy":"default-src 'none'; sandbox"}});
   }
   const response=await api(request,env,url);
   const headers=new Headers(response.headers);for(const [k,v] of Object.entries(origin))headers.set(k,v);
   return new Response(response.body,{status:response.status,headers});
  } catch(e) { return json({error:e.status ? (e.message||"request_failed") : "internal_error"},e.status||500,origin); }
 }
};