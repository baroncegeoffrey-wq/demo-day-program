# La refonte du 14 décembre (branche `dev/refonte`)

Travail du soir, **à valider par l'équipe avant d'aller en ligne**. Rien n'a changé sur le lien officiel ni sur `main`.

| À regarder | Où |
|---|---|
| L'app de travail | https://demo-day-program-git-dev-refonte-mogeo.vercel.app (compte magwear) |
| Le code | branche `dev/refonte` sur GitHub |

## Le problème de départ

1. Le design ne reprenait pas assez le prototype V1.
2. On ne comprenait pas **comment refaire** un post qui marche : le storyboard était une liste de consignes techniques (« contre-plongée », « travelling »), loin d'un vrai mode d'emploi.
3. Les idées venaient de très grosses marques, avec des titres copiés des légendes (« Hot or not with fabletics ») : pas clair, et parfois impossible à refaire pour une petite marque (célébrités, gros budget).
4. Après le storyboard, il manquait la suite : filmer, envoyer, écrire, programmer.

## Ce qu'on a regardé chez les autres

| Outil | Ce qu'il fait bien | Ce qu'on en garde |
|---|---|---|
| Modèles de Reels Instagram / Edits | On reprend le timing d'un Reel et on remplace chaque clip par le sien, case par case | **Le storyboard à trous** : une carte par plan, on y glisse son clip |
| Edits (Storyboards) | Les idées deviennent des cases de clips avec des notes | Une carte = un plan, avec sa consigne |
| CapCut (modèles) | Le modèle annonce le nombre de clips et la durée ; on remplace chaque emplacement | La frise « 0-3 s · 3-7 s » et le compteur « 2 sur 3 ajoutés » |
| Planoly, Later | Calendrier visuel, légendes et hashtags préparés | Le calendrier de la semaine, la légende et les 5 hashtags modifiables |

**Notre différence** : on ne copie pas les images de l'autre. Gemini regarde la vidéo source, en tire **la recette** (le format, pourquoi il accroche) et l'adapte à la marque. Léa filme ses propres plans.

## Ce qui change, écran par écran

| Écran | Avant | Maintenant |
|---|---|---|
| Accueil | Des compteurs | **Ta prochaine action** (filmer le post de vendredi, finir un post, planifier, swiper) + **veille automatique** à la demande |
| Idées | Titre copié de la légende, « 33 k interactions » | **Titre-concept écrit par Gemini** (« Arriver ultra stylé en duo à l'Hyrox »), badge **×6 sa moyenne**, pourquoi ça accroche en une phrase. Les idées infaisables (célébrité, gros budget) sont écartées. **Ta semaine se remplit**, et après ♥ : **« Quel jour tu la postes ? »** |
| Créer | Liste des idées gardées | **To-do** : À filmer, En cours, Programmé, Publié ; chaque ligne ouvre la bonne étape |
| Storyboard (étape 1 sur 2) | Consignes techniques | **La recette** (le format en une phrase, pourquoi ça marche, ce qu'on adapte), **une carte par plan** avec son rôle (l'accroche, le cœur, la chute), le texte à l'écran, les réglages **en clair** (« Téléphone posé, il ne bouge pas »). On **filme et on ajoute son clip dans la carte**, l'app passe au plan suivant toute seule. L'original s'ouvre dans un panneau |
| Post (étape 2 sur 2) | N'existait pas | **Le Reel se monte tout seul** dans le téléphone (Remotion) : coupes, textes animés, transitions, fin à la marque, MP4 prêt pour Instagram ([doc](../montage-publication.md)). Légende et 5 hashtags proposés, **réécriture IA** (plus court, plus drôle, avec une question, plus pro), date et heure, **Programmer** |
| Calendrier | Page vide | La semaine, « Ta semaine se remplit 2 / 3 jours », les posts du jour avec leur état, les idées **à planifier** |
| Stats | Page vide | Total vues, j'aime, commentaires ; le meilleur post en premier avec ses vues jour par jour |
| Profil | Lecture seule | Marque, cible, ton, Instagram, rythme **modifiables** ; progression ; comptes de la veille |

## Les nouveautés IA et automatiques

| Quoi | Où | Comment |
|---|---|---|
| Tri des idées | `chercher-idees-dev` | Gemini lit les légendes des meilleurs posts, écarte ce qu'une petite marque ne peut pas refaire, réécrit chaque titre en concept |
| Recette et rôles des plans | `generer-aides-dev` | Nouveaux champs `concept`, `adaptation`, `plans[].role`, `plans[].titre_court` ; une figure par personne (« Lui », « Elle ») |
| Réécriture de la légende | `generer-aides-dev`, `action: "legende"` | 4 consignes, 5 hashtags renouvelés, rien n'est enregistré avant « Programmer » |
| Prochaine action | Accueil | Calculée à partir des idées, des posts et des jours prévus |
| Veille à la demande | Accueil et Idées | Le bouton lance la recherche (d'habitude, Make le fait chaque lundi) |
| Trouve ma niche | Écran `/niche` (premier écran d'une nouvelle créatrice) | `analyser-compte` : Business Discovery lit son compte, Gemini (avec la recherche Google) trouve sa niche et 15 comptes, vérifiés un par un sur Instagram. Testé sur @flashymatchy : niche juste, 5 comptes réels gardés, 49 s d'analyse |
| Montage automatique | Écran du post | Remotion monte le Reel dans le téléphone dès que tous les plans sont filmés |
| Retouche à la voix | Écran du post | « Texte plus gros, enlève le ralenti » : Gemini change les réglages, le Reel se remonte |
| Musique tendance | Écran du post | Sons Instagram (tendance, son de l'original, recherche), posés à la publication |
| Storyboard « refais la tendance » | Écran À filmer | Chaque plan montre l'extrait de l'original en boucle, avec une seule consigne |
| Publication | `publier-posts` | Publie le Reel à l'heure choisie (en attente du jeton Meta avec le droit de publier) |

Les anciens storyboards restent lisibles : les nouveaux champs sont facultatifs.

## Comment c'est construit sans toucher à la prod

- Front : branche `dev/refonte`, déployée par Vercel sur son adresse à elle.
- Fonctions : deux **copies** `generer-aides-dev` et `chercher-idees-dev`. Les fonctions en ligne n'ont pas bougé.
- Base : **aucune migration**. Les tests ont créé des posts et des médias sur le compte de démo magwear, et une idée a été régénérée.
- Si une copie `-dev` n'existe pas, l'app se rabat sur la fonction en ligne.

## Pour fusionner (si l'équipe valide)

1. Fusionner `dev/refonte` dans `main`.
2. Redéployer `generer-aides` et `chercher-idees` avec le code de `main` (`python3 scripts/fichier-unique.py <nom>` puis l'éditeur Supabase, ou la CLI).
3. Dans `src/lib/aides.ts`, remettre `FONCTION_AIDES = "generer-aides"` et `FONCTION_IDEES = "chercher-idees"`.
4. Supprimer les fonctions `generer-aides-dev` et `chercher-idees-dev` dans Supabase.
5. `publier-posts` est déjà en ligne (fonction nouvelle, rien à renommer).
7. `analyser-compte` est déjà en ligne (fonction nouvelle).
6. La migration `20261214223000_post_montage_musique.sql` est déjà appliquée (colonnes facultatives, sans effet sur la version en ligne).

## Limites connues

| Limite | Conséquence | Piste |
|---|---|---|
| Le montage se fait dans le téléphone | Il faut Chrome, Edge ou Safari récent, et rester sur l'écran une vingtaine de secondes | App native : Media3 et AVFoundation |
| La publication attend le jeton Meta | Il faut la permission `instagram_content_publish` et un passage toutes les 5 min (Make) | Voir [montage-publication.md](../montage-publication.md) |
| Certains comptes bloquent l'aperçu Instagram | Carte « Voir sur Instagram » à la place | Rien à faire, c'est le choix du compte |
| Les comptes de la veille ne se modifient pas depuis l'app | Il faut passer par la base | Une fonction serveur pour les modifier |
| Gemini gratuit peut être saturé | Réessais automatiques, modèles de secours, message clair | Facturation de l'API si besoin |

- [x] (vérifié en ligne le 16/12) Redéployer `publier-posts` : la musique déjà mixée dans le Reel (`audio.integre`) ne doit pas être rajoutée par Instagram.
