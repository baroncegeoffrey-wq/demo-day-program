# Les écrans

Source : brief design (écrans E1 à E14) et prototype V1. La colonne « Adresse » donne la page Next.js qui porte l'écran.

Navigation du bas (prototype V1) : **Accueil, Idées, Créer, Calendrier, Stats**. Le profil s'ouvre par l'avatar en haut à droite.

| Écran | Ce qu'il montre | Adresse | État |
|---|---|---|---|
| Créer | Les idées gardées, à préparer, avec l'état de leur storyboard | `/creer` | ✅ |

| Écran | Ce qu'il montre | Adresse | État |
|---|---|---|---|
| Connexion | Se connecter ou créer son compte | `/connexion` | ✅ |
| E1 Accueil | Les idées de la semaine, le prochain post à préparer | `/accueil` | ✅ |
| E2 Idées | Les idées à swiper : titre, raison, chiffres, Garder ou Écarter | `/idees` | ✅ |
| E3 Détail d'une idée | La publication source (lecteur Instagram) | dans la carte de `/idees` | ✅ |
| E4 À filmer | Le storyboard (vidéo) ou la composition (photo), plan par plan, à côté du Reel source | `/idees/[id]` | ✅ |
| E5 Envoi galerie | Envoyer les 3 photos ou vidéos depuis le téléphone | `/posts/[id]` | ⬜ |
| E6 Post | Photos ou vidéos, description, 5 hashtags, date, heure, statut. Valider, modifier, régénérer | `/posts/[id]` | ⬜ |
| E7 Calendrier | La semaine : un post par jour prévu, à cocher | `/calendrier` | 🟡 page vide en place |
| E8 Détail du jour | Ajouter, modifier, supprimer | `/calendrier` | ⬜ |
| E9 Stats | Les 3 meilleurs posts du mois | `/stats` | 🟡 page vide en place |
| E10 Détail d'un post | Vues, j'aime, abonnés gagnés, jour par jour | `/stats/[id]` | ⬜ |
| E11 Profil | Ce qu'on sait de la marque, déconnexion | `/profil` | 🟡 lecture seule |
| E12 Ma marque | Nom, prénom, activité, cible, ton | `/profil` | ⬜ |
| E13 Mes comptes | Instagram, site | `/profil` | ⬜ |
| E14 Mon rythme | Objectif, posts par semaine | `/profil` | ⬜ |

## Les notifications

| Notification | Texte | Ouvre |
|---|---|---|
| N1 Lundi | « Lundi : tes idées de la semaine sont prêtes » | E2 |
| N2 La veille | « Demain : [titre du post]. Prépare tes 3 photos ou vidéos » | E4 |
| N3 Post publié | « Ton post est en ligne. Vois ses premières stats » | E10 |

Pour la démo, les notifications sont montrées dans le prototype. Dans l'app, la table `rappel` est prête ; l'envoi (mail ou push) est à brancher dans Make.

## Les états à prévoir

| Écran | État | Ce qu'on affiche |
|---|---|---|
| E1 | Profil incomplet | Un bouton vers le profil |
| E2 | Chargement, échec, hors connexion | Un message et « Réessayer » |
| E2 | Tout est swipé | « Tu as tout swipé. Nouvelles idées lundi. » |
| E4 | Storyboard en cours | « Gemini regarde le post source… » |
| E4 | Gemini saturé | « Gemini est saturé en ce moment. Réessaie dans une minute. » |
| E9 | Aucun post publié | « Ton premier bilan arrive après ton premier post », bouton « Voir mes idées » |
