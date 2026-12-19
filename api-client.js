(() => {
  const config=window.RIFT_CONFIG||{};
  const base=String(config.apiBase||"").replace(/\/$/,"");
  const ready=!!base&&!base.includes("YOUR_WORKER_DOMAIN");
  let currentUser=null;
  const AUTH_KEY="rift_session_token";
  function authToken(){try{return sessionStorage.getItem(AUTH_KEY)||""}catch{return ""}}
  async function request(path,options={}) {
    if(!ready) throw new Error("api_not_configured");
    const response=await fetch(base+path,{...options,credentials:"include",headers:{"content-type":"application/json",...(authToken()?{authorization:"Bearer "+authToken()}:{}),...(options.headers||{})}});
    const data=await response.json().catch(()=>({}));
    if(!response.ok){const error=new Error(data.error||"api_error");error.status=response.status;throw error;}
    return data;
  }
  function initials(name){return String(name||"TEAM").replace(/[^a-zA-Z0-9]/g,"").slice(0,4).toUpperCase()||"TEAM";}
  async function sync(){
    if(!ready)return {connected:false};
    const hash=new URLSearchParams(location.hash.slice(1));
    const handoff=hash.get("rift_code");
    if(handoff){
      history.replaceState(null,"",location.pathname+location.search);
      const exchanged=await request("/api/auth/exchange",{method:"POST",body:JSON.stringify({code:handoff})});
      if(!exchanged.token)throw new Error("login_exchange_failed");
      try{sessionStorage.setItem(AUTH_KEY,exchanged.token)}catch{throw new Error("session_storage_unavailable")}
    }
    const [matchData,teamData,rankingData,meData]=await Promise.all([
      request("/api/matches"),request("/api/teams"),request("/api/rankings/teams"),request("/api/me")
    ]);
    currentUser=meData.user||null;if(currentUser)currentUser.is_admin=!!meData.is_admin;
    const rank=new Map((rankingData.teams||[]).map(t=>[t.id,t]));
    const colors=["linear-gradient(135deg,#7c5cff,#3e2a9c)","linear-gradient(135deg,#29b9cf,#17617b)","linear-gradient(135deg,#ed8c48,#8f3c27)","linear-gradient(135deg,#55b98c,#20634f)","linear-gradient(135deg,#8b91a8,#41465d)"];
    const teams=(teamData.teams||[]).map((t,i)=>{const r=rank.get(t.id)||{};return {id:t.id,name:t.name,tag:initials(t.name),logo_url:t.logo_url||null,primary_color:t.primary_color||"#7657FF",color:t.primary_color||colors[i%colors.length],points:Number(r.points||0),elo:Number(r.elo||1500),m:Number(r.played||0),w:Number(r.wins||0),d:Number(r.losses||0),diff:Number(r.diff||0),form:""};}).sort((a,b)=>b.points-a.points);
    const byId=new Map(teams.map(t=>[t.id,t]));
    const matches=(matchData.matches||[]).map(m=>({id:m.id,a:m.team_a_id,b:m.team_b_id,startAt:new Date(m.scheduled_at).toISOString(),event:m.event_name||"RENCONTRE RIFT",format:m.format,status:m.status==="completed"?"done":m.status==="live"?"live":"open",votes:(()=>{const total=Number(m.prediction_count||0);return total?[Math.round(100*Number(m.team_a_picks||0)/total),Math.round(100*Number(m.team_b_picks||0)/total)]:[50,50]})(),popular:Number(m.prediction_count||0),score:m.team_a_score!==null?[m.team_a_score,m.team_b_score]:null}));
    if(window.RIFT_DATA){
      window.RIFT_DATA.teams.splice(0,window.RIFT_DATA.teams.length,...teams);
      window.RIFT_DATA.matches.splice(0,window.RIFT_DATA.matches.length,...matches);
      if(currentUser){try{const history=await request("/api/me/predictions");for(const p of history.predictions||[])window.RIFT_DATA.predictions[p.match_id]=p.predicted_team_id;}catch{}}
    }
    const label=document.querySelector(".user-mini");
    if(label){label.querySelector("b").textContent=currentUser?.username||"Visiteur";label.querySelector("small").textContent=currentUser?"Connecté avec Discord":"Visiteur";const avatar=label.querySelector(".avatar");if(avatar){avatar.textContent=currentUser?"": "G";if(currentUser?.avatar_url){avatar.style.backgroundImage="url("+JSON.stringify(currentUser.avatar_url)+")";avatar.style.backgroundSize="cover";}}}
    const homeStats=document.querySelectorAll("#page-home .stat-card strong");
    if(homeStats[0])homeStats[0].textContent=matches.filter(m=>m.status==="open"&&new Date(m.startAt)>new Date()).length;
    if(homeStats[1])homeStats[1].textContent=teams.length;
    if(homeStats[2])homeStats[2].textContent=matches.reduce((n,m)=>n+m.popular,0);
    if(homeStats[3])homeStats[3].textContent=meData.stats?.success_rate!=null?meData.stats.success_rate+"%":"—";
    const demoLabel=document.querySelector("#page-home .section-heading .muted");
    if(demoLabel)demoLabel.textContent="Données synchronisées depuis RIFT";
    const matchPill=document.querySelector("#page-matches .status-pill");
    if(matchPill)matchPill.textContent=matches.length+" MATCHS";
    const teamPill=document.querySelector("#page-teams .count-pill");
    if(teamPill)teamPill.textContent=teams.length+" ÉQUIPES";
    const login=document.querySelector("#loginBtn");
    if(login)login.textContent=currentUser?"Déconnexion":"Connexion Discord ↗";
    return {connected:true,user:currentUser,teams,matches};
  }
  async function savePrediction(matchId,teamId){
    if(!ready)return {demo:true};
    if(!currentUser)throw new Error("authentication_required");
    return request("/api/matches/"+encodeURIComponent(matchId)+"/prediction",{method:"PUT",body:JSON.stringify({team_id:teamId})});
  }
  function login(){if(ready)location.href=base+"/auth/discord";}
  async function logout(){if(ready){try{await request("/api/auth/logout",{method:"POST",body:"{}"});}finally{try{sessionStorage.removeItem(AUTH_KEY)}catch{}currentUser=null;location.reload();}}}
  window.RIFT_API={ready,sync,savePrediction,login,logout,get user(){return currentUser;},request};
})();