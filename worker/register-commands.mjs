const token=process.env.DISCORD_BOT_TOKEN;
const appId=process.env.DISCORD_APPLICATION_ID;
if(!token||!appId)throw new Error("DISCORD_BOT_TOKEN et DISCORD_APPLICATION_ID sont requis dans l'environnement.");
const commands=[
 {name:"inscrire-equipe",description:"Demander l'inscription d'une équipe RIFT"},
 {name:"modifier-equipe",description:"Modifier le nom ou le logo de ton équipe"},
 {name:"modifier-roster",description:"Publier une nouvelle version du roster"},
 {name:"nouveau-match",description:"Publier un match depuis une équipe vérifiée"},
 {name:"resultat-match",description:"Soumettre le résultat d'un match à validation"},
 {name:"verifier-equipe",description:"Valider ou refuser une inscription (admin)",options:[
   {name:"team_id",description:"Identifiant de l'équipe",type:3,required:true},
   {name:"status",description:"Décision",type:3,required:true,choices:[{name:"Vérifier",value:"verified"},{name:"Refuser",value:"rejected"}]}
 ]},
 {name:"valider-resultat",description:"Valider un résultat officiel (admin)",options:[
   {name:"result_id",description:"Identifiant du résultat soumis",type:3,required:true}
 ]}
];
const response=await fetch(`https://discord.com/api/v10/applications/${appId}/commands`,{method:"PUT",headers:{"Authorization":`Bot ${token}`,"Content-Type":"application/json"},body:JSON.stringify(commands)});
if(!response.ok)throw new Error(`Discord API ${response.status}: ${await response.text()}`);
console.log("Commandes RIFT enregistrées :",commands.map(c=>c.name).join(", "));
