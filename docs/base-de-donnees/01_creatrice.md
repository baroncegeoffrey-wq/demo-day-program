# Table `creatrice`

> Étape 1 du parcours : **Connaître la marque**
> [← Vue d'ensemble](00_vue-ensemble.md) · [Suivante : analyse_marque →](02_analyse_marque.md)

## À quoi elle sert

C'est **le profil de l'utilisatrice**. Une ligne = une créatrice. C'est la table centrale : presque toutes les autres pointent vers elle.

**Exemple avec Léa** : Léa s'inscrit avec son email. Supabase lui crée un compte. Puis elle remplit son profil : prénom, nom de sa marque, ce qu'elle vend, à qui, sur quel ton, combien de posts par semaine, et son compte Instagram. Tout ça finit dans une ligne de `creatrice`.

## Où elle se place

```mermaid
flowchart LR
    AU["auth.users<br/>(le compte)"] -->|"même id"| C(("creatrice"))
    C --> AM["analyse_marque"]
    C --> CI["choix_inspiration"]
    C --> I["idee"]
    C --> P["post"]
    style C fill:#ffd6e7,stroke:#c2185b
```

`auth.users` est une table cachée gérée par Supabase (email, mot de passe). On ne la touche pas. `creatrice` en est le prolongement : elle ajoute les infos métier.

## Ses colonnes

| Colonne | Type | Obligatoire | Ce que c'est | Exemple (Léa) |
|---|---|---|---|---|
| `id` | uuid | oui | L'identifiant. **C'est le même que celui de son compte** | `3f2a9c1e-7b...` |
| `prenom` | texte | oui | Son prénom, pour lui parler dans l'app | `Léa` |
| `nom_marque` | texte | oui | Le nom de sa marque | `Atelier Léa` |
| `activite` | texte | non | Ce qu'elle fait ou vend | `Bougies artisanales` |
| `cible` | texte | non | À qui elle s'adresse | `Femmes 25-40 ans, déco cocooning` |
| `ton` | texte | non | Le ton de ses publications | `Chaleureux, un peu d'humour` |
| `posts_par_semaine` | entier | oui | Son rythme de publication voulu | `3` |
| `compte_instagram` | texte | oui, unique | Son @ Instagram | `@atelier.lea` |
| `created_at` | date et heure | auto | Quand le profil a été créé | `2026-12-14 10:40` |

## Les règles

| Règle | Ce que la base refuse | Pourquoi |
|---|---|---|
| `id` pointe vers `auth.users` | Un profil sans compte | Pas de profil fantôme : chaque créatrice peut se connecter |
| `on delete cascade` | (rien, c'est un effet) | Si le compte est supprimé, le profil et **toutes ses données** partent avec |
| `posts_par_semaine` entre 1 et 7 | `0`, `8`, `-2`... | Au moins un post, au plus un par jour |
| `compte_instagram` unique | Deux créatrices avec `@atelier.lea` | Un compte Instagram = une seule créatrice |
| `prenom`, `nom_marque` obligatoires | Un profil vide | L'app en a besoin pour personnaliser les idées |

## Qui peut voir quoi (RLS)

| Action | Qui peut |
|---|---|
| Lire | Seulement sa propre ligne |
| Créer | Seulement une ligne avec **son** id |
| Modifier | Seulement sa ligne |
| Supprimer | Seulement sa ligne |

La règle en SQL : `id = auth.uid()`. Traduction : « tu ne vois la ligne que si son id est le tien ».

## Exemples de requêtes

Créer le profil juste après l'inscription (depuis le front, Léa connectée) :

```sql
insert into creatrice (id, prenom, nom_marque, activite, posts_par_semaine, compte_instagram)
values (auth.uid(), 'Léa', 'Atelier Léa', 'Bougies artisanales', 3, '@atelier.lea');
```

Lire son profil :

```sql
select * from creatrice where id = auth.uid();
```

Changer son rythme :

```sql
update creatrice set posts_par_semaine = 4 where id = auth.uid();
```

Avec le client JavaScript Supabase :

```js
const { data: { user } } = await supabase.auth.getUser();
await supabase.from('creatrice').insert({
  id: user.id, prenom: 'Léa', nom_marque: 'Atelier Léa',
  posts_par_semaine: 3, compte_instagram: '@atelier.lea'
});
```

## Liens avec le backlog

| Ticket | Ce qu'il utilise ici |
|---|---|
| US-01 Créer mon compte | Le compte (`auth.users`) puis la ligne `creatrice` |
| US-02 Renseigner mon activité | `activite`, `cible`, `ton` |
| US-04 Objectif et rythme | `posts_par_semaine` |
| US-03 Connecter Instagram | `compte_instagram` |
| SB-05 Relier compte et utilisatrice | `id` = `auth.users.id` |

## Pièges et questions fréquentes

- **« J'ai une erreur de clé étrangère à l'insertion. »** L'`id` doit être celui d'un compte qui existe. Utilise `auth.uid()` ou `user.id`, jamais un id inventé.
- **« Je ne vois aucune ligne alors qu'il y en a. »** C'est la RLS : tu n'es pas connecté, ou connecté avec un autre compte. Dans l'éditeur SQL de Supabase, tu vois tout (tu es admin).
- **« L'inscription se fait en 2 temps ? »** Oui : 1) Supabase crée le compte, 2) le front crée la ligne `creatrice` à la fin du formulaire de profil.
- **« Et si elle n'a pas encore Instagram ? »** Pour l'instant `compte_instagram` est obligatoire (décision issue des tests utilisateurs V2). Si on change d'avis, il faudra une nouvelle migration.
