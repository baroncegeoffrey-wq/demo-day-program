-- Montage automatique et musique du post (refonte du 14/12).
--
-- post.montage : les réglages du montage, modifiés par la créatrice (à la voix ou à la main).
--   Exemple avec Léa : {"texte": "grand", "transitions": "rapides", "etalonnage": "chaud", "fin": true,
--                       "plans": {"2": {"vitesse": 1}, "3": {"texte_ecran": "La touche finale"}}}
-- post.audio : le son Instagram choisi, attaché au Reel à la publication (API Audio d'Instagram).
--   Exemple : {"id": "587784541076604", "titre": "Birthday Wish", "artiste": "Shuba", "volume_son": 80, "volume_video": 40}
--
-- Les deux colonnes sont facultatives : un post sans réglages garde le montage par défaut.
-- Pas de nouvelle règle RLS ni de GRANT : ce sont des colonnes de post, déjà protégé.

alter table public.post
  add column if not exists montage jsonb not null default '{}'::jsonb,
  add column if not exists audio jsonb;

comment on column public.post.montage is 'Réglages du montage automatique (taille du texte, transitions, étalonnage, réglages par plan)';
comment on column public.post.audio is 'Son Instagram attaché au Reel à la publication : id, titre, artiste, volumes';
