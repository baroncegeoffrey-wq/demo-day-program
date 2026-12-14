# Table `choix_inspiration`

> Étape 2 du parcours : **Choisir ses inspirations**
> [← Précédente : inspiration](03_inspiration.md) · [Suivante : idee →](05_idee.md)

## À quoi elle sert

Elle enregistre **les swipes** : pour chaque inspiration montrée à une créatrice, est-ce qu'elle l'a aimée ou passée ? C'est ce qui apprend ses goûts à l'app.

**Exemple avec Léa** : on lui montre le Reel n°12. Elle swipe à droite. Une ligne est créée : (Léa, n°12, aimée = oui). Le Reel n°13 ne lui plaît pas : (Léa, n°13, aimée = non).

## Où elle se place : une table de jonction

Une créatrice swipe **plusieurs** inspirations, et une inspiration est swipée par **plusieurs** créatrices. C'est un lien **plusieurs à plusieurs**. On ne peut pas le ranger dans une des deux tables : il faut une table au milieu, la **table de jonction**.

```mermaid
flowchart LR
    C["creatrice<br/>Léa, Sophie..."] --> CI(("choix_inspiration<br/>qui a swipé quoi"))
    I["inspiration<br/>Reel 12, Reel 13..."] --> CI
    style CI fill:#ffd6e7,stroke:#c2185b
```

| creatrice | inspiration | aimee |
|---|---|---|
| Léa | Reel 12 | ✅ oui |
| Léa | Reel 13 | ❌ non |
| Sophie | Reel 12 | ❌ non |

## Ses colonnes

| Colonne | Type | Obligatoire | Ce que c'est | Exemple |
|---|---|---|---|---|
| `creatrice_id` | uuid | oui (clé) | Qui a swipé | id de Léa |
| `inspiration_id` | numéro | oui (clé) | Quelle inspiration | `12` |
| `aimee` | oui/non | oui | Le résultat du swipe | `true` |

Il n'y a **pas de colonne `id`** : la clé primaire est **le couple** (`creatrice_id`, `inspiration_id`).

## Les règles

| Règle | Ce que la base refuse | Pourquoi |
|---|---|---|
| Clé composée (créatrice, inspiration) | Léa qui swipe deux fois le Reel 12 | Un seul avis par inspiration. Pour changer d'avis, on modifie la ligne |
| `aimee` obligatoire | Un swipe sans réponse | Un swipe, c'est forcément oui ou non |
| Cascade des deux côtés | (effet) | Si Léa part, ses swipes partent. Si le Reel 12 est retiré du catalogue, ses swipes aussi |

## Qui peut voir quoi (RLS)

| Action | Qui peut |
|---|---|
| Lire, créer, modifier, supprimer | Seulement ses propres swipes (`creatrice_id = auth.uid()`) |

## Exemples de requêtes

Enregistrer un swipe (ou changer d'avis) :

```sql
insert into choix_inspiration (creatrice_id, inspiration_id, aimee)
values (auth.uid(), 12, true)
on conflict (creatrice_id, inspiration_id) do update set aimee = excluded.aimee;
```

Les inspirations que Léa a aimées :

```sql
select i.*
from choix_inspiration c
join inspiration i on i.id = c.inspiration_id
where c.creatrice_id = auth.uid() and c.aimee = true;
```

## Liens avec le backlog

| Ticket | Ce qu'il utilise ici |
|---|---|
| US-06 / SB-13 Idées du lundi | Les inspirations aimées servent de base aux idées |

## Pièges et questions fréquentes

- **« Erreur duplicate key. »** Elle a déjà swipé cette inspiration. Utilise `on conflict ... do update`.
- **« Pourquoi pas une colonne `id` ? »** Elle ne servirait à rien : le couple créatrice + inspiration identifie déjà la ligne de façon unique.
