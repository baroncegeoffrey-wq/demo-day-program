# Le parcours de Léa

Source : page Notion « Parcours utilisateur détaillé ». Ici, chaque étape est reliée à ce qui la porte dans l'app : écran, table, fonction.

```mermaid
flowchart LR
  A["1. Profil<br/>5 questions"] --> B["2. Idées<br/>chaque lundi"]
  B --> C["3. Planning<br/>la semaine"]
  C --> D["4. Créer<br/>storyboard puis photos"]
  D --> E["5. Publier<br/>tout seul"]
  E --> F["6. Stats<br/>ce qui a marché"]
  F -. nourrit .-> B
```

## Les 6 étapes

| Étape | Ce que vit Léa | Écrans | Tables | Côté serveur |
|---|---|---|---|---|
| 1. Profil | Elle décrit sa marque une fois : nom, activité, cible, ton. Puis Instagram, site, objectif, rythme | E11 à E14 | `creatrice`, `univers_marque` | Trigger `a_l_inscription` |
| 2. Idées | Le lundi, elle reçoit des idées tirées de posts qui marchent dans sa niche. Elle regarde la publication source, garde ou écarte | E2, E3 | `idee` | `chercher-idees` (Make, chaque lundi) |
| 3. Planning | Elle voit sa semaine, coche ce qui est fait, ajuste | E7, E8 | `idee.jour_prevu`, `post` | |
| 4. Créer | La veille, rappel. Elle suit le storyboard plan par plan, filme, envoie ses 3 photos ou vidéos, valide la description et les hashtags | E4, E5, E6 | `idee.storyboard`, `post`, `media` | `generer-aides` (Gemini), `rappel` |
| 5. Publier | Le post part tout seul à l'heure prévue | | `post.statut` | Make (hors démo) |
| 6. Stats | Elle voit vues, j'aime, abonnés gagnés | E9, E10 | `statistique` | Make relève les chiffres |

## Exemple avec Léa

1. Lundi 9 h, notification : « Tes idées de la semaine sont prêtes ».
2. Elle swipe. Elle garde « Le tour de main en 15 secondes », un Reel d'un atelier de poterie qui a fait 6 fois sa moyenne.
3. Elle le place jeudi.
4. Mercredi soir, rappel. Elle ouvre le storyboard : plan 1, gros plan sur ses mains dans la terre, 3 secondes, téléphone fixe. Elle filme les 4 plans, les envoie.
5. Elle relit la description proposée, change un hashtag, valide. Le post est programmé jeudi 18 h.
6. Le lundi suivant, elle voit 2 100 vues, sa meilleure semaine.

## Le parcours de la démo (vendredi)

| Temps | Ce qu'on montre | État |
|---|---|---|
| 0:00 | Connexion avec le compte Magwear | ✅ |
| 0:20 | Les idées : de vrais Reels de Gymshark, Flashymatchy, Fabletics, avec leurs chiffres | ✅ |
| 1:00 | Garder une idée, Gemini regarde la vidéo et écrit le storyboard | ✅ |
| 1:40 | Le storyboard plan par plan, à côté du Reel source | ✅ |
| 2:30 | Filmer, envoyer, valider le post | ⬜ |
| 3:30 | Le calendrier de la semaine | ⬜ |
| 4:00 | Les stats d'un post publié | ⬜ |
