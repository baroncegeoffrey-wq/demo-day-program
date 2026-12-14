-- Program : passage au modele d'Adeline (7 tables, donnees Instagram via Apify)
-- Remplace le schema du 20261214100000_schema_initial.sql (tables vides, aucune donnee perdue)
-- Corrections ajoutees :
--   1. creatrice : champs du profil facultatifs, la ligne est creee par un trigger a l'inscription
--   2. idee : unique sur le couple (creatrice_id, url_post), pas sur creatrice_id seul
--   3. statistique : une ligne par post et par jour

-- 0. On retire l'ancien schema
drop table if exists public.statistique, public.rappel, public.media, public.post,
  public.idee, public.choix_inspiration, public.inspiration, public.analyse_marque,
  public.creatrice cascade;

-- Fonction commune : met a jour updated_at a chaque modification
create or replace function public.maj_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 1. CREATRICE : le profil, meme id que le compte
create table public.creatrice (
  id uuid primary key references auth.users(id) on delete cascade,
  prenom text,
  nom_marque text,
  activite text,
  cible text,
  ton text,
  posts_par_semaine int check (posts_par_semaine between 1 and 7),
  compte_instagram text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. UNIVERS_MARQUE : ce que l'app a compris de la marque (donnees Apify)
create table public.univers_marque (
  id uuid primary key default gen_random_uuid(),
  creatrice_id uuid not null unique references public.creatrice(id) on delete cascade,
  territoire_marque text not null,
  niche text not null,
  date_analyse date not null default current_date,
  nb_abonnes int not null default 0,
  bio text,
  source text not null default 'apify' check (source = 'apify'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. IDEE : un post public qui a marche, propose a swiper
create table public.idee (
  id uuid primary key default gen_random_uuid(),
  creatrice_id uuid not null references public.creatrice(id) on delete cascade,
  url_post text not null,
  compte_source text not null,
  format text not null,
  ambiance text,
  nb_jaime int,
  nb_vues int,
  date_scrape timestamptz not null default now(),
  titre text not null,
  pourquoi_proposee text not null,
  semaine date not null,
  statut text not null default 'proposee' check (statut in ('proposee','gardee','ecartee')),
  jour_prevu date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (creatrice_id, url_post)
);

-- 4. POST : la publication preparee a partir d'une idee gardee
create table public.post (
  id uuid primary key default gen_random_uuid(),
  creatrice_id uuid not null references public.creatrice(id) on delete cascade,
  idee_id uuid not null unique references public.idee(id) on delete cascade,
  date_publication timestamptz not null,
  description text not null default '',
  statut text not null default 'brouillon' check (statut in ('brouillon','programme','publie')),
  instagram_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 5. MEDIA : photos et videos d'un post
create table public.media (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.post(id) on delete cascade,
  type text not null check (type in ('photo','video')),
  fichier text not null,
  ordre int not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 6. RAPPEL : notification programmee autour d'une publication
create table public.rappel (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.post(id) on delete cascade,
  envoyer_a timestamptz not null,
  envoye boolean not null default false,
  message text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 7. STATISTIQUE : resultats d'un post, une ligne par jour
create table public.statistique (
  post_id uuid not null references public.post(id) on delete cascade,
  date_releve date not null default current_date,
  vues int not null default 0,
  jaime int not null default 0,
  commentaires int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (post_id, date_releve)
);

-- Index sur les cles etrangeres les plus lues
create index on public.idee (creatrice_id, semaine);
create index on public.post (creatrice_id, date_publication);
create index on public.media (post_id);
create index on public.rappel (post_id);
create index on public.rappel (envoyer_a) where envoye = false;

-- updated_at automatique
create trigger maj_updated_at before update on public.creatrice for each row execute function public.maj_updated_at();
create trigger maj_updated_at before update on public.univers_marque for each row execute function public.maj_updated_at();
create trigger maj_updated_at before update on public.idee for each row execute function public.maj_updated_at();
create trigger maj_updated_at before update on public.post for each row execute function public.maj_updated_at();
create trigger maj_updated_at before update on public.media for each row execute function public.maj_updated_at();
create trigger maj_updated_at before update on public.rappel for each row execute function public.maj_updated_at();
create trigger maj_updated_at before update on public.statistique for each row execute function public.maj_updated_at();

-- Trigger d'inscription : cree la ligne creatrice des qu'un compte est cree
create or replace function public.creer_creatrice()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.creatrice (id, prenom)
  values (new.id, new.raw_user_meta_data ->> 'prenom')
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists a_l_inscription on auth.users;
create trigger a_l_inscription
  after insert on auth.users
  for each row execute function public.creer_creatrice();

-- RLS : activee partout
alter table public.creatrice enable row level security;
alter table public.univers_marque enable row level security;
alter table public.idee enable row level security;
alter table public.post enable row level security;
alter table public.media enable row level security;
alter table public.rappel enable row level security;
alter table public.statistique enable row level security;

-- creatrice : lire et modifier son profil (la creation se fait par le trigger)
create policy "creatrice : lire son profil" on public.creatrice
  for select to authenticated using (id = (select auth.uid()));
create policy "creatrice : modifier son profil" on public.creatrice
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- univers_marque : lecture seule (ecrit par le serveur avec Apify)
create policy "univers : lire le sien" on public.univers_marque
  for select to authenticated using (creatrice_id = (select auth.uid()));

-- idee : lire et swiper les siennes (creees par le serveur avec Apify)
create policy "idee : lire les siennes" on public.idee
  for select to authenticated using (creatrice_id = (select auth.uid()));
create policy "idee : swiper les siennes" on public.idee
  for update to authenticated using (creatrice_id = (select auth.uid())) with check (creatrice_id = (select auth.uid()));

-- post : tout sur les siens, et seulement a partir d'une de ses idees
create policy "post : lire les siens" on public.post
  for select to authenticated using (creatrice_id = (select auth.uid()));
create policy "post : creer depuis ses idees" on public.post
  for insert to authenticated with check (
    creatrice_id = (select auth.uid())
    and exists (select 1 from public.idee i where i.id = idee_id and i.creatrice_id = (select auth.uid()))
  );
create policy "post : modifier les siens" on public.post
  for update to authenticated using (creatrice_id = (select auth.uid())) with check (creatrice_id = (select auth.uid()));
create policy "post : supprimer les siens" on public.post
  for delete to authenticated using (creatrice_id = (select auth.uid()));

-- media : tout sur ceux de ses posts
create policy "media : de ses posts" on public.media
  for all to authenticated
  using (exists (select 1 from public.post p where p.id = post_id and p.creatrice_id = (select auth.uid())))
  with check (exists (select 1 from public.post p where p.id = post_id and p.creatrice_id = (select auth.uid())));

-- rappel et statistique : lecture seule (ecrits par le serveur)
create policy "rappel : lire ceux de ses posts" on public.rappel
  for select to authenticated
  using (exists (select 1 from public.post p where p.id = post_id and p.creatrice_id = (select auth.uid())));
create policy "statistique : lire celles de ses posts" on public.statistique
  for select to authenticated
  using (exists (select 1 from public.post p where p.id = post_id and p.creatrice_id = (select auth.uid())));
