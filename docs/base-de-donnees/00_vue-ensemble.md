# Vue d'ensemble de la base de données

Le plan complet des données de Program. Si tu ne lis qu'un fichier sur la base, c'est celui-ci.

## En une phrase

**Léa est au centre.** Elle swipe des inspirations, reçoit des idées, en transforme une en post, et on mesure le résultat.

## Le schéma complet

Chaque boîte est une table. Les traits montrent les liens. Lis les symboles comme ça :
`||` = exactement un, `o|` = zéro ou un, `o{` = zéro ou plusieurs.

```mermaid
erDiagram
    AUTH_USERS ||--|| CREATRICE : "est le compte de"
    CREATRICE ||--o| ANALYSE_MARQUE : "a"
    CREATRICE ||--o{ CHOIX_INSPIRATION : "swipe"
    INSPIRATION ||--o{ CHOIX_INSPIRATION : "est swipée dans"
    CREATRICE ||--o{ IDEE : "reçoit"
    INSPIRATION |o--o{ IDEE : "inspire"
    CREATRICE ||--o{ POST : "publie"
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
    }
    ANALYSE_MARQUE {
        bigint id PK
        uuid creatrice_id FK "unique"
        text territoire_marque
        text niche
    }
    INSPIRATION {
        bigint id PK
        text compte_source
        text format
        text niche
    }
    CHOIX_INSPIRATION {
        uuid creatrice_id PK
        bigint inspiration_id PK
        boolean aimee
    }
    IDEE {
        bigint id PK
        uuid creatrice_id FK
        bigint inspiration_id FK "facultatif"
        text titre
        date semaine
        text statut "proposee, gardee, passee"
    }
    POST {
        bigint id PK
        uuid creatrice_id FK
        bigint idee_id FK "unique"
        timestamptz date_publication
        text statut "a_preparer, programme, publie"
    }
    MEDIA {
        bigint id PK
        bigint post_id FK
        text type "photo ou video"
        int ordre
    }
    RAPPEL {
        bigint id PK
        bigint post_id FK
        text moment "veille ou jour_j"
        boolean lu
    }
    STATISTIQUE {
        bigint post_id PK
        date date PK
        int vues
        int jaime
    }
```

## Le parcours de Léa, étape par étape

```mermaid
sequenceDiagram
    actor L as Léa
    participant App
    participant Base as Base Supabase

    L->>App: Crée son compte, remplit son profil
    App->>Base: 1 ligne dans creatrice
    App->>Base: 1 ligne dans analyse_marque
    L->>App: Swipe 10 Reels (j'aime / je passe)
    App->>Base: 10 lignes dans choix_inspiration
    Note over App,Base: Chaque lundi à 8 h
    App->>Base: 3 lignes dans idee (statut proposee)
    L->>App: Garde une idée, choisit jeudi 18 h
    App->>Base: idee.statut = gardee, 1 ligne dans post
    L->>App: Envoie 3 photos, valide le texte
    App->>Base: 3 lignes dans media, post.statut = programme
    App->>Base: 2 lignes dans rappel (veille, jour J)
    Note over App,Base: Jeudi 18 h, publication
    App->>Base: post.statut = publie
    App->>Base: 1 ligne par jour dans statistique
```

| Étape | Ce que fait Léa | Tables touchées |
|---|---|---|
| 1. Connaître la marque | Elle crée son compte, connecte Instagram, l'app analyse son univers | `creatrice`, `analyse_marque` |
| 2. Choisir ses inspirations | Elle swipe des Reels, l'app garde ce qu'elle aime | `inspiration`, `choix_inspiration` |
| 3. Recevoir des idées | Chaque lundi, 3 idées avec « pourquoi on te la propose » | `idee` |
| 4. Créer et programmer | Elle choisit un jour, envoie ses photos ou vidéos, valide le texte | `post`, `media`, `rappel` |
| 5. Mesurer | Après publication, elle voit ce qui a marché | `statistique` |

## Les 9 tables en un coup d'œil

| Table | Contient | Une ligne = | Appartient à | Fiche |
|---|---|---|---|---|
| `creatrice` | Les profils | Une utilisatrice | Son compte | [01](01_creatrice.md) |
| `analyse_marque` | L'analyse de la marque | L'analyse d'une créatrice | Une créatrice | [02](02_analyse_marque.md) |
| `inspiration` | Le catalogue de publications | Une publication d'un autre compte | Personne (partagée) | [03](03_inspiration.md) |
| `choix_inspiration` | Les swipes | Un swipe d'une créatrice sur une inspiration | Une créatrice | [04](04_choix_inspiration.md) |
| `idee` | Les idées de posts | Une idée proposée | Une créatrice | [05](05_idee.md) |
| `post` | Les publications | Un post | Une créatrice | [06](06_post.md) |
| `media` | Les photos et vidéos | Un fichier | Un post | [07](07_media.md) |
| `rappel` | Les notifications | Un rappel | Un post | [08](08_rappel.md) |
| `statistique` | Les résultats | Les chiffres d'un post pour un jour | Un post | [09](09_statistique.md) |

## La sécurité, en une image

Toutes les tables ont la **RLS activée**. Le principe : la base regarde qui est connecté (`auth.uid()`) et ne montre que ses lignes.

```mermaid
flowchart TD
    U["Léa est connectée<br/>auth.uid() = id de Léa"] --> Q{"Quelle table ?"}
    Q -->|creatrice| A["Seulement sa ligne"]
    Q -->|"analyse_marque, choix_inspiration,<br/>idee, post"| B["Seulement les lignes où<br/>creatrice_id = son id"]
    Q -->|"media, rappel, statistique"| C["Seulement celles<br/>de SES posts"]
    Q -->|inspiration| D["Tout le catalogue,<br/>en lecture seule"]
```

| Table | Lire | Créer | Modifier | Supprimer |
|---|---|---|---|---|
| `creatrice` | sa ligne | sa ligne | sa ligne | sa ligne |
| `analyse_marque` | la sienne | la sienne | la sienne | la sienne |
| `inspiration` | tout | non | non | non |
| `choix_inspiration` | les siens | les siens | les siens | les siens |
| `idee` | les siennes | les siennes | les siennes | les siennes |
| `post` | les siens | les siens | les siens | les siens |
| `media` | ceux de ses posts | ceux de ses posts | ceux de ses posts | ceux de ses posts |
| `rappel` | ceux de ses posts | non | oui (marquer lu) | non |
| `statistique` | celles de ses posts | non | non | non |

Ce que la créatrice ne peut pas faire elle-même (remplir le catalogue d'inspirations, créer les rappels, écrire les stats) est fait par le serveur (fonctions Supabase ou Make) avec la clé `service_role`, qui passe outre la RLS.

## Les choix qu'on a faits (et pourquoi)

| Choix | Pourquoi |
|---|---|
| L'id de `creatrice` est l'id du compte Supabase | Un seul identifiant pour tout. La sécurité devient simple : `id = auth.uid()` |
| `inspiration` est partagée entre toutes | Le même Reel peut inspirer plusieurs créatrices de la même niche. On ne le stocke qu'une fois |
| `statistique` a une ligne par jour | Pour voir l'évolution d'un post (jour 1, jour 2...) et pas seulement le dernier chiffre |
| Une idée ne donne qu'un seul post | Plus simple à suivre : on sait quelle idée a donné quel résultat |
| Les ids des autres tables sont des numéros auto | Plus lisibles que des uuid pour le debug, et suffisants ici |

## Ce qui n'est pas encore dans la base

| Besoin | Ticket | Quand |
|---|---|---|
| Espace de stockage des photos et vidéos (bucket) | SB-08 | Sprint 1 |
| Jeton de connexion Instagram | SB-12 | Sprint 2 |
| Données d'exemple pour la démo (Léa, inspirations) | SB-09 | Sprint 1 |

## Où est le code

Le SQL qui crée tout ça : [`supabase/migrations/20261214_schema_initial.sql`](../../supabase/migrations/20261214_schema_initial.sql). Il a été appliqué le 14/12/2026 sur le projet Supabase de l'org magwear.
