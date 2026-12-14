-- Program : aides de creation sur les idees (ajout d'Adeline, 14/12)
-- Ecrites par l'API Claude (cote serveur) quand une idee est gardee,
-- a partir du post source et de l'univers de marque.

alter table public.idee
  add column storyboard text,
  add column composition_image text;

comment on column public.idee.storyboard is 'Storyboard plan par plan, pour une idee video. Facultatif, ecrit par le serveur (API Claude).';
comment on column public.idee.composition_image is 'Conseils de composition, pour une idee photo. Facultatif, ecrit par le serveur (API Claude).';
