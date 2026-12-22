(() => {
  const $ = (s) => document.querySelector(s);
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const empty = (msg) => '<div class="empty-state"><p>'+esc(msg)+'</p></div>';
  const api = () => window.RIFT_API;
  const say = (msg) => { const el=$("#toast"); if(el){el.textContent=msg;el.classList.add("show");} };
  async function profile() {
    const summary=$("#profileSummary"),form=$("#profileEdit"),stats=$("#profileStats"),notificationsBox=$("#notificationList");
    if(!api()?.ready){
      summary.hidden=false;form.hidden=true;
      stats.innerHTML=empty("La connexion RIFT n'est pas configurée.");
      notificationsBox.innerHTML=empty("Notifications indisponibles.");
      return;
    }
    let me;
    try{me=await api().request("/api/me");}
    catch(err){
      form.hidden=true;stats.innerHTML=empty("Impossible de charger ton compte : "+err.message);
      notificationsBox.innerHTML=empty("Notifications indisponibles pour le moment.");
      return;
    }
    if(!me.user){
      summary.hidden=false;form.hidden=true;
      summary.innerHTML='<div class="avatar large">?</div><h2>TON HISTOIRE COMMENCE ICI</h2><p>Connecte ton compte Discord pour afficher ton profil.</p><button class="primary-btn" id="profileLogin">Connexion Discord ↗</button>';
      stats.innerHTML=empty("Aucun compte connecté.");
      notificationsBox.innerHTML=empty("Connecte-toi pour voir tes notifications.");
      return;
    }
    const user=me.user;
    form.hidden=false;summary.hidden=false;
    $("#profileDisplayName").value=user.display_name||user.username||"";
    $("#profileBio").value=user.bio||"";
    const favorite=$("#profileFavoriteTeam");
    favorite.innerHTML='<option value="">Aucune équipe favorite</option>'+(window.RIFT_DATA?.teams||[]).map(t=>'<option value="'+esc(t.id)+'">'+esc(t.name)+'</option>').join("");
    favorite.value=user.favorite_team_id||"";
    summary.innerHTML='<div class="avatar large">'+(user.avatar_url?'<img src="'+esc(user.avatar_url)+'" alt="">':esc((user.username||"R").slice(0,1)))+'</div><h2>'+esc(user.display_name||user.username||"Membre RIFT")+'</h2><p>'+esc(user.bio||"Ajoute une présentation pour que les autres membres te découvrent.")+'</p><small>Compte Discord · '+(me.is_admin?"Administrateur RIFT":"Membre RIFT")+'</small><button class="small-action danger" id="deleteAccount">Supprimer mon compte</button>';
    stats.innerHTML=[["STATUT","Compte connecté"],["RÔLE",me.is_admin?"Administrateur":"Membre"],["ÉQUIPE FAVORITE",favorite.selectedOptions[0]?.textContent||"Aucune"]].map(x=>'<article class="stat-card"><small>'+x[0]+'</small><strong>'+esc(x[1])+'</strong></article>').join("");
    try{
      const data=await api().request("/api/me/notifications");
      const items=data.notifications||[];
      notificationsBox.innerHTML=items.length?'<button class="small-action" data-read-all>Tout marquer comme lu</button>'+items.map(n=>'<div class="feature-row"><div><b>'+esc(n.title)+'</b><small>'+esc(n.body)+'</small></div><time>'+new Date(n.created_at).toLocaleDateString("fr-FR")+'</time>'+(!n.read_at?'<button class="small-action" data-notification-read="'+esc(n.id)+'">Lu</button>':'')+'</div>').join(""):empty("Tu es à jour.");
    }catch(err){notificationsBox.innerHTML=empty("Notifications indisponibles : "+err.message);}
  }
  async function openMemberProfile(memberId){
    const detail=$("#publicProfileDetail");
    if(!detail)return;
    document.querySelector('[data-page="profile"]')?.click();
    detail.hidden=false;
    detail.innerHTML=empty("Chargement du profil…");
    try{
      const data=await api().request("/api/members/"+encodeURIComponent(memberId));
      const m=data.member||{},favorite=m.favorite_team;
      detail.innerHTML='<div class="panel-head"><div><div class="eyebrow">PROFIL PUBLIC RIFT</div><h3>'+esc(m.display_name||m.username||"Membre RIFT")+'</h3></div><button class="small-action" id="closePublicProfile">Fermer</button></div><div class="team-profile-member">'+(m.avatar_url?'<img src="'+esc(m.avatar_url)+'" alt="">':'<span class="team-member-avatar">'+esc((m.display_name||m.username||"?").slice(0,1).toUpperCase())+'</span>')+'<div><b>'+esc(m.display_name||m.username||"Membre RIFT")+'</b><small>@'+esc(m.username||"membre")+'</small></div></div><section class="team-profile-section"><h3>PRÉSENTATION</h3><p>'+esc(m.bio||"Ce membre n’a pas encore ajouté de présentation.")+'</p></section><section class="team-profile-section"><h3>ÉQUIPE FAVORITE</h3><p>'+(favorite?esc(favorite.name):"Aucune équipe favorite renseignée.")+'</p></section><section class="team-profile-section"><h3>ÉQUIPES</h3><div class="team-profile-roster">'+((m.teams||[]).map(t=>'<span class="count-pill">'+esc(t.name)+' · '+esc(t.role)+'</span>').join("")||'<p class="muted">Ce membre ne fait partie d’aucune équipe vérifiée.</p>')+'</div></section>';
      detail.scrollIntoView({behavior:"smooth",block:"start"});
    }catch(err){detail.innerHTML='<div class="panel-head"><h3>PROFIL INDISPONIBLE</h3><button class="small-action" id="closePublicProfile">Fermer</button></div>'+empty("Impossible de charger ce profil : "+err.message);}
  }
  async function news() {
    const data=await api().request("/api/news");
    $("#newsList").innerHTML=(data.news||[]).length?data.news.map(n=>'<article class="feature-row vertical"><div><small>'+new Date(n.published_at).toLocaleDateString("fr-FR")+'</small><h3>'+esc(n.title)+'</h3><p>'+esc(n.summary)+'</p></div></article>').join(""):empty("Aucune actualité publiée pour le moment.");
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
  async function renderRosterManagement(teams){
    const root=$("#rosterManagement");if(!root)return;
    const manageable=(teams||[]).filter(t=>["owner","captain","manager"].includes(t.role));
    if(!manageable.length){root.innerHTML=empty("Aucune équipe que tu peux gérer. Les propriétaires, capitaines et managers peuvent créer des rosters.");return;}
    const panels=await Promise.all(manageable.map(async team=>{
      let rosters=[];try{rosters=(await api().request("/api/teams/"+encodeURIComponent(team.id)+"/rosters")).rosters||[];}catch(err){return '<article class="feature-row vertical"><b>'+esc(team.name)+'</b>'+empty("Chargement impossible : "+err.message)+'</article>';}
      const rosterCards=rosters.map(r=>{
        const players=(r.players||[]).map(p=>'<span class="count-pill">'+esc(p)+'</span>').join("");
        return '<div class="feature-row vertical"><div class="feature-row"><b>'+esc(r.name)+'</b><button type="button" class="small-action" data-edit-roster="'+esc(r.id)+'" data-roster-name="'+esc(r.name)+'" data-roster-players="'+esc(JSON.stringify(r.players||[]))+'">Modifier</button></div><small>Version '+Number(r.version_number||0)+' · '+(r.players||[]).length+' joueur(s)</small><div class="team-profile-roster">'+players+'</div></div>';
      }).join("")||empty("Aucun roster pour cette équipe.");
      const editor='<form class="stack-form roster-editor" data-roster-editor data-team-id="'+esc(team.id)+'" hidden><label>Nom du roster</label><input name="roster_name" maxlength="40" placeholder="Ex. Roster A" required><label>Joueurs (8 maximum)</label><div data-player-fields><div class="roster-player-field"><input name="player" maxlength="48" placeholder="Pseudo du joueur" required><button type="button" class="small-action danger" data-remove-player>−</button></div></div><button type="button" class="small-action" data-add-player>+ Ajouter un joueur</button><div class="action-row"><button type="submit" class="primary-btn">Enregistrer</button><button type="button" class="small-action" data-cancel-editor>Annuler</button></div></form>';
      return '<article class="feature-row vertical roster-team" data-roster-team="'+esc(team.id)+'"><div class="panel-head"><div><b>'+esc(team.name)+'</b><small>Identifiant équipe : <code>'+esc(team.id)+'</code></small><small>Copie cet identifiant si un autre outil le demande.</small></div><button type="button" class="small-action" data-copy-team-id="'+esc(team.id)+'">Copier l’ID</button></div><div class="feature-list">'+rosterCards+'</div><button type="button" class="small-action" data-new-roster="'+esc(team.id)+'">+ Créer un roster</button>'+editor+'</article>';
    }));
    root.innerHTML=panels.join("");
  }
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
    const shopTeams=teams.filter(t=>["owner","manager"].includes(t.role));
    const shopSelect=$("#teamShopSelect");
    const previousShopTeam=shopSelect.value;
    shopSelect.innerHTML='<option value="">Choisir une équipe</option>'+shopTeams.map(t=>'<option value="'+esc(t.id)+'">'+esc(t.name)+'</option>').join("");
    const selectedShopTeam=shopTeams.some(t=>t.id===previousShopTeam)?previousShopTeam:(shopTeams[0]?.id||"");
    shopSelect.value=selectedShopTeam;
    await renderTeamShop(shop.items||[],selectedShopTeam);
    await renderRosterManagement(teams);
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

  function teamCosmeticPreview(item,team){
    const color=/^#[0-9a-fA-F]{6}$/.test(team.primary_color||"")?team.primary_color:"#7657FF";
    const logo=/^https:\/\//i.test(team.logo_url||"")?esc(team.logo_url):"";
    const name=esc(team.name||"ÉQUIPE"),v=item.variant_key||"crest",type=item.item_type;
    const mark=logo?'<image href="'+logo+'" x="76" y="76" width="88" height="88" preserveAspectRatio="xMidYMid meet"/>':'<text x="120" y="139" text-anchor="middle" fill="#fff" font-size="46" font-weight="900">'+name.slice(0,2)+'</text>';
    let art="",w=240,h=240;
    if(type==="banner"){
      w=640;h=180;
      const shapes={
        slash:'<path d="M0 145 L640 15 V180 H0Z" fill="'+color+'" opacity=".78"/>',
        arena:'<path d="M0 0 H640 V180 H0Z" fill="'+color+'" opacity=".25"/><path d="M0 150 Q320 -20 640 150" fill="none" stroke="'+color+'" stroke-width="26"/>',
        pulse:'<path d="M0 105 H130 L175 55 L235 145 L300 75 L355 105 H640" fill="none" stroke="'+color+'" stroke-width="18"/>',
        royal:'<path d="M0 180 L0 60 L120 100 L210 25 L320 100 L430 25 L520 100 L640 60 V180Z" fill="'+color+'" opacity=".75"/>'
      };
      art='<rect width="640" height="180" rx="22" fill="#101321"/>'+(shapes[v]||shapes.slash)+'<text x="32" y="72" fill="#fff" font-size="31" font-weight="900">'+name+'</text><text x="34" y="108" fill="#fff" opacity=".8" font-size="13">RIFT · TEAM IDENTITY</text><circle cx="545" cy="90" r="52" fill="#fff" fill-opacity=".12" stroke="#fff" stroke-opacity=".7" stroke-width="3"/>';
      if(logo)art+='<image href="'+logo+'" x="505" y="50" width="80" height="80" preserveAspectRatio="xMidYMid meet"/>';
    }else if(type==="frame"){
      const rings={
        orbit:'<circle cx="120" cy="120" r="91" fill="none" stroke="'+color+'" stroke-width="16"/><circle cx="120" cy="120" r="103" fill="none" stroke="#fff" stroke-width="3" stroke-dasharray="5 13"/>',
        circuit:'<rect x="28" y="28" width="184" height="184" rx="42" fill="none" stroke="'+color+'" stroke-width="15"/><path d="M28 75 H55 V48 M212 165 H185 V192" fill="none" stroke="#fff" stroke-width="7"/>',
        crown:'<path d="M25 80 L65 112 L85 45 L120 100 L155 45 L175 112 L215 80 L195 205 H45Z" fill="none" stroke="'+color+'" stroke-width="14" stroke-linejoin="round"/>',
        prism:'<path d="M120 15 L225 75 L190 195 L50 195 L15 75Z" fill="none" stroke="'+color+'" stroke-width="15"/><path d="M120 15 L120 225 M15 75 L225 75" stroke="#fff" stroke-opacity=".65" stroke-width="3"/>'
      };
      art='<rect width="240" height="240" rx="32" fill="#151827"/>'+(rings[v]||rings.orbit)+'<circle cx="120" cy="120" r="59" fill="#24283a"/>'+mark;
    }else{
      const emblems={
        crest:'<path d="M120 18 L205 55 L190 160 L120 220 L50 160 L35 55Z"/>',
        shield:'<path d="M35 30 H205 V125 Q190 190 120 222 Q50 190 35 125Z"/>',
        hex:'<path d="M65 20 H175 L225 120 L175 220 H65 L15 120Z"/>',
        star:'<path d="M120 12 L147 82 L222 86 L164 135 L183 211 L120 170 L57 211 L76 135 L18 86 L93 82Z"/>'
      };
      art='<rect width="240" height="240" rx="30" fill="#111525"/>'+(emblems[v]||emblems.crest).replace("/>"," fill=\""+color+"\" stroke=\"#fff\" stroke-width=\"5\"/>")+mark;
    }
    return "data:image/svg+xml;charset=utf-8,"+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 '+w+' '+h+'">'+art+'</svg>');
  }
  async function renderTeamShop(items,teamId){
    const grid=$("#teamShopGrid");if(!grid)return;
    if(!teamId){grid.innerHTML=empty("Choisis une équipe que tu gères pour accéder à sa boutique.");return;}
    try{
      const [data,catalog,mine]=await Promise.all([api().request("/api/teams/"+encodeURIComponent(teamId)+"/inventory"),api().request("/api/teams/"+encodeURIComponent(teamId)+"/cosmetics"),api().request("/api/me/teams")]);
      const owned=new Map((data.inventory||[]).map(item=>[item.id,item]));
      const team=(mine.teams||[]).find(t=>t.id===teamId);
      if(!team){grid.innerHTML=empty("Cette équipe n’est pas accessible.");return;}
      const products=catalog.items||[];
      grid.innerHTML='<div class="feature-row"><b>Solde de l’équipe</b><strong>'+Number(team.team_points||0)+' points</strong></div><p class="muted">12 créations exclusives générées automatiquement (4 badges, 4 bannières et 4 cadres), personnalisées avec le logo et la couleur de '+esc(team.name)+'.</p>'+products.map(item=>'<article class="reward-card"><img src="'+teamCosmeticPreview(item,team)+'" alt="'+esc(item.name)+' personnalisé pour '+esc(team.name)+'" loading="lazy" style="display:block;width:100%;max-height:180px;object-fit:contain;border-radius:12px;margin-bottom:12px;background:#101321"><small>'+esc(item.item_type)+'</small><h3>'+esc(item.name)+'</h3><p>'+esc(item.description)+'</p><b>'+Number(item.cost_points)+' points équipe</b>'+(owned.has(item.id)?(owned.get(item.id).equipped_at?'<p>Équipé</p>':'<button class="small-action" data-team-equip="'+esc(item.id)+'" data-team-id="'+esc(teamId)+'">Équiper</button>'):'<button class="small-action" data-team-buy="'+esc(item.id)+'" data-team-id="'+esc(teamId)+'">Acheter</button>')+'</article>').join("");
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
    const [overview,teams,results,reports,audit,duplicates]=await Promise.all([api().request("/api/admin/overview"),api().request("/api/admin/teams"),api().request("/api/admin/results"),api().request("/api/admin/reports"),api().request("/api/admin/audit"),api().request("/api/admin/duplicates")]);
    $("#adminOverview").innerHTML=[["ÉQUIPES",overview.teams],["MATCHS",overview.matches],["RÉSULTATS À VALIDER",overview.pending_results],["SIGNALEMENTS",overview.open_reports],["UTILISATEURS",overview.users]].map(x=>'<article class="stat-card"><small>'+x[0]+'</small><strong>'+x[1]+'</strong></article>').join("");
    $("#pendingTeams").innerHTML=(teams.teams||[]).map(t=>'<div class="feature-row vertical"><div style="display:flex;align-items:center;gap:14px">' +(t.logo_url?'<img src="'+esc(t.logo_url)+'" alt="Logo '+esc(t.name)+'" style="width:64px;height:64px;object-fit:contain;border-radius:12px;background:#171923;padding:6px">' :'<div style="width:64px;height:64px;display:grid;place-items:center;border-radius:12px;background:#171923;color:#aaa;font-weight:700">RIFT</div>')+'<div><b>'+esc(t.name)+'</b><small style="display:block">Créée par '+esc(t.creator)+'</small></div></div><div class="action-row"><button class="small-action" data-verify="'+esc(t.id)+'" data-status="verified">Vérifier</button><button class="small-action danger" data-verify="'+esc(t.id)+'" data-status="rejected">Refuser</button></div></div>').join("")||empty("Aucune équipe en attente.");
    $("#pendingResults").innerHTML=(results.results||[]).map(r=>'<div class="feature-row vertical"><b>'+esc(r.team_a_name)+' '+r.team_a_score+' – '+r.team_b_score+' '+esc(r.team_b_name)+'</b><small>'+esc(r.format)+' · Match '+esc(r.match_id)+' · Résultat '+esc(r.id)+'</small><div class="action-row"><button class="small-action" data-validate="'+esc(r.id)+'">Valider</button><button class="small-action danger" data-reject="'+esc(r.id)+'">Refuser</button><button class="small-action danger" data-delete-result="'+esc(r.id)+'">Supprimer le résultat</button></div></div>').join("")||empty("Aucun résultat en attente.");
    $("#adminDuplicates").innerHTML=(duplicates.duplicates||[]).map(d=>'<div class="feature-row vertical"><b>'+esc(d.team_a_name)+' vs '+esc(d.team_b_name)+'</b><small>'+new Date(d.scheduled_at).toLocaleString("fr-FR")+' · '+esc(d.format)+'</small><small>Match A : '+esc(d.match_a)+(d.result_a?' · résultat '+esc(d.result_a)+' ('+d.score_a1+'–'+d.score_b1+')':' · sans résultat')+'</small><small>Match B : '+esc(d.match_b)+(d.result_b?' · résultat '+esc(d.result_b)+' ('+d.score_a2+'–'+d.score_b2+')':' · sans résultat')+'</small><div class="action-row"><button class="small-action danger" data-delete-match="'+esc(d.match_a)+'">Supprimer match A</button><button class="small-action danger" data-delete-match="'+esc(d.match_b)+'">Supprimer match B</button>'+(d.result_a?'<button class="small-action danger" data-delete-result="'+esc(d.result_a)+'">Supprimer résultat A</button>':'')+(d.result_b?'<button class="small-action danger" data-delete-result="'+esc(d.result_b)+'">Supprimer résultat B</button>':'')+'</div></div>').join("")||empty("Aucun doublon détecté.");
    $("#adminReports").innerHTML=(reports.reports||[]).map(r=>'<div class="feature-row vertical"><b>'+esc(r.target_type)+' · '+esc(r.target_id)+'</b><p>'+esc(r.reason)+'</p><button class="small-action" data-report-resolve="'+esc(r.id)+'">Clôturer</button></div>').join("")||empty("Aucun signalement ouvert.");
    $("#auditLog").innerHTML=(audit.events||[]).map(a=>'<div class="feature-row"><div><b>'+esc(a.action)+' · '+esc(a.entity_type)+'</b><small>'+esc(a.actor||"Système")+': '+esc(a.entity_id)+'</small></div><time>'+new Date(a.created_at).toLocaleString("fr-FR")+'</time></div>').join("")||empty("Aucune action enregistrée.");
  }
  async function refresh() {
    if(!api()?.ready)return;
    const me=await api().request("/api/me").catch(()=>({user:null,is_admin:false}));
    $("#adminNav").hidden=!me.is_admin;
    const jobs=[profile(),news(),community(),teamWorkspace()];
    const results=await Promise.allSettled(jobs);
    results.forEach((result,index)=>{if(result.status==="rejected")say(["Profil","Actualités","Communauté","Espace équipe"][index]+" : chargement impossible.");});
    if(me.is_admin)await admin().catch(()=>say("Administration indisponible."));
  }
  document.addEventListener("keydown",e=>{if((e.key==="Enter"||e.key===" ")&&e.target.matches("[data-team]")){e.preventDefault();e.target.click();}});
  document.addEventListener("click",async e=>{
    const deleteMatch=e.target.closest("[data-delete-match]"),deleteResult=e.target.closest("[data-delete-result]");
    if(deleteMatch){if(!confirm("Supprimer définitivement ce match et son résultat associé ?"))return;try{await api().request("/api/admin/matches/"+encodeURIComponent(deleteMatch.dataset.deleteMatch),{method:"DELETE"});say("Match supprimé.");await admin();}catch(err){say("Suppression impossible : "+err.message);}return;}
    if(deleteResult){if(!confirm("Supprimer définitivement ce résultat ?"))return;try{await api().request("/api/admin/results/"+encodeURIComponent(deleteResult.dataset.deleteResult),{method:"DELETE"});say("Résultat supprimé.");await admin();}catch(err){say("Suppression impossible : "+err.message);}return;}
    const verify=e.target.closest("[data-verify]"),validate=e.target.closest("[data-validate]"),accept=e.target.closest("[data-friend-accept]"),report=e.target.closest("[data-report-resolve]"),duelAccept=e.target.closest("[data-duel-accept]"),reaction=e.target.closest("[data-react]"),reject=e.target.closest("[data-reject]"),readNotification=e.target.closest("[data-notification-read]"),readAll=e.target.closest("[data-read-all]");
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
        const cosmeticHtml=cosmetics.length?cosmetics.map(c=>'<span class="team-cosmetic '+esc(c.item_type)+'"><img src="'+teamCosmeticPreview(c,team)+'" alt="'+esc(c.name)+'" style="width:76px;height:76px;object-fit:contain;vertical-align:middle"><b>'+esc(c.name)+'</b><small>'+esc(c.description||"")+'</small></span>').join(""):'<p class="muted">Aucune personnalisation équipée pour le moment.</p>';
        detail.hidden=false;
        detail.innerHTML='<div class="team-profile-banner" style="--team-accent:'+esc(color)+'"><div class="team-profile-top"><span class="eyebrow">RIFT · ÉQUIPE VÉRIFIÉE</span><button class="small-action" id="closeTeamDetail">Fermer</button></div><div class="team-profile-identity">'+(team.logo_url?'<img class="team-profile-logo" src="'+esc(team.logo_url)+'" alt="Logo '+esc(team.name)+'">':'<div class="team-profile-logo team-profile-placeholder">'+esc((team.name||"R").slice(0,2).toUpperCase())+'</div>')+'<div><h2>'+esc(team.name)+'</h2><p>'+esc(team.slug||"Équipe RIFT")+'</p></div></div><div class="team-profile-cosmetics">'+cosmeticHtml+'</div></div><div class="team-profile-stats"><div><b>'+Number(team.points||0)+'</b><small>POINTS CLASSEMENT</small></div><div><b>'+Number(team.team_points||0)+'</b><small>POINTS BOUTIQUE</small></div><div><b>'+(team.elo==null?'—':Number(team.elo))+'</b><small>ELO</small></div><div><b>'+Number(team.wins||0)+' / '+Number(team.played||0)+'</b><small>VICTOIRES / MATCHS</small></div><div><b>'+Number(team.player_count||members.length)+'</b><small>MEMBRES</small></div></div><section class="team-profile-section"><div class="panel-head"><h3>RESPONSABLES</h3></div><div class="team-profile-members">'+(leaders.map(m=>'<div class="team-profile-member">'+(m.avatar_url?'<img src="'+esc(m.avatar_url)+'" alt="">':'<span class="team-member-avatar">'+esc((m.display_name||m.username||"?").slice(0,1).toUpperCase())+'</span>')+'<div><b>'+esc(m.display_name||m.username)+'</b><small>'+ (m.role==="owner"?"Propriétaire":"Manager")+'</small></div></div>').join("")||'<p class="muted">Aucun responsable renseigné.</p>')+'</div></section><section class="team-profile-section"><div class="panel-head"><h3>ROSTERS</h3></div>'+(data?.rosters?.length?data.rosters.map(r=>'<div class="feature-row vertical"><b>'+esc(r.name)+'</b><small>Version '+Number(r.version_number||0)+'</small><div class="team-profile-roster">'+(r.players||[]).map(p=>'<span class="count-pill">'+esc(p)+'</span>').join("")+'</div></div>').join(""):'<div class="team-profile-roster">'+((data?.roster||[]).map(p=>'<span class="count-pill">'+esc(p.player_tag)+'</span>').join("")||'<p class="muted">Aucun roster publié.</p>')+'</div>')+'</section><section class="team-profile-section"><div class="panel-head"><h3>DERNIERS MATCHS</h3></div>'+((data?.matches||[]).map(m=>'<div class="feature-row"><b>'+esc(m.team_a_name)+' '+(m.team_a_score??"—")+' – '+(m.team_b_score??"—")+' '+esc(m.team_b_name)+'</b><small>'+esc(m.format)+' · '+new Date(m.scheduled_at).toLocaleString("fr-FR")+'</small></div>').join("")||'<p class="muted">Aucun match enregistré.</p>')+'</section>';
        detail.scrollIntoView({behavior:"smooth",block:"start"});
      }}catch(err){say("Fiche équipe indisponible.");}}

    if(e.target.id==="closePublicProfile"){$("#publicProfileDetail").hidden=true;return;}
    if(e.target.closest("[data-open-member]")){await openMemberProfile(e.target.closest("[data-open-member]").dataset.openMember);return;}
    if(e.target.id==="closeTeamDetail"){$("#teamDetail").hidden=true;return;}
    if(e.target.id==="deleteAccount"){if(!window.confirm("Supprimer ton compte RIFT et anonymiser tes données personnelles ? Cette action est irréversible."))return;try{await api().request("/api/me",{method:"DELETE"});location.reload();}catch(err){say("Suppression impossible : "+err.message);}return;}
    try{
      if(teamBuy){await api().request("/api/teams/"+encodeURIComponent(teamBuy.dataset.teamId)+"/shop/purchase",{method:"POST",body:JSON.stringify({item_id:teamBuy.dataset.teamBuy})});say("Personnalisation achetée.");const shop=await api().request("/api/team-shop");await renderTeamShop(shop.items||[],$("#teamShopSelect").value);}
      if(teamEquip){await api().request("/api/teams/"+encodeURIComponent(teamEquip.dataset.teamId)+"/shop/equip",{method:"POST",body:JSON.stringify({item_id:teamEquip.dataset.teamEquip})});say("Personnalisation équipée.");const shop=await api().request("/api/team-shop");await renderTeamShop(shop.items||[],$("#teamShopSelect").value);}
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
  document.addEventListener("click",async e=>{
    const copy=e.target.closest("[data-copy-team-id]"),create=e.target.closest("[data-new-roster]"),edit=e.target.closest("[data-edit-roster]"),add=e.target.closest("[data-add-player]"),remove=e.target.closest("[data-remove-player]"),cancel=e.target.closest("[data-cancel-editor]");
    if(copy){try{await navigator.clipboard.writeText(copy.dataset.copyTeamId);say("Identifiant de l'équipe copié.");}catch{say("Copie impossible sur cet appareil.");}return;}
    if(create){const form=create.closest(".roster-team").querySelector("[data-roster-editor]");form.hidden=false;form.dataset.rosterId="";form.reset();form.querySelector("[data-player-fields]").innerHTML='<div class="roster-player-field"><input name="player" maxlength="48" placeholder="Pseudo du joueur" required><button type="button" class="small-action danger" data-remove-player>−</button></div>';return;}
    if(edit){const form=edit.closest(".roster-team").querySelector("[data-roster-editor]");form.hidden=false;form.dataset.rosterId=edit.dataset.editRoster;form.querySelector('[name="roster_name"]').value=edit.dataset.rosterName||"";const players=JSON.parse(edit.dataset.rosterPlayers||"[]");form.querySelector("[data-player-fields]").innerHTML=(players.length?players:[""]).map(p=>'<div class="roster-player-field"><input name="player" maxlength="48" placeholder="Pseudo du joueur" value="'+esc(p)+'" required><button type="button" class="small-action danger" data-remove-player>−</button></div>').join("");return;}
    if(add){const fields=add.closest("[data-roster-editor]").querySelector("[data-player-fields]");if(fields.querySelectorAll('input[name="player"]').length>=8){say("8 joueurs maximum par roster.");return;}const row=document.createElement("div");row.className="roster-player-field";row.innerHTML='<input name="player" maxlength="48" placeholder="Pseudo du joueur" required><button type="button" class="small-action danger" data-remove-player>−</button>';fields.append(row);return;}
    if(remove){const fields=remove.closest("[data-player-fields]");if(fields.querySelectorAll('input[name="player"]').length<=1){say("Garde au moins un joueur.");return;}remove.closest(".roster-player-field").remove();return;}
    if(cancel){cancel.closest("[data-roster-editor]").hidden=true;return;}
  });
  document.addEventListener("submit",async e=>{
    const form=e.target.closest("[data-roster-editor]");if(!form)return;e.preventDefault();
    const rosterId=form.dataset.rosterId||"",teamId=form.dataset.teamId,name=form.querySelector('[name="roster_name"]').value.trim(),players=[...form.querySelectorAll('input[name="player"]')].map(x=>x.value.trim()).filter(Boolean);
    try{
      if(rosterId){await api().request("/api/rosters/"+encodeURIComponent(rosterId),{method:"PATCH",body:JSON.stringify({name})});await api().request("/api/rosters/"+encodeURIComponent(rosterId)+"/versions",{method:"POST",body:JSON.stringify({players})});say("Roster modifié.");}
      else{await api().request("/api/teams/"+encodeURIComponent(teamId)+"/rosters",{method:"POST",body:JSON.stringify({name,players})});say("Roster créé.");}
      await teamWorkspace();
    }catch(err){const messages={roster_name_exists:"Ce nom existe déjà dans cette équipe.",invalid_roster_name:"Le nom doit contenir 1 à 40 caractères.",invalid_roster_players:"Il faut entre 1 et 8 joueurs.",invalid_player_tag:"Un pseudo contient des caractères non acceptés.",team_manager_required:"Tu n'as pas les droits pour gérer les rosters."};say(messages[err.message]||"Enregistrement impossible : "+err.message);}
  });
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
  $("#duelForm")?.addEventListener("submit",async e=>{e.preventDefault();try{await api().request("/api/me/duels",{method:"POST",body:JSON.stringify({opponent_id:$("#duelOpponent").value.trim()})});$("#duelOpponent").value="";say("Défi envoyé.");await community();}catch(err){say("Défi impossible : "+err.message);}});
  $("#commentForm")?.addEventListener("submit",async e=>{e.preventDefault();try{await api().request("/api/matches/"+encodeURIComponent($("#communityMatch").value)+"/comments",{method:"POST",body:JSON.stringify({body:$("#communityComment").value.trim()})});$("#communityComment").value="";say("Commentaire publié.");await loadComments();}catch(err){say("Commentaire impossible : "+err.message);}});
  $("#communityMatch")?.addEventListener("change",loadComments);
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
      (data.members||[]).forEach(m=>rows.push({type:"profile",id:m.id,label:m.display_name||m.username,kind:"Membre"}));
      box.innerHTML=rows.length?rows.map(x=>'<button class="search-result" data-search-page="'+esc(x.type)+'" data-search-id="'+esc(x.id)+'"><small>'+esc(x.kind)+'</small><b>'+esc(x.label)+'</b></button>').join(""):empty("Aucun résultat.");box.hidden=false;
    }catch{box.hidden=true;}},180);
  });
  document.addEventListener("click",e=>{const result=e.target.closest("[data-search-page]");if(!result)return;const page=result.dataset.searchPage;if(page==="profile"){openMemberProfile(result.dataset.searchId);}else{document.querySelector("[data-page=\""+page+"\"]")?.click();if(page==="teams"){const card=document.querySelector('[data-team="'+CSS.escape(result.dataset.searchId)+'"]');card?.click();}}$("#searchResults").hidden=true;});
})();