# Vue d'ensemble de la base de données

Le plan complet des données de Program. Si tu ne lis qu'un fichier sur la base, c'est celui-ci.

## En une phrase

**Léa est au centre.** L'app récupère des posts Instagram qui ont marché (avec l'API Meta), Léa les swipe, en garde un, le transforme en post, et on mesure le résultat.

## D'où viennent les données

| Source | Ce qu'elle apporte | Qui écrit dans la base |
|---|---|---|
| **Léa**, dans l'app | Son profil, ses swipes, ses posts, ses photos | Le front (avec la clé publique, protégée par la RLS) |
| **API Meta** | Les données Instagram : son compte (abonnés, bio), les stats de ses posts, et via **Business Discovery** les posts qui marchent chez les comptes pro de sa niche | Le serveur (Make ou fonction Supabase, clé `service_role`) |
| **API Gemini** | Les aides de création d'une idée gardée : elle regarde le Reel source et écrit le storyboard (vidéo) ou les conseils de composition (photo) | Le serveur |
| **Supabase** lui-même | Le compte de connexion, et la ligne `creatrice` créée automatiquement à l'inscription | Un trigger |

On passe par l'API officielle de Meta (pas de scraping). Business Discovery ne lit que les comptes **professionnels** et il faut connaître leur @ : la liste des comptes à suivre dans la niche est donc à préparer.

## Le schéma complet

Chaque boîte est une table. Les traits montrent les liens. Lis les symboles comme ça :
`||` = exactement un, `o|` = zéro ou un, `o{` = zéro ou plusieurs.

```mermaid
erDiagram
    AUTH_USERS ||--|| CREATRICE : "est le compte de"
    CREATRICE ||--o| UNIVERS_MARQUE : "a"
    CREATRICE ||--o{ IDEE : "reçoit"
    CREATRICE ||--o{ POST : "programme"
    IDEE ||--o| POST : "devient"
    POST ||--o{ MEDIA : "contient"
    POST ||--o{ RAPPEL : "déclenche"
    POST ||--o{ STATISTIQUE : "mesuré par"

    AUTH_USERS {
        uuid id PK "géré par Supabase"
    }
    CREATRICE {
        uuid id PK "= id du compte"
        text prenom
        text nom_marque
        int posts_par_semaine "1 à 7"
        text compte_instagram UK
        text site_web "facultatif"
    }
    UNIVERS_MARQUE {
        uuid id PK
        uuid creatrice_id FK "unique"
        text territoire_marque
        text niche
        int nb_abonnes
        text source "toujours meta"
        text_array comptes_reference "comptes de la niche"
    }
    IDEE {
        uuid id PK
        uuid creatrice_id FK
        text url_post "unique par créatrice"
        text compte_source
        int nb_vues
        text titre
        text statut "proposee, gardee, ecartee"
        date jour_prevu "facultatif"
        text storyboard "facultatif, API Gemini"
        text composition_image "facultatif, API Gemini"
    }
    POST {
        uuid id PK
        uuid creatrice_id FK
        uuid idee_id FK "unique"
        timestamptz date_publication
        text statut "brouillon, programme, publie"
        text instagram_url "facultatif"
        jsonb montage "réglages du montage"
        jsonb audio "facultatif, son Instagram"
    }
    MEDIA {
        uuid id PK
        uuid post_id FK
        text type "photo ou video"
        int ordre
    }
    RAPPEL {
        uuid id PK
        uuid post_id FK
        timestamptz envoyer_a
        boolean envoye
    }
    STATISTIQUE {
        uuid post_id PK
        date date_releve PK
        int vues
        int jaime
        int commentaires
    }
```

Toutes les tables ont aussi `created_at` (date de création) et `updated_at` (dernière modification, mise à jour toute seule). Elles ne sont pas dessinées pour garder le schéma lisible.

## Le parcours de Léa, étape par étape

```mermaid
sequenceDiagram
    actor L as Léa
    participant App
    participant Serveur as Serveur (Make + API Meta + Gemini)
    participant Base as Base Supabase

    L->>App: Crée son compte (email, mot de passe, prénom)
    App->>Base: compte créé dans auth.users
    Base->>Base: le trigger crée sa ligne creatrice
    L->>App: Complète son profil (marque, Insta, rythme)
    App->>Base: creatrice mise à jour
    Serveur->>Base: l'API Meta lit son Insta, 1 ligne univers_marque
    Note over Serveur,Base: Chaque lundi
    Serveur->>Base: chercher-idees lit les comptes_reference (Business Discovery), lignes idee (proposee)
    L->>App: Swipe les idées, en garde une pour jeudi
    App->>Base: idee.statut = gardee, jour_prevu = jeudi
    Serveur->>Base: Gemini regarde le Reel source et écrit le storyboard
    L->>App: Prépare le post (photos, texte)
    App->>Base: 1 post (brouillon) + lignes media
    L->>App: Valide
    App->>Base: post.statut = programme
    Serveur->>Base: lignes rappel (avec l'heure d'envoi)
    Note over Serveur,Base: Jeudi 18 h, publication
    Serveur->>Base: post.statut = publie, instagram_url rempli
    Serveur->>Base: chaque jour, 1 ligne statistique
```

| Étape | Ce qui se passe | Tables touchées |
|---|---|---|
| 1. Marque | Léa s'inscrit et complète son profil. l'API Meta lit son Instagram | `creatrice`, `univers_marque` |
| 2. Collecte | Business Discovery récupère les posts qui ont marché chez les comptes pro de sa niche | `idee` |
| 3. Swipe | Léa garde ou écarte chaque idée, et pose celles qu'elle garde sur un jour. L'app lui écrit alors un storyboard ou des conseils de composition | `idee` |
| 4. Création | L'idée gardée devient un post, avec ses photos et ses rappels | `post`, `media`, `rappel` |
| 5. Résultats | Après publication, on relève les chiffres chaque jour | `statistique` |

## Les 7 tables en un coup d'œil

| Table | Contient | Une ligne = | Qui la remplit | Fiche |
|---|---|---|---|---|
| `creatrice` | Les profils | Une utilisatrice | Le trigger, puis Léa | [01](01_creatrice.md) |
| `univers_marque` | Ce que l'app a compris de la marque | L'analyse d'une créatrice | Le serveur (API Meta) | [02](02_univers_marque.md) |
| `idee` | Les posts publics à swiper, et leurs aides de création | Une proposition pour une créatrice | Le serveur (API Meta), Léa swipe, puis le serveur (Gemini) écrit les aides | [03](03_idee.md) |
| `post` | Les publications | Un post | Léa | [04](04_post.md) |
| `media` | Les photos et vidéos | Un fichier | Léa | [05](05_media.md) |
| `rappel` | Les notifications | Un rappel | Le serveur | [06](06_rappel.md) |
| `statistique` | Les résultats | Les chiffres d'un post pour un jour | Le serveur (API Meta) | [07](07_statistique.md) |

## La sécurité, en une image

Toutes les tables ont la **RLS activée**. Le principe : la base regarde qui est connecté (`auth.uid()`) et ne montre que ses lignes.

```mermaid
flowchart TD
    U["Léa est connectée<br/>auth.uid() = id de Léa"] --> Q{"Quelle table ?"}
    Q -->|creatrice| A["Seulement sa ligne"]
    Q -->|"univers_marque, idee, post"| B["Seulement les lignes où<br/>creatrice_id = son id"]
    Q -->|"media, rappel, statistique"| C["Seulement celles<br/>de SES posts"]
```

| Table | Lire | Créer | Modifier | Supprimer |
|---|---|---|---|---|
| `creatrice` | sa ligne | non (le trigger le fait) | sa ligne | non |
| `univers_marque` | le sien | non | non | non |
| `idee` | les siennes | non | les siennes (swipe, jour) | non |
| `post` | les siens | oui, depuis **une de ses** idées | les siens | les siens |
| `media` | ceux de ses posts | ceux de ses posts | ceux de ses posts | ceux de ses posts |
| `rappel` | ceux de ses posts | non | non | non |
| `statistique` | celles de ses posts | non | non | non |

Tout ce qui est marqué « non » est fait par le serveur (Make ou fonction Supabase) avec la clé `service_role`, qui passe outre la RLS. Comme ça, les données qui viennent d'Instagram ne peuvent pas être trafiquées depuis l'app.

## Les choix qu'on a faits (et pourquoi)

| Choix | Pourquoi |
|---|---|
| L'id de `creatrice` est l'id du compte Supabase | Un seul identifiant pour tout. La sécurité devient simple : `id = auth.uid()` |
| La ligne `creatrice` est créée par un trigger | Pas de compte sans profil. Les champs du profil sont facultatifs parce qu'à l'inscription on ne les a pas encore |
| Pas de table « inspiration » séparée | Ce que Léa swipe, c'est le post public lui-même. Une seule table `idee`, plus simple, et chaque ligne appartient à une créatrice (sécurité facile) |
| `url_post` unique **par créatrice** | Le même Reel ne peut pas être proposé deux fois à Léa, mais il peut l'être à Léa et à Sophie |
| `post` garde un lien direct vers la créatrice | On pourrait le retrouver via l'idée, mais ce raccourci rend la sécurité simple et rapide |
| `statistique` a une ligne par jour | Pour montrer une courbe : « ton Reel décolle » |
| Des uuid partout | Des identifiants impossibles à deviner, et le même format que les comptes Supabase |

## Le stockage des fichiers

Les photos et vidéos sont rangées dans le bucket privé `medias` de Supabase Storage, un dossier par créatrice. Détails dans la [fiche media](05_media.md).

## Les données de démo

Le fichier [`supabase/seed/demo_magwear.sql`](../../supabase/seed/demo_magwear.sql) remplit la base pour le compte de démo : profil, univers de marque, 10 idées (8 à swiper, 2 gardées), 1 post programmé, 1 post publié avec 4 jours de stats. Ça permet de coder et tester chaque écran sans attendre l'API Meta et Make.

| Étape | Comment |
|---|---|
| 1. Créer le compte de démo | Supabase > Authentication > Users > Add user, avec l'email du fichier. Le trigger crée la créatrice |
| 2. Régler | En haut du fichier : email, marque, niche, compte Instagram... |
| 3. Lancer | Coller le fichier dans le SQL Editor et lancer. On peut le relancer : il efface et recrée les données de démo de ce compte, et rien d'autre |

Les comptes sources et les liens des idées sont **fictifs** (liens en `/p/DEMO...`). Les vrais arriveront avec Business Discovery.

## Ce qui n'est pas encore dans la base

| Besoin | Ticket | Quand |
|---|---|---|
| Jeton de connexion Instagram (pour publier) | SB-12 | Si on a le temps, après la démo sinon |

## Où est le code

| Fichier | Ce qu'il fait |
|---|---|
| [`20261214100000_schema_initial.sql`](../../supabase/migrations/20261214100000_schema_initial.sql) | Première version (9 tables). **Remplacée**, gardée pour l'historique |
| [`20261214110000_modele_adeline.sql`](../../supabase/migrations/20261214110000_modele_adeline.sql) | Les 7 tables d'Adeline, le trigger, la sécurité |
| [`20261214113500_idee_aides_creation.sql`](../../supabase/migrations/20261214113500_idee_aides_creation.sql) | Ajoute `storyboard` et `composition_image` à `idee` |
| [`20261214120000_bucket_medias.sql`](../../supabase/migrations/20261214120000_bucket_medias.sql) | Crée le bucket `medias` et ses règles de sécurité |
| [`20261214121500_source_meta_gemini.sql`](../../supabase/migrations/20261214121500_source_meta_gemini.sql) | Passage à l'API Meta (`source` = `meta`) et à Gemini pour les aides |
| [`20261214150000_droits_api.sql`](../../supabase/migrations/20261214150000_droits_api.sql) | Droits (GRANT) des rôles de l'API : le minimum selon « qui écrit où » |
| [`20261214163000_comptes_reference.sql`](../../supabase/migrations/20261214163000_comptes_reference.sql) | `univers_marque.comptes_reference` : les comptes de la niche lus par `chercher-idees` |

Toutes ont été appliquées le 14/12/2026 sur le projet Supabase de l'org magwear, dans cet ordre. Le nom de chaque fichier commence par la date et l'heure (`AAAAMMJJHHMMSS`) : c'est le format attendu par Supabase, et ça garantit l'ordre.

## Les droits (GRANT) : la porte avant la RLS

Supabase ne donne plus de droits automatiquement aux tables créées en SQL. Il faut deux portes pour qu'une requête passe :

1. **Le GRANT** : le rôle a-t-il le droit de toucher à cette table (ou à cette colonne) ?
2. **La RLS** : sur quelles lignes ?

Sans GRANT, la RLS n'est même pas consultée et l'app affiche `permission denied for table idee`. Les droits sont dans [`20261214150000_droits_api.sql`](../../supabase/migrations/20261214150000_droits_api.sql) :

| Rôle | Qui c'est | Droits |
|---|---|---|
| `anon` | quelqu'un qui n'est pas connecté | aucun |
| `authenticated` | Léa connectée dans l'app | lit ses 7 tables ; modifie son profil (`creatrice`, sauf `id`) ; sur `idee` **seulement** `statut` et `jour_prevu` ; crée, modifie et supprime `post` et `media` |
| `service_role` | le serveur (Make, fonction `generer-aides`) | tout |

Exemple : Léa garde l'idée « Lui vs elle ». L'app fait `update idee set statut = 'gardee'`. Le GRANT accepte (colonne `statut`), la RLS accepte (c'est son idée). Si elle essayait `update idee set nb_vues = 999999`, le GRANT refuserait.

**Une nouvelle table doit avoir ses GRANT**, en plus de la RLS.

## Limites connues

La RLS décide **quelles lignes** Léa peut modifier, et le GRANT **quelles colonnes**. Il reste une limite, sans gravité pour la démo :

| Ce que Léa pourrait faire en trichant (en appelant la base à la main) | Ce que l'app fait normalement |
|---|---|
| Passer **son** post en `publie` elle-même | C'est le serveur qui le fait au moment de la publication |

Elle ne peut jamais toucher aux données d'une autre créatrice.
