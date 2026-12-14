# Table `statistique`

> Étape 5 du parcours : **Résultats**
> [← Précédente : rappel](06_rappel.md) · [Retour à la vue d'ensemble](00_vue-ensemble.md)

## À quoi elle sert

Elle garde **les résultats de chaque post publié, jour par jour** : vues, j'aime, commentaires. Ça permet de montrer à la créatrice ce qui marche, et d'en tenir compte pour les idées suivantes.

**Exemple avec Léa** : son Reel est publié jeudi. Chaque matin, le serveur demande à l'API Meta les chiffres du post :

| Jour | Vues | J'aime | Commentaires |
|---|---|---|---|
| vendredi 19/12 | 850 | 64 | 5 |
| samedi 20/12 | 1 240 | 86 | 12 |
| dimanche 21/12 | 3 100 | 220 | 19 |

Ça fait 3 lignes. On voit que le Reel décolle.

## Où elle se place

```mermaid
flowchart LR
    AP["API Meta"] -->|"chaque jour, via le serveur"| S(("statistique"))
    P["post publié"] --> S
    S -.->|"nourrit"| I["idées suivantes"]
    style S fill:#ffd6e7,stroke:#c2185b
```

## Ses colonnes

| Colonne | Type | Obligatoire | Ce que c'est | Exemple |
|---|---|---|---|---|
| `post_id` | uuid | oui (clé) | Le post mesuré | id du post |
| `date_releve` | date | oui (clé), défaut aujourd'hui | Le jour du relevé | `2026-12-20` |
| `vues` | entier | oui, défaut 0 | Vues | `1240` |
| `jaime` | entier | oui, défaut 0 | J'aime | `86` |
| `commentaires` | entier | oui, défaut 0 | Commentaires | `12` |
| `created_at`, `updated_at` | date et heure | auto | Création, dernière modification | |

La clé primaire est **le couple** (`post_id`, `date_releve`) : une ligne par post et par jour.

**Pas de « nouveaux abonnés »** : on ne suit pas cette valeur post par post (choix du modèle d'Adeline).

## Les règles

| Règle | Ce que la base refuse | Pourquoi |
|---|---|---|
| Clé (post, jour) | Deux relevés du même post le même jour | Pas de doublon. Un 2e relevé le même jour **met à jour** la ligne |
| Valeurs par défaut à 0 | (effet) | Pas de case vide dans les graphiques |
| Cascade depuis `post` | (effet) | Post supprimé = stats supprimées |

**Différence avec le schéma d'Adeline** : elle avait une seule ligne par post. On a ajouté le jour dans la clé pour pouvoir tracer une courbe (décision d'équipe du 14/12, ticket SB-16).

## Qui peut voir quoi (RLS)

| Action | Qui peut |
|---|---|
| Lire | Les stats de **ses** posts |
| Créer, modifier, supprimer | **Personne depuis l'app.** Seulement le serveur |

Pourquoi : les chiffres doivent venir d'Instagram, pas être tapés à la main.

## Exemples de requêtes

Enregistrer le relevé du jour (serveur) :

```sql
insert into statistique (post_id, date_releve, vues, jaime, commentaires)
values ('<id du post>', current_date, 1240, 86, 12)
on conflict (post_id, date_releve) do update
set vues = excluded.vues, jaime = excluded.jaime, commentaires = excluded.commentaires;
```

La courbe d'un post :

```sql
select date_releve, vues, jaime, commentaires
from statistique where post_id = '<id du post>' order by date_releve;
```

Le meilleur post de Léa (on prend le dernier relevé de chaque post, puis le plus vu) :

```sql
select * from (
  select distinct on (s.post_id) s.post_id, i.titre, s.vues
  from statistique s
  join post p on p.id = s.post_id
  join idee i on i.id = p.idee_id
  where p.creatrice_id = auth.uid()
  order by s.post_id, s.date_releve desc
) dernier_releve
order by vues desc
limit 1;
```

## Liens avec le backlog

| Ticket | Ce qu'il utilise ici |
|---|---|
| SB-16 Fonction récupérer les stats | Une ligne par post et par jour |
| US-19 Mes statistiques | Affiche les chiffres et la courbe |
| US-20 Stats vers nouvelles idées | S'en sert pour les idées suivantes |
| US-08 Refaire ce qui a marché | Repère le meilleur post |

## Pièges et questions fréquentes

- **« Les chiffres sont cumulés ou du jour ? »** Cumulés : chaque ligne donne le total à cette date, comme Instagram.
- **« Pour la démo, l'API Meta n'est pas encore branchée dans Make. »** On remplit quelques lignes à la main dans l'éditeur SQL (données d'exemple, SB-09).
