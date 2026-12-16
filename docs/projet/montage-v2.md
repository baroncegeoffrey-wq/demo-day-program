# Montage v2 : « un clic, et c'est ouf »

État au 15/12. Constat de Geoffrey : le montage automatique (coupes + textes) ne fait pas mieux qu'un montage basique. Il faut un résultat qui claque, en un clic.

## Ce qui manquait

| Problème | Pourquoi ça fait « basique » |
|---|---|
| Pas de musique pendant le montage | Les coupes ne tombent sur rien, il n'y a pas d'énergie |
| Vitesse constante | Les Reels sport qui marchent accélèrent puis ralentissent sur le moment fort |
| Pas d'effets d'impact | Pas de flash, de secousse ni de zoom qui claque sur les temps forts |
| Texte posé, pas animé | Le texte doit s'écraser à l'écran, les chiffres compter |
| Un seul style | Une créatrice veut pouvoir dire « autre chose » et voir une autre version |

## Ce qui est prêt (testé le 15/12)

Le style **Velocity** : `src/components/reel/ReelVelocity.tsx`. Rendu sur les rushs Hyrox de Geoffrey : 16 s, 1080×1920.

| Effet | Comment |
|---|---|
| Coupes sur la musique | 120 BPM, un temps = 15 images ; chaque plan dure 4 temps |
| Vitesse qui varie | 1 temps à 2,2×, 2 temps à 0,45× sur le moment fort, 1 temps à 1,3× |
| Impact | Flash blanc, zoom 1,16 → 1, secousse sur chaque temps fort |
| Texte tampon | Énorme, s'écrase puis se pose ; « 1 000 M » compte de 0 à 1 000 |
| Étalonnage | Contraste et saturation montés, vignette |
| Musique | Beat 120 BPM synthétisé (libre de droits) avec montée, drop et impacts |

Le montage est décrit par une **liste** (morceaux, textes, temps forts). Aujourd'hui je l'ai écrite à la main en regardant les rushs ; demain, c'est Gemini qui l'écrit.

## Le bouton « Monte-moi ça » (la cible)

```mermaid
flowchart LR
    A["Léa dépose ses rushs<br/>(même longs)"] --> B["Gemini regarde tout<br/>et note les moments forts"]
    B --> C["Gemini écrit le plan de montage<br/>(liste Velocity)"]
    C --> D["Remotion monte<br/>3 versions"]
    D --> E["Léa choisit<br/>ou dit « encore »"]
    E --> F["Retouche à la voix,<br/>puis Programmer"]
```

1. **Gemini repère les moments forts.** L'API sait renvoyer des minutages précis (format MM:SS) ; on lui demande pour chaque rush : le meilleur passage, l'action, le pic (le moment à ralentir), et si le cadre est vertical ou horizontal.
2. **Gemini écrit le plan de montage** au format de `ReelVelocity` : quel rush, à quel moment, quelle vitesse, quel texte, calé sur les temps de la musique choisie.
3. **Trois versions d'un coup** : Velocity (sport, énergie), Cinéma (lent, fondus, grain), Face caméra (texte au centre, coupes nettes). Léa en choisit une, ou appuie sur « Une autre » pour relancer.
4. **La retouche à la voix** (déjà prête) s'applique ensuite.

## Compléter les rushs avec de l'IA

Pour ce qui manque dans les rushs : un plan d'ouverture, un plan produit, une transition.

| Usage | Exemple avec Léa | Outil |
|---|---|---|
| Animer une photo produit | Les deux tenues à plat qui « s'envolent » vers la caméra | Image → vidéo (Kling 3, Gemini Omni Flash) |
| Plan d'ouverture | Une salle de sport vide au lever du jour, avant le décompte | Texte → vidéo |
| Transition | Le passage d'un plan à l'autre par un mouvement généré (première et dernière image imposées) | Kling O1 / O3 (image de début et de fin) |
| Changer le décor | « Mets-nous sur un toit au coucher du soleil » | Gemini Omni Flash (vidéo → vidéo) |

Coût indicatif : de 0,05 $ à 0,40 $ la seconde selon le modèle, donc 0,50 $ à 2 $ pour un plan de 5 s. Gemini Omni Flash passe par la même clé Gemini que nous utilisons déjà ; Kling passe par fal.ai (une clé de plus).

Garde-fou : les plans générés servent d'appui (ouverture, produit, transition), pas à remplacer Léa. Un Reel « tout IA » ne marche pas pour une petite marque : les gens suivent une personne.

## Ordre de travail proposé

| Quand | Quoi |
|---|---|
| Avant le Démo Day | Velocity dans l'app comme style au choix ; Gemini écrit le plan de montage à partir des rushs ; 3 versions |
| Après | Musiques sous licence (la musique Instagram ne peut pas être téléchargée pour caler les coupes ; il faut une banque libre de droits ou des beats générés) |
| Après | Plans générés par IA (clé fal.ai ou Gemini Omni Flash) |
| App mobile | Rendu sur le téléphone (Media3 / AVFoundation) ou sur un serveur Remotion |

## Rendre le Reel Velocity sur un ordinateur

```bash
COMPOSITION=velocity node scripts/rendu-reel.mjs velocity.json <dossier public> reel.mp4
```

`velocity.json` contient `morceaux`, `textes`, `coups`, `musique`, `compte`, `fin_de` (voir `ReelVelocity.tsx`).
