# Table `media`

> Étape 4 du parcours : **Création**
> [← Précédente : post](04_post.md) · [Suivante : rappel →](06_rappel.md)

## À quoi elle sert

Elle liste **les photos et vidéos d'un post**, dans l'ordre (comme les pages d'un carrousel). Attention : la table ne contient **pas le fichier**, seulement son chemin. Le fichier est rangé dans le stockage Supabase (Storage).

**Exemple avec Léa** : pour son Reel, elle envoie 3 vidéos : la motte de terre, le tournage, le bol fini. Ça fait 3 lignes dans `media`, `ordre` 1, 2, 3.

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

## Le bucket `medias`

Le stockage des fichiers est un **bucket** Supabase nommé `medias`. C'est un dossier privé : rien n'est visible publiquement.

| Réglage | Valeur |
|---|---|
| Public | Non. On affiche les fichiers avec une URL signée (temporaire) |
| Taille max | 50 Mo par fichier (limite de l'offre gratuite de Supabase, même si le bucket dit 100 Mo). L'app allège les vidéos de plus de 40 Mo avant l'envoi (`src/lib/alleger.ts`) |
| Formats acceptés | jpeg, png, webp, heic, mp4, mov |
| Rangement | `<id de la créatrice>/<id du post>/<nom du fichier>` |

```mermaid
flowchart TD
    B[("bucket medias")] --> L["3f2a.../ (dossier de Léa)"]
    B --> S["9c7b.../ (dossier de Sophie)"]
    L --> P1["c41d.../ (son post du jeudi)"]
    P1 --> F1["plan1.mp4"]
    P1 --> F2["plan2.mp4"]
```

**Sécurité** : chaque créatrice ne peut lire, envoyer, remplacer et supprimer que dans **son** dossier, celui qui porte son id. Léa ne peut ni voir ni écrire dans le dossier de Sophie.

Afficher un fichier (URL valable 1 h) :

```js
const { data } = await supabase.storage.from('medias').createSignedUrl(media.fichier, 3600);
// data.signedUrl : à mettre dans <img> ou <video>
```

## Ses colonnes

| Colonne | Type | Obligatoire | Ce que c'est | Exemple (Léa) |
|---|---|---|---|---|
| `id` | uuid | oui | L'identifiant | `7e02...` |
| `post_id` | uuid | oui | Le post auquel il appartient | id du post |
| `type` | texte | oui | `photo` ou `video` | `video` |
| `fichier` | texte | oui | Le chemin dans le Storage | `<id de Léa>/<id du post>/tournage.mp4` |
| `ordre` | entier | oui | La position (1, 2, 3...) | `2` |
| `created_at`, `updated_at` | date et heure | auto | Création, dernière modification | |

## Les règles

| Règle | Ce que la base refuse | Pourquoi |
|---|---|---|
| `type` dans `photo`, `video` | `image`, `mp4`... | Deux valeurs fixes |
| `post_id` pointe vers `post` | Un média sans post | Un média sert toujours un post |
| Cascade depuis `post` | (effet) | Post supprimé = lignes média supprimées. **Le fichier dans le Storage reste** : à supprimer à part |

## Qui peut voir quoi (RLS)

| Action | Qui peut |
|---|---|
| Lire, créer, modifier, supprimer | Seulement les médias de **ses propres posts** |

Il n'y a pas de `creatrice_id` ici. La règle remonte au post : « ce média est à toi si son post est à toi ».

## Exemples de requêtes

Envoyer un fichier puis l'enregistrer (JavaScript) :

```js
const chemin = `${user.id}/${postId}/tournage.mp4`;
await supabase.storage.from('medias').upload(chemin, fichier);
await supabase.from('media').insert({ post_id: postId, type: 'video', fichier: chemin, ordre: 2 });
```

Les médias d'un post, dans l'ordre :

```sql
select * from media where post_id = '<id du post>' order by ordre;
```

## Liens avec le backlog

| Ticket | Ce qu'il utilise ici |
|---|---|
| US-13 Envoyer mes médias | Création des lignes |
| SB-08 Espace de stockage des médias | Le bucket `medias` (créé le 14/12) |
| US-14 Montage automatique | Lit les médias dans l'ordre (V1) |

## Pièges et questions fréquentes

- **« Où est le fichier ? »** Dans Supabase Storage. La table n'a que le chemin.
- **« Erreur row-level security à l'envoi. »** Le chemin ne commence pas par ton id. Il doit être `${user.id}/...`.
- **« Pourquoi le chemin commence par l'id de la créatrice ? »** Pour que la sécurité du Storage puisse dire « tu n'accèdes qu'à ton dossier ».
- **« Mon image ne s'affiche pas avec getPublicUrl. »** Le bucket est privé : il faut `createSignedUrl`.
