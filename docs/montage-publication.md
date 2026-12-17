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
| La musique n'est pas dans le fichier MP4 | Instagram l'ajoute à la publication (on ne peut pas télécharger les sons) | Rien à faire |

## 2. Retoucher à la voix

Sous le Reel, le bloc « Retouche ton Reel » : un bouton micro (dictée du navigateur, en français) ou un champ texte.

| Léa dit | Ce qui change dans `post.montage` |
|---|---|
| « Texte plus gros en rose » | `texte: "grand"`, `couleur: "#FF5FA2"` |
| « Enlève le dernier plan » | `plans: [{ numero: 3, retire: true }]` |
| « Couleurs plus chaudes » | `etalonnage: "chaud"` |
| « Coupe le son de la vidéo » | `son_video: 0` |
| « Une musique plus énergique » | ouvre la liste des sons sur « musique énergique » |

Comment : `generer-aides` (action `retouche`) envoie à Gemini la phrase, les plans et les réglages actuels. Gemini rend les nouveaux réglages et une phrase de réponse (« Texte agrandi en rose, dernier plan retiré. »). L'app les enregistre et le Reel se remonte tout seul. Testé le 14/12 : environ 20 secondes.

Les réglages possibles sont dans `supabase/functions/_shared/montage.ts` : taille et style du texte (CapCut, bulle, discret), couleur des mots forts, transitions (douces, rapides, aucune), étalonnage (naturel, chaud, froid, punchy, noir et blanc), fin à la marque, volume du son des clips, et par plan : texte, durée, vitesse, retiré.

## 3. La musique

Le bloc « Musique » ouvre trois onglets : **Tendance** (les sons du moment sur Instagram), **Son de l'original** (le son du compte qui a fait la tendance, s'il est autorisé), **Chercher**. On écoute l'extrait et on choisit. Le choix va dans `post.audio`.

Instagram ne donne que les sons autorisés pour les applis : le choix peut être plus petit que dans l'appli Instagram. L'extrait sert à écouter dans l'app ; le vrai son est posé par Instagram au moment de la publication (`audio_configuration` : son à 80, vidéo à 40).

Testé le 14/12 : 20 sons tendance trouvés avec le jeton actuel.

## 4. La publication (fonction `publier-posts`)

| Appel | Qui | Ce qui se passe |
|---|---|---|
| `{}` avec la clé serveur | Make ou pg_cron, toutes les 5 min | Publie les posts `programme` dont l'heure est passée (5 au plus) |
| `{ "post_id": "…" }` avec le jeton de Léa | L'app | Publie ce post tout de suite (seulement le sien) |
| `"essai": true` | Les deux | Ne publie rien, dit ce qui partirait |

Étapes : lien signé vers `reel.mp4` (ou les photos), conteneur Instagram `REELS` avec la légende, attente du traitement par Meta, `media_publish`, puis `post.statut = publie` et `post.instagram_url`.

Testé le 14/12 en essai : le post Hyrox partirait en Reel avec sa légende et ses 5 hashtags.

### Une photo ou un carrousel

Pas de montage, pas de musique : la page du post montre les photos comme sur Instagram (`src/components/post/ApercuPhotos.tsx`) et le bouton « Programmer » est là tout de suite.

- Une idée `photo` ou `carrousel` part toujours en photo.
- Une idée de Reel part en photo si Léa a touché « Publier plutôt une photo ». On le reconnaît au nom des fichiers : `photo-1-….jpg` (à publier) au lieu de `plan-1-….mp4` (à monter). Voir `estPostPhoto` dans `src/lib/posts.ts`.
- Si un `reel.mp4` existait déjà, il est retiré au moment de programmer : sinon c'est lui qui partirait.

Exemple : Léa n'a pas le temps de filmer. Elle prend 2 photos de sa bague, l'app les recadre en 4:5, et son carrousel part jeudi à 18 h.

## Ce qu'il reste à faire pour publier pour de vrai

1. **Le jeton Meta** : le régénérer avec la permission `instagram_content_publish` et le remettre dans les secrets Supabase (`META_ACCESS_TOKEN`). L'app Meta reste en mode développement : ça suffit pour le compte magwear, qui en est administrateur.
2. **Le passage toutes les 5 minutes** : un scénario Make (déclencheur « toutes les 5 minutes », module HTTP vers `publier-posts` avec la clé serveur), ou pg_cron.
3. Plus tard, pour d'autres créatrices : un jeton Instagram par créatrice (aujourd'hui, un seul compte).

## Mise à jour du 15/12 : montage fluide et musique dans la vidéo

- **Transitions** : par défaut « douces », un fondu de 0,5 s avec un léger zoom (l'image qui part grossit, la suivante arrive d'un petit zoom arrière). Le texte du plan s'efface juste avant le fondu, pour ne pas se mélanger avec le suivant. Le « punch » d'entrée ne reste que sur l'accroche.
- **Musique** : le son Instagram choisi est mixé directement dans le MP4 (il arrive en douceur et s'éteint sur la dernière demi-seconde). Ce que la créatrice télécharge, c'est ce qui sera publié. `post.audio.integre = true` dit à la publication de ne pas rajouter le son une deuxième fois (`configurationAudio` renvoie `null`).
- **Fin** : plus d'image de fin par défaut, on monte juste les plans. Si on la demande à la voix (« ajoute une fin avec le nom de la marque »), elle prend la couleur de la marque (`reglages.couleur`), avec un texte sombre ou blanc selon ce qui se lit le mieux.

Exemple avec Léa : elle choisit un son tendance. Le Reel se remonte tout seul avec la musique dedans, elle tape « Écouter avec la musique » et entend exactement ce qui partira sur Instagram.

## Mise à jour du 15/12 (midi) : montage sur serveur, son choisi avant

**Pourquoi.** Sur iPhone, le montage dans Safari saccadait (lecture des .mov pendant le rendu). Le même montage sur un vrai serveur est fluide.

**Comment.**
- Au build, `scripts/bundle-remotion.mjs` prépare le montage (dossier `.remotion`, le même `ReelComposition` que dans l'app).
- La route `src/app/api/montage/route.ts` démarre une machine Vercel Sandbox (Chrome + Remotion déjà installés grâce à une sauvegarde, créée automatiquement au premier montage), y rend le MP4 avec les vrais clips, puis range `reel.mp4` dans Supabase avec les droits de la créatrice (son jeton, la RLS s'applique). Aucune clé secrète.
- Le téléphone suit l'avancement en direct. S'il quitte l'écran, le montage continue et le Reel est rangé quand même.
- Si le serveur ne répond pas, l'app monte dans le téléphone comme avant (secours).

**Le son d'abord.** Quand tous les plans sont filmés, l'app demande le son avant de monter :
- « Garder le son de la vidéo d'origine » (recommandé) : on lit le son directement dans la vidéo source. Les plans reprennent déjà son découpage, donc les coupes tombent au même endroit que dans l'original.
- Une autre musique : l'app trouve son tempo (`src/lib/rythme.ts`, puis `estimerTempo` et `calerSurTemps` dans `_shared/montage.ts`) et met chaque coupe sur un temps.
- Sans musique : on garde le son des vidéos. Avec une musique, le son des clips passe en fond (25 %).

Exemple avec Léa : ses 3 plans sont filmés, elle touche « Garder le son de la vidéo d'origine ». Une minute plus tard, son Reel est prêt, avec la musique de la tendance et les coupes pile sur le rythme.

## Mise à jour du 15/12 (après-midi) : un style de montage selon la niche

Les fondus partout faisaient amateur. Les Reels qui marchent coupent net sur le temps, avec des gestes qui changent selon le ton.
L'app choisit un **style** d'après la niche (`styleDeNiche` dans `_shared/montage.ts`, à partir de la niche, du territoire, de l'activité et du titre de l'idée) :

| Style | Pour qui | Transitions (motif qui revient) | Dans chaque plan |
|---|---|---|---|
| `dynamique` | sport, danse, street | zoom, coupe nette, coup de fouet, coupe, flash | petit zoom d'entrée, poussée légère |
| `emotion` | bijoux, cadeau, famille, mariage | fondu lumineux (halo chaud), zoom doux, coupe | zoom lent (+9 %), voile chaud |
| `elegant` | mode, beauté, luxe | coupe, glissé, coupe, zoom doux | poussée très légère |
| `fun` | food, humour, enfants | rebond, coup de fouet, coupe, flash | petit zoom d'entrée |

Le motif revient au fil des coupes : le monteur garde un fil, il ne change pas d'effet à chaque plan. Le texte d'un plan s'efface juste avant sa transition. `reglages.style` (dicté à la voix plus tard) passe devant le choix automatique ; `transitions: "aucune"` donne des coupes nettes partout.

Exemple avec Léa (bijoux gravés, cadeaux) : style `emotion`, ses plans se fondent avec un halo chaud et la caméra avance doucement, comme dans les Reels de bijouterie qui font pleurer les mamans.

**Le son de l'original** n'est proposé que s'il est vraiment audible (`aDuSon` dans `src/lib/rythme.ts`) : Instagram retire parfois la musique sous licence de la vidéo qu'il donne aux applis. Dans ce cas, l'app le dit et propose les sons tendance.

## Mise à jour du 16/12 : la lumière et les couleurs

**Pourquoi.** Les plans filmés à des moments différents n'allaient pas ensemble, et l'image restait « téléphone ».

**Ce qui se passe, dans l'ordre.**

| Étape | Où | Ce que ça fait |
|---|---|---|
| Mesurer | `src/lib/lumiere.ts`, dans le téléphone, juste avant le montage | Regarde 3 images par clip : trop sombre ? trop jaune ? |
| Corriger | `mesurerLumiere` et `courbesImage` (`_shared/montage.ts`) | Éclaircit et rééquilibre chaque clip, sans forcer (une scène de nuit reste une scène de nuit) |
| Donner le style | `STYLES[...].image` | Couleurs de la niche, halo sur les zones claires, netteté, grain (`ImageEtalonnee.tsx`) |
| Lier les plans | `Lumiere` dans `ReelComposition.tsx` | Un reflet lent et des bords assombris sur tout le Reel |

`reglages.lumiere` : `aucune`, `douce` (par défaut), `forte`. Léa peut le dire à la voix (« plus de lumière ») une fois la fonction `generer-aides` redéployée.

Exemple avec Léa : son plan de bougies filmé le soir est sombre et jaune. Il ressort plus clair, et il va avec son plan d'atelier filmé le matin.

**À savoir**
- L'étalonnage complet tourne sur le serveur. L'aperçu et le montage de secours dans le téléphone ont une version simple (luminosité, contraste, reflet), donc le Reel final est plus beau que l'aperçu.
- Pas de grand filtre CSS ou SVG sur l'image, et **une seule image rendue à la fois** (`concurrency: 1`) : à plusieurs, Chrome répète des bandes de l'image (effet mosaïque).
- Remotion compressait chaque image en JPEG 80 avant la vidéo. On est à 96.
- Un Reel de 11 s prenait 4 min sur une seule machine (mesuré sur Vercel le 16/12), pour une limite de 5 min. Le rendu est maintenant **partagé entre 2 à 5 machines**, plus une pour le son, puis recollé sans perte (`src/lib/assembler.ts`). Chaque Reel consomme donc plusieurs machines Vercel : on évite de « Remonter » pour rien.
- Aucun effet ne rattrape une vidéo floue ou filmée dans le noir.

## Mise à jour du 16/12 (après-midi) : jouer la scène sur la musique

**Le problème.** Dans certains Reels, la musique s'arrête puis repart. Celui du champagne : elle se coupe à chaque raté. Si Léa joue la scène à son rythme, les coupures tombent à côté.

**La solution.** Léa lance le son de l'original sur un 2e téléphone et joue la scène dessus.

1. Le guide « À filmer » montre quand la musique s'arrête (`silences`) et donne un bouton pour la lancer.
2. Au montage, l'app reconnaît la musique dans la prise et trouve quand elle démarre (`trouverDecalage`).
3. Le montage commence à ce moment-là. Les zooms, l'arrêt sur image et le texte restent aux mêmes secondes que dans l'original (`decouperPrise` avec `synchro`).

Si la musique ne s'entend pas dans la prise, l'app le dit. Cela ne sert que pour une prise unique avec « Le son de la vidéo d'origine ».

## Le parcours : la musique avant le tournage (16/12)

```mermaid
flowchart LR
    A["Aperçu<br/>de ton Reel"] --> B["Choisis<br/>ta musique"] --> C["À filmer"] --> D["Montage<br/>calé dessus"] --> E["Programmer"]
```

Le choix est rangé dans `post.audio` dès ce moment (le post brouillon est créé). Le montage ne redemande rien. On peut changer de musique pendant le tournage ou après : le Reel se remonte.

Exemple avec Léa : pour le champagne, elle prend « Le son de la vidéo d'origine » et le guide lui explique comment jouer dessus. Avec un son tendance, elle filme à son rythme.

## Mise à jour du 17/12 : une prise bien plus courte que l'original

Avec le son de l'original, les effets tombent aux mêmes secondes que dans la vidéo d'origine. Si Léa ne filme que 8 s sur 31, ils tombaient tous après la fin : le Reel sortait sans une seule coupe. Maintenant, si la prise fait moins de 60 % de l'original et rate le dernier effet (`priseTropCourte`), les coupes se resserrent pour rentrer toutes, et l'app le dit. Elles ne tombent alors plus pile sur la musique.

## Mise à jour du 17/12 : une prise, plusieurs exercices

Quand l'original n'a qu'un plan, la créatrice filme d'une traite. L'app coupe maintenant **à chaque changement d'exercice** dans sa vidéo à elle.

1. La fonction `couper-prise` envoie sa vidéo à Gemini, qui rend un passage par exercice, sans les temps morts.
2. Le résultat est rangé dans `post.montage.coupes` (une analyse par vidéo, pas plus).
3. `passagesEnPlans` (`_shared/coupes.ts`) en fait des plans : durée totale proche de l'original, coupes posées sur la musique.
4. Le bloc « Tes coupes » (`CoupesPrise.tsx`) permet d'enlever un passage, de bouger un bord ou de « Couper ici » à la main.

Si la fonction n'est pas installée ou ne répond pas, le Reel se monte comme avant et la coupe à la main reste possible.
Avec plusieurs passages, les zooms et arrêts sur image de l'original ne sont pas posés.

**Installer la fonction** : `python3 scripts/fichier-unique.py couper-prise`, puis coller `dist/couper-prise.ts` dans Supabase (Edge Functions, nouvelle fonction nommée `couper-prise`). Elle utilise le secret `GEMINI_API_KEY` déjà en place.

## Mise à jour du 17/12 (soir) : suivre le rythme de l'original

Pour une vidéo filmée d'une traite, `couper-prise` regarde maintenant **deux** vidéos en même temps :

| Vidéo | Ce qu'on en tire | Rangé dans `post.montage.coupes` |
|---|---|---|
| Celle de la créatrice | Un passage par exercice, sans les temps morts, avec son énergie (1 calme, 2 normal, 3 intense) | `passages` |
| Le Reel d'inspiration | Son rythme : un créneau (durée, énergie) à chaque changement de mouvement, même s'il est filmé en un seul plan | `rythme` |

Ensuite, `associer` (`_shared/coupes.ts`) donne à chaque créneau un moment de la vidéo. C'est du calcul, pas de l'IA : même entrée, même résultat. Ses règles : garder l'ordre de la vidéo, n'oublier aucun exercice, rapprocher les énergies. Si le rythme n'est pas trouvé, la durée est partagée entre les exercices.

**La durée du Reel** (`coupes.duree`) : « Comme l'original » (par défaut) ou « Tout garder » (tous les exercices en entier, sans les temps morts ; le son est relancé s'il est plus court).

Exemple : Geoffrey filme 43 s, l'original en dure 19. « Comme l'original » fait 19 s, piochées du début à la fin de sa vidéo. « Tout garder » fait environ 31 s.

La fonction ne télécharge l'original que depuis les serveurs vidéo d'Instagram (`cdninstagram.com`, `fbcdn.net`).

## Mise à jour du 17/12 (nuit) : quand le serveur de montage refuse

Le serveur de montage (Vercel Sandbox) a un quota gratuit de **5 heures de calcul par mois**. Au-delà, Vercel répond 402 jusqu'au cycle suivant, ou jusqu'au passage à l'offre Pro. C'est arrivé le 17/12 après une journée d'essais.

L'app monte alors **dans le téléphone**. Elle cherche d'abord un format que ce téléphone sait écrire (`choisirFormat` dans `src/lib/montage.ts`) : certains Android refusent le H.264 « High ». Sur mobile, le Reel de secours sort en 720 × 1280. Il faut garder l'écran ouvert.

