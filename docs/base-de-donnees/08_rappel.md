# Table `rappel`

> Étape 4 du parcours : **Créer et programmer**
> [← Précédente : media](07_media.md) · [Suivante : statistique →](09_statistique.md)

## À quoi elle sert

Elle contient **les notifications envoyées avant une publication** : la veille et le jour J. Ça aide la créatrice à tenir le rythme (préparer ses médias, vérifier le texte).

**Exemple avec Léa** : son post est prévu jeudi 18 h. L'app crée 2 rappels :
- mercredi : « Demain, ton Reel bougie part à 18 h. Tes vidéos sont prêtes ? »
- jeudi : « C'est aujourd'hui ! Ton Reel part à 18 h. »

Quand Léa ouvre le rappel, il est marqué « lu ».

## Où elle se place

```mermaid
flowchart LR
    P["post"] --> R(("rappel"))
    MK["Make / fonction<br/>serveur"] -->|"crée"| R
    L["Léa"] -->|"lit, marque lu"| R
    style R fill:#ffd6e7,stroke:#c2185b
```

## Ses colonnes

| Colonne | Type | Obligatoire | Ce que c'est | Exemple (Léa) |
|---|---|---|---|---|
| `id` | numéro auto | oui | L'identifiant | `15` |
| `post_id` | numéro | oui | Le post concerné | `7` |
| `moment` | texte | oui | Quand envoyer | `veille` ou `jour_j` |
| `message` | texte | oui | Le texte du rappel | `Demain, ton Reel bougie part à 18 h` |
| `lu` | oui/non | oui, défaut non | A-t-elle ouvert le rappel ? | `false` |

## Les règles

| Règle | Ce que la base refuse | Pourquoi |
|---|---|---|
| `moment` dans `veille`, `jour_j` | `J-1`, `demain`... | Deux moments fixes, décidés après les tests (48 h et 24 h dans la V2 Figma, simplifiés ici) |
| `lu` par défaut `false` | (effet) | Un rappel tout neuf n'est pas lu |
| Cascade depuis `post` | (effet) | Post supprimé = rappels supprimés |

## Qui peut voir quoi (RLS)

| Action | Qui peut |
|---|---|
| Lire | Les rappels de **ses** posts |
| Modifier | Les rappels de ses posts (pour les marquer lus) |
| Créer, supprimer | **Personne depuis l'app.** C'est le serveur (Make ou fonction) qui les crée |

## Exemples de requêtes

Les rappels non lus de Léa :

```sql
select r.*, p.date_publication
from rappel r join post p on p.id = r.post_id
where p.creatrice_id = auth.uid() and r.lu = false
order by p.date_publication;
```

Marquer comme lu :

```sql
update rappel set lu = true where id = 15;
```

Créer les 2 rappels quand un post passe en `programme` (côté serveur) :

```sql
insert into rappel (post_id, moment, message) values
  (7, 'veille', 'Demain, ton Reel bougie part à 18 h. Tes vidéos sont prêtes ?'),
  (7, 'jour_j', 'C''est aujourd''hui ! Ton Reel part à 18 h.');
```

## Liens avec le backlog

| Ticket | Ce qu'il utilise ici |
|---|---|
| SB-17 Fonction rappels | Crée les rappels automatiquement, les marque lus à l'ouverture |
| US-18 Rappels | Affiche les rappels |

## Pièges et questions fréquentes

- **« Mon insert depuis le front est refusé. »** Normal : seul le serveur crée les rappels.
- **« La table envoie la notification ? »** Non. Elle stocke le rappel. L'envoi (email, push) est fait par Make ou une fonction qui lit cette table.
