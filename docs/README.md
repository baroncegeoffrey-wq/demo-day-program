# Documentation de Program

Le sommaire. Lis dans l'ordre si tu découvres le projet.

| # | Document | Pour comprendre quoi | Temps |
|---|---|---|---|
| 1 | [README du projet](../README.md) | Ce que fait l'app, la stack, où on en est | 5 min |
| 2 | [Glossaire](glossaire.md) | Les mots techniques (table, clé, RLS, migration...) | 5 min |
| 3 | [Vue d'ensemble de la base](base-de-donnees/00_vue-ensemble.md) | Le plan complet des données et comment elles s'enchaînent | 10 min |
| 4 | Les fiches des tables (ci-dessous) | Le détail de chaque table, de A à Z | 3 min par table |

## Les 9 tables, dans l'ordre du parcours de Léa

| Étape | Table | En une phrase |
|---|---|---|
| 1. Connaître la marque | [creatrice](base-de-donnees/01_creatrice.md) | Le profil de l'utilisatrice |
| 1. Connaître la marque | [analyse_marque](base-de-donnees/02_analyse_marque.md) | Ce que l'app a compris de sa marque |
| 2. Choisir ses inspirations | [inspiration](base-de-donnees/03_inspiration.md) | Le catalogue de publications qui marchent |
| 2. Choisir ses inspirations | [choix_inspiration](base-de-donnees/04_choix_inspiration.md) | Ses swipes : j'aime ou je passe |
| 3. Recevoir des idées | [idee](base-de-donnees/05_idee.md) | Les idées de posts proposées chaque lundi |
| 4. Créer et programmer | [post](base-de-donnees/06_post.md) | Une publication prête ou programmée |
| 4. Créer et programmer | [media](base-de-donnees/07_media.md) | Les photos et vidéos d'un post |
| 4. Créer et programmer | [rappel](base-de-donnees/08_rappel.md) | Les notifications avant publication |
| 5. Mesurer | [statistique](base-de-donnees/09_statistique.md) | Les résultats d'un post, jour par jour |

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
