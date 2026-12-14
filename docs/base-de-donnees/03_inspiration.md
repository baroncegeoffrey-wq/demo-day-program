# Table `inspiration`

> Étape 2 du parcours : **Choisir ses inspirations**
> [← Précédente : analyse_marque](02_analyse_marque.md) · [Suivante : choix_inspiration →](04_choix_inspiration.md)

## À quoi elle sert

C'est **le catalogue de publications qui marchent** chez d'autres comptes. On les montre aux créatrices pour qu'elles swipent (j'aime / je passe), comme sur Tinder. Ça apprend à l'app ce qu'elles aiment.

**Particularité** : cette table n'appartient à personne. Elle est **partagée** entre toutes les créatrices. Un même Reel peut être montré à Léa et à Sophie si elles sont dans la même niche.

**Exemple** : un Reel du compte `@maison.cire` (format Reel, ambiance « tutoriel lent et doux », 12 400 j'aime, niche « bougies artisanales ») est une ligne de `inspiration`.

## Où elle se place

```mermaid
flowchart LR
    I(("inspiration<br/>catalogue partagé")) --> CI["choix_inspiration<br/>(les swipes)"]
    I -.->|"facultatif"| ID["idee"]
    style I fill:#ffd6e7,stroke:#c2185b
```

## Ses colonnes

| Colonne | Type | Obligatoire | Ce que c'est | Exemple |
|---|---|---|---|---|
| `id` | numéro auto | oui | L'identifiant | `12` |
| `compte_source` | texte | oui | Le compte Instagram qui a publié | `@maison.cire` |
| `format` | texte | oui | Le type de publication | `reel`, `carrousel`, `photo` |
| `ambiance` | texte | non | Le style, l'énergie | `Tutoriel lent et doux` |
| `nb_jaime` | entier | non | Les j'aime, pour montrer que ça marche | `12400` |
| `niche` | texte | non | La niche concernée, pour filtrer | `Bougies artisanales` |

## Les règles

| Règle | Ce que la base refuse | Pourquoi |
|---|---|---|
| `compte_source` et `format` obligatoires | Une inspiration sans source ni format | Le minimum pour l'afficher et s'en inspirer |
| `niche` facultative | (rien) | Certaines inspirations marchent pour toutes les niches |

## Qui peut voir quoi (RLS)

| Action | Qui peut |
|---|---|
| Lire | Toute créatrice connectée (tout le catalogue) |
| Créer, modifier, supprimer | **Personne depuis l'app.** Seulement le serveur (clé `service_role`) ou l'admin dans Supabase |

Pourquoi : si une créatrice pouvait modifier le catalogue, elle changerait ce que voient toutes les autres.

## Exemples de requêtes

Montrer à Léa les inspirations de sa niche qu'elle n'a pas encore swipées :

```sql
select i.*
from inspiration i
where i.niche = (select niche from analyse_marque where creatrice_id = auth.uid())
  and not exists (
    select 1 from choix_inspiration c
    where c.inspiration_id = i.id and c.creatrice_id = auth.uid()
  )
order by i.nb_jaime desc
limit 10;
```

Ajouter une inspiration (dans l'éditeur SQL Supabase, en admin) :

```sql
insert into inspiration (compte_source, format, ambiance, nb_jaime, niche)
values ('@maison.cire', 'reel', 'Tutoriel lent et doux', 12400, 'Bougies artisanales');
```

## Liens avec le backlog

| Ticket | Ce qu'il utilise ici |
|---|---|
| SB-09 Données d'exemple | Remplir le catalogue pour la démo |
| US-06 / SB-13 Idées du lundi | Une idée peut venir d'une inspiration |

## Pièges et questions fréquentes

- **« Mon insert depuis le front est refusé. »** Normal, seule la lecture est autorisée. Les inspirations se remplissent côté serveur (Make, fonction Supabase) ou à la main.
- **« D'où viennent les inspirations ? »** Pour la démo : saisies à la main. Plus tard : récupérées automatiquement (API ou scraping, à décider).
- **« La niche doit être écrite exactement pareil que dans `analyse_marque` ? »** Oui, sinon le filtre ne trouve rien. Garder une liste fixe de niches est conseillé.
