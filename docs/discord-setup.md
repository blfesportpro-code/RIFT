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
- `#journal-automatisation` : suivi technique et annonces du bot.
- `#signalements` : aide et signalements.

## Rôles conseillés

- `Administrateur RIFT` : décisions de validation, modération et configuration.
- `Modérateur RIFT` : suivi des signalements et assistance.
- `Équipe vérifiée` : accès aux commandes de publication d'équipe et de match.
- `Membre` : accès communautaire standard.

Les permissions du site sont vérifiées côté Worker. Un rôle Discord ne doit pas être considéré comme suffisant à lui seul : l'identité Discord doit être liée à un compte RIFT et l'appartenance à l'équipe est vérifiée en base.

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
