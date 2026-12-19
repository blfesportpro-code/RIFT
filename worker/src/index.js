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
async function discordMessage(env,content){if(!env.DISCORD_BOT_TOKEN||!env.DISCORD_ANNOUNCEMENTS_CHANNEL_ID)return;try{await fetch("https://discord.com/api/v10/channels/"+env.DISCORD_ANNOUNCEMENTS_CHANNEL_ID+"/messages",{method:"POST",headers:{"authorization":"Bot "+env.DISCORD_BOT_TOKEN,"content-type":"application/json"},body:JSON.stringify({content:String(content).slice(0,1900)})});}catch{}}
async function discordFetch(path,options={}) {
  return fetch("https://discord.com/api/v10"+path,options);
}
async function authStart(request,env) {
  if(!env.DISCORD_CLIENT_ID||!env.DISCORD_CLIENT_SECRET||!env.SESSION_SECRET) return json({error:"oauth_not_configured"},503);
  const state=b64(crypto.getRandomValues(new Uint8Array(24)));
  const signed=await sign(JSON.stringify({state,exp:now()+600000}),env.SESSION_SECRET);
  const url=new URL("https://discord.com/oauth2/authorize");
  url.searchParams.set("client_id",env.DISCORD_CLIENT_ID);
  url.searchParams.set("redirect_uri",env.OAUTH_REDIRECT_URI);
  url.searchParams.set("response_type","code");
  url.searchParams.set("scope","identify");
  url.searchParams.set("state",state);
  return new Response(null,{status:302,headers:{location:url.toString(),"set-cookie":cookieHeader("rift_oauth_state",signed,600,"None"),"cache-control":"no-store"}});
}
async function authCallback(request,env) {
  const u=new URL(request.url),code=u.searchParams.get("code"),state=u.searchParams.get("state");
  const saved=await unsign(cookie(request,"rift_oauth_state"),env.SESSION_SECRET||"");
  let expected;try{expected=JSON.parse(saved||"null")}catch{}
  if(!code||!expected||expected.exp<now()||expected.state!==state) return json({error:"invalid_oauth_state"},400);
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
  const handoff=crypto.randomUUID()+crypto.randomUUID(),digest=await crypto.subtle.digest("SHA-256",enc.encode(handoff));
  const handoffHash=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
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
async function discordInteraction(request,env) {
  const raw=await boundedText(request,65536);
  if(!await verifyDiscord(request,env,raw)) return new Response("invalid request signature",{status:401});
  let interaction;
  try { interaction=JSON.parse(raw); }
  catch { return new Response("invalid request body",{status:400}); }
  if(!interaction||typeof interaction!=="object"||Array.isArray(interaction)) return new Response("invalid request body",{status:400});
  if(interaction.type===1) return json({type:1});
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
    const input=(custom_id,label,style=1,required=true,placeholder="")=>({type:1,components:[{type:4,custom_id,label,style,required,max_length:style===2?1000:100,placeholder}]});
    if(command==="inscrire-equipe") return modal("Inscrire une équipe","rift:team:create",[input("name","Nom de l'équipe"),input("logo","URL du logo (facultatif)",1,false),input("color","Couleur HEX (ex. #7657FF)")]);
    if(command==="modifier-equipe") return modal("Modifier une équipe","rift:team:update",[input("team_id","Identifiant de l'équipe"),input("name","Nouveau nom"),input("logo","URL du logo (facultatif)",1,false),input("color","Couleur HEX (ex. #7657FF)")]);
    if(command==="modifier-roster") return modal("Modifier le roster","rift:roster:update",[input("team_id","Identifiant de l'équipe"),input("players","Joueurs : un pseudo par ligne",2,true)]);
    if(command==="nouveau-match") return modal("Publier un match","rift:match:create",[input("team_a","Identifiant de ton équipe"),input("team_b","Identifiant de l'adversaire"),input("scheduled_at","Date ISO avec fuseau, ex. 2027-01-15T20:00:00+01:00"),input("format","Format BO3, BO5 ou BO7")]);
    if(command==="resultat-match") return modal("Soumettre un résultat","rift:result:submit",[input("match_id","Identifiant du match"),input("score_a","Manches de l'équipe A"),input("score_b","Manches de l'équipe B")]);
    return interactionResponse(4,{content:"Commande RIFT inconnue.",flags:64});
  }
  if(interaction.type===5) {
    const fields=Object.fromEntries(interaction.data.components.flatMap(row=>row.components).map(c=>[c.custom_id,c.value]));
    const discordId=interaction.member?.user?.id||interaction.user?.id;
    const user=await env.DB.prepare("SELECT * FROM users WHERE discord_id=?").bind(discordId).first();
    if(!user||user.is_suspended) return interactionResponse(4,{content:"Connecte d'abord ton compte Discord sur le site RIFT.",flags:64});
    const timestamp=now(),name=interaction.data.custom_id;
    try {
      if(name==="rift:team:create") {
        const teamId=id(),slug=fields.name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,48)+"-"+teamId.slice(0,6);
        await env.DB.prepare("INSERT INTO teams(id,slug,name,logo_url,primary_color,verification_status,created_by_user_id,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)").bind(teamId,slug,fields.name.trim(),safeHttpsUrl(fields.logo)||null,/^#[0-9a-fA-F]{6}$/.test(fields.color||"")?fields.color.toUpperCase():"#7657FF","pending",user.id,timestamp,timestamp).run();
        await env.DB.prepare("INSERT INTO team_memberships(id,team_id,user_id,role,joined_at) VALUES(?,?,?,?,?)").bind(id(),teamId,user.id,"owner",timestamp).run();
        return interactionResponse(4,{content:"Demande d'inscription créée. Identifiant : "+teamId+". Elle attend la vérification d'un administrateur.",flags:64});
      }
      if(name==="rift:team:update") {
        const membership=await env.DB.prepare("SELECT 1 FROM team_memberships WHERE team_id=? AND user_id=? AND left_at IS NULL AND role IN ('owner','captain','manager')").bind(fields.team_id,user.id).first();
        if(!membership&&!isAdmin(user,env)) return interactionResponse(4,{content:"Tu n'as pas les droits pour modifier cette équipe.",flags:64});
        await env.DB.prepare("UPDATE teams SET name=COALESCE(NULLIF(?,''),name),logo_url=COALESCE(NULLIF(?,''),logo_url),primary_color=CASE WHEN ? GLOB '#[0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f]' THEN upper(?) ELSE primary_color END,updated_at=? WHERE id=?").bind(fields.name.trim(),safeHttpsUrl(fields.logo)||"",fields.color||"",fields.color||"",timestamp,fields.team_id).run();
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
      if(name==="rift:match:create") {
        const scheduled=Date.parse(fields.scheduled_at),format=fields.format.toUpperCase();
        if(!Number.isFinite(scheduled)||scheduled<=timestamp||!["BO3","BO5","BO7"].includes(format)) return interactionResponse(4,{content:"Date future ISO avec fuseau et format BO3/BO5/BO7 requis.",flags:64});
        const own=await env.DB.prepare("SELECT tm.role FROM team_memberships tm JOIN teams t ON t.id=tm.team_id WHERE tm.team_id=? AND tm.user_id=? AND tm.left_at IS NULL AND tm.role IN ('owner','manager','captain') AND t.verification_status='verified'").bind(fields.team_a,user.id).first();
        const opponent=await env.DB.prepare("SELECT id FROM teams WHERE id=? AND verification_status='verified'").bind(fields.team_b).first();
        if(!opponent)return interactionResponse(4,{content:"Equipe adverse non verifiee.",flags:64});if(fields.team_a===fields.team_b)return interactionResponse(4,{content:"Un match doit opposer deux équipes différentes.",flags:64});
        if(!own) return interactionResponse(4,{content:"Seule une équipe vérifiée dont tu es membre peut publier un match.",flags:64});
        const matchId=id();
        await env.DB.prepare("INSERT INTO matches(id,team_a_id,team_b_id,scheduled_at,format,status,opponent_confirmation,created_by_user_id,created_at,updated_at) VALUES(?,?,?,?,?,'scheduled','pending',?,?,?)").bind(matchId,fields.team_a,fields.team_b,scheduled,format,user.id,timestamp,timestamp).run();
        const teamNames=await env.DB.prepare("SELECT a.name AS team_a,b.name AS team_b FROM teams a JOIN teams b ON b.id=? WHERE a.id=?").bind(fields.team_b,fields.team_a).first();await discordMessage(env,"Nouveau match RIFT : "+teamNames.team_a+" vs "+teamNames.team_b+" · "+format+" · "+fields.scheduled_at+" · ID : "+matchId);
        return interactionResponse(4,{content:"Match créé : "+matchId+". La confirmation de l'adversaire reste en attente.",flags:64});
      }
      if(name==="rift:result:submit") {
        const match=await env.DB.prepare("SELECT * FROM matches WHERE id=?").bind(fields.match_id).first();
        if(!match||!["scheduled","live"].includes(match.status)) return interactionResponse(4,{content:"Match introuvable ou terminé.",flags:64});
        const member=await env.DB.prepare("SELECT 1 FROM team_memberships WHERE team_id IN (?,?) AND user_id=? AND left_at IS NULL").bind(match.team_a_id,match.team_b_id,user.id).first();
        if(!member&&!isAdmin(user,env)) return interactionResponse(4,{content:"Seuls les membres des équipes concernées peuvent soumettre le résultat.",flags:64});
        const sa=Number(fields.score_a),sb=Number(fields.score_b);
        const maxWins=match.format==="BO3"?2:match.format==="BO5"?3:4;if(!Number.isInteger(sa)||!Number.isInteger(sb)||sa<0||sb<0||sa===sb||sa>maxWins||sb>maxWins) return interactionResponse(4,{content:"Scores invalides.",flags:64});
        const inserted=await env.DB.prepare("INSERT OR IGNORE INTO match_results(id,match_id,team_a_score,team_b_score,status,submitted_by_user_id,source,created_at,updated_at) VALUES(?,?,?,?,'pending_review',?,'discord',?,?)").bind(id(),match.id,sa,sb,user.id,timestamp,timestamp).run();
        if(!inserted.meta.changes)return interactionResponse(4,{content:"Un résultat a déjà été soumis pour ce match. Contacte un administrateur pour le corriger.",flags:64});
        return interactionResponse(4,{content:"Résultat soumis et placé en attente de validation.",flags:64});
      }
    } catch { return interactionResponse(4,{content:"Impossible de traiter la demande. Réessaie plus tard ou contacte un administrateur.",flags:64}); }
  }
  return interactionResponse(4,{content:"Interaction non prise en charge.",flags:64});
}
async function api(request,env,url) {
  const method=request.method,path=url.pathname;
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
    const [teams,matches,news]=await Promise.all([
      env.DB.prepare("SELECT id,name,logo_url FROM teams WHERE verification_status='verified' AND name LIKE ? LIMIT 8").bind(like).all(),
      env.DB.prepare("SELECT m.id,m.scheduled_at,m.format,a.name AS team_a_name,b.name AS team_b_name FROM matches m JOIN teams a ON a.id=m.team_a_id JOIN teams b ON b.id=m.team_b_id WHERE m.status IN ('scheduled','live') AND (a.name LIKE ? OR b.name LIKE ? OR m.event_name LIKE ?) ORDER BY m.scheduled_at LIMIT 8").bind(like,like,like).all(),
      env.DB.prepare("SELECT id,title,summary FROM news WHERE published=1 AND (title LIKE ? OR summary LIKE ?) ORDER BY published_at DESC LIMIT 5").bind(like,like).all()
    ]);return json({teams:teams.results,matches:matches.results,news:news.results});
  }
  if(method==="GET"&&path==="/api/matches") {
    const rows=await env.DB.prepare("SELECT m.*,a.name AS team_a_name,a.logo_url AS team_a_logo,b.name AS team_b_name,b.logo_url AS team_b_logo,r.team_a_score,r.team_b_score,r.status AS result_status,(SELECT COUNT(*) FROM predictions p WHERE p.match_id=m.id) AS prediction_count,(SELECT COUNT(*) FROM predictions p WHERE p.match_id=m.id AND p.predicted_team_id=m.team_a_id) AS team_a_picks,(SELECT COUNT(*) FROM predictions p WHERE p.match_id=m.id AND p.predicted_team_id=m.team_b_id) AS team_b_picks FROM matches m JOIN teams a ON a.id=m.team_a_id JOIN teams b ON b.id=m.team_b_id LEFT JOIN match_results r ON r.match_id=m.id WHERE m.status IN ('scheduled','live','completed') ORDER BY m.scheduled_at ASC LIMIT 100").all();
    return json({matches:rows.results});
  }
  if(method==="GET"&&path==="/api/teams") {
    const rows=await env.DB.prepare("SELECT t.*,COUNT(DISTINCT CASE WHEN tm.left_at IS NULL THEN tm.user_id END) AS player_count FROM teams t LEFT JOIN team_memberships tm ON tm.team_id=t.id WHERE t.verification_status='verified' GROUP BY t.id ORDER BY t.name LIMIT 200").all();
    return json({teams:rows.results});
  }
  const publicTeam=path.match(/^\/api\/teams\/([^/]+)$/);
  if(method==="GET"&&publicTeam){
    const team=await env.DB.prepare("SELECT t.*,COUNT(DISTINCT CASE WHEN tm.left_at IS NULL THEN tm.user_id END) AS player_count,COALESCE((SELECT SUM(CASE WHEN r.status='official' AND ((m.team_a_id=t.id AND r.team_a_score>r.team_b_score) OR (m.team_b_id=t.id AND r.team_b_score>r.team_a_score)) THEN 3 ELSE 0 END) FROM matches m LEFT JOIN match_results r ON r.match_id=m.id WHERE m.team_a_id=t.id OR m.team_b_id=t.id),0) AS points,COALESCE((SELECT rating_after FROM team_rating_history th WHERE th.team_id=t.id ORDER BY created_at DESC LIMIT 1),1500) AS elo,COALESCE((SELECT SUM(CASE WHEN r.status='official' AND ((m.team_a_id=t.id AND r.team_a_score>r.team_b_score) OR (m.team_b_id=t.id AND r.team_b_score>r.team_a_score)) THEN 1 ELSE 0 END) FROM matches m LEFT JOIN match_results r ON r.match_id=m.id WHERE m.team_a_id=t.id OR m.team_b_id=t.id),0) AS wins,COALESCE((SELECT COUNT(*) FROM match_results r JOIN matches m ON m.id=r.match_id WHERE r.status='official' AND (m.team_a_id=t.id OR m.team_b_id=t.id)),0) AS played FROM teams t LEFT JOIN team_memberships tm ON tm.team_id=t.id WHERE t.id=? AND t.verification_status='verified' GROUP BY t.id").bind(publicTeam[1]).first();
    if(!team)return json({error:"team_not_found"},404);
    const [members,roster,matches,cosmetics]=await Promise.all([
      env.DB.prepare("SELECT u.id,u.username,u.display_name,u.avatar_url,tm.role,tm.joined_at FROM team_memberships tm JOIN users u ON u.id=tm.user_id WHERE tm.team_id=? AND tm.left_at IS NULL ORDER BY CASE tm.role WHEN 'owner' THEN 0 WHEN 'manager' THEN 1 ELSE 2 END,tm.joined_at").bind(team.id).all(),
      env.DB.prepare("SELECT rvm.player_tag FROM roster_versions rv JOIN roster_version_members rvm ON rvm.roster_version_id=rv.id WHERE rv.team_id=? AND rv.id=(SELECT id FROM roster_versions WHERE team_id=? ORDER BY version_number DESC LIMIT 1) ORDER BY rvm.player_tag").bind(team.id,team.id).all(),
      env.DB.prepare("SELECT m.id,m.scheduled_at,m.format,m.status,a.name AS team_a_name,b.name AS team_b_name,r.team_a_score,r.team_b_score,r.status AS result_status FROM matches m JOIN teams a ON a.id=m.team_a_id JOIN teams b ON b.id=m.team_b_id LEFT JOIN match_results r ON r.match_id=m.id AND r.status='official' WHERE (m.team_a_id=? OR m.team_b_id=?) AND m.status IN ('scheduled','live','completed') ORDER BY m.scheduled_at DESC LIMIT 8").bind(team.id,team.id).all(),
      env.DB.prepare("SELECT i.id,i.name,i.description,i.item_type,i.asset_key,inv.equipped_at FROM team_inventory inv JOIN team_shop_items i ON i.id=inv.item_id WHERE inv.team_id=? AND inv.equipped_at IS NOT NULL ORDER BY i.item_type").bind(team.id).all()
    ]);
    return json({team,members:members.results,roster:roster.results,matches:matches.results,cosmetics:cosmetics.results});
  }
  if(method==="GET"&&path==="/api/rankings/teams") {
    const period=url.searchParams.get("period"),since=period==="month"?new Date(Date.UTC(new Date().getUTCFullYear(),new Date().getUTCMonth(),1)).getTime():0;
    const rows=await env.DB.prepare("SELECT t.id,t.name,t.logo_url,COALESCE(SUM(CASE WHEN r.status='official' AND ((m.team_a_id=t.id AND r.team_a_score>r.team_b_score) OR (m.team_b_id=t.id AND r.team_b_score>r.team_a_score)) THEN 3 ELSE 0 END),0) AS points,COUNT(r.id) AS played,SUM(CASE WHEN r.status='official' AND ((m.team_a_id=t.id AND r.team_a_score>r.team_b_score) OR (m.team_b_id=t.id AND r.team_b_score>r.team_a_score)) THEN 1 ELSE 0 END) AS wins,SUM(CASE WHEN r.status='official' AND ((m.team_a_id=t.id AND r.team_a_score<r.team_b_score) OR (m.team_b_id=t.id AND r.team_b_score<r.team_a_score)) THEN 1 ELSE 0 END) AS losses,SUM(CASE WHEN r.status='official' THEN CASE WHEN m.team_a_id=t.id THEN r.team_a_score-r.team_b_score ELSE r.team_b_score-r.team_a_score END ELSE 0 END) AS diff,COALESCE((SELECT rating_after FROM team_rating_history th WHERE th.team_id=t.id ORDER BY created_at DESC LIMIT 1),1500) AS elo FROM teams t LEFT JOIN matches m ON (m.team_a_id=t.id OR m.team_b_id=t.id) LEFT JOIN match_results r ON r.match_id=m.id AND r.status='official' WHERE t.verification_status='verified' AND (m.scheduled_at IS NULL OR m.scheduled_at>=?) GROUP BY t.id ORDER BY points DESC,played DESC").bind(since).all();
    return json({teams:rows.results,period:period==="month"?"month":"all"});
  }
  if(method==="GET"&&path==="/api/rankings/predictors") {
    const period=url.searchParams.get("period"),since=period==="month"?new Date(Date.UTC(new Date().getUTCFullYear(),new Date().getUTCMonth(),1)).getTime():0;
    const rows=await env.DB.prepare("SELECT u.id,u.username,u.avatar_url,COALESCE(SUM(CASE WHEN a.awarded_at>=? THEN a.points_awarded ELSE 0 END),0) AS points,COUNT(DISTINCT CASE WHEN pr.created_at>=? THEN pr.id END) AS predictions,COUNT(DISTINCT CASE WHEN a.awarded_at>=? THEN pr.id END) AS scored FROM users u LEFT JOIN predictions pr ON pr.user_id=u.id LEFT JOIN prediction_awards a ON a.prediction_id=pr.id GROUP BY u.id ORDER BY points DESC LIMIT 100").bind(since,since,since).all();
    return json({users:rows.results,period:period==="month"?"month":"all"});
  }
  const publicProfile=path.match(/^\/api\/users\/([^/]+)\/public-profile$/);
  if(method==="GET"&&publicProfile){const profile=await env.DB.prepare("SELECT id,username,display_name,avatar_url FROM users WHERE id=? AND is_suspended=0").bind(publicProfile[1]).first();if(!profile)return json({error:"profile_not_found"},404);const progress=await env.DB.prepare("SELECT level,prediction_points FROM user_progress WHERE user_id=?").bind(profile.id).first();const stats=await env.DB.prepare("SELECT COUNT(*) AS predictions,COALESCE(SUM(CASE WHEN a.points_awarded>0 THEN 1 ELSE 0 END),0) AS correct,COALESCE(ROUND(100.0*SUM(CASE WHEN a.points_awarded>0 THEN 1 ELSE 0 END)/NULLIF(COUNT(*),0),1),0) AS success_rate FROM predictions p LEFT JOIN prediction_awards a ON a.prediction_id=p.id WHERE p.user_id=?").bind(profile.id).first();return json({profile,progress,stats});}
  const user=await session(request,env);
  if(method==="GET"&&path==="/api/me") { if(!user||user.is_suspended)return json({user:null,suspended:!!user?.is_suspended}); const progress=await env.DB.prepare("SELECT * FROM user_progress WHERE user_id=?").bind(user.id).first(); const stats=await env.DB.prepare("SELECT COUNT(*) AS predictions,COALESCE(SUM(CASE WHEN a.points_awarded>0 THEN 1 ELSE 0 END),0) AS correct,COALESCE(ROUND(100.0*SUM(CASE WHEN a.points_awarded>0 THEN 1 ELSE 0 END)/NULLIF(COUNT(*),0),1),0) AS success_rate FROM predictions p LEFT JOIN prediction_awards a ON a.prediction_id=p.id WHERE p.user_id=?").bind(user.id).first(); const safeUser={id:user.id,username:user.username,display_name:user.display_name,bio:user.bio,favorite_team_id:user.favorite_team_id,avatar_url:user.avatar_url}; return json({user:safeUser,progress,stats,is_admin:isAdmin(user,env)}); }
  if(method==="POST"&&path==="/api/auth/logout") return json({ok:true},200,{"set-cookie":"rift_session=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0"});
  if(method==="DELETE"&&path==="/api/me"){requireUser(user);const timestamp=now();await env.DB.batch([env.DB.prepare("DELETE FROM predictions WHERE user_id=?").bind(user.id),env.DB.prepare("DELETE FROM friendships WHERE requester_id=? OR addressee_id=?").bind(user.id,user.id),env.DB.prepare("DELETE FROM duels WHERE challenger_id=? OR opponent_id=?").bind(user.id,user.id),env.DB.prepare("DELETE FROM comments WHERE user_id=?").bind(user.id),env.DB.prepare("DELETE FROM notifications WHERE user_id=?").bind(user.id),env.DB.prepare("DELETE FROM user_badges WHERE user_id=?").bind(user.id),env.DB.prepare("DELETE FROM user_inventory WHERE user_id=?").bind(user.id),env.DB.prepare("DELETE FROM user_challenges WHERE user_id=?").bind(user.id),env.DB.prepare("DELETE FROM user_progress WHERE user_id=?").bind(user.id),env.DB.prepare("DELETE FROM admin_roles WHERE user_id=?").bind(user.id),env.DB.prepare("DELETE FROM roster_version_members WHERE user_id=?").bind(user.id),env.DB.prepare("UPDATE team_memberships SET left_at=? WHERE user_id=? AND left_at IS NULL").bind(timestamp,user.id),env.DB.prepare("UPDATE match_results SET submitted_by_user_id=NULL WHERE submitted_by_user_id=?").bind(user.id),env.DB.prepare("UPDATE match_results SET verified_by_user_id=NULL WHERE verified_by_user_id=?").bind(user.id),env.DB.prepare("UPDATE audit_log SET actor_user_id=NULL WHERE actor_user_id=?").bind(user.id),env.DB.prepare("UPDATE users SET discord_id='deleted:'||id,username='Compte supprimé',display_name=NULL,bio=NULL,avatar_url=NULL,favorite_team_id=NULL,is_suspended=1,updated_at=? WHERE id=?").bind(timestamp,user.id)]);return json({ok:true},200,{"set-cookie":"rift_session=; Path=/; Secure; HttpOnly; SameSite=None; Max-Age=0"});}
  if(method==="PATCH"&&path==="/api/me/profile"){requireUser(user);const data=await body(request);const display=typeof data.display_name==="string"?data.display_name.trim().slice(0,32):"";const bio=typeof data.bio==="string"?data.bio.trim().slice(0,160):"";let favorite=null;if(data.favorite_team_id){favorite=await env.DB.prepare("SELECT id FROM teams WHERE id=? AND verification_status='verified'").bind(data.favorite_team_id).first();if(!favorite)return json({error:"favorite_team_not_found"},400);}await env.DB.prepare("UPDATE users SET display_name=?,bio=?,favorite_team_id=?,updated_at=? WHERE id=?").bind(display||null,bio||null,favorite?.id||null,now(),user.id).run();return json({ok:true});}
  if(method==="GET"&&path==="/api/me/predictions") {requireUser(user);const rows=await env.DB.prepare("SELECT p.*,m.scheduled_at,m.format,a.name AS team_a_name,b.name AS team_b_name,pa.points_awarded,pa.difficulty_factor,r.team_a_score,r.team_b_score,r.status AS result_status FROM predictions p JOIN matches m ON m.id=p.match_id JOIN teams a ON a.id=m.team_a_id JOIN teams b ON b.id=m.team_b_id LEFT JOIN prediction_awards pa ON pa.prediction_id=p.id LEFT JOIN match_results r ON r.match_id=m.id WHERE p.user_id=? ORDER BY p.created_at DESC LIMIT 100").bind(user.id).all();return json({predictions:rows.results});}
  const pred=path.match(/^\/api\/matches\/([^/]+)\/prediction$/);
  if(method==="PUT"&&pred) {
    requireUser(user);const data=await body(request),match=await env.DB.prepare("SELECT * FROM matches WHERE id=?").bind(pred[1]).first();
    if(!match||match.status!=="scheduled"||match.scheduled_at<=now())return json({error:"predictions_closed"},409);
    if(![match.team_a_id,match.team_b_id].includes(data.team_id))return json({error:"invalid_team"},400);
    const timestamp=now();
    await env.DB.prepare("INSERT INTO predictions(id,match_id,user_id,predicted_team_id,created_at,updated_at) VALUES(?,?,?,?,?,?) ON CONFLICT(match_id,user_id) DO UPDATE SET predicted_team_id=excluded.predicted_team_id,updated_at=excluded.updated_at WHERE (SELECT scheduled_at FROM matches WHERE id=excluded.match_id)>? AND (SELECT status FROM matches WHERE id=excluded.match_id)='scheduled'").bind(id(),match.id,user.id,data.team_id,timestamp,timestamp,timestamp).run();
    const weekly=await env.DB.prepare("SELECT id,challenge_type,starts_at FROM challenges WHERE active=1 AND starts_at<=? AND ends_at>? AND challenge_type='predictions'").bind(timestamp,timestamp).all();
    for(const challenge of weekly.results){
      const count=await env.DB.prepare("SELECT COUNT(*) AS n FROM predictions WHERE user_id=? AND created_at>=?").bind(user.id,challenge.starts_at||0).first();
      await env.DB.prepare("INSERT INTO user_challenges(user_id,challenge_id,progress) VALUES(?,?,?) ON CONFLICT(user_id,challenge_id) DO UPDATE SET progress=excluded.progress").bind(user.id,challenge.id,count.n).run();
    }
    await env.DB.prepare("INSERT OR IGNORE INTO user_badges(user_id,badge_id,earned_at) VALUES(?,?,?)").bind(user.id,"first-pick",timestamp).run();
    const saved=await env.DB.prepare("SELECT * FROM predictions WHERE match_id=? AND user_id=?").bind(match.id,user.id).first();
    if(!saved||saved.predicted_team_id!==data.team_id)return json({error:"predictions_closed"},409);
    return json({prediction:saved});
  }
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
    const item=await env.DB.prepare("SELECT * FROM team_shop_items WHERE id=? AND active=1").bind(data.item_id).first();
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
    const item=await env.DB.prepare("SELECT item_type FROM team_shop_items WHERE id=?").bind(data.item_id).first();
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
  const claim=path.match(/^\/api\/me\/challenges\/([^/]+)\/claim$/);
  if(method==="POST"&&claim){requireUser(user);const challenge=await env.DB.prepare("SELECT c.*,uc.progress,uc.claimed_at FROM challenges c JOIN user_challenges uc ON uc.challenge_id=c.id WHERE c.id=? AND uc.user_id=?").bind(claim[1],user.id).first();if(!challenge||challenge.progress<challenge.target_value||challenge.claimed_at)return json({error:"challenge_not_claimable"},409);const timestamp=now(),claimed=await env.DB.batch([env.DB.prepare("UPDATE user_challenges SET claimed_at=? WHERE challenge_id=? AND user_id=? AND claimed_at IS NULL AND progress>=?").bind(timestamp,claim[1],user.id,challenge.target_value),env.DB.prepare("UPDATE user_progress SET xp=xp+?,prediction_points=prediction_points+?,updated_at=? WHERE user_id=? AND changes()=1").bind(challenge.reward_xp,challenge.reward_points,timestamp,user.id)]);if(!claimed[0]?.meta?.changes)return json({error:"challenge_already_claimed"},409);return json({ok:true});}
  if(method==="GET"&&path==="/api/news"){const rows=await env.DB.prepare("SELECT id,title,summary,published_at FROM news WHERE published=1 ORDER BY published_at DESC LIMIT 50").all();return json({news:rows.results});}
  if(method==="GET"&&path==="/api/shop"){const rows=await env.DB.prepare("SELECT * FROM profile_items WHERE active=1 ORDER BY cost_points").all();return json({items:rows.results});}
  if(method==="GET"&&path==="/api/me/friends"){requireUser(user);const rows=await env.DB.prepare("SELECT u.id,u.username,u.avatar_url,f.status,f.requester_id FROM friendships f JOIN users u ON u.id=CASE WHEN f.requester_id=? THEN f.addressee_id ELSE f.requester_id END WHERE f.requester_id=? OR f.addressee_id=? ORDER BY f.updated_at DESC LIMIT 100").bind(user.id,user.id,user.id).all();return json({friends:rows.results});}
  if(method==="GET"&&path==="/api/me/duels"){requireUser(user);const rows=await env.DB.prepare("SELECT d.*,a.username AS challenger,b.username AS opponent FROM duels d JOIN users a ON a.id=d.challenger_id JOIN users b ON b.id=d.opponent_id WHERE d.challenger_id=? OR d.opponent_id=? ORDER BY d.created_at DESC LIMIT 50").bind(user.id,user.id).all();return json({duels:rows.results});}
  if(method==="POST"&&path==="/api/me/duels"){requireUser(user);const data=await body(request),opponent=await env.DB.prepare("SELECT id FROM users WHERE id=?").bind(data.opponent_id).first();if(!opponent||opponent.id===user.id)return json({error:"invalid_opponent"},400);const friend=await env.DB.prepare("SELECT 1 FROM friendships WHERE status='accepted' AND ((requester_id=? AND addressee_id=?) OR (requester_id=? AND addressee_id=?))").bind(user.id,opponent.id,opponent.id,user.id).first();if(!friend)return json({error:"friendship_required"},403);const duelId=id(),timestamp=now();await env.DB.prepare("INSERT INTO duels(id,challenger_id,opponent_id,match_id,created_at,updated_at) VALUES(?,?,?,NULL,?,?)").bind(duelId,user.id,opponent.id,timestamp,timestamp).run();await env.DB.prepare("INSERT INTO notifications(id,user_id,kind,title,body,created_at) VALUES(?,?,?,?,?,?)").bind(id(),opponent.id,"duel_request","Nouveau défi RIFT",user.username+" te défie.",timestamp).run();return json({ok:true,id:duelId},201);}
  if(method==="POST"&&path==="/api/me/duels/accept"){requireUser(user);const data=await body(request);const result=await env.DB.prepare("UPDATE duels SET status='accepted',updated_at=? WHERE id=? AND opponent_id=? AND status='pending'").bind(now(),data.duel_id,user.id).run();return json({ok:result.meta.changes>0});}
   if(method==="POST"&&path==="/api/me/shop/purchase"){
     requireUser(user);const data=await body(request),item=await env.DB.prepare("SELECT id,cost_points FROM profile_items WHERE id=? AND active=1").bind(data.item_id).first();
     if(!item)return json({error:"shop_item_not_found"},404);
     const existing=await env.DB.prepare("SELECT 1 FROM user_inventory WHERE user_id=? AND item_id=?").bind(user.id,item.id).first();
     if(existing)return json({error:"item_already_owned"},409);
     const timestamp=now();
     const results=await env.DB.batch([
       env.DB.prepare("UPDATE user_progress SET prediction_points=prediction_points-?,updated_at=? WHERE user_id=? AND prediction_points>=? AND NOT EXISTS(SELECT 1 FROM user_inventory WHERE user_id=? AND item_id=?)").bind(item.cost_points,timestamp,user.id,item.cost_points,user.id,item.id),
       env.DB.prepare("INSERT OR IGNORE INTO user_inventory(user_id,item_id,purchased_at) SELECT ?,?,? WHERE changes()=1").bind(user.id,item.id,timestamp)
     ]);
     if(!results[1]?.meta?.changes)return json({error:"insufficient_points_or_item_already_owned"},409);
     return json({ok:true,item_id:item.id,remaining_points:(await env.DB.prepare("SELECT prediction_points FROM user_progress WHERE user_id=?").bind(user.id).first())?.prediction_points??0});
   }
  if(method==="POST"&&path==="/api/me/shop/equip"){requireUser(user);const data=await body(request),item=await env.DB.prepare("SELECT i.id,i.item_type FROM profile_items i JOIN user_inventory ui ON ui.item_id=i.id WHERE i.id=? AND ui.user_id=? AND i.active=1").bind(data.item_id,user.id).first();if(!item)return json({error:"item_not_owned"},404);await env.DB.batch([env.DB.prepare("UPDATE user_inventory SET equipped_at=NULL WHERE user_id=? AND item_id IN (SELECT id FROM profile_items WHERE item_type=?)").bind(user.id,item.item_type),env.DB.prepare("UPDATE user_inventory SET equipped_at=? WHERE user_id=? AND item_id=?").bind(now(),user.id,item.id)]);return json({ok:true});}
  if(method==="GET"&&path==="/api/me/progression"){requireUser(user);const progress=await env.DB.prepare("SELECT * FROM user_progress WHERE user_id=?").bind(user.id).first();const badges=await env.DB.prepare("SELECT b.*,ub.earned_at FROM user_badges ub JOIN badges b ON b.id=ub.badge_id WHERE ub.user_id=?").bind(user.id).all();const inventory=await env.DB.prepare("SELECT i.*,ui.purchased_at,ui.equipped_at FROM user_inventory ui JOIN profile_items i ON i.id=ui.item_id WHERE ui.user_id=?").bind(user.id).all();const challenges=await env.DB.prepare("SELECT c.*,uc.progress,uc.completed_at,uc.claimed_at FROM challenges c LEFT JOIN user_challenges uc ON uc.challenge_id=c.id AND uc.user_id=? WHERE c.active=1 AND c.ends_at>? ORDER BY c.ends_at").bind(user.id,now()).all();return json({progress,badges:badges.results,inventory:inventory.results,challenges:challenges.results});}
   if(method==="POST"&&path==="/api/me/reports"){requireUser(user);const data=await body(request),reason=typeof data.reason==="string"?data.reason.trim():"";if(!["match","team","news","comment","user"].includes(data.target_type)||typeof data.target_id!=="string"||!data.target_id.trim()||!reason||reason.length>500)return json({error:"invalid_report"},400);const timestamp=now(),recent=await env.DB.prepare("SELECT COUNT(*) AS n FROM reports WHERE reporter_user_id=? AND created_at>?").bind(user.id,timestamp-60*60*1000).first();if(recent.n>=5)return json({error:"report_rate_limited"},429);const duplicate=await env.DB.prepare("SELECT id FROM reports WHERE reporter_user_id=? AND target_type=? AND target_id=? AND status='open'").bind(user.id,data.target_type,data.target_id).first();if(duplicate)return json({error:"report_already_open"},409);await env.DB.prepare("INSERT INTO reports(id,reporter_user_id,target_type,target_id,reason,created_at) VALUES(?,?,?,?,?,?)").bind(id(),user.id,data.target_type,data.target_id,reason,timestamp).run();return json({ok:true},201);}
  if(path.startsWith("/api/admin/")) {
    requireUser(user);if(!isAdmin(user,env))return json({error:"admin_required"},403);
    if(method==="GET"&&path==="/api/admin/overview"){const [teams,matches,results,reports,users]=await Promise.all(["SELECT COUNT(*) n FROM teams","SELECT COUNT(*) n FROM matches","SELECT COUNT(*) n FROM match_results WHERE status='pending_review'","SELECT COUNT(*) n FROM reports WHERE status='open'","SELECT COUNT(*) n FROM users"].map(q=>env.DB.prepare(q).first()));return json({teams:teams.n,matches:matches.n,pending_results:results.n,open_reports:reports.n,users:users.n});}
    if(method==="GET"&&path==="/api/admin/teams"){const rows=await env.DB.prepare("SELECT t.*,u.username AS creator FROM teams t JOIN users u ON u.id=t.created_by_user_id WHERE t.verification_status='pending' ORDER BY t.created_at LIMIT 100").all();return json({teams:rows.results});}
    if(method==="GET"&&path==="/api/admin/results"){const rows=await env.DB.prepare("SELECT r.*,m.scheduled_at,m.format,a.name AS team_a_name,b.name AS team_b_name FROM match_results r JOIN matches m ON m.id=r.match_id JOIN teams a ON a.id=m.team_a_id JOIN teams b ON b.id=m.team_b_id WHERE r.status='pending_review' ORDER BY r.created_at LIMIT 100").all();return json({results:rows.results});}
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
      const res=await env.DB.prepare("SELECT r.*,m.team_a_id,m.team_b_id FROM match_results r JOIN matches m ON m.id=r.match_id WHERE r.id=?").bind(result[1]).first();
      if(!res)return json({error:"result_not_found"},404);
      const timestamp=now();
      const winner=res.team_a_score>res.team_b_score?res.team_a_id:res.team_b_id;
      const picks=await env.DB.prepare("SELECT * FROM predictions WHERE match_id=?").bind(res.match_id).all();
      const correct=picks.results.filter(p=>p.predicted_team_id===winner);
      const difficulty=picks.results.length?1-correct.length/picks.results.length:0;
      const points=Math.round(10+20*difficulty);
      const ratingA=await env.DB.prepare("SELECT COALESCE((SELECT rating_after FROM team_rating_history WHERE team_id=? ORDER BY created_at DESC LIMIT 1),1500) AS rating").bind(res.team_a_id).first();
      const ratingB=await env.DB.prepare("SELECT COALESCE((SELECT rating_after FROM team_rating_history WHERE team_id=? ORDER BY created_at DESC LIMIT 1),1500) AS rating").bind(res.team_b_id).first();
      const aWon=res.team_a_score>res.team_b_score,expectedA=1/(1+Math.pow(10,(ratingB.rating-ratingA.rating)/400));
      const nextA=Math.round(ratingA.rating+32*((aWon?1:0)-expectedA));
      const nextB=Math.round(ratingB.rating+32*((aWon?0:1)-(1-expectedA)));
      const finalized=await env.DB.batch([
        env.DB.prepare("UPDATE match_results SET status='official',verified_by_user_id=?,updated_at=? WHERE id=? AND status='pending_review'").bind(user.id,timestamp,res.id),
        env.DB.prepare("UPDATE matches SET status='completed',updated_at=? WHERE id=? AND changes()=1").bind(timestamp,res.match_id),
        env.DB.prepare("INSERT OR IGNORE INTO team_rating_history(id,team_id,match_id,rating_before,rating_after,created_at) SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM match_results WHERE id=? AND status='official' AND verified_by_user_id=? AND updated_at=?)").bind(id(),res.team_a_id,res.match_id,ratingA.rating,nextA,timestamp,res.id,user.id,timestamp),
        env.DB.prepare("INSERT OR IGNORE INTO team_rating_history(id,team_id,match_id,rating_before,rating_after,created_at) SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM match_results WHERE id=? AND status='official' AND verified_by_user_id=? AND updated_at=?)").bind(id(),res.team_b_id,res.match_id,ratingB.rating,nextB,timestamp,res.id,user.id,timestamp),
      ]);
      if(!finalized[0]?.meta?.changes)return json({error:res.status==="official"?"already_official":"result_not_pending"},409);
      const teamAward=await env.DB.batch([
        env.DB.prepare("INSERT OR IGNORE INTO team_point_awards(team_id,match_id,points_awarded,awarded_at) VALUES(?,?,10,?)").bind(winner,res.match_id,timestamp),
        env.DB.prepare("UPDATE teams SET team_points=team_points+10 WHERE id=? AND changes()=1").bind(winner)
      ]);
      for(const pick of correct){
        const inserted=await env.DB.batch([
          env.DB.prepare("INSERT OR IGNORE INTO prediction_awards(id,prediction_id,user_id,match_id,points_awarded,difficulty_factor,awarded_at) VALUES(?,?,?,?,?,?,?)").bind(id(),pick.id,pick.user_id,res.match_id,points,difficulty,timestamp),
          env.DB.prepare("UPDATE user_progress SET prediction_points=prediction_points+?,xp=xp+100,level=MIN(100,1+CAST((xp+100)/100 AS INTEGER)),updated_at=? WHERE user_id=? AND changes()=1").bind(points,timestamp,pick.user_id)
        ]);
        if(inserted[0]?.meta?.changes){
          await env.DB.prepare("INSERT INTO notifications(id,user_id,kind,title,body,created_at) VALUES(?,?,?,?,?,?)").bind(id(),pick.user_id,"prediction_correct","Bon pronostic !","Ton pronostic est correct : +"+points+" points virtuels.",timestamp).run();
          const streak=await env.DB.prepare("SELECT COUNT(*) AS n FROM (SELECT CASE WHEN pa.id IS NOT NULL THEN 1 ELSE 0 END AS correct FROM predictions p LEFT JOIN prediction_awards pa ON pa.prediction_id=p.id WHERE p.user_id=? ORDER BY p.created_at DESC LIMIT 5) WHERE correct=1").bind(pick.user_id).first();if(streak.n===5)await env.DB.prepare("INSERT OR IGNORE INTO user_badges(user_id,badge_id,earned_at) VALUES(?,?,?)").bind(pick.user_id,"perfect-five",timestamp).run();
          const weeklyCorrect=await env.DB.prepare("SELECT id,starts_at FROM challenges WHERE active=1 AND challenge_type='correct_predictions' AND starts_at<=? AND ends_at>?").bind(timestamp,timestamp).all();
          for(const challenge of weeklyCorrect.results){const count=await env.DB.prepare("SELECT COUNT(*) AS n FROM prediction_awards WHERE user_id=? AND awarded_at>=?").bind(pick.user_id,challenge.starts_at).first();await env.DB.prepare("INSERT INTO user_challenges(user_id,challenge_id,progress) VALUES(?,?,?) ON CONFLICT(user_id,challenge_id) DO UPDATE SET progress=excluded.progress").bind(pick.user_id,challenge.id,count.n).run();}
        }
      }
      await env.DB.prepare("INSERT INTO audit_log(id,actor_user_id,action,entity_type,entity_id,created_at) VALUES(?,?,?,?,?,?)").bind(id(),user.id,"validate_result","match_result",res.id,timestamp).run();
      const teamNames=await env.DB.prepare("SELECT a.name AS team_a,b.name AS team_b FROM matches m JOIN teams a ON a.id=m.team_a_id JOIN teams b ON b.id=m.team_b_id WHERE m.id=?").bind(res.match_id).first();await discordMessage(env,"Résultat officiel RIFT : "+teamNames.team_a+" "+res.team_a_score+"–"+res.team_b_score+" "+teamNames.team_b+". Classements et points de pronostics mis à jour.");
      return json({ok:true,correct_predictions:correct.length,points_each:points,difficulty_factor:difficulty,elo:{team_a:nextA,team_b:nextB}});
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
 async scheduled(controller,env,ctx){
  const date=new Date(controller.scheduledTime||now()),day=(date.getUTCDay()+6)%7;
  const start=Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),date.getUTCDate())-day*86400000,end=start+7*86400000;
  await env.DB.batch([
    env.DB.prepare("INSERT OR IGNORE INTO challenges(id,title,description,challenge_type,target_value,reward_xp,reward_points,starts_at,ends_at,active) VALUES(?,?,?,?,?,?,?,?,?,1)").bind("weekly-5-picks-"+start,"Pronostiqueur actif","Réalise cinq pronostics cette semaine.","predictions",5,100,20,start,end),
    env.DB.prepare("INSERT OR IGNORE INTO challenges(id,title,description,challenge_type,target_value,reward_xp,reward_points,starts_at,ends_at,active) VALUES(?,?,?,?,?,?,?,?,?,1)").bind("weekly-3-correct-"+start,"Dans le mille","Réussis trois pronostics cette semaine.","correct_predictions",3,150,30,start,end)
  ]);
 },
 async fetch(request,env) {
  const url=new URL(request.url),origin=cors(request,env)||{};
  if(["POST","PUT","PATCH","DELETE"].includes(request.method)&&request.headers.get("Origin")&&request.headers.get("Origin")!==env.SITE_ORIGIN)return json({error:"origin_not_allowed"},403);
  if(request.method==="OPTIONS")return new Response(null,{status:204,headers:{...origin,"access-control-allow-methods":"GET,POST,PUT,PATCH,DELETE,OPTIONS","access-control-allow-headers":"Content-Type, Authorization","access-control-max-age":"86400"}});
  try {
   if(url.pathname==="/auth/discord"&&request.method==="GET")return authStart(request,env);
   if(url.pathname==="/auth/discord/callback"&&request.method==="GET")return authCallback(request,env);
   if(url.pathname==="/discord/interactions"&&request.method==="POST")return discordInteraction(request,env);
   const response=await api(request,env,url);
   const headers=new Headers(response.headers);for(const [k,v] of Object.entries(origin))headers.set(k,v);
   return new Response(response.body,{status:response.status,headers});
  } catch(e) { return json({error:e.status ? (e.message||"request_failed") : "internal_error"},e.status||500,origin); }
 }
};