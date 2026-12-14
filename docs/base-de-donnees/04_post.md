# Table `post`

> Étape 4 du parcours : **Création**
> [← Précédente : idee](03_idee.md) · [Suivante : media →](05_media.md)

## À quoi elle sert

C'est **la publication de la créatrice** : une idée gardée qui devient son propre post, avec une date, un texte, ses photos ou vidéos. C'est la table du calendrier.

**Exemple avec Léa** : elle a gardé l'idée du tournage au ralenti, posée sur jeudi. Elle ouvre l'idée et crée son post : statut « brouillon ». Elle envoie ses vidéos, l'IA propose un texte, elle valide : « programmé ». Jeudi 18 h, il est publié, et on enregistre le lien Instagram du post.

## Où elle se place

```mermaid
flowchart LR
    C["creatrice"] --> P(("post"))
    I["idee gardée"] -->|"1 idée = 1 post"| P
    P --> M["media"]
    P --> R["rappel"]
    P --> S["statistique"]
    style P fill:#ffd6e7,stroke:#c2185b
```

## La vie d'un post

```mermaid
stateDiagram-v2
    [*] --> brouillon : Léa crée le post depuis une idée gardée
    brouillon --> programme : médias envoyés, texte validé
    programme --> brouillon : elle veut modifier
    programme --> publie : l'heure arrive, le serveur publie
    publie --> [*]
```

## Ses colonnes

| Colonne | Type | Obligatoire | Ce que c'est | Exemple (Léa) |
|---|---|---|---|---|
| `id` | uuid | oui | L'identifiant | `c41d...` |
| `creatrice_id` | uuid | oui | À qui appartient le post | id de Léa |
| `idee_id` | uuid | oui, unique | L'idée d'origine | id de l'idée |
| `date_publication` | date et heure | oui | Quand le publier | `2026-12-18 18:00` |
| `description` | texte | oui, défaut vide | La légende avec les hashtags | `Le tour, la terre, le temps... #ceramique` |
| `statut` | texte | oui, défaut `brouillon` | `brouillon`, `programme` ou `publie` | `programme` |
| `instagram_url` | texte | non | Le lien du post une fois publié | `https://instagram.com/p/...` |
| `montage` | JSON | oui, défaut `{}` | Les réglages du montage automatique, changés par Léa à la voix ou à la main (voir [montage-publication.md](../montage-publication.md)) | `{"texte": "grand", "etalonnage": "chaud", "plans": {"3": {"vitesse": 0.5}}}` |
| `audio` | JSON | non | Le son Instagram attaché au Reel à la publication | `{"id": "5877…", "titre": "Birthday Wish", "artiste": "Shuba"}` |
| `created_at`, `updated_at` | date et heure | auto | Création, dernière modification | |

**Pourquoi `creatrice_id` alors qu'on peut la retrouver via l'idée ?** C'est un raccourci pour la sécurité : la base vérifie directement `creatrice_id = auth.uid()`, sans passer par l'idée. Plus simple et plus rapide.

## Les règles

| Règle | Ce que la base refuse | Pourquoi |
|---|---|---|
| `idee_id` unique | Deux posts pour la même idée | Une idée = un post. On sait quelle idée a donné quel résultat |
| `statut` dans `brouillon`, `programme`, `publie` | Toute autre valeur | Des étapes claires pour le calendrier et la to-do |
| Création seulement depuis **une de ses** idées | Léa qui crée un post à partir d'une idée de Sophie | Sécurité : on ne peut pas piocher dans les idées des autres |
| Cascade depuis `creatrice` et `idee` | (effet) | Idée ou créatrice supprimée = post supprimé, avec ses médias, rappels et stats |

## Qui peut voir quoi (RLS)

| Action | Qui peut |
|---|---|
| Lire, modifier, supprimer | Seulement ses posts |
| Créer | Seulement à son nom **et** à partir d'une de ses idées |

## Exemples de requêtes

Créer le post depuis une idée gardée :

```js
await supabase.from('post').insert({
  creatrice_id: user.id, idee_id: ideeId,
  date_publication: '2026-12-18T18:00:00+01:00'
});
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

La to-do (ce qui reste à préparer) :

```sql
select * from post where creatrice_id = auth.uid() and statut = 'brouillon' order by date_publication;
```

Valider et programmer :

```js
await supabase.from('post').update({ description: texte, statut: 'programme' }).eq('id', postId);
```

## Liens avec le backlog

| Ticket | Ce qu'il utilise ici |
|---|---|
| US-09 / US-10 Calendrier | `date_publication` |
| US-11 To-do des contenus | Les posts en `brouillon` |
| US-15 / SB-14 Texte et hashtags par l'IA | `description` |
| US-16 Vérifier avant de programmer | Passage à `programme` |
| US-17 / SB-15 Publication automatique | Passage à `publie`, `instagram_url` |

## Pièges et questions fréquentes

- **« Erreur duplicate key sur idee_id. »** Un post existe déjà pour cette idée. Modifie-le.
- **« Erreur row-level security à la création. »** L'idée n'est pas à toi, ou `creatrice_id` n'est pas ton id.
- **« Quelle heure est enregistrée ? »** Envoie toujours l'heure avec son fuseau (`+01:00` à Paris l'hiver), sinon c'est l'heure UTC.
- **« Qui passe le post en `publie` ? »** Le serveur, au moment de la publication. Pas le front.
