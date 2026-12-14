# Table `post`

> Étape 4 du parcours : **Créer et programmer**
> [← Précédente : idee](05_idee.md) · [Suivante : media →](07_media.md)

## À quoi elle sert

C'est **la publication Instagram** elle-même : une idée gardée qui devient un vrai post, avec une date, un texte, et bientôt des photos ou vidéos. C'est la table du calendrier.

**Exemple avec Léa** : elle a gardé l'idée « Montre le coulage de la cire ». Elle choisit jeudi 18 h. L'app crée un post (statut « à préparer »). Elle envoie ses vidéos, l'IA propose un texte avec 5 hashtags, elle valide : le post passe en « programmé ». Jeudi 18 h, il est publié.

## Où elle se place

```mermaid
flowchart LR
    C["creatrice"] --> P(("post"))
    ID["idee"] -->|"1 idée = 1 post"| P
    P --> M["media"]
    P --> R["rappel"]
    P --> S["statistique"]
    style P fill:#ffd6e7,stroke:#c2185b
```

## La vie d'un post

```mermaid
stateDiagram-v2
    [*] --> a_preparer : Léa garde l'idée et choisit une date
    a_preparer --> programme : médias envoyés, texte validé
    programme --> a_preparer : elle veut modifier
    programme --> publie : la date arrive
    publie --> [*]
```

## Ses colonnes

| Colonne | Type | Obligatoire | Ce que c'est | Exemple (Léa) |
|---|---|---|---|---|
| `id` | numéro auto | oui | L'identifiant | `7` |
| `creatrice_id` | uuid | oui | À qui appartient le post | id de Léa |
| `idee_id` | numéro | oui, unique | L'idée d'origine | `41` |
| `date_publication` | date et heure | oui | Quand le publier | `2026-12-17 18:00` |
| `description` | texte | oui | La légende avec les hashtags | `La cire coule, l'hiver arrive... #bougie #faitmain` |
| `statut` | texte | oui, défaut `a_preparer` | Où en est le post | `programme` |

## Les règles

| Règle | Ce que la base refuse | Pourquoi |
|---|---|---|
| `idee_id` unique | Deux posts pour la même idée | Une idée = un post. On sait quelle idée a donné quel résultat |
| `statut` dans `a_preparer`, `programme`, `publie` | Toute autre valeur | Des étapes claires pour le calendrier et la to-do |
| `description` obligatoire | Un post sans texte | Mettre `''` (vide) au départ, puis le texte IA |
| `date_publication` obligatoire | Un post sans date | C'est un calendrier : chaque post a sa place |
| Cascade depuis `creatrice` et `idee` | (effet) | Si l'idée ou la créatrice est supprimée, le post aussi, avec ses médias, rappels et stats |

## Qui peut voir quoi (RLS)

| Action | Qui peut |
|---|---|
| Lire, créer, modifier, supprimer | Seulement ses posts (`creatrice_id = auth.uid()`) |

## Exemples de requêtes

Transformer une idée en post :

```sql
insert into post (creatrice_id, idee_id, date_publication, description)
values (auth.uid(), 41, '2026-12-17 18:00+01', '');
update idee set statut = 'gardee' where id = 41 and creatrice_id = auth.uid();
```

Le calendrier du mois :

```sql
select p.id, p.date_publication, p.statut, i.titre
from post p join idee i on i.id = p.idee_id
where p.creatrice_id = auth.uid()
  and p.date_publication >= date_trunc('month', now())
  and p.date_publication <  date_trunc('month', now()) + interval '1 month'
order by p.date_publication;
```

La to-do : ce qui reste à préparer :

```sql
select * from post
where creatrice_id = auth.uid() and statut = 'a_preparer'
order by date_publication;
```

Valider et programmer :

```sql
update post set description = 'La cire coule...', statut = 'programme'
where id = 7 and creatrice_id = auth.uid();
```

## Liens avec le backlog

| Ticket | Ce qu'il utilise ici |
|---|---|
| US-09 Calendrier automatique | `date_publication` |
| US-10 Ajuster le calendrier | Modifier `date_publication` |
| US-11 To-do des contenus | Les posts `a_preparer` |
| US-15 / SB-14 Texte et hashtags par l'IA | `description` |
| US-16 Vérifier avant de programmer | Passage à `programme` |
| US-17 / SB-15 Publication automatique | Passage à `publie` |

## Pièges et questions fréquentes

- **« Erreur duplicate key sur idee_id. »** Un post existe déjà pour cette idée. Modifie-le au lieu d'en créer un autre.
- **« Quelle heure est enregistrée ? »** `date_publication` garde le fuseau horaire. Envoie toujours l'heure avec son fuseau (`+01` à Paris l'hiver), sinon c'est l'heure UTC.
- **« Qui passe le post en `publie` ? »** Le serveur (fonction programmée ou Make) au moment de la publication, pas le front.
