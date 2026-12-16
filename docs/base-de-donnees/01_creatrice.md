# Table `creatrice`

> Étape 1 du parcours : **Marque**
> [← Vue d'ensemble](00_vue-ensemble.md) · [Suivante : univers_marque →](02_univers_marque.md)

## À quoi elle sert

C'est **le profil de l'utilisatrice**. Une ligne = une créatrice. C'est la table centrale : toutes les autres en dépendent.

**Exemple avec Léa** : elle s'inscrit avec son email, son mot de passe et son prénom. Supabase crée son compte, et **un trigger crée aussitôt sa ligne** dans `creatrice`, avec juste son prénom. Ensuite, dans l'onboarding, elle complète : nom de sa marque, activité, cible, ton, rythme, compte Instagram.

## Où elle se place

```mermaid
flowchart LR
    AU["auth.users<br/>(le compte)"] -->|"trigger à l'inscription<br/>même id"| C(("creatrice"))
    C --> UM["univers_marque"]
    C --> I["idee"]
    C --> P["post"]
    style C fill:#ffd6e7,stroke:#c2185b
```

`auth.users` est une table cachée gérée par Supabase (email, mot de passe). On ne la touche pas. `creatrice` en est le prolongement : elle ajoute les infos métier.

## Comment la ligne naît : le trigger

Un **trigger**, c'est une action automatique que la base exécute quand quelque chose se passe. Ici : « quand un compte est créé dans `auth.users`, crée sa ligne dans `creatrice` ».

```mermaid
sequenceDiagram
    actor L as Léa
    participant Auth as Supabase Auth
    participant T as Trigger a_l_inscription
    participant C as creatrice
    L->>Auth: signUp(email, mot de passe, prénom)
    Auth->>T: nouveau compte créé
    T->>C: insert (id du compte, prénom)
    Note over C: Le reste du profil est vide<br/>Léa le complète ensuite
```

C'est pour ça que tous les champs du profil sont **facultatifs** : au moment de l'inscription, on ne les connaît pas encore.

## Ses colonnes

| Colonne | Type | Obligatoire | Ce que c'est | Exemple (Léa) |
|---|---|---|---|---|
| `id` | uuid | oui | L'identifiant. **C'est le même que celui de son compte** | `3f2a9c1e-7b...` |
| `prenom` | texte | non | Son prénom (donné à l'inscription) | `Léa` |
| `nom_marque` | texte | non | Le nom de sa marque | `Atelier Léa` |
| `activite` | texte | non | Ce qu'elle fait ou vend | `Céramique artisanale` |
| `cible` | texte | non | À qui elle s'adresse | `Femmes 25-40 ans, déco` |
| `ton` | texte | non | Le ton de ses publications | `Chaleureux` |
| `posts_par_semaine` | entier | non | Son rythme voulu, de 1 à 7 | `3` |
| `compte_instagram` | texte | non, unique | Son @ Instagram | `@atelier.lea` |
| `site_web` | texte | non | Son site internet, s'il existe (ajouté par `20261215170000_creatrice_site_web.sql`) | `atelierlea.fr` |
| `created_at` | date et heure | auto | Création du profil | `2026-12-14 10:40` |
| `updated_at` | date et heure | auto | Dernière modification (mise à jour toute seule) | `2026-12-14 10:45` |

## Les règles

| Règle | Ce que la base refuse | Pourquoi |
|---|---|---|
| `id` pointe vers `auth.users` | Un profil sans compte | Pas de profil fantôme |
| `on delete cascade` | (effet) | Compte supprimé = profil et **toutes ses données** supprimés |
| `posts_par_semaine` entre 1 et 7 | `0`, `8`... | Au moins un post, au plus un par jour |
| `compte_instagram` unique | Deux créatrices avec `@atelier.lea` | Un compte Instagram = une seule créatrice |

**Profil complet ou pas ?** La base accepte un profil incomplet. C'est **le front** qui vérifie, à la fin de l'onboarding, que `nom_marque`, `compte_instagram` et `posts_par_semaine` sont remplis avant de laisser Léa continuer.

## Qui peut voir quoi (RLS)

| Action | Qui peut |
|---|---|
| Lire | Seulement sa propre ligne |
| Modifier | Seulement sa ligne |
| Créer | Personne depuis l'app : c'est le trigger |
| Supprimer | Personne depuis l'app : on supprime le compte, la cascade fait le reste |

## Exemples de requêtes

Inscription en passant le prénom au trigger (JavaScript) :

```js
await supabase.auth.signUp({
  email: 'lea@atelier-lea.fr',
  password: '••••••••',
  options: { data: { prenom: 'Léa' } }
});
```

Compléter le profil à la fin de l'onboarding :

```js
const { data: { user } } = await supabase.auth.getUser();
await supabase.from('creatrice').update({
  nom_marque: 'Atelier Léa', activite: 'Céramique artisanale',
  posts_par_semaine: 3, compte_instagram: '@atelier.lea'
}).eq('id', user.id);
```

Savoir si le profil est complet :

```sql
select (nom_marque is not null and compte_instagram is not null and posts_par_semaine is not null) as profil_complet
from creatrice where id = auth.uid();
```

## Liens avec le backlog

| Ticket | Ce qu'il utilise ici |
|---|---|
| US-01 Créer mon compte | Le compte + le trigger |
| US-02 Renseigner mon activité | `nom_marque`, `activite`, `cible`, `ton` |
| US-04 Objectif et rythme | `posts_par_semaine` |
| US-03 Connecter Instagram | `compte_instagram` |
| SB-04 / SB-05 Authentification, relier compte et utilisatrice | Le trigger `a_l_inscription` |

## Pièges et questions fréquentes

- **« Je fais un insert dans creatrice et c'est refusé. »** Normal : c'est le trigger qui crée la ligne. Depuis l'app, on fait un `update`.
- **« Le prénom est vide. »** Il faut le passer dans `options.data.prenom` au `signUp`, sinon le trigger ne le reçoit pas.
- **« Je ne vois aucune ligne. »** C'est la RLS : pas connecté, ou connecté avec un autre compte. Dans l'éditeur SQL de Supabase, tu vois tout (tu es admin).
