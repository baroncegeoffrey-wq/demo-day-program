# CLAUDE.md : règles du projet Program

Ce fichier est lu par Claude Code au début de chaque session. Il dit ce qu'est le projet et comment travailler dessus.

## Le projet

Program aide les solo-entrepreneuses à publier régulièrement sur Instagram : idées chaque lundi, création guidée avec leurs vraies photos et vidéos, calendrier, publication programmée, statistiques.
Projet Démo Day Alegria, rendu le **18/12/2026**. Priorité : une démo qui marche de bout en bout, pas un produit complet.

Avant de toucher à la base, lis `docs/base-de-donnees/00_vue-ensemble.md`.

## La stack

- **Front** : Next.js 16 (App Router, TypeScript, Tailwind), déployé sur Vercel. **Lire `AGENTS.md`** : Next 16 a changé beaucoup de choses, la doc à jour est dans `node_modules/next/dist/docs/`. `cacheComponents` est volontairement désactivé. Les pages sont des composants client (`"use client"`) qui lisent Supabase avec `supabase()` (`src/lib/supabase.ts`) et sont entourées de `<Protege>` quand il faut être connecté.
- **Base, comptes, fichiers** : Supabase, projet hébergé dans l'org « magwear » (région eu-west-3).
- **Données Instagram** : API Meta (Instagram API with Facebook Login). Business Discovery pour lire les comptes pro de la niche. Appelée côté serveur uniquement.
- **Automatisations** : Make, qui appelle l'API Meta et écrit dans Supabase avec la clé `service_role`.
- **API Gemini** : aides de création des idées gardées. Elle regarde la vidéo du Reel source et écrit le storyboard (ou la composition pour une photo).
- **Plus tard** : API Instagram (publication).

## Qui écrit où

- **Le front** (clé `anon`, RLS) : met à jour `creatrice`, swipe `idee` (statut, jour_prevu), crée et modifie `post` et `media`.
- **Le serveur** (Make, fonctions, clé `service_role`) : écrit `univers_marque`, crée les `idee` et écrit leurs aides (`storyboard`, `composition_image`, via l'API Gemini), crée et envoie les `rappel`, écrit les `statistique`, passe les posts en `publie`.
- **Le trigger `a_l_inscription`** : crée la ligne `creatrice` à chaque nouveau compte. Ne jamais faire d'insert dans `creatrice` depuis le front.

## Règles absolues

1. **Aucune clé secrète dans le code ni dans Git.** Seules la `SUPABASE_URL` et la clé publique (`anon`) peuvent être côté front. La clé `service_role` reste côté serveur (fonctions Supabase, Make).
2. **Toute table a la RLS activée**, avec une règle qui limite chaque créatrice à ses propres données. Une nouvelle table sans RLS est un bug. Elle doit aussi avoir ses **GRANT** (Supabase n'en donne plus tout seul) : voir `20261214150000_droits_api.sql`.
3. **On ne modifie jamais une migration déjà appliquée.** On ajoute un nouveau fichier `supabase/migrations/AAAAMMJJHHMMSS_description.sql` (date et heure, format Supabase).
4. **Chaque changement de la base met à jour la doc** : la fiche de la table dans `docs/base-de-donnees/` et le schéma de `00_vue-ensemble.md`.
5. **Un commit par étape qui marche**, une branche par nouveauté.

## Fusionner son travail

Chacune et chacun fusionne **son propre travail** dans `dev/refonte`. Pas besoin d'attendre Geoffrey.

1. Partir de `dev/refonte` à jour, travailler sur sa branche (ex. `lot/profil-adeline`), pousser, ouvrir une pull request **vers `dev/refonte`**.
2. Vérifier : `npm run lint`, `npm test` et `npm run build` passent, et GitHub n'affiche pas de conflit.
3. Quand la personne dit « fusionne », Claude fusionne la pull request lui-même. Sinon, elle clique sur « Merge pull request » dans GitHub.
4. Prévenir le groupe en une phrase.

**Faire regarder par quelqu'un d'autre avant**, si ça touche à toute l'app : l'accueil, la barre du bas, une migration de la base, ou le lot d'une autre personne.

**Une migration** s'applique dans Supabase juste avant de fusionner, par la personne qui l'a écrite.

**`main`, c'est l'app en ligne.** On y fusionne `dev/refonte` une seule fois, tous ensemble, le jeudi 17/12 au matin. Aucune pull request directe vers `main` d'ici là.

Exemple : Adeline a fini la page Profil de Léa. Tout est vert, elle dit « fusionne » à son Claude, puis écrit au groupe « Profil fusionné ».

## Le front

- Mobile d'abord (`max-w-md`), boutons d'action importants **en bas, sous le pouce**.
- Avant de pousser : `npm run lint` et `npm run build` doivent passer.
- Variables d'environnement côté navigateur : seulement `NEXT_PUBLIC_SUPABASE_URL` et `NEXT_PUBLIC_SUPABASE_ANON_KEY`.

## Les skills du dépôt

Dans `.claude/skills/`, chargés tout seuls par le Claude Code de chacune :

- `montage-reel` : **notre** ligne directrice (styles par niche, rythme, textes, lumière, interdits, test). À lire avant de toucher au montage.
- `remotion-best-practices` : les bonnes pratiques officielles de Remotion. Ne pas le modifier à la main ; mise à jour : `npx skills update`.

## Conventions de nommage

- Tables et colonnes en **français, minuscules, sans accent, au singulier** : `creatrice`, `idee`, `date_publication`.
- Clés étrangères : `nomtable_id` (ex. `creatrice_id`).
- Valeurs de statut en minuscules sans accent : `proposee`, `ecartee`, `brouillon`.
- Identifiants en uuid partout (`gen_random_uuid()`).
- L'identifiant d'une créatrice est **le même uuid que son compte** (`auth.users.id`). C'est ce qui permet la RLS avec `auth.uid()`.

## Style de la doc et des textes

- Français simple, phrases courtes. On écrit pour quelqu'un qui découvre le projet.
- Pas de tiret long (cadratin) : utiliser des deux-points, des virgules ou des parenthèses.
- Toujours un exemple concret avec Léa (Atelier Léa), notre persona.
- Schémas en Mermaid pour que GitHub les affiche.

## Les valeurs autorisées (à respecter dans le code)

| Table.colonne | Valeurs |
|---|---|
| `idee.statut` | `proposee`, `gardee`, `ecartee` |
| `post.statut` | `brouillon`, `programme`, `publie` |
| `media.type` | `photo`, `video` |
| `univers_marque.source` | `meta` |
| `creatrice.posts_par_semaine` | de 1 à 7 |

`idee.storyboard` et `idee.composition_image` contiennent du JSON au format décrit dans `docs/aides-creation.md`. Toujours passer par `normaliserStoryboard` / `normaliserComposition` (`supabase/functions/_shared/aides.ts`) avant d'enregistrer.

Toutes les tables ont `created_at` et `updated_at` (mis à jour par le trigger `maj_updated_at`). Toute nouvelle table doit les avoir aussi.
