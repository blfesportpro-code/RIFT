(() => {
  const $ = (s) => document.querySelector(s);
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const empty = (msg) => '<div class="empty-state"><p>'+esc(msg)+'</p></div>';
  const api = () => window.RIFT_API;
  const say = (msg) => { const el=$("#toast"); if(el){el.textContent=msg;el.classList.add("show");} };
  async function profile() {
    if(!api()?.ready || !api().user) {
      $("#profileSummary").hidden=false;$("#profileEdit").hidden=true;
      $("#profileStats").innerHTML=empty("Connecte-toi avec Discord pour voir tes statistiques.");
      $("#predictionHistory").innerHTML=empty("Aucun historique disponible.");
      $("#notificationList").innerHTML=empty("Aucune notification.");
      return;
    }
    const [me,preds,notifications,progression]=await Promise.all([api().request("/api/me"),api().request("/api/me/predictions"),api().request("/api/me/notifications"),api().request("/api/me/progression")]);
    const user=me.user,progress=me.progress||{};$("#profileEdit").hidden=false;$("#profileEdit").hidden=false;
    $("#profileDisplayName").value=user.display_name||user.username;$("#profileBio").value=user.bio||"";const favorite=$("#profileFavoriteTeam");favorite.innerHTML='<option value="">Aucune équipe favorite</option>'+(window.RIFT_DATA?.teams||[]).map(t=>'<option value="'+esc(t.id)+'">'+esc(t.name)+'</option>').join("");favorite.value=user.favorite_team_id||"";
    const frame=(progression.inventory||[]).find(x=>x.item_type==="frame"&&x.equipped_at),title=(progression.inventory||[]).find(x=>x.item_type==="title"&&x.equipped_at),frameColor=frame?.id==="frame-cyan"?"#55d5e8":"#9a7cff";$("#profileSummary").innerHTML='<div class="avatar large" style="border:3px solid '+frameColor+'">'+(user.avatar_url?'<img src="'+esc(user.avatar_url)+'" alt="">':esc(user.username.slice(0,1)))+'</div><h2>'+esc(user.display_name||user.username)+'</h2><p>Compte connecté avec Discord · Niveau '+Number(progress.level||1)+(title?' · '+esc(title.name):'')+'</p><button class="small-action danger" id="deleteAccount">Supprimer mon compte</button>';
    $("#profileStats").innerHTML=[
      ["POINTS VIRTUELS",progress.prediction_points||0],
      ["PRONOSTICS",me.stats?.predictions||0],
      ["CORRECTS",me.stats?.correct||0],
      ["RÉUSSITE",(me.stats?.success_rate||0)+"%"]
    ].map(x=>'<article class="stat-card"><small>'+x[0]+'</small><strong>'+x[1]+'</strong></article>').join("");
    $("#predictionHistory").innerHTML=(preds.predictions||[]).length?(preds.predictions||[]).map(p=>'<div class="feature-row"><div><b>'+esc(p.team_a_name)+' vs '+esc(p.team_b_name)+'</b><small>'+new Date(p.scheduled_at).toLocaleString("fr-FR")+'</small></div><span>'+esc(p.points_awarded||0)+' pts</span></div>').join(""):empty("Tu n'as pas encore fait de pronostic.");
    $("#notificationList").innerHTML=(notifications.notifications||[]).length?'<button class="small-action" data-read-all>Tout marquer comme lu</button>'+(notifications.notifications||[]).map(n=>'<div class="feature-row"><div><b>'+esc(n.title)+'</b><small>'+esc(n.body)+'</small></div><time>'+new Date(n.created_at).toLocaleDateString("fr-FR")+'</time>'+(!n.read_at?'<button class="small-action" data-notification-read="'+esc(n.id)+'">Lu</button>':'')+'</div>').join(""):empty("Tu es à jour.");
  }
  async function news() {
    const data=await api().request("/api/news");
    $("#newsList").innerHTML=(data.news||[]).length?data.news.map(n=>'<article class="feature-row vertical"><div><small>'+new Date(n.published_at).toLocaleDateString("fr-FR")+'</small><h3>'+esc(n.title)+'</h3><p>'+esc(n.summary)+'</p></div></article>').join(""):empty("Aucune actualité publiée pour le moment.");
  }
  async function rewards() {
    if(!api()?.ready||!api().user){$("#challengeList").innerHTML=empty("Connecte-toi pour participer aux défis.");$("#badgeList").innerHTML=empty("Tes badges apparaîtront ici.");$("#shopGrid").innerHTML=empty("Connecte-toi pour accéder à la boutique.");$("#hallOfFame").innerHTML=empty("Hall of Fame indisponible.");return;}
    const period=$("#predictorPeriod")?.value||"all";
    const [data,shop,rank]=await Promise.all([api().request("/api/me/progression"),api().request("/api/shop"),api().request("/api/rankings/predictors?period="+period)]);
    const p=data.progress||{level:1,xp:0,prediction_points:0},level=Number(p.level||1),xp=Number(p.xp||0),next=100*level*level,prev=100*(level-1)*(level-1),percent=Math.max(0,Math.min(100,(xp-prev)/Math.max(1,next-prev)*100));
    $("#levelLabel").textContent="NIVEAU "+level+" / 100";
    $("#xpProgress").style.width=percent+"%";
    $("#xpLabel").textContent=xp+" XP · "+Math.max(0,next-xp)+" XP avant le niveau suivant · "+(p.prediction_points||0)+" points virtuels";
    $("#challengeList").innerHTML=(data.challenges||[]).map(ch=>'<article class="reward-card"><small>DÉFI HEBDOMADAIRE</small><h3>'+esc(ch.title)+'</h3><p>'+esc(ch.description)+'</p><div class="progress-track"><span style="width:'+Math.min(100,100*Number(ch.progress||0)/ch.target_value)+'%"></span></div><b>'+Number(ch.progress||0)+' / '+ch.target_value+'</b>'+(ch.progress>=ch.target_value&&!ch.claimed_at?'<button class="small-action" data-claim="'+esc(ch.id)+'">Récupérer la récompense</button>':'')+'</article>').join("")||empty("Aucun défi actif.");
    $("#badgeList").innerHTML=(data.badges||[]).map(b=>'<article class="reward-card"><span>'+esc(b.icon)+'</span><h3>'+esc(b.name)+'</h3><p>'+esc(b.description)+'</p><b>'+esc(b.rarity)+'</b></article>').join("")||empty("Aucun badge débloqué pour le moment.");
    const owned=new Map((data.inventory||[]).map(x=>[x.id,x]));
    $("#shopGrid").innerHTML=(shop.items||[]).map(item=>'<article class="reward-card"><small>'+esc(item.item_type)+'</small><h3>'+esc(item.name)+'</h3><p>'+item.cost_points+' points virtuels</p>'+(owned.has(item.id)?(owned.get(item.id).equipped_at?'<b>Équipé</b>':'<button class="small-action" data-equip="'+esc(item.id)+'">Équiper</button>'):'<button class="small-action" data-buy="'+esc(item.id)+'">Acheter</button>')+'</article>').join("")||empty("La boutique est vide.");
    $("#hallOfFame").innerHTML=(rank.users||[]).slice(0,10).map((u,i)=>'<div class="feature-row"><b>#'+(i+1)+' '+esc(u.username)+'</b><span>'+u.points+' pts</span></div>').join("")||empty("Le classement se remplira avec les premiers pronostics.");
  }
  async function community() {
    if(!api()?.ready||!api().user){$("#friendList").innerHTML=empty("Connecte-toi pour gérer tes amis.");$("#duelList").innerHTML=empty("Connecte-toi pour lancer des duels.");return;}
    const [friends,duels]=await Promise.all([api().request("/api/me/friends"),api().request("/api/me/duels")]);
    $("#friendList").innerHTML=(friends.friends||[]).map(f=>'<div class="feature-row"><b>'+esc(f.username)+'</b><span>'+esc(f.status)+'</span>'+(f.status==="pending"&&f.requester_id!==api().user.id?'<button class="small-action" data-friend-accept="'+esc(f.id)+'">Accepter</button>':'')+'</div>').join("")||empty("Aucun ami pour le moment.");
    $("#duelList").innerHTML=(duels.duels||[]).map(d=>'<div class="feature-row"><b>'+esc(d.challenger)+' vs '+esc(d.opponent)+'</b><span>'+esc(d.status)+'</span>'+(d.status==="pending"&&d.opponent_id===api().user.id?'<button class="small-action" data-duel-accept="'+esc(d.id)+'">Accepter</button>':'')+'</div>').join("")||empty("Aucun duel en cours.");
    const matches=window.RIFT_DATA?.matches||[];
    $("#communityMatch").innerHTML=matches.map(m=>'<option value="'+esc(m.id)+'">'+esc(m.event||"Match")+'</option>').join("");
    await loadComments();
  }
  let activeTeamConversation=null;
  async function teamWorkspace(){
    if(!api()?.ready||!api().user){
      $("#myTeams").innerHTML=empty("Connecte-toi avec Discord pour retrouver tes équipes.");
      $("#teamConversationList").innerHTML=empty("Connecte-toi pour accéder à la messagerie.");
      $("#conversationOwnTeam").innerHTML='<option value="">Connexion requise</option>';
      $("#conversationOtherTeam").innerHTML='<option value="">Connexion requise</option>';
      $("#teamShopSelect").innerHTML='<option value="">Connexion requise</option>';
      $("#teamShopGrid").innerHTML=empty("Connecte-toi pour accéder à la boutique des équipes.");
      return;
    }
    const [mine,conversations,shop]=await Promise.all([api().request("/api/me/teams"),api().request("/api/team-conversations"),api().request("/api/team-shop")]);
    const teams=mine.teams||[];
    const teamRows=await Promise.all(teams.map(async t=>{
      let members=[];
      try{members=(await api().request("/api/teams/"+encodeURIComponent(t.id)+"/members")).members||[];}catch{}
      const managers=members.filter(m=>["owner","manager"].includes(m.role));
      const managerLabel=managers.map(m=>(m.display_name||m.username)+(m.role==="owner"?" · propriétaire":" · manager")).join(" / ")||"Responsables non renseignés";
      const memberOptions=members.filter(m=>m.id!==api().user.id).map(m=>'<option value="'+esc(m.id)+'">'+esc(m.display_name||m.username)+' · '+esc(m.role)+'</option>').join("");
      const transfer=t.role==="owner"&&memberOptions?'<div class="team-management"><label>Transférer la propriété</label><select data-transfer-target="'+esc(t.id)+'"><option value="">Choisir un membre</option>'+memberOptions+'</select><button class="small-action" data-transfer-team="'+esc(t.id)+'">Transférer</button></div>':"";
      return '<article class="feature-row vertical"><div class="feature-row"><div><b><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:'+esc(t.primary_color||"#7657FF")+'"></span> '+esc(t.name)+'</b><small>'+esc(t.role)+' · '+esc(t.verification_status)+'</small></div><span>'+Number(t.team_points||0)+' pts équipe</span></div><small>Responsables : '+esc(managerLabel)+'</small><small>'+members.length+' membre(s)</small>'+transfer+'</article>';
    }));
    $("#myTeams").innerHTML=teamRows.join("")||empty("Tu ne fais partie d'aucune équipe.");
    $("#conversationOwnTeam").innerHTML='<option value="">Choisir mon équipe</option>'+teams.filter(t=>["owner","manager"].includes(t.role)).map(t=>'<option value="'+esc(t.id)+'">'+esc(t.name)+'</option>').join("");
    const allTeams=window.RIFT_DATA?.teams||[];
    $("#conversationOtherTeam").innerHTML='<option value="">Choisir une équipe</option>'+allTeams.filter(t=>!teams.some(m=>m.id===t.id)).map(t=>'<option value="'+esc(t.id)+'">'+esc(t.name)+'</option>').join("");
    $("#teamConversationList").innerHTML=(conversations.conversations||[]).map(c=>'<button type="button" class="feature-row" data-open-team-conversation="'+esc(c.id)+'"><b>'+esc(c.team_a_name)+' ↔ '+esc(c.team_b_name)+'</b><small>'+esc(c.last_message||"Nouvelle conversation")+'</small></button>').join("")||empty("Aucune conversation. Tu peux en ouvrir une avec une autre équipe.");
  }

  async function renderTeamShop(items,teamId){
    const grid=$("#teamShopGrid");if(!grid)return;
    if(!teamId){grid.innerHTML=empty("Choisis une équipe que tu gères pour accéder à sa boutique.");return;}
    try{
      const data=await api().request("/api/teams/"+encodeURIComponent(teamId)+"/inventory");
      const owned=new Map((data.inventory||[]).map(item=>[item.id,item]));
      const mine=await api().request("/api/me/teams"),team=(mine.teams||[]).find(t=>t.id===teamId);
      grid.innerHTML='<div class="feature-row"><b>Solde de l’équipe</b><strong>'+Number(team?.team_points||0)+' points</strong></div>'+(items||[]).map(item=>'<article class="reward-card"><small>'+esc(item.item_type)+'</small><h3>'+esc(item.name)+'</h3><p>'+esc(item.description)+'</p><b>'+Number(item.cost_points)+' points équipe</b>'+(owned.has(item.id)?(owned.get(item.id).equipped_at?'<p>Équipé</p>':'<button class="small-action" data-team-equip="'+esc(item.id)+'" data-team-id="'+esc(teamId)+'">Équiper</button>'):'<button class="small-action" data-team-buy="'+esc(item.id)+'" data-team-id="'+esc(teamId)+'">Acheter</button>')+'</article>').join("");
    }catch(err){grid.innerHTML=empty("Boutique indisponible : "+err.message);}
  }
  async function openTeamConversation(conversationId){
    activeTeamConversation=conversationId;
    const data=await api().request("/api/team-conversations/"+encodeURIComponent(conversationId)+"/messages");
    $("#teamChatMessages").innerHTML=(data.messages||[]).map(m=>'<div class="feature-row vertical"><b><span style="color:'+esc(m.primary_color||"#7657FF")+'">'+esc(m.sender_team_name)+'</span> · '+esc(m.sender_name)+'</b><p>'+esc(m.body)+'</p><small>'+new Date(m.created_at).toLocaleString("fr-FR")+'</small></div>').join("")||empty("Aucun message. Commence la conversation.");
    $("#teamChatTitle").textContent="MESSAGES · "+(data.messages?.length||0);
  }
  async function loadComments(){
    const matchId=$("#communityMatch")?.value;
    if(!matchId||!api()?.ready){$("#communityComments").innerHTML=empty("Aucun match sélectionné.");return;}
    const data=await api().request("/api/matches/"+encodeURIComponent(matchId)+"/comments");
    $("#communityComments").innerHTML=(data.comments||[]).map(c=>'<div class="feature-row vertical"><b>'+esc(c.username)+'</b><p>'+esc(c.body)+'</p><small>'+new Date(c.created_at).toLocaleString("fr-FR")+'</small><button class="small-action" data-react="like" data-comment-id="'+esc(c.id)+'">👍 Réagir</button></div>').join("")||empty("Pas encore de commentaire sur ce match.");
  }
  async function admin() {
    if(!api()?.ready||!api().user?.is_admin){$("#adminOverview").innerHTML=empty("Accès réservé aux administrateurs RIFT.");return;}
    const [overview,teams,results,reports,audit]=await Promise.all([api().request("/api/admin/overview"),api().request("/api/admin/teams"),api().request("/api/admin/results"),api().request("/api/admin/reports"),api().request("/api/admin/audit")]);
    $("#adminOverview").innerHTML=[["ÉQUIPES",overview.teams],["MATCHS",overview.matches],["RÉSULTATS À VALIDER",overview.pending_results],["SIGNALEMENTS",overview.open_reports],["UTILISATEURS",overview.users]].map(x=>'<article class="stat-card"><small>'+x[0]+'</small><strong>'+x[1]+'</strong></article>').join("");
    $("#pendingTeams").innerHTML=(teams.teams||[]).map(t=>'<div class="feature-row vertical"><b>'+esc(t.name)+'</b><small>Créée par '+esc(t.creator)+'</small><div class="action-row"><button class="small-action" data-verify="'+esc(t.id)+'" data-status="verified">Vérifier</button><button class="small-action danger" data-verify="'+esc(t.id)+'" data-status="rejected">Refuser</button></div></div>').join("")||empty("Aucune équipe en attente.");
    $("#pendingResults").innerHTML=(results.results||[]).map(r=>'<div class="feature-row vertical"><b>'+esc(r.team_a_name)+' '+r.team_a_score+' – '+r.team_b_score+' '+esc(r.team_b_name)+'</b><small>'+esc(r.format)+' · '+esc(r.match_id)+'</small><div class="action-row"><button class="small-action" data-validate="'+esc(r.id)+'">Valider</button><button class="small-action danger" data-reject="'+esc(r.id)+'">Refuser</button></div></div>').join("")||empty("Aucun résultat en attente.");
    $("#adminReports").innerHTML=(reports.reports||[]).map(r=>'<div class="feature-row vertical"><b>'+esc(r.target_type)+' · '+esc(r.target_id)+'</b><p>'+esc(r.reason)+'</p><button class="small-action" data-report-resolve="'+esc(r.id)+'">Clôturer</button></div>').join("")||empty("Aucun signalement ouvert.");
    $("#auditLog").innerHTML=(audit.events||[]).map(a=>'<div class="feature-row"><div><b>'+esc(a.action)+' · '+esc(a.entity_type)+'</b><small>'+esc(a.actor||"Système")+': '+esc(a.entity_id)+'</small></div><time>'+new Date(a.created_at).toLocaleString("fr-FR")+'</time></div>').join("")||empty("Aucune action enregistrée.");
  }
  async function refresh() {
    if(!api()?.ready)return;
    const me=await api().request("/api/me");
    if(me.is_admin)$("#adminNav").hidden=false;
    await Promise.all([profile(),news(),rewards(),community(),teamWorkspace()]);
    if(me.is_admin)await admin();
  }
  document.addEventListener("keydown",e=>{if((e.key==="Enter"||e.key===" ")&&e.target.matches("[data-team]")){e.preventDefault();e.target.click();}});
  document.addEventListener("click",async e=>{
    const buy=e.target.closest("[data-buy]"),equip=e.target.closest("[data-equip]"),claim=e.target.closest("[data-claim]"),verify=e.target.closest("[data-verify]"),validate=e.target.closest("[data-validate]"),accept=e.target.closest("[data-friend-accept]"),report=e.target.closest("[data-report-resolve]"),duelAccept=e.target.closest("[data-duel-accept]"),reaction=e.target.closest("[data-react]"),reject=e.target.closest("[data-reject]"),readNotification=e.target.closest("[data-notification-read]"),readAll=e.target.closest("[data-read-all]");
    const teamCard=e.target.closest("[data-team]");
    const teamBuy=e.target.closest("[data-team-buy]"),teamEquip=e.target.closest("[data-team-equip]");
    const transferTeam=e.target.closest("[data-transfer-team]");
    const openConversation=e.target.closest("[data-open-team-conversation]");
    if(transferTeam){
      const teamId=transferTeam.dataset.transferTeam,target=$("#myTeams [data-transfer-target='"+CSS.escape(teamId)+"']")?.value;
      if(!target){say("Choisis le nouveau propriétaire.");return;}
      if(!window.confirm("Confirmer le transfert de propriété ? Tu deviendras manager de cette équipe."))return;
      try{await api().request("/api/teams/"+encodeURIComponent(teamId)+"/transfer-ownership",{method:"POST",body:JSON.stringify({user_id:target})});say("Propriété transférée.");await teamWorkspace();}catch(err){say("Transfert impossible : "+err.message);}return;
    }
    if(openConversation){try{await openTeamConversation(openConversation.dataset.openTeamConversation);}catch(err){say("Conversation indisponible : "+err.message);}return;}
    if(teamCard){try{const data=api()?.ready?await api().request("/api/teams/"+encodeURIComponent(teamCard.dataset.team)):null;const team={...(window.RIFT_DATA?.teams.find(t=>t.id===teamCard.dataset.team)||{}),...(data?.team||{})};const detail=$("#teamDetail");if(team&&detail){
        const color=/^#[0-9a-fA-F]{6}$/.test(team.primary_color||"")?team.primary_color:"#7657FF";
        const members=data?.members||[],cosmetics=data?.cosmetics||[];
        const leaders=members.filter(m=>["owner","manager"].includes(m.role));
        const cosmeticHtml=cosmetics.length?cosmetics.map(c=>'<span class="team-cosmetic '+esc(c.item_type)+'"><b>'+esc(c.name)+'</b><small>'+esc(c.description||"")+'</small></span>').join(""):'<p class="muted">Aucune personnalisation équipée pour le moment.</p>';
        detail.hidden=false;
        detail.innerHTML='<div class="team-profile-banner" style="--team-accent:'+esc(color)+'"><div class="team-profile-top"><span class="eyebrow">RIFT · ÉQUIPE VÉRIFIÉE</span><button class="small-action" id="closeTeamDetail">Fermer</button></div><div class="team-profile-identity">'+(team.logo_url?'<img class="team-profile-logo" src="'+esc(team.logo_url)+'" alt="Logo '+esc(team.name)+'">':'<div class="team-profile-logo team-profile-placeholder">'+esc((team.name||"R").slice(0,2).toUpperCase())+'</div>')+'<div><h2>'+esc(team.name)+'</h2><p>'+esc(team.slug||"Équipe RIFT")+'</p></div></div><div class="team-profile-cosmetics">'+cosmeticHtml+'</div></div><div class="team-profile-stats"><div><b>'+Number(team.points||0)+'</b><small>POINTS CLASSEMENT</small></div><div><b>'+Number(team.team_points||0)+'</b><small>POINTS BOUTIQUE</small></div><div><b>'+Number(team.elo||1500)+'</b><small>ELO</small></div><div><b>'+Number(team.wins||0)+' / '+Number(team.played||0)+'</b><small>VICTOIRES / MATCHS</small></div><div><b>'+Number(team.player_count||members.length)+'</b><small>MEMBRES</small></div></div><section class="team-profile-section"><div class="panel-head"><h3>RESPONSABLES</h3></div><div class="team-profile-members">'+(leaders.map(m=>'<div class="team-profile-member">'+(m.avatar_url?'<img src="'+esc(m.avatar_url)+'" alt="">':'<span class="team-member-avatar">'+esc((m.display_name||m.username||"?").slice(0,1).toUpperCase())+'</span>')+'<div><b>'+esc(m.display_name||m.username)+'</b><small>'+ (m.role==="owner"?"Propriétaire":"Manager")+'</small></div></div>').join("")||'<p class="muted">Aucun responsable renseigné.</p>')+'</div></section><section class="team-profile-section"><div class="panel-head"><h3>ROSTER ACTUEL</h3></div><div class="team-profile-roster">'+((data?.roster||[]).map(p=>'<span class="count-pill">'+esc(p.player_tag)+'</span>').join("")||'<p class="muted">Aucun roster publié.</p>')+'</div></section><section class="team-profile-section"><div class="panel-head"><h3>DERNIERS MATCHS</h3></div>'+((data?.matches||[]).map(m=>'<div class="feature-row"><b>'+esc(m.team_a_name)+' '+(m.team_a_score??"—")+' – '+(m.team_b_score??"—")+' '+esc(m.team_b_name)+'</b><small>'+esc(m.format)+' · '+new Date(m.scheduled_at).toLocaleString("fr-FR")+'</small></div>').join("")||'<p class="muted">Aucun match enregistré.</p>')+'</section>';
        detail.scrollIntoView({behavior:"smooth",block:"start"});
      }}catch(err){say("Fiche équipe indisponible.");}}

    if(e.target.id==="closeTeamDetail"){$("#teamDetail").hidden=true;return;}
    if(e.target.id==="deleteAccount"){if(!window.confirm("Supprimer ton compte RIFT et anonymiser tes données personnelles ? Cette action est irréversible."))return;try{await api().request("/api/me",{method:"DELETE"});location.reload();}catch(err){say("Suppression impossible : "+err.message);}return;}
    try{
      if(teamBuy){await api().request("/api/teams/"+encodeURIComponent(teamBuy.dataset.teamId)+"/shop/purchase",{method:"POST",body:JSON.stringify({item_id:teamBuy.dataset.teamBuy})});say("Personnalisation achetée.");const shop=await api().request("/api/team-shop");await renderTeamShop(shop.items||[],$("#teamShopSelect").value);}
      if(teamEquip){await api().request("/api/teams/"+encodeURIComponent(teamEquip.dataset.teamId)+"/shop/equip",{method:"POST",body:JSON.stringify({item_id:teamEquip.dataset.teamEquip})});say("Personnalisation équipée.");const shop=await api().request("/api/team-shop");await renderTeamShop(shop.items||[],$("#teamShopSelect").value);}
      if(buy){await api().request("/api/me/shop/purchase",{method:"POST",body:JSON.stringify({item_id:buy.dataset.buy})});say("Article acheté.");await rewards();}
      if(equip){await api().request("/api/me/shop/equip",{method:"POST",body:JSON.stringify({item_id:equip.dataset.equip})});say("Élément équipé.");await rewards();}
      if(claim){await api().request("/api/me/challenges/"+encodeURIComponent(claim.dataset.claim)+"/claim",{method:"POST",body:"{}"});say("Récompense récupérée.");await rewards();}
      if(verify){await api().request("/api/admin/teams/"+encodeURIComponent(verify.dataset.verify)+"/verify",{method:"POST",body:JSON.stringify({status:verify.dataset.status})});say("Décision enregistrée.");await admin();}
      if(validate){await api().request("/api/admin/results/"+encodeURIComponent(validate.dataset.validate)+"/validate",{method:"POST",body:"{}"});say("Résultat officiel publié.");await admin();}
      if(reject){await api().request("/api/admin/results/"+encodeURIComponent(reject.dataset.reject)+"/reject",{method:"POST",body:"{}"});say("Résultat refusé.");await admin();}
      if(readNotification){await api().request("/api/me/notifications/read",{method:"POST",body:JSON.stringify({id:readNotification.dataset.notificationRead})});await profile();}
      if(readAll){await api().request("/api/me/notifications/read",{method:"POST",body:"{}"});await profile();}
      if(accept){await api().request("/api/me/friends/accept",{method:"POST",body:JSON.stringify({user_id:accept.dataset.friendAccept})});await community();}
      if(report){await api().request("/api/admin/reports/"+encodeURIComponent(report.dataset.reportResolve)+"/resolve",{method:"POST",body:JSON.stringify({status:"resolved"})});say("Signalement clôturé.");await admin();}
      if(duelAccept){await api().request("/api/me/duels/accept",{method:"POST",body:JSON.stringify({duel_id:duelAccept.dataset.duelAccept})});say("Défi accepté.");await community();}
      if(reaction){await api().request("/api/me/reactions",{method:"POST",body:JSON.stringify({target_type:"comment",target_id:reaction.dataset.commentId,reaction:reaction.dataset.react})});say("Réaction ajoutée.");}
    }catch(err){say("Action impossible : "+err.message);}
  });
  $("#teamShopSelect")?.addEventListener("change",async e=>{try{const shop=await api().request("/api/team-shop");await renderTeamShop(shop.items||[],e.target.value);}catch(err){say("Boutique indisponible : "+err.message);}});
  $("#teamConversationForm")?.addEventListener("submit",async e=>{
    e.preventDefault();
    try{
      const data=await api().request("/api/team-conversations",{method:"POST",body:JSON.stringify({team_id:$("#conversationOwnTeam").value,other_team_id:$("#conversationOtherTeam").value})});
      await teamWorkspace();await openTeamConversation(data.id);say("Conversation ouverte.");
    }catch(err){say("Impossible d'ouvrir la conversation : "+err.message);}
  });
  $("#teamMessageForm")?.addEventListener("submit",async e=>{
    e.preventDefault();if(!activeTeamConversation){say("Sélectionne d'abord une conversation.");return;}
    const field=$("#teamMessageInput"),body=field.value.trim();if(!body)return;
    try{await api().request("/api/team-conversations/"+encodeURIComponent(activeTeamConversation)+"/messages",{method:"POST",body:JSON.stringify({body})});field.value="";await openTeamConversation(activeTeamConversation);}
    catch(err){say("Envoi impossible : "+err.message);}
  });
  $("#newsForm")?.addEventListener("submit",async e=>{e.preventDefault();try{const data=await api().request("/api/admin/news",{method:"POST",body:JSON.stringify({title:$("#newsTitle").value,summary:$("#newsSummary").value,body:$("#newsBody").value})});await api().request("/api/admin/news/"+encodeURIComponent(data.id)+"/publish",{method:"POST",body:"{}"});$("#newsForm").reset();say("Actualité publiée.");await news();}catch(err){say("Publication impossible : "+err.message);}});
  $("#resultCorrectionForm")?.addEventListener("submit",async e=>{e.preventDefault();try{await api().request("/api/admin/results/"+encodeURIComponent($("#correctedResultId").value.trim()),{method:"PATCH",body:JSON.stringify({score_a:Number($("#correctedScoreA").value),score_b:Number($("#correctedScoreB").value)})});say("Résultat corrigé et replacé en attente de validation.");$("#resultCorrectionForm").reset();await admin();}catch(err){say("Correction impossible : "+err.message);}});
  $("#matchStatusForm")?.addEventListener("submit",async e=>{e.preventDefault();try{await api().request("/api/admin/matches/"+encodeURIComponent($("#moderatedMatchId").value.trim())+"/status",{method:"PATCH",body:JSON.stringify({status:$("#moderatedMatchStatus").value})});say("Statut du match mis à jour.");$("#matchStatusForm").reset();}catch(err){say("Modification impossible : "+err.message);}});
  $("#userModerationForm")?.addEventListener("submit",async e=>{e.preventDefault();try{await api().request("/api/admin/users/"+encodeURIComponent($("#moderatedUserId").value.trim())+"/suspend",{method:"POST",body:JSON.stringify({suspended:true})});say("Compte suspendu.");$("#userModerationForm").reset();}catch(err){say("Suspension impossible : "+err.message);}});
  $("#profileEdit")?.addEventListener("submit",async e=>{e.preventDefault();try{await api().request("/api/me/profile",{method:"PATCH",body:JSON.stringify({display_name:$("#profileDisplayName").value,bio:$("#profileBio").value,favorite_team_id:$("#profileFavoriteTeam").value||null})});say("Profil mis à jour.");await profile();}catch(err){say("Modification impossible : "+err.message);}});
  $("#friendForm")?.addEventListener("submit",async e=>{e.preventDefault();try{await api().request("/api/me/friends",{method:"POST",body:JSON.stringify({discord_id:$("#friendDiscordId").value.trim()})});$("#friendDiscordId").value="";say("Demande d'ami envoyée.");await community();}catch(err){say("Demande impossible : "+err.message);}});
  $("#compareForm")?.addEventListener("submit",async e=>{e.preventDefault();try{const data=await api().request("/api/users/"+encodeURIComponent($("#compareUserId").value.trim())+"/public-profile");const p=data.progress||{},s=data.stats||{},u=data.profile;$("#compareResult").innerHTML='<div class="feature-row"><b>'+esc(u.display_name||u.username)+'</b><span>Niv. '+(p.level||1)+' · '+(p.prediction_points||0)+' pts</span></div><div class="feature-row"><span>'+(s.predictions||0)+' pronostics</span><span>'+(s.correct||0)+' corrects · '+(s.success_rate||0)+'%</span></div>';}catch(err){$("#compareResult").innerHTML=empty("Profil introuvable ou indisponible.");}});
  $("#duelForm")?.addEventListener("submit",async e=>{e.preventDefault();try{await api().request("/api/me/duels",{method:"POST",body:JSON.stringify({opponent_id:$("#duelOpponent").value.trim()})});$("#duelOpponent").value="";say("Défi envoyé.");await community();}catch(err){say("Défi impossible : "+err.message);}});
  $("#commentForm")?.addEventListener("submit",async e=>{e.preventDefault();try{await api().request("/api/matches/"+encodeURIComponent($("#communityMatch").value)+"/comments",{method:"POST",body:JSON.stringify({body:$("#communityComment").value.trim()})});$("#communityComment").value="";say("Commentaire publié.");await loadComments();}catch(err){say("Commentaire impossible : "+err.message);}});
  $("#communityMatch")?.addEventListener("change",loadComments);
  $("#predictorPeriod")?.addEventListener("change",rewards);
  window.addEventListener("rift:ready",refresh);
  if(api()?.ready)setTimeout(refresh,1000);
  let searchTimer;
  $("#globalSearch")?.addEventListener("input",()=>{
    clearTimeout(searchTimer);const q=$("#globalSearch").value.trim(),box=$("#searchResults");
    if(!box)return;if(q.length<2||!api()?.ready){box.hidden=true;return;}
    searchTimer=setTimeout(async()=>{try{const data=await api().request("/api/search?q="+encodeURIComponent(q));const rows=[];
      (data.teams||[]).forEach(t=>rows.push({type:"teams",id:t.id,label:t.name,kind:"Équipe"}));
      (data.matches||[]).forEach(m=>rows.push({type:"matches",id:m.id,label:m.team_a_name+" vs "+m.team_b_name,kind:"Match"}));
      (data.news||[]).forEach(n=>rows.push({type:"news",id:n.id,label:n.title,kind:"Actualité"}));
      box.innerHTML=rows.length?rows.map(x=>'<button class="search-result" data-search-page="'+esc(x.type)+'" data-search-id="'+esc(x.id)+'"><small>'+esc(x.kind)+'</small><b>'+esc(x.label)+'</b></button>').join(""):empty("Aucun résultat.");box.hidden=false;
    }catch{box.hidden=true;}},180);
  });
  document.addEventListener("click",e=>{const result=e.target.closest("[data-search-page]");if(!result)return;const page=result.dataset.searchPage;document.querySelector("[data-page=\""+page+"\"]")?.click();if(page==="teams"){const card=document.querySelector('[data-team="'+CSS.escape(result.dataset.searchId)+'"]');card?.click();}$("#searchResults").hidden=true;});
})();