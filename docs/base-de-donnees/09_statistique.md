# Table `statistique`

> Étape 5 du parcours : **Mesurer**
> [← Précédente : rappel](08_rappel.md) · [Retour à la vue d'ensemble](00_vue-ensemble.md)

## À quoi elle sert

Elle garde **les résultats de chaque post publié, jour par jour** : vues, j'aime, nouveaux abonnés. Ça permet à la créatrice de voir ce qui marche, et à l'app de proposer des idées du même genre.

**Exemple avec Léa** : son Reel bougie est publié jeudi. Chaque jour, l'app récupère ses chiffres sur Instagram :

| Jour | Vues | J'aime | Nouveaux abonnés |
|---|---|---|---|
| jeudi 17/12 | 850 | 64 | 5 |
| vendredi 18/12 | 2 300 | 171 | 12 |
| samedi 19/12 | 3 100 | 220 | 15 |

Ça fait 3 lignes. On voit que le Reel décolle : l'app proposera d'autres tutos.

## Où elle se place

```mermaid
flowchart LR
    IG["Instagram"] -->|"chaque jour"| S(("statistique"))
    P["post publié"] --> S
    S -.->|"nourrit"| ID["idees suivantes"]
    style S fill:#ffd6e7,stroke:#c2185b
```

## Ses colonnes

| Colonne | Type | Obligatoire | Ce que c'est | Exemple |
|---|---|---|---|---|
| `post_id` | numéro | oui (clé) | Le post mesuré | `7` |
| `date` | date | oui (clé), défaut aujourd'hui | Le jour de la mesure | `2026-12-18` |
| `vues` | entier | oui, défaut 0 | Nombre de vues | `2300` |
| `jaime` | entier | oui, défaut 0 | Nombre de j'aime | `171` |
| `nouveaux_abonnes` | entier | oui, défaut 0 | Abonnés gagnés | `12` |

La clé primaire est **le couple** (`post_id`, `date`) : une seule ligne par post et par jour.

## Les règles

| Règle | Ce que la base refuse | Pourquoi |
|---|---|---|
| Clé (post, date) | Deux mesures du même post le même jour | Une photo par jour, pas de doublon |
| Valeurs par défaut à 0 | (effet) | Pas de case vide dans les graphiques |
| Cascade depuis `post` | (effet) | Post supprimé = stats supprimées |

**Changement par rapport au MLD de départ** : au début, la clé était seulement `post_id` (une seule ligne par post). On a ajouté `date` pour suivre l'évolution jour par jour, comme demandé par le ticket SB-16.

## Qui peut voir quoi (RLS)

| Action | Qui peut |
|---|---|
| Lire | Les stats de **ses** posts |
| Créer, modifier, supprimer | **Personne depuis l'app.** C'est le serveur qui les écrit à partir d'Instagram |

Pourquoi : les chiffres doivent venir d'Instagram, pas être tapés à la main.

## Exemples de requêtes

Enregistrer les chiffres du jour (côté serveur, met à jour si déjà présents) :

```sql
insert into statistique (post_id, date, vues, jaime, nouveaux_abonnes)
values (7, '2026-12-18', 2300, 171, 12)
on conflict (post_id, date) do update
set vues = excluded.vues, jaime = excluded.jaime, nouveaux_abonnes = excluded.nouveaux_abonnes;
```

Les derniers chiffres de chaque post de Léa :

```sql
select distinct on (s.post_id) s.*
from statistique s join post p on p.id = s.post_id
where p.creatrice_id = auth.uid()
order by s.post_id, s.date desc;
```

Le post qui a le mieux marché :

```sql
select p.id, i.titre, max(s.vues) as vues
from statistique s
join post p on p.id = s.post_id
join idee i on i.id = p.idee_id
where p.creatrice_id = auth.uid()
group by p.id, i.titre
order by vues desc
limit 1;
```

## Liens avec le backlog

| Ticket | Ce qu'il utilise ici |
|---|---|
| SB-16 Fonction récupérer les stats | Écrit une ligne par post et par jour |
| US-19 Mes statistiques | Affiche les chiffres |
| US-20 Stats vers nouvelles idées | S'en sert pour les idées suivantes |
| US-08 Refaire ce qui a marché | Repère le meilleur post |

## Pièges et questions fréquentes

- **« Les chiffres sont cumulés ou du jour ? »** Cumulés : chaque ligne donne le total à cette date (comme Instagram).
- **« Pour la démo, on n'a pas l'API Instagram. »** On remplit quelques lignes à la main dans l'éditeur SQL (données d'exemple, SB-09).
