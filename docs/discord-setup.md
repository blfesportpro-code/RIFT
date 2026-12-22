# RIFT — Configuration du serveur Discord

## Structure proposée

### Catégorie : RIFT — INFORMATIONS
- `#annonces` : annonces officielles envoyées par le Worker.
- `#classements` : publications des classements et saisons.
- `#résultats-pronostics` : annonces de résultats et récompenses.

### Catégorie : RIFT — ÉQUIPES
- `#inscription-equipe` : commandes `/inscrire-equipe`.
- `#modifications-roster` : commandes `/modifier-equipe` et `/modifier-roster`.
- `#nouveaux-matchs` : commande `/nouveau-match`.
- `#resultats-matchs` : commande `/resultat-match` et messages au format documenté.

### Catégorie : RIFT — COMMUNAUTÉ
- `#général` : discussions entre membres.
- `#journal-automatisation` : suivi technique et annonces du bot.
- `#signalements` : aide et signalements.

## Rôles conseillés

- `Administrateur RIFT` : décisions de validation, modération et configuration.
- `Modérateur RIFT` : suivi des signalements et assistance.
- `Équipe vérifiée` : accès aux commandes de publication d'équipe et de match.
- `Membre` : accès communautaire standard.

Les permissions du site sont vérifiées côté Worker. Un rôle Discord ne doit pas être considéré comme suffisant à lui seul : l'identité Discord doit être liée à un compte RIFT et l'appartenance à l'équipe est vérifiée en base.

## Création automatique depuis GitHub

Le workflow `.github/workflows/setup-discord.yml` lance le script sans rien installer sur ton PC. Il crée les trois catégories, les salons listés ci-dessus et les quatre rôles. Il peut être relancé sans dupliquer les éléments déjà présents et ne supprime aucun élément existant.

### 1. Ajouter les deux secrets GitHub

Dans le dépôt RIFT, ouvre **Settings → Secrets and variables → Actions → New repository secret** et ajoute :

- `DISCORD_BOT_TOKEN` : le token du bot, depuis Discord Developer Portal → application RIFT Bot → Bot → Reset Token / Copy Token.
- `DISCORD_GUILD_ID` : l'identifiant du serveur Discord RIFT.

Ne colle jamais le token dans le code, une issue, un message ou une capture. Ajoute-le uniquement comme secret GitHub. Si le token a déjà été exposé, régénère-le avant utilisation.

### 2. Vérifier les permissions Discord

Le bot doit avoir **Gérer les salons** et **Gérer les rôles** sur le serveur. Il n'a pas besoin de la permission Administrateur.

### 3. Lancer le workflow

Dans GitHub : dépôt RIFT → **Actions** → **Configurer le serveur Discord** → **Run workflow** → **Run workflow**.

Attends la fin du travail. Le journal indiquera les catégories, salons et rôles créés ou déjà présents. Si le workflow échoue, ouvre son journal et copie uniquement le message d'erreur, jamais les secrets.

## Commandes prises en charge

- `/inscrire-equipe`
- `/modifier-equipe`
- `/modifier-roster`
- `/nouveau-match`
- `/resultat-match`
- `/verifier-equipe` (admin)
- `/valider-resultat` (admin)

Le script `worker/register-commands.mjs` enregistre les commandes de l'application.

## Résultats par message

Dans `#resultats-matchs`, un membre lié à une des équipes du match peut publier :

`RIFT RESULT <match_id> <score_A>-<score_B>`

Exemple de forme : `RIFT RESULT 00000000-0000-0000-0000-000000000000 3-1`.

Le bot Gateway vérifie le salon, l'auteur, le format, le match et le score, puis transmet le résultat à l'API. Le résultat reste en attente jusqu'à validation administrative.

## Permissions bot

Pour les commandes slash et annonces : View Channels, Send Messages et Embed Links selon les salons utilisés.

Pour détecter les messages de résultats, le bot Gateway doit aussi disposer de View Channel, Read Message History et de l'intention privilégiée **Message Content Intent** activée dans le portail développeur Discord.

Ne donne pas de permission Administrator au bot si les permissions ciblées suffisent.


## Synchronisation automatique des matchs

Le bot Gateway surveille les salons suivants :

- `#calendrier-matchs` : création automatique d'une rencontre.
- `#resultats-officiels` : transmission du score final.

Un responsable d'une équipe vérifiée publie dans `#calendrier-matchs` une ligne au format strict :

```text
RIFT MATCH <ID_EQUIPE_A> <ID_EQUIPE_B> 2026-12-30T20:30:00+01:00 BO5
```

Les identifiants d'équipe se trouvent dans l'espace de gestion des rosters sur le site. La date doit être ISO 8601 avec fuseau horaire explicite. Formats acceptés : BO3, BO5 et BO7. Le bot vérifie que l'auteur gère l'équipe A, que les deux équipes sont vérifiées et que la date est future. Le message Discord est enregistré comme identifiant de déduplication : une même annonce ne crée pas deux matchs.

Après le match, un membre de l'une des deux équipes publie une seule ligne dans `#resultats-officiels` :

```text
RIFT RESULT <ID_DU_MATCH> 3-1
```

Le bot rapproche le résultat avec l'identifiant du match, vérifie le format et les manches gagnantes possibles, puis transmet le score à la validation du staff. Les classements d'équipes ne changent qu'après validation officielle.

Configuration du bot Gateway :

- `DISCORD_MATCHES_CHANNEL_ID` : facultatif, le bot retrouve sinon `calendrier-matchs` par son nom.
- `DISCORD_RESULTS_CHANNEL_ID` : identifiant du salon des résultats, ou détection par nom.
- `RIFT_API_URL` et `RIFT_BOT_WEBHOOK_SECRET` : doivent correspondre à la configuration du Worker.

Le Worker doit être déployé après les changements de `worker/src/index.js`. Le processus Gateway du bot doit ensuite être redémarré avec le code de `bot/index.mjs`. Le site GitHub Pages n'héberge pas ce processus bot.
