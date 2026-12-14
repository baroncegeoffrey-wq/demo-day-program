# Le montage automatique et la publication

Léa filme ses plans. L'app monte le Reel toute seule, puis le publie sur Instagram à l'heure choisie. Elle n'ouvre ni CapCut ni Instagram.

```mermaid
flowchart LR
    A["Léa filme 3 plans<br/>(storyboard à trous)"] --> B["L'app monte le Reel<br/>dans le téléphone (Remotion)"]
    B --> C["reel.mp4 rangé dans<br/>le bucket medias"]
    C --> D["Jeudi 18 h :<br/>publier-posts"]
    D --> E["Reel en ligne<br/>post.instagram_url"]
```

## 1. Le montage (Remotion, dans le téléphone)

| Quoi | Où |
|---|---|
| Le montage lui-même | `src/components/reel/ReelComposition.tsx` |
| Aperçu, montage automatique, enregistrement | `src/components/reel/MonteurReel.tsx` |
| Rendu MP4 et envoi dans le bucket | `src/lib/montage.ts` |

Le storyboard de Gemini sert de plan de montage. Pour chaque plan :

| Règle | Exemple avec Léa |
|---|---|
| Le clip est coupé à la durée du plan | Plan 1 : 3 s |
| Un léger zoom continu (plus marqué sur l'accroche) | L'image ne reste jamais figée |
| Le texte à l'écran apparaît mot par mot, en bulles blanches | « Lui vs elle : l'échauffement » |
| Un fondu ou un glissé entre deux plans | 0,27 s |
| Une fin à la marque | « atelierlea » puis « @atelierlea », 1,2 s |

Le fichier sort en **MP4 H.264 + AAC, 1080 × 1920**, le format Reels d'Instagram. Testé le 14/12 : 3 clips, 10,4 s, 5,8 Mo, monté en une vingtaine de secondes dans Chrome.

**Quand ça se déclenche** : dès que tous les plans sont filmés, à l'ouverture de l'écran du post. Si Léa refait un plan, le Reel est remonté. Le fichier est rangé dans `medias/<id de Léa>/<id du post>/reel.mp4` (aucune colonne en plus dans la base).

**Licence** : Remotion est gratuit pour les équipes de 3 personnes au plus, usage commercial compris. Au-delà, il faudra une licence entreprise.

**Limites**

| Limite | Pourquoi | Plus tard |
|---|---|---|
| Il faut un navigateur avec WebCodecs (Chrome, Edge, Safari récent) | Le rendu se fait dans le téléphone | En app native : Media3 (Android) et AVFoundation (iPhone), gratuits |
| Il faut rester sur l'écran pendant le montage | Le téléphone fait le travail | Montage côté serveur (Remotion sur Vercel ou Lambda) |
| Pas de musique ajoutée | La musique tendance se met à la publication, via l'API Audio d'Instagram | Brancher l'API Audio |

## 2. La publication (fonction `publier-posts`)

| Appel | Qui | Ce qui se passe |
|---|---|---|
| `{}` avec la clé serveur | Make ou pg_cron, toutes les 5 min | Publie les posts `programme` dont l'heure est passée (5 au plus) |
| `{ "post_id": "…" }` avec le jeton de Léa | L'app | Publie ce post tout de suite (seulement le sien) |
| `"essai": true` | Les deux | Ne publie rien, dit ce qui partirait |

Étapes : lien signé vers `reel.mp4` (ou les photos), conteneur Instagram `REELS` avec la légende, attente du traitement par Meta, `media_publish`, puis `post.statut = publie` et `post.instagram_url`.

Testé le 14/12 en essai : le post Hyrox partirait en Reel avec sa légende et ses 5 hashtags.

## Ce qu'il reste à faire pour publier pour de vrai

1. **Le jeton Meta** : le régénérer avec la permission `instagram_content_publish` et le remettre dans les secrets Supabase (`META_ACCESS_TOKEN`). L'app Meta reste en mode développement : ça suffit pour le compte magwear, qui en est administrateur.
2. **Le passage toutes les 5 minutes** : un scénario Make (déclencheur « toutes les 5 minutes », module HTTP vers `publier-posts` avec la clé serveur), ou pg_cron.
3. Plus tard, pour d'autres créatrices : un jeton Instagram par créatrice (aujourd'hui, un seul compte).
