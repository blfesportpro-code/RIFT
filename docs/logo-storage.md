# Stockage des logos d'équipe

Les logos envoyés dans les formulaires Discord RIFT sont copiés dans Cloudflare R2. Le site utilise ensuite une URL stable servie par le Worker RIFT ; il ne dépend donc pas du lien temporaire de la pièce jointe Discord.

## Configuration Cloudflare requise

1. Dans Cloudflare Dashboard, ouvre **R2 Object Storage**.
2. Crée un bucket nommé exactement `rift-assets`.
3. Ouvre **Workers & Pages** puis le Worker **rift-api**.
4. Dans **Settings → Bindings**, ajoute une liaison **R2 bucket** :
   - Variable name : `ASSETS`
   - Bucket : `rift-assets`
5. Enregistre puis redéploie le Worker avec le workflow GitHub **Déployer le backend RIFT**.

Le fichier `worker/wrangler.toml` déclare déjà cette liaison. Si tu utilises le workflow GitHub, le bucket doit exister avant le déploiement.

## Fonctionnement

- `/inscrire-equipe` : le champ Logo permet de joindre directement une image depuis Discord.
- `/modifier-equipe` : le responsable peut envoyer un nouveau logo ; laisser le champ vide conserve le logo actuel.
- Formats acceptés : PNG, JPG/JPEG et WebP.
- Taille maximale : 5 Mo.
- Les fichiers sont vérifiés côté Worker avant leur stockage.
- Les images sont servies par `/media/team-logos/...` avec un cache public longue durée.

Aucun token ou secret Cloudflare ne doit être ajouté au dépôt GitHub.
