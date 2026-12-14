# Le brief

Source : page Notion « Brief Design » (9 décembre 2026). Ce fichier en garde l'essentiel pour le code.

## 1. Le problème

Les indépendantes qui vendent seules en ligne ont du mal à publier des posts qui font vendre. Elles ne savent pas quel contenu marche pour leur audience, et repartent de zéro à chaque post.

## 2. Pour qui : Léa

Léa tient **Atelier Léa**, une petite marque de céramique vendue en ligne. Elle fait tout seule : la fabrication, les colis, le service client. Instagram est sa vitrine, mais elle n'a ni le temps ni les idées pour publier régulièrement.

Pour la démo, la marque est **Magwear** (tenues de sport assorties pour les couples), avec un vrai compte Instagram.

## 3. L'hypothèse

> Des idées de niche chaque lundi, avec des textes déjà rédigés, font publier plus régulièrement.

**Succès** : 7 testeuses sur 10 choisissent une idée, préparent un post en moins de 5 minutes et disent qu'elles l'utiliseraient chaque semaine.

## 4. Le MVP

| Fonction | Ce que fait Léa |
|---|---|
| Profil | Répond à 5 questions (nom, prénom, activité, cible, ton), puis règle Instagram, site, objectif et rythme |
| Idées | Reçoit des idées chaque semaine, voit les publications sources, garde ou écarte |
| Planning | Voit sa semaine, coche ce qui est fait, ajoute, modifie, supprime |
| À filmer | Suit un storyboard (vidéo) ou une composition (photo) inspiré de la publication source |
| Post | Envoie ses photos ou vidéos, valide la description et les 5 hashtags |
| Publication | Le post part tout seul à la date prévue |
| Stats | Voit les vues, les j'aime et les abonnés gagnés |

## 5. Les décisions prises

| N° | Décision |
|---|---|
| 1 | Formats : **photo et vidéo**. Le carrousel et le Reel monté avec musique sont hors périmètre |
| 2 | Persona : **Léa** partout |
| 3 | Pas de série, de récompenses, de « Bravo », ni de demande de devis. Pas de gamification |
| 4 | Couleurs : crème ~70 %, prune ~20 %, lagon ~10 % |
| 5 | 3 photos ou vidéos par post |
| 6 | Onboarding en 5 questions. Le reste se règle ensuite dans le Profil |
| 7 | Storyboard ou composition **entre le planning et l'envoi des photos**, inspiré de la publication source |
| 8 | Ton : tutoiement, micro-textes complices, mots clés en italique serif |

## 6. Les contraintes UX

- Un seul bouton principal par écran, **en bas, sous le pouce**.
- Texte de 16 px minimum, contraste AA, zones à toucher de 44 px minimum.
- Mobile d'abord (390 px), adapté à la tablette et au desktop.
- En français, au tutoiement.

## 7. Hors périmètre

TikTok, Facebook, Shopify, carrousel, Reel monté, message vocal, choix du ton du texte, glisser-déposer dans le calendrier, objectif « ventes ».

## 8. Ce qui a changé depuis le brief (pendant le développement)

| Sujet | Dans le brief | Dans l'app |
|---|---|---|
| Source des idées | « L'app analyse la niche » | La fonction `chercher-idees` lit les comptes pro de référence via l'API Meta (Business Discovery) et garde les posts qui font mieux que leur moyenne ([doc](../recherche-idees.md)) |
| Nombre d'idées | 3 par semaine | 2 fois le rythme de publication, entre 6 et 10, pour avoir de quoi swiper |
| Storyboard | 3 plans | 2 à 8 plans écrits par Gemini, qui regarde la vraie vidéo source ([doc](../aides-creation.md)) |
| Publication automatique | MVP | Hors démo : le post est passé en « publié » par le serveur |
