# Recherche des idées : la fonction `chercher-idees`

Chaque lundi, l'app propose à Léa des idées de posts. Elles viennent de **vrais posts qui marchent** chez des comptes de sa niche.

## Le principe en une phrase

On regarde les derniers posts de quelques comptes pro de la niche, et on garde ceux qui ont fait **mieux que d'habitude** pour ce compte.

Exemple avec Magwear : un Reel de @gymshark fait 2,4 M de vues, alors que leurs Reels font en général 600 k. Il a fait 4 fois sa moyenne : le format accroche, on le propose.

```mermaid
flowchart LR
  A["univers_marque.comptes_reference<br/>gymshark, flashymatchy, fabletics, skims"] --> B["Business Discovery<br/>40 derniers posts de chaque compte"]
  B --> C["Pour chaque post :<br/>vues (ou j'aime + commentaires)<br/>÷ médiane du compte"]
  C --> D["On garde ceux au-dessus de 1<br/>les meilleurs d'abord<br/>3 max par compte"]
  D --> E["6 à 10 lignes idee<br/>statut proposee"]
```

## Pourquoi comparer à la moyenne du compte ?

Parce qu'un gros compte fait toujours beaucoup de vues. Ce qui compte, c'est le post qui **sort du lot** chez lui. Ça marche pareil pour un compte de 5 000 abonnés et pour Gymshark.

## Les règles

| Règle | Valeur |
|---|---|
| Mesure d'un Reel | les vues (si Meta les donne), sinon j'aime + commentaires |
| Mesure d'une photo ou d'un carrousel | j'aime + commentaires |
| Reels et photos | surtout des Reels, et un quart de photos ou carrousels (12 idées = 9 Reels et 3 photos) ; s'il manque de Reels, les photos complètent |
| Posts ignorés | plus vieux que 120 jours, ou en dessous de la moyenne du compte |
| Maximum par compte | 3 idées |
| Nombre d'idées | 2 fois `posts_par_semaine`, entre 6 et 10 (8 si pas renseigné) |
| Titre | la première ligne de la légende, sans hashtags ni mentions |
| Déjà proposée | une idée avec le même lien n'est jamais recréée |

## Le tri par Gemini (refonte)

Les chiffres ne suffisent pas : un post viral de Skims avec une célébrité ne se refait pas dans un atelier. La fonction prend donc **2 fois plus de candidats**, puis Gemini lit leurs légendes et, pour chacun :

| Gemini décide | Exemple |
|---|---|
| Garder ou écarter | Écarté : « célébrité, gros budget » |
| Le titre-concept | « Arriver ultra stylé en duo à l'Hyrox » au lieu de « Hot or not with fabletics » |
| Pourquoi ça accroche | Une phrase, suivie de « 12 k vues chez @gymshark, 6 fois sa moyenne » |

Si Gemini ne répond pas, on garde l'ordre des chiffres et les titres d'avant (`tri: "chiffres"` dans la réponse, sinon `tri: "gemini"`). Les idées encore `proposee` sont mises à jour avec les nouveaux titres.

## Comment l'appeler

| Qui | Comment |
|---|---|
| **Make, chaque lundi** | `POST https://<projet>.supabase.co/functions/v1/chercher-idees`, en-tête `Authorization: Bearer <clé secrète>`, corps `{ "creatrice_id": "<id>" }` |
| **L'app** (bouton « nouvelles idées », plus tard) | `supabase.functions.invoke("chercher-idees", { body: {} })` : elle ne peut chercher que pour elle-même |
| **Pour tester sans rien créer** | ajouter `"essai": true` au corps : la réponse montre les idées qui seraient créées |

Réponse :

```json
{
  "comptes_lus": [{ "compte": "@gymshark", "posts": 40 }],
  "erreurs": { "@skims": "compte introuvable ou pas un compte pro" },
  "idees_creees": 8
}
```

Un compte qui ne marche pas n'empêche pas les autres d'être lus : il apparaît dans `erreurs`.

## Les secrets nécessaires

| Secret | À quoi il sert |
|---|---|
| `META_ACCESS_TOKEN` | Le jeton qui autorise les appels à l'API Meta |
| `INSTAGRAM_USER_ID` | Le compte pro Instagram (magwear) qui fait la lecture |
| `META_GRAPH_VERSION` | Facultatif, `v25.0` par défaut |

## Les fichiers

| Fichier | Rôle |
|---|---|
| `supabase/functions/chercher-idees/index.ts` | La fonction : lit les comptes, appelle Meta, enregistre |
| `supabase/functions/_shared/idees.ts` | Le calcul (sans réseau) : mesure, médiane, choix, titre |
| `supabase/functions/_shared/idees.test.ts` | Les tests (`npm test`) |
| `scripts/fichier-unique.py chercher-idees` | Fabrique `dist/chercher-idees.ts` pour l'éditeur du tableau de bord Supabase |

## Limites connues

| Limite | Conséquence | Solution |
|---|---|---|
| Business Discovery ne lit que les **comptes pro** | Un compte perso apparaît dans `erreurs` | Choisir des comptes pro (marques, créateurs) |
| Pas de recherche par mot-clé | Il faut donner la liste des comptes | Les demander à la créatrice à l'inscription (écran à faire) |
| Le jeton Meta expire | Tous les comptes en erreur : « le token Meta a expiré » | Le renouveler dans les secrets Supabase |
| Pas d'ambiance détectée | `idee.ambiance` reste vide | Plus tard : demander à Gemini de la deviner |

## À faire après le Démo Day : écarter les comptes trop petits

**Le constat (recette du 17/12, compte Naali, 138 k abonnés).** La niche a proposé @respire (513 abonnés, sans doute pas le bon compte), @maison_fika (417) et @atelier_cabanon (124). Les idées sont donc venues surtout d'un seul compte, avec environ 22 j'aime chacune.

**Où ça se décide.**
- Le choix des comptes suivis : `choisirComptes` dans `supabase/functions/_shared/niche.ts`, appelé par `analyser-compte` (la version en ligne, utilisée par l'écran niche). Aujourd'hui, la seule condition est d'avoir au moins 9 posts : un compte de 124 abonnés compte comme « petit ».
- Les idées : `choisirIdees` dans `supabase/functions/_shared/idees.ts` (`chercher-idees-dev`). Un post est gardé s'il fait plusieurs fois la médiane de **son** compte : c'est relatif, donc 22 j'aime sur un tout petit compte peuvent passer.

**La règle proposée.** Dans `choisirComptes`, écarter les comptes qui ont moins que le plus grand de ces deux seuils :
- 1 000 abonnés ;
- 5 % des abonnés de la créatrice.

S'il reste moins de 3 comptes, garder quand même les 3 plus gros, pour ne jamais laisser la niche vide.

Exemples : pour Naali (138 k abonnés), le seuil est 6 900 abonnés. Pour Léa (Atelier Léa, 2 400 abonnés), c'est 1 000.

**Attention au déploiement.** Ce changement touche `analyser-compte`, la fonction en ligne. Il faudra soit la redéployer, soit faire appeler `analyser-compte-dev` par l'écran niche (même fichier).
