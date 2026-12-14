# Le design

Source : brief design (direction UI) et prototype V1. Les valeurs ci-dessous sont dans `src/app/globals.css` : on ne met jamais une couleur en dur dans un écran.

## Couleurs

| Rôle | Nom | Valeur | Part de l'écran |
|---|---|---|---|
| Fond | crème | `#FFF8EC` | ~70 % |
| Cartes, champs | papier | `#FFFDF8` | |
| Texte, fonds sombres | prune | `#2B1B3D` | ~20 % |
| Texte secondaire | gris prune | `#6E6278` | |
| Bouton principal, liens, onglet actif | lagon | `#0F7D74` | ~10 % |
| Bouton appuyé | lagon foncé | `#0A635C` | |
| Fond doux (pastilles, encadrés) | lagon clair | `#E6F2EF` | |
| Bordures | sable | `#EDE3D3` | |

Rien d'autre : pas de rose, pas de jaune (décision du brief).

## Polices

| Usage | Police | Exemple |
|---|---|---|
| Titres | **Outfit** SemiBold | « Tes idées » |
| Mots clés | *Instrument Serif* italique, en lagon | « Tes idées *de la semaine* » |
| Texte | Nunito, 16 px minimum | |
| Petits titres (surtitres) | Nunito ExtraBold, 11 px, majuscules espacées | « SEMAINE DU 14 DÉC. » |

## Formes

| Élément | Coins |
|---|---|
| Cartes | 16 px |
| Boutons, champs | 12 px |
| Pastilles | arrondi complet |
| Cadre d'un Reel | 18 px |

## Composants

| Composant | Classe | Où |
|---|---|---|
| Bouton principal | `.btn` | Un seul par écran, en bas |
| Bouton secondaire | `.btn-ghost` | |
| Carte | `.card` | |
| Pastille | `.chip` | Format, durée, cadrage |
| Surtitre | `.eyebrow` | Au-dessus des titres |
| Mot clé | `<em>` dans un titre | |
| Encadré « pourquoi » | `.insight` | Pourquoi on propose une idée |
| Barre du bas | `<BarreDuBas>` | Accueil, Idées, Créer, Calendrier, Stats |
| En-tête | `<EnTete>` | Logo « pro*gram* », raccourci vers le profil |

## Règles

- Un seul bouton principal par écran, **en bas, sous le pouce**.
- Zones à toucher de 44 px minimum.
- Tutoiement, phrases courtes, un peu complices. Pas de « Bravo », pas de récompenses.
- Le lecteur Instagram reste blanc (on ne peut pas le styler) : on le pose dans un cadre prune aux coins de 18 px.
