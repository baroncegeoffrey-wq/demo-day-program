# Table `analyse_marque`

> Étape 1 du parcours : **Connaître la marque**
> [← Précédente : creatrice](01_creatrice.md) · [Suivante : inspiration →](03_inspiration.md)

## À quoi elle sert

C'est **ce que l'app a compris de la marque** de la créatrice : son univers et sa niche. Ça sert ensuite à choisir les bonnes inspirations et à proposer des idées pertinentes.

**Exemple avec Léa** : après son inscription, l'app (via l'IA) regarde son profil et son Instagram et conclut : territoire « cocooning, fait main, matières naturelles », niche « bougies artisanales ». Ça donne une ligne dans `analyse_marque`.

## Où elle se place

```mermaid
flowchart LR
    C["creatrice"] -->|"1 analyse max"| AM(("analyse_marque"))
    AM -.->|"la niche sert à filtrer"| I["inspiration"]
    style AM fill:#ffd6e7,stroke:#c2185b
```

Lien **un à un** : une créatrice a au plus une analyse.

## Ses colonnes

| Colonne | Type | Obligatoire | Ce que c'est | Exemple (Léa) |
|---|---|---|---|---|
| `id` | numéro auto | oui | L'identifiant de l'analyse | `1` |
| `creatrice_id` | uuid | oui, unique | La créatrice analysée | id de Léa |
| `territoire_marque` | texte | oui | L'univers, l'ambiance de la marque | `Cocooning, fait main, matières naturelles` |
| `niche` | texte | oui | Son marché précis | `Bougies artisanales` |
| `date_analyse` | date | auto | Quand l'analyse a été faite | `2026-12-14` |

## Les règles

| Règle | Ce que la base refuse | Pourquoi |
|---|---|---|
| `creatrice_id` unique | Deux analyses pour Léa | Une seule analyse à jour par créatrice. Pour refaire, on **modifie** la ligne |
| `creatrice_id` pointe vers `creatrice` | Une analyse orpheline | L'analyse n'a de sens que pour une créatrice |
| `on delete cascade` | (effet) | Si Léa supprime son compte, l'analyse part aussi |
| `date_analyse` par défaut aujourd'hui | (effet) | Pas besoin de la remplir |

## Qui peut voir quoi (RLS)

| Action | Qui peut |
|---|---|
| Lire, créer, modifier, supprimer | Seulement la sienne (`creatrice_id = auth.uid()`) |

## Exemples de requêtes

Créer ou mettre à jour l'analyse (une seule commande, grâce à `on conflict`) :

```sql
insert into analyse_marque (creatrice_id, territoire_marque, niche)
values (auth.uid(), 'Cocooning, fait main, matières naturelles', 'Bougies artisanales')
on conflict (creatrice_id) do update
set territoire_marque = excluded.territoire_marque,
    niche = excluded.niche,
    date_analyse = current_date;
```

Lire son analyse :

```sql
select territoire_marque, niche from analyse_marque where creatrice_id = auth.uid();
```

## Liens avec le backlog

| Ticket | Ce qu'il utilise ici |
|---|---|
| US-02 Renseigner mon activité | Déclenche l'analyse |
| US-06 / SB-13 Idées du lundi | Lit la `niche` pour choisir les idées |

## Pièges et questions fréquentes

- **« Erreur duplicate key quand je refais l'analyse. »** Normal, une seule par créatrice. Utilise `on conflict ... do update` (voir plus haut).
- **« Qui remplit cette table ? »** L'app, après l'inscription, en général via l'API Claude. Pour la démo, on peut la remplir à la main.
