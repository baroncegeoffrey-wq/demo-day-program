---
name: montage-reel
description: La ligne directrice des Reels de Program (styles par niche, rythme, textes, lumière, interdits, test). À lire avant de toucher au montage, aux transitions, aux textes à l'écran, aux couleurs ou au rendu vidéo, donc à src/components/reel, _shared/montage.ts, src/lib/rythme.ts ou api/montage.
---

# Monter un Reel Program

Le but : Léa filme, l'app monte, et ça a l'air fait par une pro. Les vrais rushs sont le cœur du Reel. L'IA ne génère une image que pour dépanner (un plan manquant), jamais tout le Reel.

Pour la technique Remotion, lire aussi le skill `remotion-best-practices`. En cas de désaccord, **ce fichier gagne** : il note ce qui a cassé chez nous.

## 1. Choisir le style

`styleDeNiche()` le choisit d'après la niche. Les détails sont dans `STYLES` (`supabase/functions/_shared/montage.ts`).

| Style | Pour qui | Transitions | Mouvement | Couleurs et lumière |
|---|---|---|---|---|
| `emotion` | bijoux, cadeaux, famille, déco | fondus lumineux, zooms doux | lent | chaudes, halo visible |
| `dynamique` | sport, danse, auto | zoom, fouet, flash, coupes nettes | nerveux | contrastées, ombres froides |
| `elegant` | mode, beauté, luxe | coupes nettes, glissés | très léger | sobres, peu saturées |
| `fun` | food, humour, enfants, animaux | rebond, fouet, flash | joueur | vives |

Un seul style par Reel. Son motif de transitions se répète : c'est ce qui donne un fil. Ne pas ajouter une transition différente à chaque coupe.

## 2. Le rythme

- L'accroche tient dans les 3 premières secondes, avec l'image la plus forte.
- Chaque coupe tombe sur un temps de la musique (`calerSurTemps`). Jamais moins de 0,6 s par plan.
- La musique se choisit **avant de filmer**. On ne monte pas tant qu'elle n'est pas choisie.
- Si la musique de l'original s'arrête et repart (comique, raté), la scène se **joue sur le son**, lancé sur un 2e téléphone. On ne décale jamais le son pour le coller à la prise.

## 3. Filmer n'est pas monter

Un **plan** = ce que la créatrice filme. Un **effet** = ce que l'app ajoute au montage (`plans[].effets` : `zoom`, `arret`, `texte`).

- Même décor, même angle, l'action continue : c'est **une seule prise**, même si l'image zoome, se fige ou passe en noir et blanc.
- On ne demande jamais à la créatrice de filmer un zoom qu'on peut faire nous-mêmes.
- `decouperPrise()` (`_shared/montage.ts`) coupe la prise en morceaux. Coupe nette entre eux, même lumière partout.

Exemple : le couple qui rate le champagne. Un plan fixe de 31 s, un zoom sur elle à 9 s, un autre à 17 s, une image figée en noir et blanc à 22 s avec le titre. Donc 1 plan et 4 effets, pas 3 plans.

Cas à part, le **diaporama** : des photos à publier avec une musique (`photo_entiere`). Chaque photo reste entière, en 4:5 sur fond flouté, 3 s au moins, sans recorriger sa lumière (déjà faite à la prise).

## 4. Les textes

- 6 mots maximum par plan, un seul mot fort en couleur.
- Le texte disparaît avant la transition : deux textes ne se croisent jamais.
- Vérifier les accents et les apostrophes sur une image rendue.
- Garder le haut et le bas libres : Instagram y pose ses boutons.

## 5. La lumière

- D'abord corriger chaque clip, ensuite donner le style. Dans cet ordre.
- Rester léger : l'or reste doré, l'argent reste gris, la peau reste naturelle, les blancs ne brûlent pas.
- L'effet doit se sentir, pas se voir. Si on remarque le filtre, il est trop fort.
- Un filtre ne rattrape pas un plan flou ou filmé dans le noir : il vaut mieux demander de le refilmer.

## 6. Interdits (déjà essayés, ça casse)

- **Flou ou filtre CSS/SVG sur une grande image** au rendu serveur : l'image sort en carreaux. Flouter en petit puis agrandir, ou passer par WebGL.
- **Rendre plusieurs images à la fois** (`concurrency` au-dessus de 1) avec des effets lourds : Chrome répète des bandes de l'image. Pour aller plus vite, on ajoute des machines (`partager` dans `src/lib/assembler.ts`), pas des images en parallèle.
- **Des fondus partout** : ça fait diaporama.
- **Une image de fin de marque par défaut** : seulement si la créatrice la demande.
- **Une musique copiée dans le code ou le dépôt** : elle vient du choix de la créatrice.

## 7. Tester avant de pousser

1. `npm test`, `npm run lint`, `npm run build`.
2. Rendre un vrai fichier : `node scripts/rendu-reel.mjs plan.json <dossier public> reel.mp4`.
3. **Regarder des images du fichier**, pas seulement le code : une au milieu de chaque plan, une au milieu de chaque transition.
   `ffmpeg -i reel.mp4 -vf "fps=2,scale=200:-1,tile=8x4" -frames:v 1 planche.jpg`
4. Comparer avant et après sur les **mêmes** rushs.
5. Noter le temps de rendu : le serveur coupe à 5 minutes.

Exemple avec Léa : on change le halo du style `emotion`. On rend son Reel de bougies avant et après, on regarde la flamme et le blanc de la cire. Si la cire est brûlée, on baisse.

## 8. Après un changement

Mettre à jour ce fichier si une règle change, et `docs/montage-publication.md`. Si `_shared/montage.ts` a changé, la fonction `generer-aides` est à redéployer.
