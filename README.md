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
    A["1. Marque<br/>Léa s'inscrit,<br/>l'app lit son Insta"] --> B["2. Collecte<br/>des posts qui marchent<br/>dans sa niche"]
    B --> C["3. Swipe<br/>elle garde les meilleurs<br/>et les pose sur un jour"]
    C --> D["4. Création<br/>ses photos, son texte,<br/>programmé"]
    D --> E["5. Résultats<br/>vues, j'aime,<br/>commentaires"]
    E -.nourrit.-> B
```

Le fil rouge de toute la doc : **Léa**, qui tient une petite marque de céramique, « Atelier Léa ». Chaque exemple suit ce qu'elle fait dans l'app.

## La stack

| Outil | Rôle | En une phrase |
|---|---|---|
| Claude Code | Écrire le code | On décrit, il code, on teste, on corrige |
| GitHub | Garder les versions | Ce dépôt. Un commit par étape qui marche |
| Supabase | Base de données, comptes, fichiers | Toutes les données de l'app, protégées par utilisatrice |
| Next.js + Vercel | Le front, mis en ligne | Chaque envoi sur GitHub met le site à jour |
| API Meta (Business Discovery) | Données Instagram | Lit le compte de la créatrice, les posts qui marchent chez les comptes pro de sa niche, les stats |
| Make | Automatisations | Appelle l'API Meta, crée les idées et les rappels, relève les stats |
| API Gemini | Aides de création | Regarde le Reel source et écrit le storyboard ou les conseils de composition d'une idée gardée |

Plus tard : API Instagram (publication).

## Comment est rangé le dépôt

```
demo-day-program/
├── README.md                ← tu es ici : la vue d'ensemble
├── CLAUDE.md                ← les règles que Claude Code suit sur ce projet
├── .env.example             ← la liste des clés nécessaires (jamais leurs valeurs)
├── docs/
│   ├── README.md            ← le sommaire de la doc
│   ├── glossaire.md         ← tous les mots techniques expliqués simplement
│   ├── projet/              ← le cadrage : brief, parcours, écrans, design
│   ├── aides-creation.md    ← le storyboard et la composition avec Gemini
│   ├── recherche-idees.md   ← comment l'app trouve les idées de la semaine
│   └── base-de-donnees/
│       ├── 00_vue-ensemble.md   ← le schéma complet et comment tout s'enchaîne
│       ├── 01_creatrice.md      ← une fiche par table
│       ├── ...
│       └── 07_statistique.md
├── src/
│   ├── app/                 ← les pages (une page = un dossier, voir « Les écrans déjà là »)
│   ├── components/aides/    ← les écrans « Comment filmer » et « Comment photographier »
│   └── lib/                 ← le client Supabase (supabase.ts) et les aides (aides.ts)
└── supabase/
    ├── functions/           ← les fonctions serveur (generer-aides)
    ├── migrations/          ← le code SQL qui crée la base, dans l'ordre
    └── seed/                ← les données de démo
```

## Lancer l'app sur ton ordi

Il faut Node.js 20 ou plus.

```bash
git clone https://github.com/baroncegeoffrey-wq/demo-day-program
cd demo-day-program
npm install
cp .env.example .env.local      # puis remplis NEXT_PUBLIC_SUPABASE_URL et NEXT_PUBLIC_SUPABASE_ANON_KEY
npm run dev                      # l'app tourne sur http://localhost:3000
```

Les deux valeurs se trouvent dans Supabase : *Project Settings > API*. Pour tester, connecte-toi avec le compte de démo magwear.

| Commande | Ce qu'elle fait |
|---|---|
| `npm run dev` | Lance l'app en local, avec rechargement automatique |
| `npm run build` | Vérifie que tout compile, comme sur Vercel |
| `npm run lint` | Vérifie le style du code |
| `npm test` | Lance les tests des aides de création |

## Les écrans déjà là

| Adresse | Écran |
|---|---|
| `/connexion` | Connexion et inscription (le prénom part au trigger qui crée la créatrice) |
| `/idees` | Les idées à swiper (Garder / Écarter en bas) et l'onglet des idées gardées |
| `/accueil` | Ta prochaine action, la veille automatique |
| `/idees` | Les idées à swiper, « Ta semaine se remplit », choix du jour après ♥ |
| `/idees/[id]` | Étape 1 sur 2 : le storyboard à trous (on ajoute son clip dans chaque plan) |
| `/posts/[id]` | Étape 2 sur 2 : aperçu du Reel, légende réécrite par l'IA, programmation |
| `/creer` | La to-do des posts (à filmer, en cours, programmé, publié) |
| `/calendrier` | La semaine, les posts du jour, les idées à planifier |
| `/stats` | Vues et j'aime des posts publiés |
| `/profil` | Marque, cible, ton, rythme |

Les écrans `/accueil` à `/profil` complets sont sur la branche `dev/refonte`, en attente de validation : voir [docs/projet/refonte-dev.md](docs/projet/refonte-dev.md).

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
| Base de données Supabase (7 tables, sécurité, inscription automatique) | ✅ Créée le 14/12/2026, sur le modèle d'Adeline |
| Documentation (ce dépôt) | ✅ À jour avec la base |
| Espace de stockage des photos et vidéos (bucket `medias`) | ✅ Créé le 14/12/2026 |
| Données de démo (compte magwear, tenues de sport pour couples) | ✅ Chargées le 14/12/2026 |
| Front Next.js : connexion, idées, aides de création | ✅ Squelette en place le 14/12/2026 |
| Front : refonte complète (prototype V1, storyboard à trous, post, calendrier, stats, profil) | 🟡 Sur `dev/refonte`, à valider par l'équipe ([doc](docs/projet/refonte-dev.md)) |
| Connexion API Meta (Business Discovery) | ✅ Secrets en place dans Supabase |
| Recherche des idées (`chercher-idees`) | 🟡 Déployée, test en cours ([doc](docs/recherche-idees.md)). À déclencher chaque lundi depuis Make |
| Aides de création avec Gemini (storyboard, composition) | ✅ En ligne, testé de bout en bout le 14/12 ([doc](docs/aides-creation.md)) |
| Front en ligne (Vercel) | ✅ https://demo-day-program.vercel.app |
| Montage automatique du Reel (Remotion) | 🟡 Sur `dev/refonte`, testé le 14/12 ([doc](docs/montage-publication.md)) |
| Publication sur Instagram (`publier-posts`) | 🟡 En ligne, testée en essai. Attend le jeton Meta avec le droit de publier |

Le suivi détaillé (tickets, sprints, responsables) est dans Notion : page **Projet Démo Day** > **Roadmap Méthode Agile**.

## Règles d'équipe

- **Jamais de clé secrète dans le code.** Les clés vont dans Vercel, Supabase ou Make. Voir `.env.example`.
- **Une modification de la base = un nouveau fichier** dans `supabase/migrations/`. On ne modifie jamais une migration déjà appliquée.
- **Une nouveauté = une branche.** On fusionne dans `main` quand ça marche.
