-- Droits des rôles de l'API sur les tables.
--
-- Pourquoi : Supabase ne donne plus automatiquement de droits aux tables
-- créées en SQL. Sans GRANT, même la RLS n'est jamais consultée :
-- l'app affiche « permission denied for table idee ».
--
-- Principe : on donne le minimum, selon « qui écrit où » (CLAUDE.md).
-- La RLS reste le filet qui limite chaque créatrice à ses lignes.
-- anon (pas connecté) : aucun droit.

-- 1. Le serveur (Make, fonctions, clé service_role) : tout.
grant select, insert, update, delete on
  public.creatrice, public.univers_marque, public.idee, public.post,
  public.media, public.rappel, public.statistique
to service_role;

-- 2. Le front connecté (rôle authenticated) : lecture de ses données.
grant select on
  public.creatrice, public.univers_marque, public.idee, public.post,
  public.media, public.rappel, public.statistique
to authenticated;

-- creatrice : elle modifie son profil (pas son id).
grant update (prenom, nom_marque, activite, cible, ton, compte_instagram, posts_par_semaine)
  on public.creatrice to authenticated;

-- idee : elle swipe seulement. Les chiffres, le titre et les aides
-- restent écrits par le serveur.
grant update (statut, jour_prevu) on public.idee to authenticated;

-- post et media : elle les crée et les modifie.
-- Le passage en « publie » reste une limite connue (voir la doc).
grant insert, update, delete on public.post, public.media to authenticated;

-- 3. Rien pour anon.
revoke all on
  public.creatrice, public.univers_marque, public.idee, public.post,
  public.media, public.rappel, public.statistique
from anon;
