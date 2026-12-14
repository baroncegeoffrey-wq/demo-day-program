# Table `rappel`

> Étape 4 du parcours : **Création**
> [← Précédente : media](05_media.md) · [Suivante : statistique →](07_statistique.md)

## À quoi elle sert

Elle contient **les rappels programmés autour d'une publication**, avec leur heure d'envoi. Ça aide la créatrice à tenir le rythme.

**Exemple avec Léa** : son post est prévu jeudi 18 h. Quand elle le programme, le serveur crée un rappel à envoyer à 17 h : « Ton post part à 18 h ». À 17 h, Make l'envoie et coche `envoye`.

## Où elle se place

```mermaid
flowchart LR
    P["post programmé"] --> R(("rappel"))
    MK["Make / serveur"] -->|"crée, puis envoie<br/>à l'heure"| R
    L["Léa"] -->|"lit"| R
    style R fill:#ffd6e7,stroke:#c2185b
```

## Comment un rappel part

```mermaid
sequenceDiagram
    participant S as Serveur (Make)
    participant R as rappel
    participant L as Léa
    S->>R: crée (envoyer_a = jeudi 17 h, envoye = non)
    Note over S: Régulièrement (par exemple toutes les 5 min),<br/>Make cherche les rappels à envoyer
    S->>R: envoyer_a <= maintenant et envoye = non ?
    S->>L: notification « Ton post part à 18 h »
    S->>R: envoye = oui
```

## Ses colonnes

| Colonne | Type | Obligatoire | Ce que c'est | Exemple (Léa) |
|---|---|---|---|---|
| `id` | uuid | oui | L'identifiant | `51aa...` |
| `post_id` | uuid | oui | Le post concerné | id du post |
| `envoyer_a` | date et heure | oui | Quand l'envoyer | `2026-12-18 17:00` |
| `envoye` | oui/non | oui, défaut non | Est-il déjà parti ? | `false` |
| `message` | texte | oui | Le texte du rappel | `Ton post part à 18 h` |
| `created_at`, `updated_at` | date et heure | auto | Création, dernière modification | |

## Les règles

| Règle | Ce que la base refuse | Pourquoi |
|---|---|---|
| `envoye` par défaut `false` | (effet) | Un rappel tout neuf n'est pas parti |
| Cascade depuis `post` | (effet) | Post supprimé = rappels supprimés |
| Index sur `envoyer_a` des rappels non envoyés | (performance) | Make retrouve vite ce qu'il doit envoyer |

## Qui peut voir quoi (RLS)

| Action | Qui peut |
|---|---|
| Lire | Les rappels de **ses** posts |
| Créer, modifier, supprimer | **Personne depuis l'app.** C'est le serveur |

## Exemples de requêtes

Créer le rappel quand le post est programmé (serveur) :

```sql
insert into rappel (post_id, envoyer_a, message)
values ('<id du post>', '2026-12-18 17:00+01', 'Ton post part à 18 h');
```

Ce que Make doit envoyer maintenant (serveur) :

```sql
select r.id, r.message, p.creatrice_id
from rappel r join post p on p.id = r.post_id
where r.envoye = false and r.envoyer_a <= now();
```

Puis, une fois envoyé :

```sql
update rappel set envoye = true where id = '<id du rappel>';
```

## Liens avec le backlog

| Ticket | Ce qu'il utilise ici |
|---|---|
| SB-17 Fonction rappels | Crée et envoie les rappels |
| US-18 Rappels | Affiche les rappels |

## Pièges et questions fréquentes

- **« La table envoie la notification ? »** Non. Elle stocke le rappel. C'est Make qui envoie (email, push).
- **« Mon insert depuis le front est refusé. »** Normal : seul le serveur crée les rappels.
- **« Si le post change d'heure ? »** Le serveur doit mettre à jour `envoyer_a` des rappels non envoyés.
