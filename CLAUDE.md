# CLAUDE.md : règles du projet Program

Ce fichier est lu par Claude Code au début de chaque session. Il dit ce qu'est le projet et comment travailler dessus.

## Le projet

Program aide les solo-entrepreneuses à publier régulièrement sur Instagram : idées chaque lundi, création guidée avec leurs vraies photos et vidéos, calendrier, publication programmée, statistiques.
Projet Démo Day Alegria, rendu le **18/12/2026**. Priorité : une démo qui marche de bout en bout, pas un produit complet.

Avant de toucher à la base, lis `docs/base-de-donnees/00_vue-ensemble.md`.

## La stack

- **Front** : à définir avec l'équipe (on part sur une app web déployée sur Vercel).
- **Base, comptes, fichiers** : Supabase, projet hébergé dans l'org « magwear » (région eu-west-3).
- **Mise en ligne** : Vercel, relié à ce dépôt GitHub.
- **Automatisations** : Make, appelé par webhook, qui lit et écrit dans Supabase.
- **Plus tard** : API Claude (idées, textes), API Instagram (publication, stats).

## Règles absolues

1. **Aucune clé secrète dans le code ni dans Git.** Seules la `SUPABASE_URL` et la clé publique (`anon`) peuvent être côté front. La clé `service_role` reste côté serveur (fonctions Supabase, Make).
2. **Toute table a la RLS activée**, avec une règle qui limite chaque créatrice à ses propres données. Une nouvelle table sans RLS est un bug.
3. **On ne modifie jamais une migration déjà appliquée.** On ajoute un nouveau fichier `supabase/migrations/AAAAMMJJ_description.sql`.
4. **Chaque changement de la base met à jour la doc** : la fiche de la table dans `docs/base-de-donnees/` et le schéma de `00_vue-ensemble.md`.
5. **Un commit par étape qui marche**, une branche par nouveauté.

## Conventions de nommage

- Tables et colonnes en **français, minuscules, sans accent, au singulier** : `creatrice`, `idee`, `date_publication`.
- Clés étrangères : `nomtable_id` (ex. `creatrice_id`).
- Valeurs de statut en minuscules sans accent : `proposee`, `a_preparer`, `jour_j`.
- L'identifiant d'une créatrice est **le même uuid que son compte** (`auth.users.id`). C'est ce qui permet la RLS avec `auth.uid()`.

## Style de la doc et des textes

- Français simple, phrases courtes. On écrit pour quelqu'un qui découvre le projet.
- Pas de tiret long (cadratin) : utiliser des deux-points, des virgules ou des parenthèses.
- Toujours un exemple concret avec Léa (Atelier Léa), notre persona.
- Schémas en Mermaid pour que GitHub les affiche.

## Les valeurs autorisées (à respecter dans le code)

| Table.colonne | Valeurs |
|---|---|
| `idee.statut` | `proposee`, `gardee`, `passee` |
| `post.statut` | `a_preparer`, `programme`, `publie` |
| `media.type` | `photo`, `video` |
| `rappel.moment` | `veille`, `jour_j` |
| `creatrice.posts_par_semaine` | de 1 à 7 |
