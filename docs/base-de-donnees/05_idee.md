# Table `idee`

> Étape 3 du parcours : **Recevoir des idées**
> [← Précédente : choix_inspiration](04_choix_inspiration.md) · [Suivante : post →](06_post.md)

## À quoi elle sert

Elle contient **les idées de posts proposées à chaque créatrice**. Chaque lundi à 8 h, l'app génère 3 idées pour la semaine, avec une explication : « pourquoi on te la propose ». La créatrice garde celles qui lui plaisent et passe les autres.

**Exemple avec Léa** : lundi matin, elle reçoit :
1. « Montre le coulage de la cire en Reel » (inspirée du Reel n°12 qu'elle a aimé)
2. « Carrousel : 5 bougies pour l'hiver »
3. « Photo de ton atelier au réveil »

Elle garde la 1, passe la 3, et laisse la 2 en attente.

## Où elle se place

```mermaid
flowchart LR
    C["creatrice"] --> ID(("idee"))
    I["inspiration"] -.->|"facultatif"| ID
    ID -->|"devient au plus 1"| P["post"]
    style ID fill:#ffd6e7,stroke:#c2185b
```

## La vie d'une idée

```mermaid
stateDiagram-v2
    [*] --> proposee : lundi 8 h, l'app la crée
    proposee --> gardee : Léa la garde
    proposee --> passee : Léa la passe
    gardee --> [*] : elle devient un post
    passee --> [*]
```

## Ses colonnes

| Colonne | Type | Obligatoire | Ce que c'est | Exemple (Léa) |
|---|---|---|---|---|
| `id` | numéro auto | oui | L'identifiant | `41` |
| `creatrice_id` | uuid | oui | À qui l'idée est proposée | id de Léa |
| `inspiration_id` | numéro | **non** | L'inspiration d'origine, s'il y en a une | `12` |
| `titre` | texte | oui | L'idée en une phrase | `Montre le coulage de la cire` |
| `format` | texte | oui | Le format conseillé | `reel` |
| `pourquoi_proposee` | texte | oui | L'explication donnée à la créatrice | `Tu as aimé 3 tutos lents, ils font 2x plus de vues dans ta niche` |
| `semaine` | date | oui | Le lundi de la semaine concernée | `2026-12-14` |
| `statut` | texte | oui, défaut `proposee` | Où en est l'idée | `gardee` |

## Les règles

| Règle | Ce que la base refuse | Pourquoi |
|---|---|---|
| `statut` dans `proposee`, `gardee`, `passee` | `acceptée`, `ok`, `Gardee`... | Des valeurs fixes, faciles à filtrer dans le code |
| `statut` par défaut `proposee` | (effet) | Une idée qui arrive est forcément « proposée » |
| `inspiration_id` facultatif | (rien) | Une idée peut venir de l'IA ou des stats, sans inspiration précise |
| `on delete set null` sur l'inspiration | (effet) | Si l'inspiration est retirée du catalogue, l'idée **reste**, elle perd juste sa source |
| `pourquoi_proposee` obligatoire | Une idée sans explication | Les tests ont montré que l'explication donne confiance |

## Qui peut voir quoi (RLS)

| Action | Qui peut |
|---|---|
| Lire, créer, modifier, supprimer | Seulement ses idées (`creatrice_id = auth.uid()`) |

La génération du lundi se fait côté serveur (fonction Supabase ou Make, clé `service_role`), qui peut écrire pour toutes les créatrices.

## Exemples de requêtes

Les idées de la semaine :

```sql
select * from idee
where creatrice_id = auth.uid()
  and semaine = date_trunc('week', current_date)::date
order by id;
```

Garder une idée :

```sql
update idee set statut = 'gardee' where id = 41 and creatrice_id = auth.uid();
```

Créer une idée (côté serveur, pour la démo) :

```sql
insert into idee (creatrice_id, inspiration_id, titre, format, pourquoi_proposee, semaine)
values ('<id de Léa>', 12, 'Montre le coulage de la cire', 'reel',
        'Tu as aimé 3 tutos lents, ils font 2x plus de vues dans ta niche', '2026-12-14');
```

## Liens avec le backlog

| Ticket | Ce qu'il utilise ici |
|---|---|
| SB-13 Fonction idées du lundi | Crée 3 lignes chaque lundi à 8 h, statut `proposee` |
| US-06 Idées du lundi | Affiche les idées de la semaine |
| US-07 Garder ou passer une idée | Change le `statut` |
| US-08 Refaire ce qui a marché | Crée des idées à partir des stats |

## Pièges et questions fréquentes

- **« La semaine, c'est quelle date ? »** Toujours **le lundi** de la semaine. `date_trunc('week', ...)` donne le lundi.
- **« Je garde une idée, et après ? »** L'app crée un `post` lié à cette idée (voir [post](06_post.md)).
- **« Erreur check constraint sur statut. »** Vérifie l'orthographe : sans accent, en minuscules.
