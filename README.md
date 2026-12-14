# Program

> Le community manager de poche des solo-entrepreneuses : en une séance, ton Instagram est prêt pour le mois, avec tes vraies photos et vidéos.

Projet d'équipe du **Démo Day Alegria** (rendu le 18 décembre 2026).
Équipe : Geoffrey, Maïmouna, Adeline.

---

## Le problème qu'on résout

Les solo-entrepreneuses savent qu'il faut publier régulièrement sur Instagram, mais elles bloquent sur trois choses :

1. **Quoi publier** : elles manquent d'idées.
2. **Comment le faire** : elles ne savent pas quoi filmer ni comment.
3. **Tenir le rythme** : elles publient par vagues, puis plus rien.

Notre question de départ (HMW) : *comment aider les entrepreneurs à rester réguliers dans la création de leurs contenus ?*

## Ce que fait l'app, en 5 étapes

```mermaid
flowchart LR
    A["1. Connaître la marque<br/>Léa connecte Instagram"] --> B["2. Choisir ses inspirations<br/>Elle swipe des Reels"]
    B --> C["3. Recevoir des idées<br/>3 idées chaque lundi"]
    C --> D["4. Créer et programmer<br/>Photos, texte, date"]
    D --> E["5. Mesurer<br/>Ce qui a marché"]
    E -.nourrit.-> C
```

Le fil rouge de toute la doc : **Léa**, qui tient une petite marque, « Atelier Léa ». Chaque exemple suit ce qu'elle fait dans l'app.

## La stack

| Outil | Rôle | En une phrase |
|---|---|---|
| Claude Code | Écrire le code | On décrit, il code, on teste, on corrige |
| GitHub | Garder les versions | Ce dépôt. Un commit par étape qui marche |
| Supabase | Base de données, comptes, fichiers | Toutes les données de l'app, protégées par utilisatrice |
| Vercel | Mettre l'app en ligne | Chaque envoi sur GitHub met le site à jour |
| Make | Automatisations | Rappels, relances, tâches répétitives |

Plus tard selon les fonctions : API Claude (idées, textes) et API Instagram (publication, statistiques).

## Comment est rangé le dépôt

```
demo-day-program/
├── README.md                ← tu es ici : la vue d'ensemble
├── CLAUDE.md                ← les règles que Claude Code suit sur ce projet
├── .env.example             ← la liste des clés nécessaires (jamais leurs valeurs)
├── docs/
│   ├── README.md            ← le sommaire de la doc
│   ├── glossaire.md         ← tous les mots techniques expliqués simplement
│   └── base-de-donnees/
│       ├── 00_vue-ensemble.md   ← le schéma complet et comment tout s'enchaîne
│       ├── 01_creatrice.md      ← une fiche par table
│       ├── ...
│       └── 09_statistique.md
└── supabase/
    └── migrations/          ← le code SQL qui crée la base, dans l'ordre
```

## Par où commencer si tu découvres le projet

1. Lis ce fichier jusqu'au bout (5 min).
2. Ouvre [docs/glossaire.md](docs/glossaire.md) si un mot te bloque.
3. Lis [la vue d'ensemble de la base](docs/base-de-donnees/00_vue-ensemble.md) : c'est le plan de toute l'app.
4. Ensuite, ouvre la fiche de la table sur laquelle tu dois travailler.

## Où en est le projet

| Bloc | État |
|---|---|
| Cadrage, personas, benchmark | ✅ Fait (Notion) |
| Prototype Figma, tests utilisateurs, V2 | ✅ Fait |
| Base de données Supabase (9 tables + sécurité) | ✅ Créée le 14/12/2026 |
| Espace de stockage des photos et vidéos | ⬜ À faire |
| Front (les écrans de l'app) | ⬜ À faire |
| Connexion Instagram, idées par IA, publication | ⬜ À faire |

Le suivi détaillé (tickets, sprints, responsables) est dans Notion : page **Projet Démo Day** > **Roadmap Méthode Agile**.

## Règles d'équipe

- **Jamais de clé secrète dans le code.** Les clés vont dans Vercel, Supabase ou Make. Voir `.env.example`.
- **Une modification de la base = un nouveau fichier** dans `supabase/migrations/`. On ne modifie jamais une migration déjà appliquée.
- **Une nouveauté = une branche.** On fusionne dans `main` quand ça marche.
