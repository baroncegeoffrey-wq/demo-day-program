# Documentation de Program

Le sommaire. Lis dans l'ordre si tu découvres le projet.

| # | Document | Pour comprendre quoi | Temps |
|---|---|---|---|
| 1 | [README du projet](../README.md) | Ce que fait l'app, la stack, où on en est | 5 min |
| 1 bis | [Le cadrage du projet](projet/README.md) | Le brief, le parcours de Léa, les écrans E1 à E14, le design | 15 min |
| 2 | [Glossaire](glossaire.md) | Les mots techniques (table, clé, RLS, migration...) | 5 min |
| 3 | [Vue d'ensemble de la base](base-de-donnees/00_vue-ensemble.md) | Le plan complet des données et comment elles s'enchaînent | 10 min |
| 4 | Les fiches des tables (ci-dessous) | Le détail de chaque table, de A à Z | 3 min par table |
| 5 | [Aides de création](aides-creation.md) | Le storyboard et la composition écrits par Gemini, et l'écran qui les montre | 10 min |
| 6 | [Recherche des idées](recherche-idees.md) | Comment la fonction `chercher-idees` trouve les posts qui marchent dans la niche | 5 min |

## Les 7 tables, dans l'ordre du parcours de Léa

| Étape | Table | En une phrase |
|---|---|---|
| 1. Marque | [creatrice](base-de-donnees/01_creatrice.md) | Le profil de l'utilisatrice, créé tout seul à l'inscription |
| 1. Marque | [univers_marque](base-de-donnees/02_univers_marque.md) | Ce que l'app a compris de sa marque (via l'API Meta) |
| 2. Collecte et 3. Swipe | [idee](base-de-donnees/03_idee.md) | Les posts publics qui marchent, à swiper |
| 4. Création | [post](base-de-donnees/04_post.md) | Sa publication : brouillon, programmée, publiée |
| 4. Création | [media](base-de-donnees/05_media.md) | Les photos et vidéos d'un post |
| 4. Création | [rappel](base-de-donnees/06_rappel.md) | Les rappels avant publication |
| 5. Résultats | [statistique](base-de-donnees/07_statistique.md) | Les résultats d'un post, jour par jour |

## Comment chaque fiche est construite

Toutes les fiches suivent le même plan, pour que tu saches toujours où chercher :

1. **À quoi elle sert** : en une phrase, puis l'exemple de Léa.
2. **Où elle se place** : un petit schéma avec ses voisines.
3. **Ses colonnes** : chaque champ expliqué, avec un exemple de valeur.
4. **Les règles** : ce que la base refuse, et pourquoi.
5. **Qui peut voir quoi** : la sécurité (RLS) en clair.
6. **Exemples de requêtes** : le SQL pour lire et écrire.
7. **Liens avec le backlog** : les user stories qui l'utilisent.
8. **Pièges et questions fréquentes.**
