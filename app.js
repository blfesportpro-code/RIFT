const teams=[
 {id:'nova',name:'NOVA Esports',tag:'NOVA',color:'linear-gradient(135deg,#7c5cff,#3e2a9c)',points:42,elo:1648,m:16,w:14,d:2,diff:24,form:'WWWWW'},
 {id:'orbit',name:'Orbit Gaming',tag:'OG',color:'linear-gradient(135deg,#29b9cf,#17617b)',points:36,elo:1582,m:16,w:12,d:4,diff:15,form:'WWLWW'},
 {id:'vortex',name:'Vortex',tag:'VX',color:'linear-gradient(135deg,#ed8c48,#8f3c27)',points:33,elo:1541,m:16,w:11,d:5,diff:11,form:'WLWWW'},
 {id:'zenith',name:'Zenith Club',tag:'ZEN',color:'linear-gradient(135deg,#55b98c,#20634f)',points:30,elo:1510,m:16,w:10,d:6,diff:8,form:'LWWLW'},
 {id:'eclipse',name:'Eclipse',tag:'ECL',color:'linear-gradient(135deg,#8b91a8,#41465d)',points:27,elo:1472,m:16,w:9,d:7,diff:3,form:'WWLLW'},
 {id:'phoenix',name:'Phoenix RL',tag:'PHX',color:'linear-gradient(135deg,#e65c75,#8c2443)',points:24,elo:1433,m:16,w:8,d:8,diff:-2,form:'LWLWL'}
];
const matches=[
 {id:1,a:'nova',b:'orbit',startAt:'2026-12-19T20:00:00+01:00',event:'RIFT COMMUNITY SERIES',format:'BO5',votes:[68,32],popular:240},
 {id:2,a:'vortex',b:'zenith',startAt:'2026-12-20T18:30:00+01:00',event:'OPEN QUALIFIER',format:'BO7',votes:[44,56],popular:182},
 {id:3,a:'eclipse',b:'phoenix',startAt:'2026-12-20T21:00:00+01:00',event:'COMMUNITY CUP',format:'BO5',votes:[73,27],popular:156},
 {id:4,a:'orbit',b:'vortex',startAt:'2026-12-22T19:00:00+01:00',event:'RIFT COMMUNITY SERIES',format:'BO3',votes:[51,49],popular:119}
];
let activeFilter='all',rankMode='points',predictions={};
try{predictions=JSON.parse(localStorage.getItem('rift-picks')||'{}');if(!predictions||typeof predictions!=='object'||Array.isArray(predictions))predictions={}}catch{predictions={}}
window.RIFT_DATA={teams,matches,predictions};
const $=s=>document.querySelector(s); const qsa=s=>Array.from(document.querySelectorAll(s));
const team=id=>teams.find(t=>t.id===id);
const escHTML=value=>String(value??"").split("&").join("&amp;").split("<").join("&lt;").split(">").join("&gt;").split('"').join("&quot;").split("'").join("&#39;");
function logo(t){return `<span class="team-logo" style="background:${t.color}" aria-hidden="true">${t.logo_url?`<img src="${escHTML(t.logo_url)}" alt="">`:t.tag}</span>`}
function matchStatus(m){if(m.status==='live')return 'live';if(m.status==='done'||m.status==='completed')return 'done';return Date.now()>=new Date(m.startAt).getTime()?'closed':'open'}
function matchDate(m){const d=new Date(m.startAt);return new Intl.DateTimeFormat('fr-FR',{day:'2-digit',month:'short'}).format(d)+' · '+new Intl.DateTimeFormat('fr-FR',{hour:'2-digit',minute:'2-digit'}).format(d)}
function toast(msg){const el=$('#toast');el.textContent=msg;el.classList.add('show');clearTimeout(window.toastTimer);window.toastTimer=setTimeout(()=>el.classList.remove('show'),2600)}
function renderHome(){
 $('#homeMatches').innerHTML=[...matches].sort((a,b)=>new Date(a.startAt)-new Date(b.startAt)).slice(0,3).map(m=>{let a=team(m.a),b=team(m.b);return `<div class="match-row"><div class="team-inline">${logo(a)}<b>${escHTML(a.name)}</b></div><div class="vs">VS</div><div class="team-inline right"><b>${escHTML(b.name)}</b>${logo(b)}</div><div class="match-time"><b>${matchDate(m).split(' · ')[1]}</b>${matchDate(m).split(' · ')[0]}</div></div>`}).join('');
 $('#homeRanking').innerHTML=teams.slice(0,4).map((t,i)=>`<div class="rank-mini-row"><span class="rank-num">${String(i+1).padStart(2,'0')}</span><div><b>${escHTML(t.name)}</b><small>${t.w} V · ${t.d} D</small></div><span class="rank-points">${t.points} pts</span></div>`).join('');
 $('#featuredTeams').innerHTML=teams.slice(0,3).map(t=>`<div class="featured-team">${logo(t)}<div><b>${escHTML(t.name)}</b><small>${t.elo} ELO</small></div></div>`).join('');
}
function renderMatches(){
 let list=[...matches].filter(m=>activeFilter==='all'||(activeFilter==='open'&&matchStatus(m)==='open')||(activeFilter==='live'&&matchStatus(m)==='live')||(activeFilter==='done'&&matchStatus(m)==='done'));
 if($('#matchSort')?.value==='popular')list.sort((a,b)=>b.popular-a.popular);else list.sort((a,b)=>new Date(a.startAt)-new Date(b.startAt));
 $('#allMatches').innerHTML=list.length?list.map(m=>{let a=team(m.a),b=team(m.b),pick=predictions[m.id],status=matchStatus(m);return `<article class="match-card"><div class="match-card-top"><span>${escHTML(m.event)}</span><span class="match-state">${status==='open'?'● PRONOSTICS OUVERTS':status==='live'?'● EN DIRECT':status==='done'?'TERMINÉ':'PRONOSTICS FERMÉS'}</span></div><div class="match-versus"><div class="match-side">${logo(a)}<b>${escHTML(a.name)}</b><small>${a.elo} ELO</small></div><div class="versus-large">VS</div><div class="match-side">${logo(b)}<b>${escHTML(b.name)}</b><small>${b.elo} ELO</small></div></div><div class="vote-label"><span>${escHTML(a.name)} · ${m.votes[0]}%</span><span>${m.votes[1]}% · ${escHTML(b.name)}</span></div><div class="vote-bar"><span class="vote-a" style="width:${m.votes[0]}%"></span><span class="vote-b"></span></div><div class="pick-row"><button class="pick-btn ${pick===a.id?'selected':''}" data-pick="${m.id}" data-team="${a.id}" ${status!=='open'?'disabled':''}>Victoire ${escHTML(a.tag)}</button><button class="pick-btn ${pick===b.id?'selected':''}" data-pick="${m.id}" data-team="${b.id}" ${status!=='open'?'disabled':''}>Victoire ${escHTML(b.tag)}</button></div><div class="card-foot"><span>${matchDate(m)}${m.score?' · '+m.score.join('–'):''}</span><span>${m.format} · ${m.popular} pronostics</span></div></article>`}).join(''):'<div class="empty-state"><h3>AUCUN MATCH DANS CETTE CATÉGORIE</h3><p>Reviens bientôt pour découvrir les prochaines rencontres.</p></div>';
 $('[data-pick]').forEach(btn=>btn.addEventListener('click',async()=>{const match=matches.find(m=>String(m.id)===btn.dataset.pick);if(!match||matchStatus(match)!=='open'){toast('Les pronostics de ce match sont fermés.');renderMatches();return;}if(window.RIFT_API?.ready){try{await window.RIFT_API.savePrediction(btn.dataset.pick,btn.dataset.team);predictions[btn.dataset.pick]=btn.dataset.team;toast('Pronostic enregistré sur ton compte RIFT.');renderMatches();return;}catch(e){toast(e.message==='authentication_required'?'Connecte-toi avec Discord pour pronostiquer.':e.message==='predictions_closed'?'Les pronostics sont fermés.':'Impossible d’enregistrer le pronostic.');return;}}predictions[btn.dataset.pick]=btn.dataset.team;try{localStorage.setItem('rift-picks',JSON.stringify(predictions));toast('Pronostic enregistré sur cet appareil (démo).')}catch{toast('Stockage indisponible : pronostic non conservé.')}renderMatches()}));
}
function renderTeams(){
 let q=($('#teamSearch')?.value||'').toLowerCase(),list=teams.filter(t=>t.name.toLowerCase().includes(q));
 let sort=$('#teamSort')?.value||'rank';list.sort((a,b)=>sort==='name'?a.name.localeCompare(b.name):sort==='elo'?b.elo-a.elo:b.points-a.points);
 $('#teamsGrid').innerHTML=list.map(t=>`<article class="team-card" data-team="${t.id}" tabindex="0" role="button" aria-label="Voir le détail de ${escHTML(t.name)}">${logo(t)}<div><b>${escHTML(t.name)}</b><small>${t.w} victoires · ${t.d} défaites</small></div><div class="team-elo">${t.elo}<small>ELO</small></div></article>`).join('')||'<div class="empty-state">Aucune équipe trouvée.</div>';
}
function renderRanking(){
 let sorted=[...teams].sort((a,b)=>rankMode==='points'?b.points-a.points:b.elo-a.elo);
 $('#rankingTitle').textContent=rankMode==='points'?'CLASSEMENT GÉNÉRAL':'CLASSEMENT ELO';
 $('#scoreHead').textContent=rankMode==='points'?'POINTS':'ELO';
 $('#rankingBody').innerHTML=sorted.map((t,i)=>`<tr><td>${String(i+1).padStart(2,'0')}</td><td><div class="table-team">${logo(t)}<b>${escHTML(t.name)}</b></div></td><td>${t.m}</td><td>${t.w}</td><td>${t.d}</td><td>${t.diff>0?'+':''}${t.diff}</td><td class="score-cell">${rankMode==='points'?t.points+' pts':t.elo}</td></tr>`).join('');
}
function navigate(page){
 qsa('.page').forEach(p=>p.classList.toggle('active',p.id==='page-'+page));
 qsa('.nav-link').forEach(b=>b.classList.toggle('active',b.dataset.page===page));
 const labels={home:"Vue d'ensemble",matches:'Matchs & pronostics',teams:'Équipes',rankings:'Classements',news:'Actualités',community:'Communauté',profile:'Mon profil',rewards:'Récompenses',admin:'Administration'};
 $('#crumb').textContent=labels[page]||'Accueil';$('#sidebar').classList.remove('open');window.scrollTo({top:0,behavior:'smooth'});
 if(page==='matches')renderMatches();if(page==='teams')renderTeams();if(page==='rankings')renderRanking();
}
qsa('[data-page]').forEach(b=>b.addEventListener('click',()=>navigate(b.dataset.page)));
qsa('[data-go]').forEach(b=>b.addEventListener('click',()=>navigate(b.dataset.go)));
qsa('[data-filter]').forEach(b=>b.addEventListener('click',()=>{activeFilter=b.dataset.filter;qsa('[data-filter]').forEach(x=>x.classList.toggle('active',x===b));renderMatches()}));
qsa('[data-rank]').forEach(b=>b.addEventListener('click',()=>{rankMode=b.dataset.rank;qsa('[data-rank]').forEach(x=>x.classList.toggle('active',x===b));renderRanking()}));
$('#rankingPeriod')?.addEventListener('change',async e=>{if(!window.RIFT_API?.ready)return;try{const data=await window.RIFT_API.request('/api/rankings/teams?period='+encodeURIComponent(e.target.value));const byId=new Map(data.teams.map(t=>[t.id,t]));teams.forEach(t=>{const r=byId.get(t.id)||{};t.points=Number(r.points||0);t.elo=Number(r.elo||1500);t.m=Number(r.played||0);t.w=Number(r.wins||0);t.d=Number(r.losses||0);t.diff=Number(r.diff||0)});renderRanking()}catch{toast('Classement indisponible.')}});
$('#matchSort').addEventListener('change',renderMatches);$('#teamSearch').addEventListener('input',renderTeams);$('#teamSort').addEventListener('change',renderTeams);
$('#themeToggle').addEventListener('click',()=>{
 const light=document.body.classList.toggle('light');
 $('#themeToggle').setAttribute('aria-pressed',String(light));
 try{localStorage.setItem('rift-theme',light?'light':'dark')}catch{}
});
try{if(localStorage.getItem('rift-theme')==='light')document.body.classList.add('light')}catch{}
$('#themeToggle').setAttribute('aria-pressed',String(document.body.classList.contains('light')));
$('#mobileMenu').addEventListener('click',()=>{
 const open=$('#sidebar').classList.toggle('open');
 $('#mobileMenu').setAttribute('aria-expanded',String(open));
 $('#mobileMenu').setAttribute('aria-label',open?'Fermer le menu':'Ouvrir le menu');
});
document.addEventListener('click',e=>{
 if($('#sidebar').classList.contains('open')&&!$('#sidebar').contains(e.target)&&!$('#mobileMenu').contains(e.target)){
  $('#sidebar').classList.remove('open');$('#mobileMenu').setAttribute('aria-expanded','false');
  $('#mobileMenu').setAttribute('aria-label','Ouvrir le menu');
 }
});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'){
  $('#sidebar').classList.remove('open');$('#mobileMenu').setAttribute('aria-expanded','false');
  $('#mobileMenu').setAttribute('aria-label','Ouvrir le menu');
  if(document.activeElement===$('#globalSearch')){$('#globalSearch').value='';$('#teamSearch').value='';renderTeams()}
 }
});
$('.brand').addEventListener('click',e=>{e.preventDefault();navigate('home')});
$('#discordCommunity')?.addEventListener('click',e=>{e.preventDefault();const invite=window.RIFT_CONFIG?.discordInvite||'';if(invite&&!invite.includes('REPLACE_WITH_INVITE'))location.href=invite;else toast('Le lien du serveur Discord sera ajouté dans config.js.');});
$('#loginBtn').addEventListener('click',async()=>{if(window.RIFT_API?.ready){if(window.RIFT_API.user){await window.RIFT_API.logout()}else window.RIFT_API.login()}else toast('Connexion Discord en attente de configuration du Worker.');});
$('#profileLogin').addEventListener('click',()=>window.RIFT_API?.ready?window.RIFT_API.login():toast('Connexion Discord en attente de configuration du Worker.'));
$('#globalSearch').addEventListener('input',e=>{
 const q=e.target.value.trim();
 if(!$('#page-teams').classList.contains('active'))navigate('teams');
 $('#teamSearch').value=q;renderTeams();
});
document.addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();$('#globalSearch').focus()}});
if('serviceWorker' in navigator && location.protocol!=='file:')window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
renderHome();renderMatches();renderTeams();renderRanking();
if(window.RIFT_API?.ready){window.RIFT_API.sync().then(()=>{renderHome();renderMatches();renderTeams();renderRanking();window.dispatchEvent(new Event('rift:ready'));}).catch(()=>toast('API RIFT indisponible : affichage de démonstration conservé.'));}
