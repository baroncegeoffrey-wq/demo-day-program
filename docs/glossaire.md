# Glossaire

Tous les mots techniques du projet, expliqués comme à quelqu'un qui n'a jamais fait de base de données.

## La base de données

| Mot | Ce que ça veut dire | Image pour retenir |
|---|---|---|
| **Base de données** | L'endroit où l'app range toutes ses informations | Un classeur |
| **Table** | Un type d'information (les créatrices, les posts...) | Un onglet du classeur, comme une feuille Excel |
| **Ligne** (ou enregistrement) | Un élément précis : Léa, ou un post de Léa | Une ligne de la feuille Excel |
| **Colonne** (ou champ) | Une information sur chaque ligne : le prénom, la date... | Une colonne de la feuille Excel |
| **Type** | Le genre de valeur d'une colonne : texte, nombre, date, oui/non | Le format d'une cellule Excel |

## Les clés

| Mot | Ce que ça veut dire | Exemple |
|---|---|---|
| **Clé primaire (PK)** | Le numéro unique de chaque ligne. Deux lignes ne peuvent jamais avoir le même | Le numéro de sécu : un par personne |
| **Clé étrangère (FK)** | Une colonne qui pointe vers une ligne d'une autre table | `post.creatrice_id` dit « ce post appartient à cette créatrice » |
| **Unique (UQ)** | La valeur ne peut pas apparaître deux fois dans la colonne | Deux créatrices ne peuvent pas avoir le même compte Instagram |
| **Clé composée** | Une clé faite de deux colonnes ensemble | (le Reel de Léa, le 20 décembre) n'existe qu'une fois dans `statistique` |
| **uuid** | Un identifiant long, unique au monde et impossible à deviner, du type `3f2a9c1e-...` | Utilisé pour toutes les tables |

## Les liens entre tables

| Mot | Ce que ça veut dire | Exemple |
|---|---|---|
| **Un à un (1-1)** | Une ligne d'un côté, une seule de l'autre | Une créatrice a une seule analyse de marque |
| **Un à plusieurs (1-N)** | Une ligne d'un côté, plusieurs de l'autre | Une créatrice a plusieurs posts |
| **Plusieurs à plusieurs (N-N)** | Plusieurs des deux côtés. Il faut une table au milieu | Des élèves et des cours : chaque élève suit plusieurs cours (on n'en a pas dans Program) |
| **Table de jonction** | La table au milieu d'un lien N-N | Une table `inscription` entre élève et cours |
| **on delete cascade** | Si on supprime la ligne « parent », ses « enfants » partent avec | On supprime un post : ses médias sont supprimés aussi |
| **on delete set null** | Si on supprime le parent, l'enfant reste mais perd le lien | (pas utilisé dans Program pour l'instant) |

## Les règles (contraintes)

| Mot | Ce que ça veut dire | Exemple |
|---|---|---|
| **not null** (obligatoire) | La colonne doit être remplie | Un post sans date est refusé |
| **check** | La valeur doit respecter une condition | `posts_par_semaine` entre 1 et 7 |
| **default** | La valeur mise automatiquement si on ne donne rien | Une idée naît avec le statut `proposee` |
| **Index** | Un sommaire qui accélère les recherches | Retrouver vite tous les posts de Léa |
| **on conflict** | « Si la ligne existe déjà, fais plutôt ceci » | Mettre à jour les stats du jour au lieu d'avoir une erreur |

## La sécurité

| Mot | Ce que ça veut dire | Exemple |
|---|---|---|
| **Authentification (auth)** | Savoir qui est connecté | Léa se connecte avec son email |
| **auth.users** | La table cachée de Supabase qui contient les comptes | On ne la touche pas directement |
| **auth.uid()** | « L'identifiant de la personne connectée en ce moment » | Utilisé dans toutes les règles de sécurité |
| **RLS (Row Level Security)** | Sécurité ligne par ligne : chaque personne ne voit que ses lignes | Léa ne voit jamais les posts de Sophie |
| **Policy** (règle) | Une règle RLS : qui peut lire, créer, modifier, supprimer | « Une créatrice ne voit que ses idées » |
| **Clé anon** | La clé publique, utilisable dans le front. La RLS protège les données | Mise dans le site |
| **Clé service_role** | La clé « admin » qui passe outre la RLS. Jamais dans le front | Utilisée par Make et les fonctions serveur |
| **security definer** | Une fonction qui s'exécute avec les droits de son créateur (admin), pas de celui qui l'appelle | Le trigger d'inscription peut écrire dans `creatrice` alors que Léa n'a pas le droit d'y créer de ligne |

## Les automatismes et les outils

| Mot | Ce que ça veut dire | Exemple |
|---|---|---|
| **Trigger** | Une action que la base fait toute seule quand quelque chose se passe | À l'inscription, la ligne `creatrice` est créée automatiquement |
| **created_at / updated_at** | Date de création et date de dernière modification. `updated_at` se met à jour tout seul | Savoir quand Léa a changé son profil |
| **API Meta** | Le moyen officiel de lire les données Instagram d'un compte pro, avec l'autorisation de son propriétaire | Les abonnés de Léa, les stats de ses posts |
| **Business Discovery** | Une fonction de l'API Meta : depuis notre compte pro, lire les chiffres publics d'un **autre** compte pro (abonnés, posts, j'aime, commentaires, vues des Reels) | Les Reels qui marchent chez @duo.fit |
| **API Gemini** | L'IA de Google. Elle sait regarder une vidéo | Elle regarde le Reel source et écrit le storyboard |
| **Serveur** | Tout ce qui tourne hors de l'app de Léa : Make, fonctions Supabase. Il utilise la clé `service_role` | Créer les idées du lundi |

## Le travail en équipe

| Mot | Ce que ça veut dire |
|---|---|
| **Migration** | Un fichier SQL qui modifie la base. On les applique dans l'ordre, comme des chapitres |
| **SQL** | Le langage pour parler à la base : `select` (lire), `insert` (ajouter), `update` (modifier), `delete` (supprimer) |
| **MCD** | Le schéma « conceptuel » : les grandes entités et leurs liens, sans détail technique |
| **MLD** | Le schéma « logique » : les vraies tables, colonnes et clés. C'est ce qu'on a créé dans Supabase |
| **Commit** | Une sauvegarde nommée du code dans Git |
| **Branche** | Une copie de travail pour développer une nouveauté sans casser `main` |
| **Webhook** | Une adresse que l'app appelle pour déclencher un scénario Make |
