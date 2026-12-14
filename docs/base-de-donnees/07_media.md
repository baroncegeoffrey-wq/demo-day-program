# Table `media`

> Étape 4 du parcours : **Créer et programmer**
> [← Précédente : post](06_post.md) · [Suivante : rappel →](08_rappel.md)

## À quoi elle sert

Elle liste **les photos et vidéos d'un post**, dans l'ordre. Attention : la table ne contient **pas le fichier lui-même**, seulement son adresse. Le fichier est rangé dans le stockage Supabase (Storage).

**Exemple avec Léa** : pour son Reel, elle envoie 3 vidéos : la mèche, le coulage, la bougie finie. Ça fait 3 lignes dans `media`, avec `ordre` 1, 2, 3.

## Où elle se place

```mermaid
flowchart LR
    P["post"] --> M(("media"))
    M -.->|"fichier = chemin vers"| ST[("Supabase Storage<br/>les vrais fichiers")]
    style M fill:#ffd6e7,stroke:#c2185b
```

| La table `media` | Le stockage (Storage) |
|---|---|
| Une ligne de texte : type, chemin, ordre | Le vrai fichier .jpg ou .mp4 |
| Léger, rapide à lire | Lourd |

## Ses colonnes

| Colonne | Type | Obligatoire | Ce que c'est | Exemple (Léa) |
|---|---|---|---|---|
| `id` | numéro auto | oui | L'identifiant | `102` |
| `post_id` | numéro | oui | Le post auquel il appartient | `7` |
| `type` | texte | oui | Photo ou vidéo | `video` |
| `fichier` | texte | oui | Le chemin du fichier dans le Storage | `3f2a9c1e.../post-7/coulage.mp4` |
| `ordre` | entier | oui | La position dans le post (plan 1, 2, 3...) | `2` |

## Les règles

| Règle | Ce que la base refuse | Pourquoi |
|---|---|---|
| `type` dans `photo`, `video` | `image`, `mp4`, `Photo`... | Deux valeurs fixes |
| `post_id` pointe vers `post` | Un média sans post | Un média sert toujours un post |
| Cascade depuis `post` | (effet) | Si le post est supprimé, ses lignes média aussi. **Le fichier dans le Storage, lui, reste** : à supprimer à part |

## Qui peut voir quoi (RLS)

| Action | Qui peut |
|---|---|
| Lire, créer, modifier, supprimer | Seulement les médias de **ses propres posts** |

Il n'y a pas de `creatrice_id` ici. La règle remonte donc au post : « ce média est à toi si son post est à toi ».

```sql
exists (select 1 from post p where p.id = post_id and p.creatrice_id = auth.uid())
```

## Exemples de requêtes

Ajouter un média après l'envoi du fichier (en JavaScript) :

```js
const chemin = `${user.id}/post-7/coulage.mp4`;
await supabase.storage.from('medias').upload(chemin, fichier);
await supabase.from('media').insert({ post_id: 7, type: 'video', fichier: chemin, ordre: 2 });
```

Les médias d'un post, dans l'ordre :

```sql
select * from media where post_id = 7 order by ordre;
```

## Liens avec le backlog

| Ticket | Ce qu'il utilise ici |
|---|---|
| US-13 Envoyer mes médias | Création des lignes |
| SB-08 Espace de stockage des médias | Le bucket `medias` dans Storage (**pas encore créé**) |
| US-14 Montage automatique | Lit les médias dans l'ordre (V1) |

## Pièges et questions fréquentes

- **« Où est le fichier ? »** Dans Supabase Storage. La table n'a que le chemin.
- **« Le bucket n'existe pas. »** Normal, c'est le ticket SB-08. Il faudra aussi des règles de sécurité sur le bucket (chaque créatrice dans son dossier `id/`).
- **« Pourquoi commencer le chemin par l'id de la créatrice ? »** Pour que la sécurité du Storage puisse dire « tu n'accèdes qu'à ton dossier ».
