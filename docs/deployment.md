# Déployer RIFT

Cette procédure est à effectuer dans les comptes GitHub, Cloudflare et Discord du propriétaire du projet. Aucun secret ne doit être ajouté au dépôt.

## 1. GitHub Pages

1. Dans GitHub, ouvrir le dépôt `blfesportpro-code/RIFT`.
2. Aller dans **Settings → Pages**.
3. Choisir **GitHub Actions** comme source.
4. Le workflow `.github/workflows/pages.yml` publie le site à chaque push sur `main`.
5. L'URL du site apparaît dans Settings → Pages.

Le site n'affiche pas de données de démonstration : les listes restent vides tant que l'API réelle ne renvoie aucune donnée.

## 2. Créer la base Cloudflare D1

Depuis le dossier `worker` :

```bash
npm install
npx wrangler login
npx wrangler d1 create rift-production
```

Copier le `database_id` retourné dans `worker/wrangler.toml`, à la place de `REPLACE_WITH_YOUR_D1_DATABASE_ID`.

Puis appliquer les migrations :

```bash
npx wrangler d1 migrations apply rift-production --remote
```

Les migrations créent les tables du cœur du produit, les profils, les rosters, les pronostics, les récompenses, les notifications, la communauté et les outils d'administration.

## 3. Configurer Discord OAuth et le bot

Dans le portail développeur Discord :

- Créer une application et un bot.
- Copier l'Application ID, le Client Secret et la Public Key.
- Dans OAuth2, ajouter exactement l'URL de redirection : `https://TON_API/auth/discord/callback`.
- Activer le endpoint d'interactions : `https://TON_API/discord/interactions`.
- Le scope OAuth utilisé est uniquement `identify`.

Enregistrer les secrets Worker (ne pas les mettre dans wrangler.toml) :

```bash
npx wrangler secret put DISCORD_CLIENT_ID
npx wrangler secret put DISCORD_CLIENT_SECRET
npx wrangler secret put DISCORD_PUBLIC_KEY
npx wrangler secret put SESSION_SECRET
npx wrangler secret put ADMIN_DISCORD_IDS
npx wrangler secret put DISCORD_BOT_TOKEN
npx wrangler secret put RIFT_BOT_WEBHOOK_SECRET
```

Pour `ADMIN_DISCORD_IDS`, fournir les identifiants Discord des administrateurs, séparés par des virgules.

Déployer le Worker :

```bash
npx wrangler deploy
```

## 4. Enregistrer les commandes Discord

Dans un terminal local, définir temporairement les variables `DISCORD_BOT_TOKEN` et `DISCORD_APPLICATION_ID`, puis exécuter :

```bash
cd worker
node register-commands.mjs
```

Le token du bot ne sert qu'à enregistrer les commandes et ne doit jamais être publié. Les interactions sont ensuite vérifiées par signature avec la Public Key configurée dans le Worker.

## 5. Déployer le bot Gateway pour les résultats par message

Le Worker reçoit les commandes slash. Pour lire les messages du salon de résultats, un processus Gateway séparé est nécessaire :

1. Dans le portail Discord, activer l'intention privilégiée **Message Content Intent** pour le bot.
2. Configurer `DISCORD_RESULTS_CHANNEL_ID` dans `worker/wrangler.toml` et dans `bot/.env`.
3. Générer une valeur secrète longue pour `RIFT_BOT_WEBHOOK_SECRET`, l'enregistrer comme secret Worker et dans `bot/.env`.
4. Depuis le dossier `bot`, copier `.env.example` vers `.env`, compléter les valeurs puis lancer `npm install` et `npm start`.
5. Héberger ce processus sur un service Node.js toujours actif.

Format exact d'un message accepté dans le salon configuré :

`RIFT RESULT <match_id> <score_A>-<score_B>`

Exemple de forme : `RIFT RESULT identifiant-du-match 3-1` (remplacer par le véritable identifiant du match). Le résultat reste en attente de validation admin. Le bot vérifie que l'auteur Discord est lié à un compte RIFT et membre d'une des deux équipes.

## 6. Relier le site et l'API

Dans `config.js`, remplacer :

- `apiBase` par l'URL HTTPS du Worker.
- `discordInvite` par le lien d'invitation du serveur RIFT.

Dans `worker/wrangler.toml`, renseigner `DISCORD_ANNOUNCEMENTS_CHANNEL_ID` et `DISCORD_RESULTS_CHANNEL_ID`. Définir `SITE_ORIGIN` comme l'origine exacte du site (sans chemin), `SITE_URL` comme l'URL complète de base du site (avec `/RIFT/` si GitHub Pages utilise un site de projet), et `OAUTH_REDIRECT_URI` comme l'URL du callback Worker. Redéployer après modification.

**Conseil important pour les cookies de connexion :** utiliser un domaine personnalisé pour le site et un sous-domaine API du même domaine (par exemple `rift.example` et `api.rift.example`). Les navigateurs peuvent bloquer les cookies tiers si le site reste sur `github.io` et l'API sur `workers.dev`.

## 7. Pages légales et informations publiques

Les pages `privacy.html` et `terms.html` sont des modèles préparatoires avec des champs volontairement laissés à compléter. Avant d'ouvrir le service au public, le responsable doit renseigner son identité et ses coordonnées de contact, définir les durées de conservation et les modalités de suppression, fixer les règles d'âge et de modération, puis faire vérifier les textes selon les obligations applicables. Ne publie pas les pages avec les champs entre crochets.

Les URL publiques de ces pages peuvent être utilisées dans les champs Privacy Policy et Terms of Service de l'application Discord après validation.

## 8. Contrôles après déploiement

- Ouvrir `https://TON_API/api/health` : doit renvoyer `ok: true`.
- Tester la connexion Discord.
- Vérifier l'inscription d'une équipe et sa validation par un admin.
- Créer un match, soumettre un résultat, puis le valider.
- Vérifier qu'un pronostic après l'heure exacte du match est refusé.
- Vérifier les points virtuels, l'ELO, les notifications et les classements.
- Tester l'installation PWA sur mobile.

## Sécurité et limites

- Ne jamais publier de token, Client Secret, SESSION_SECRET ou .dev.vars.
- Les administrateurs sont définis par `ADMIN_DISCORD_IDS` côté Worker.
- Les routes sensibles vérifient la session et les permissions côté serveur.
- Les points RIFT sont virtuels, sans argent, paiement, dépôt ou retrait.
- Les règles de forfait, confirmation adverse, paramètres ELO et barème de récompense restent modifiables selon les décisions finales du projet.
