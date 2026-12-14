# Table `idee`

> Étapes 2 et 3 du parcours : **Collecte** puis **Swipe**
> [← Précédente : univers_marque](02_univers_marque.md) · [Suivante : post →](04_post.md)

## À quoi elle sert

Une idée, c'est **un post Instagram public qui a bien marché**, trouvé par Apify sur le compte de la créatrice ou sur un compte de sa niche. On le lui montre sous forme de carte à swiper. Si elle le garde, elle le pose sur un jour de son calendrier, et il deviendra son post à elle.

**Exemple avec Léa** : lundi, Apify trouve un Reel de `@atelier_terre` à 12 400 vues : « tournage d'un bol au ralenti ». L'app le propose à Léa avec une explication : « marche fort dans ta niche ». Léa swipe à droite et le pose sur jeudi 18 décembre.

**Pas de table « inspiration » à part** : ce qu'on swipe, c'est directement le post public. Chaque ligne appartient à une créatrice.

## Où elle se place

```mermaid
flowchart LR
    AP["Apify<br/>(posts publics)"] -->|"via le serveur"| I(("idee"))
    C["creatrice"] --> I
    I -->|"gardée : devient au plus 1"| P["post"]
    style I fill:#ffd6e7,stroke:#c2185b
```

## La vie d'une idée

```mermaid
stateDiagram-v2
    [*] --> proposee : le serveur la crée (Apify)
    proposee --> gardee : Léa swipe à droite
    proposee --> ecartee : Léa swipe à gauche
    gardee --> gardee : elle choisit un jour (jour_prevu)
    gardee --> [*] : elle devient un post
    ecartee --> [*]
```

## Ses colonnes

Elles se rangent en trois groupes.

**Le post public trouvé par Apify**

| Colonne | Type | Obligatoire | Ce que c'est | Exemple |
|---|---|---|---|---|
| `url_post` | texte | oui | Le lien du post Instagram | `https://instagram.com/reel/Cx...` |
| `compte_source` | texte | oui | Le compte qui l'a publié | `@atelier_terre` |
| `format` | texte | oui | Le type de post | `reel`, `carrousel`, `photo` |
| `ambiance` | texte | non | Le style, l'énergie | `Ralenti, apaisant` |
| `nb_jaime` | entier | non | Ses j'aime | `860` |
| `nb_vues` | entier | non | Ses vues | `12400` |
| `date_scrape` | date et heure | oui, défaut maintenant | Quand Apify l'a récupéré | `2026-12-14 08:00` |

**Ce que l'app en dit à Léa**

| Colonne | Type | Obligatoire | Ce que c'est | Exemple |
|---|---|---|---|---|
| `titre` | texte | oui | L'idée en une phrase | `Filme ton tournage au ralenti` |
| `pourquoi_proposee` | texte | oui | L'explication | `Marche fort dans ta niche : 3x plus de vues` |
| `semaine` | date | oui | Le lundi de la semaine de proposition | `2026-12-14` |

**Ce que Léa en fait**

| Colonne | Type | Obligatoire | Ce que c'est | Exemple |
|---|---|---|---|---|
| `statut` | texte | oui, défaut `proposee` | `proposee`, `gardee` ou `ecartee` | `gardee` |
| `jour_prevu` | date | non | Le jour où elle veut la publier | `2026-12-18` |

Plus `id` (uuid), `creatrice_id` (à qui on la propose), `created_at` et `updated_at`.

## Les règles

| Règle | Ce que la base refuse | Pourquoi |
|---|---|---|
| Couple (`creatrice_id`, `url_post`) unique | Le même Reel proposé deux fois à Léa | Pas de doublon dans ses cartes. Mais le même Reel peut être proposé à Léa **et** à Sophie |
| `statut` dans `proposee`, `gardee`, `ecartee` | `passee`, `ok`, `Gardee`... | Des valeurs fixes, faciles à filtrer |
| `jour_prevu` facultatif | (rien) | Vide tant que l'idée n'est pas posée sur un jour |
| `on delete cascade` | (effet) | Léa supprimée = ses idées supprimées |

## Qui peut voir quoi (RLS)

| Action | Qui peut |
|---|---|
| Lire | Seulement ses idées |
| Modifier | Seulement ses idées (pour swiper et choisir un jour) |
| Créer, supprimer | **Personne depuis l'app.** C'est le serveur qui les crée avec Apify |

## Exemples de requêtes

Les cartes à swiper cette semaine :

```sql
select * from idee
where creatrice_id = auth.uid() and statut = 'proposee'
  and semaine = date_trunc('week', current_date)::date
order by nb_vues desc nulls last;
```

Swiper à droite et poser sur un jour :

```js
await supabase.from('idee').update({ statut: 'gardee', jour_prevu: '2026-12-18' }).eq('id', ideeId);
```

Swiper à gauche :

```js
await supabase.from('idee').update({ statut: 'ecartee' }).eq('id', ideeId);
```

Créer une idée (serveur, après Apify) :

```sql
insert into idee (creatrice_id, url_post, compte_source, format, nb_vues, titre, pourquoi_proposee, semaine)
values ('<id de Léa>', 'https://instagram.com/reel/Cx...', '@atelier_terre', 'reel', 12400,
        'Filme ton tournage au ralenti', 'Marche fort dans ta niche : 3x plus de vues', '2026-12-14')
on conflict (creatrice_id, url_post) do nothing;
```

## Liens avec le backlog

| Ticket | Ce qu'il utilise ici |
|---|---|
| SB-13 Fonction idées du lundi | Crée les lignes `proposee` |
| US-06 Idées du lundi | Affiche les cartes |
| US-07 Garder ou passer une idée | Change le `statut` |
| US-09 Calendrier automatique | Remplit `jour_prevu` |

## Pièges et questions fréquentes

- **« Mon insert depuis le front est refusé. »** Normal : les idées viennent du serveur.
- **« Erreur duplicate key. »** Ce post a déjà été proposé à cette créatrice. Utilise `on conflict do nothing`.
- **« La semaine, c'est quelle date ? »** Toujours le **lundi**. `date_trunc('week', ...)` le donne.
