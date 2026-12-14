-- Program : changement de sources (decision d'equipe du 14/12)
--   Donnees Instagram : API Meta (Business Discovery pour les comptes de la niche) au lieu d'Apify
--   Aides de creation : API Gemini (lit la video du Reel source) au lieu de l'API Claude

-- univers_marque.source : 'meta' au lieu de 'apify'
alter table public.univers_marque drop constraint if exists univers_marque_source_check;
update public.univers_marque set source = 'meta' where source <> 'meta';
alter table public.univers_marque alter column source set default 'meta';
alter table public.univers_marque add constraint univers_marque_source_check check (source = 'meta');

comment on column public.idee.storyboard is 'Storyboard plan par plan, pour une idee video. Facultatif, ecrit par le serveur (API Gemini).';
comment on column public.idee.composition_image is 'Conseils de composition, pour une idee photo. Facultatif, ecrit par le serveur (API Gemini).';
