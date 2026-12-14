# Table `univers_marque`

> Étape 1 du parcours : **Marque**
> [← Précédente : creatrice](01_creatrice.md) · [Suivante : idee →](03_idee.md)

## À quoi elle sert

C'est **ce que l'app a compris de la marque** de la créatrice, à partir de son compte Instagram public : son univers, sa niche, ses abonnés, sa bio. La niche sert ensuite à chercher les bonnes idées.

**Exemple avec Léa** : une fois son compte `@atelier.lea` renseigné, le serveur lance Apify. Apify lit son profil public : 4 200 abonnés, bio « Céramique faite main à Lyon ». L'app en déduit : territoire « douceur artisanale », niche « céramique ». Ça donne une ligne dans `univers_marque`.

## Où elle se place

```mermaid
flowchart LR
    C["creatrice"] -->|"1 univers max"| UM(("univers_marque"))
    AP["Apify<br/>(Instagram public)"] -->|"via le serveur"| UM
    UM -.->|"la niche sert à chercher"| I["idee"]
    style UM fill:#ffd6e7,stroke:#c2185b
```

Lien **un à un** : une créatrice a 0 ou 1 univers (0 tant que son compte n'a pas été analysé).

## Ses colonnes

| Colonne | Type | Obligatoire | Ce que c'est | Exemple (Léa) |
|---|---|---|---|---|
| `id` | uuid | oui | L'identifiant | `9b1e...` |
| `creatrice_id` | uuid | oui, unique | La créatrice analysée | id de Léa |
| `territoire_marque` | texte | oui | L'univers, l'ambiance | `Douceur artisanale` |
| `niche` | texte | oui | Son marché précis | `Céramique` |
| `date_analyse` | date | oui, défaut aujourd'hui | Quand l'analyse a été faite | `2026-12-14` |
| `nb_abonnes` | entier | oui, défaut 0 | Ses abonnés au moment de l'analyse | `4200` |
| `bio` | texte | non | Sa bio Instagram | `Céramique faite main à Lyon` |
| `source` | texte | oui, toujours `apify` | D'où viennent les données | `apify` |
| `created_at`, `updated_at` | date et heure | auto | Création, dernière modification | |

## Les règles

| Règle | Ce que la base refuse | Pourquoi |
|---|---|---|
| `creatrice_id` unique | Deux univers pour Léa | Un seul univers à jour. Pour refaire l'analyse, on **met à jour** la ligne |
| `source` = `apify` | Toute autre valeur | Rappeler que ce sont des données publiques scrapées, pas l'API Meta |
| `on delete cascade` | (effet) | Léa supprimée = univers supprimé |

## Qui peut voir quoi (RLS)

| Action | Qui peut |
|---|---|
| Lire | Seulement le sien |
| Créer, modifier, supprimer | **Personne depuis l'app.** Seulement le serveur (clé `service_role`) |

Pourquoi : ces données viennent d'Instagram, Léa ne doit pas pouvoir les modifier à la main.

## Exemples de requêtes

Lire son univers (front) :

```sql
select territoire_marque, niche, nb_abonnes from univers_marque where creatrice_id = auth.uid();
```

Créer ou rafraîchir l'univers (serveur, après Apify) :

```sql
insert into univers_marque (creatrice_id, territoire_marque, niche, nb_abonnes, bio)
values ('<id de Léa>', 'Douceur artisanale', 'Céramique', 4200, 'Céramique faite main à Lyon')
on conflict (creatrice_id) do update
set territoire_marque = excluded.territoire_marque, niche = excluded.niche,
    nb_abonnes = excluded.nb_abonnes, bio = excluded.bio, date_analyse = current_date;
```

## Liens avec le backlog

| Ticket | Ce qu'il utilise ici |
|---|---|
| US-03 Connecter Instagram | Déclenche l'analyse Apify |
| SB-13 Idées du lundi | Lit la `niche` pour chercher les idées |

## Pièges et questions fréquentes

- **« Mon insert depuis le front est refusé. »** Normal : seul le serveur écrit ici.
- **« Erreur duplicate key quand je refais l'analyse. »** Une seule par créatrice. Utilise `on conflict ... do update`.
- **« Et si le compte Instagram est privé ? »** Apify ne lit que les comptes publics. Il faudra prévenir Léa dans l'onboarding.
