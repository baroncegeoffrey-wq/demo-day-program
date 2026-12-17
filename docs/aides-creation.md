# Les aides de création (storyboard et composition)

Quand Léa garde une idée, l'app lui montre **comment la refaire avec ses propres produits** : plan par plan pour une vidéo, image par image pour une photo. Le contenu est écrit par **Gemini**, qui regarde le post source quand c'est possible.

## Le parcours

```mermaid
sequenceDiagram
    actor L as Léa
    participant App
    participant F as Fonction generer-aides
    participant M as API Meta (Business Discovery)
    participant G as Gemini
    participant B as Base (idee)

    L->>App: Garde l'idée « Lui vs elle »
    App->>F: generer-aides { idee_id }
    F->>B: Lit l'idée, la marque, l'univers
    F->>M: Retrouve le post source (lien vidéo, miniature, légende)
    alt Vidéo disponible
        F->>G: Vidéo + infos + consignes
    else Pas de vidéo (musique protégée, téléchargement bloqué)
        F->>G: Miniature + infos + consignes
    end
    G-->>F: Storyboard en JSON
    F->>F: Vérifie et nettoie le JSON
    F->>B: Enregistre dans idee.storyboard
    F-->>App: Le storyboard
    App->>L: Écran « Comment filmer », plan par plan
```

## Ce qui est montré à Léa

| Zone de l'écran | D'où ça vient |
|---|---|
| Le post source, qui se lit dans l'app | Intégration officielle d'Instagram (`embed.js`), à partir de `idee.url_post`. Marche pour tout post public, avec sa musique |
| « Regarde à 0:05 » | `debut_source` du plan, seulement si Gemini a vu la vidéo |
| Le schéma « Ton cadre » | Dessiné par l'app à partir de `cadrage`, `figures` et `mouvement`. Pas d'IA d'images : gratuit et toujours dispo |
| Durée, cadrage, angle, mouvement | Les champs du plan |
| L'action, le texte à l'écran, l'astuce | Les champs du plan |
| « Voir comment monter » (dernier plan) | `montage` et `materiel` |

## Le format du storyboard (idée vidéo)

Enregistré en texte JSON dans `idee.storyboard`.

```json
{
  "version": 1,
  "type": "video",
  "video_source_analysee": true,
  "titre": "Lui vs elle : l'échauffement",
  "pourquoi_ca_marche": "Humour en duo, rythme rapide, chute à la fin.",
  "duree_totale_s": 13,
  "plans": [
    {
      "numero": 1,
      "debut_source": "0:00",
      "duree_s": 2,
      "cadrage": "large",
      "angle": "face",
      "mouvement": "fixe",
      "figures": [{ "label": "Lui", "position": "gauche" }, { "label": "Elle", "position": "droite" }],
      "action": "Côte à côte en tenue assortie, regard caméra.",
      "texte_ecran": "Lui vs elle : l'échauffement",
      "astuce": null
    }
  ],
  "montage": { "rythme": "Rapide", "transitions": "Coupe sèche", "musique": "Son tendance", "sous_titres": true, "outil": "CapCut" },
  "materiel": ["Téléphone sur trépied"],
  "legende_suggeree": "Qui gagne ?",
  "hashtags": ["#sportencouple"]
}
```

| Champ du plan | Valeurs possibles |
|---|---|
| `cadrage` | `tres_large`, `large`, `moyen`, `serre`, `gros_plan`, `detail` |
| `angle` | `face`, `cote_gauche`, `cote_droit`, `dessus`, `contre_plongee`, `plongee`, `dos` |
| `mouvement` | `fixe`, `main`, `travelling`, `panoramique`, `zoom` |
| `figures[].position` | `gauche`, `centre`, `droite` (0 à 3 figures) |
| `debut_source` | `m:ss` ou `null` (null si Gemini n'a pas eu la vidéo) |
| `duree_s` | 1 à 15, jusqu'à 40 pour une prise unique |

### Filmer n'est pas monter : les effets (`plans[].effets`, facultatif)

Un plan, c'est ce que Léa filme. Un zoom, une image figée ou un texte qui arrive, c'est l'app qui l'ajoute au montage.

Exemple : un couple rate sa bouteille de champagne, téléphone posé, 31 s sans couper. À 9 s, gros plan sur elle. À 22 s, l'image se fige en noir et blanc avec « La boutique ouvre ». Avant, l'app demandait 3 plans. Maintenant : **1 plan et 3 effets**.

| Champ | Valeurs | Pour |
|---|---|---|
| `type` | `zoom`, `arret`, `texte` | tous |
| `debut_s`, `fin_s` | secondes depuis le début du plan | tous |
| `sur`, `x`, `y`, `force` | « Elle », 0 à 1, 0 à 1, 1.2 à 2.2 | `zoom` |
| `noir_et_blanc` | `true` ou `false` | `arret` |
| `texte` | 6 mots environ | `texte` |

**Comment l'app trouve les effets, en deux temps :**

1. **Observer** (température 0) : Gemini décrit la vidéo morceau par morceau et dit quelle caméra filme. Le code regroupe les morceaux d'une même caméra en **une seule prise** (`normaliserDecoupage`).
2. **Écrire** : Gemini invente l'idée pour la marque, sur ce découpage imposé. Le découpage mesuré passe toujours devant (`appliquerDecoupage`).

En une seule fois, Gemini donnait tantôt 1 plan, tantôt 3 pour la même vidéo. Si l'étape 1 échoue, l'app continue comme avant.

Gemini regarde **5 images par seconde** (`IMAGES_PAR_SECONDE`). Avec son réglage d'origine, une par seconde, il ratait les zooms courts.

Si la prise de Léa est plus courte que l'original, les effets se resserrent dans la même proportion. Limite : le zoom vise l'endroit où la personne se trouve **dans l'original**. Léa doit donc se placer pareil (la grille de « À filmer » aide).

### Ajouts de la refonte (champs facultatifs)

Les anciens storyboards n'ont pas ces champs : l'app met une valeur par défaut.

| Champ | Exemple avec Léa | Rôle |
|---|---|---|
| `concept` | « Montrer l'avant et l'après d'une pièce en 3 plans » | La recette du format en une phrase |
| `adaptation` | « On garde le rythme, Léa filme son atelier, pas un mannequin » | Ce qu'on change pour la marque |
| `plans[].role` | `accroche`, `coeur`, `chute` | Le premier plan est toujours `accroche`, le dernier toujours `chute` (forcé par `normaliserStoryboard`) |
| `plans[].titre_court` | « L'avant » | Le nom du plan sur sa carte |

Gemini fait 3 à 5 plans, une figure par personne (« Lui », « Elle »), et chaque action commence par un verbe.

## Réécrire la légende

Même fonction, avec `action: "legende"`. Rien n'est enregistré : l'app garde le texte jusqu'au bouton « Programmer ».

```json
{ "idee_id": "…", "action": "legende", "consigne": "question", "legende": "Le texte actuel" }
```

| `consigne` | Ce que Gemini fait |
|---|---|
| `court` | Plus court, une ou deux phrases |
| `drole` | Plus drôle, dans le ton de la marque |
| `question` | Finit par une question pour faire commenter |
| `pro` | Plus pro, sans emoji en trop |

Réponse : `{ "legende": "…", "hashtags": ["#…"] }` (5 hashtags au plus).

## Le format de la composition (idée photo ou carrousel)

Enregistré en texte JSON dans `idee.composition_image`. Une image pour une photo, 3 à 6 pour un carrousel.

```json
{
  "version": 1,
  "type": "photo",
  "titre": "Les deux tenues à plat",
  "pourquoi_ca_marche": "Épuré, symétrique, se lit en une seconde.",
  "images": [
    {
      "numero": 1, "cadrage": "large", "angle": "dessus",
      "sujet": "Les deux tenues à plat", "position_sujet": "centre",
      "lumiere": "Lumière du jour à gauche", "decor": "Fond clair uni", "pose": "Bien à plat",
      "accessoires": ["Une gourde"], "a_eviter": "Les plis et les ombres dures"
    }
  ],
  "retouche": "Un peu plus de lumière, pas de filtre.",
  "legende_suggeree": "Deux tenues, une même énergie.",
  "hashtags": ["#sportencouple"]
}
```

## Les fichiers

| Fichier | Rôle |
|---|---|
| `supabase/functions/_shared/aides.ts` | Les formats, le prompt, le nettoyage de la réponse de Gemini, la recherche du post source |
| `supabase/functions/_shared/aides.test.ts` | Les tests (11) : `node --experimental-strip-types supabase/functions/_shared/aides.test.ts` |
| `supabase/functions/generer-aides/index.ts` | La fonction Supabase : lit, appelle Meta et Gemini, enregistre |
| `supabase/functions/_shared/gemini.ts` | L'appel à Gemini. Si un modèle est saturé, à sec, muet ou vide, on passe tout de suite au suivant (3.6 Flash, 3.5 Flash, 3.5 Flash Lite, 3.1 Flash Lite), puis on refait un tour |
| `supabase/functions/_shared/francais.ts` | Remet les accents et les apostrophes oubliés par Gemini (« charge d emotions » devient « chargé d'émotions »), à la génération et à l'affichage |
| `src/lib/aides.ts` | Côté app : `lireAide(idee)` et `genererAide(supabase, ideeId)` |
| `src/components/aides/StoryboardViewer.tsx` | L'écran « Comment filmer » |
| `src/components/aides/CompositionViewer.tsx` | L'écran « À photographier » : le modèle en grand avec la grille, puis 4 gestes (décor, lumière, pose, cadre) et ce qu'il faut éviter |
| `src/components/aides/PlutotUnePhoto.tsx` | Sur une idée de Reel : « Publier plutôt une photo » (ou jusqu'à 10, en carrousel) |
| `src/lib/photo.ts` | Prépare la photo : remise droite, recadrée en 4:5, 1440 × 1800 au plus, lumière corrigée, enregistrée en JPEG |
| `src/components/aides/Cadre.tsx` | Le schéma de cadrage |
| `src/components/aides/ReelSource.tsx` | Le post source intégré |

## Utiliser dans l'app

```tsx
import { lireAide, genererAide } from "@/lib/aides";
import { StoryboardViewer } from "@/components/aides/StoryboardViewer";
import { CompositionViewer } from "@/components/aides/CompositionViewer";

// idee = ligne de la table idee
let aide = lireAide(idee);
if (!aide) aide = await genererAide(supabase, idee.id); // 10 à 40 s : afficher un écran d'attente

return aide.type === "video"
  ? <StoryboardViewer storyboard={aide} urlPost={idee.url_post} onFilmer={(n) => ouvrirCamera(n)} />
  : <CompositionViewer composition={aide} urlPost={idee.url_post} onPhotographier={(n) => ouvrirCamera(n)} />;
```

Le moment où on appelle `genererAide` : juste après le swipe à droite (en arrière-plan), pour que le storyboard soit prêt quand Léa ouvre l'idée.

## Mettre en ligne la fonction

1. Créer une clé sur aistudio.google.com (gratuite pour la démo).
2. Dans Supabase : *Edge Functions > Secrets*, ajouter :

| Secret | Obligatoire | Valeur |
|---|---|---|
| `GEMINI_API_KEY` | oui | La clé Gemini |
| `GEMINI_MODEL` | non | Par défaut `gemini-3.6-flash` |
| `GEMINI_MODEL_SECOURS` | non | Un ou plusieurs autres modèles (séparés par des virgules), essayés si le premier est saturé. Prendre les noms exacts dans Google AI Studio |
| `META_ACCESS_TOKEN` | non | Le jeton Meta (Business Discovery). Sans lui, Gemini travaille sans le post source |
| `INSTAGRAM_USER_ID` | non | L'id Instagram du compte magwear |
| `META_GRAPH_VERSION` | non | Par défaut `v25.0` |

Le nom du secret doit être **exactement** celui du tableau (`GEMINI_API_KEY`), sinon la fonction ne le trouve pas.

3. Déployer, au choix :
   - **Depuis un terminal**, à la racine du dépôt :
     ```bash
     npx supabase login
     npx supabase functions deploy generer-aides --project-ref mawttztpdzwjpropkvnl
     ```
   - **Depuis le tableau de bord Supabase** (c'est ce qui a été fait le 14/12) : lancer `python3 scripts/fichier-unique.py`, qui écrit `dist/generer-aides.ts` (tout le code en un seul fichier), puis le coller dans *Edge Functions > generer-aides > Code* et cliquer sur *Deploy*.

4. Tester : la fonction refuse les appels sans jeton valide (réponse 401 « Connecte-toi... »). Il faut soit être connecté dans l'app (cas normal), soit ajouter l'en-tête `Authorization: Bearer <clé secrète>` dans l'outil *Test* de Supabase (clé dans *Project Settings > API Keys*). Corps de test : `{ "idee_id": "<id>", "forcer": true }`.

## Les limites à connaître

| Limite | Conséquence | Ce qu'on fait |
|---|---|---|
| Meta ne donne pas le lien vidéo si le Reel utilise une musique protégée (dont la bibliothèque Instagram) ou si les téléchargements sont bloqués | Gemini n'a que la miniature | Storyboard quand même, sans « Regarde à 0:05 ». Pour la démo : choisir des Reels avec son original |
| Envoi direct de la vidéo à Gemini limité à environ 20 Mo | Au-delà, on envoie la miniature | Un Reel fait rarement plus |
| Le lecteur Instagram intégré ne se pilote pas | On ne peut pas sauter tout seul au bon moment | On affiche « Regarde à m:ss » |
| Niveau gratuit de Gemini | Les données envoyées peuvent servir à Google ; limites de débit | Suffisant pour la démo. Passer en payant avant un vrai lancement |
| Le nom du modèle Gemini change souvent | Erreur 404 si le modèle n'existe plus | Changer `GEMINI_MODEL` dans les secrets, sans toucher au code |
| Gemini saturé (erreur 503 « high demand ») ou trop lent | La fonction réessaie 3 fois par modèle (pauses de 2 puis 6 s, 60 s max par appel, 2 min au total), puis passe aux modèles de secours. Si rien ne marche, l'app affiche « Gemini est saturé en ce moment. Réessaie dans une minute. » | Pour la démo : générer les storyboards **avant**, ils restent enregistrés. Ajouter un `GEMINI_MODEL_SECOURS` |
