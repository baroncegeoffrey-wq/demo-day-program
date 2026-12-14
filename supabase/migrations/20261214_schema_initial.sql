-- Program : schema initial (MLD V1 corrige)
-- 9 tables, RLS : chaque creatrice ne voit que ses donnees

-- 1. CREATRICE (id = compte auth)
create table public.creatrice (
  id uuid primary key references auth.users(id) on delete cascade,
  prenom text not null,
  nom_marque text not null,
  activite text,
  cible text,
  ton text,
  posts_par_semaine int not null check (posts_par_semaine between 1 and 7),
  compte_instagram text not null unique,
  created_at timestamptz not null default now()
);

-- 2. ANALYSE_MARQUE (une par creatrice)
create table public.analyse_marque (
  id bigint generated always as identity primary key,
  creatrice_id uuid not null unique references public.creatrice(id) on delete cascade,
  territoire_marque text not null,
  niche text not null,
  date_analyse date not null default current_date
);

-- 3. INSPIRATION (catalogue partage)
create table public.inspiration (
  id bigint generated always as identity primary key,
  compte_source text not null,
  format text not null,
  ambiance text,
  nb_jaime int,
  niche text
);

-- 4. CHOIX_INSPIRATION (jonction, swipe)
create table public.choix_inspiration (
  creatrice_id uuid not null references public.creatrice(id) on delete cascade,
  inspiration_id bigint not null references public.inspiration(id) on delete cascade,
  aimee boolean not null,
  primary key (creatrice_id, inspiration_id)
);

-- 5. IDEE
create table public.idee (
  id bigint generated always as identity primary key,
  creatrice_id uuid not null references public.creatrice(id) on delete cascade,
  inspiration_id bigint references public.inspiration(id) on delete set null,
  titre text not null,
  format text not null,
  pourquoi_proposee text not null,
  semaine date not null,
  statut text not null default 'proposee' check (statut in ('proposee','gardee','passee'))
);

-- 6. POST (une idee = un seul post)
create table public.post (
  id bigint generated always as identity primary key,
  creatrice_id uuid not null references public.creatrice(id) on delete cascade,
  idee_id bigint not null unique references public.idee(id) on delete cascade,
  date_publication timestamptz not null,
  description text not null,
  statut text not null default 'a_preparer' check (statut in ('a_preparer','programme','publie'))
);

-- 7. MEDIA
create table public.media (
  id bigint generated always as identity primary key,
  post_id bigint not null references public.post(id) on delete cascade,
  type text not null check (type in ('photo','video')),
  fichier text not null,
  ordre int not null
);

-- 8. RAPPEL
create table public.rappel (
  id bigint generated always as identity primary key,
  post_id bigint not null references public.post(id) on delete cascade,
  moment text not null check (moment in ('veille','jour_j')),
  message text not null,
  lu boolean not null default false
);

-- 9. STATISTIQUE (une ligne par post et par jour)
create table public.statistique (
  post_id bigint not null references public.post(id) on delete cascade,
  date date not null default current_date,
  vues int not null default 0,
  jaime int not null default 0,
  nouveaux_abonnes int not null default 0,
  primary key (post_id, date)
);

-- Index sur les cles etrangeres
create index on public.idee (creatrice_id);
create index on public.post (creatrice_id);
create index on public.media (post_id);
create index on public.rappel (post_id);

-- RLS
alter table public.creatrice enable row level security;
alter table public.analyse_marque enable row level security;
alter table public.inspiration enable row level security;
alter table public.choix_inspiration enable row level security;
alter table public.idee enable row level security;
alter table public.post enable row level security;
alter table public.media enable row level security;
alter table public.rappel enable row level security;
alter table public.statistique enable row level security;

create policy "creatrice : soi-meme" on public.creatrice
  for all to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "analyse : la sienne" on public.analyse_marque
  for all to authenticated using (creatrice_id = (select auth.uid())) with check (creatrice_id = (select auth.uid()));

create policy "inspiration : lecture" on public.inspiration
  for select to authenticated using (true);

create policy "choix : les siens" on public.choix_inspiration
  for all to authenticated using (creatrice_id = (select auth.uid())) with check (creatrice_id = (select auth.uid()));

create policy "idee : les siennes" on public.idee
  for all to authenticated using (creatrice_id = (select auth.uid())) with check (creatrice_id = (select auth.uid()));

create policy "post : les siens" on public.post
  for all to authenticated using (creatrice_id = (select auth.uid())) with check (creatrice_id = (select auth.uid()));

create policy "media : de ses posts" on public.media
  for all to authenticated
  using (exists (select 1 from public.post p where p.id = post_id and p.creatrice_id = (select auth.uid())))
  with check (exists (select 1 from public.post p where p.id = post_id and p.creatrice_id = (select auth.uid())));

create policy "rappel : lecture" on public.rappel
  for select to authenticated
  using (exists (select 1 from public.post p where p.id = post_id and p.creatrice_id = (select auth.uid())));

create policy "rappel : marquer lu" on public.rappel
  for update to authenticated
  using (exists (select 1 from public.post p where p.id = post_id and p.creatrice_id = (select auth.uid())));

create policy "stats : lecture" on public.statistique
  for select to authenticated
  using (exists (select 1 from public.post p where p.id = post_id and p.creatrice_id = (select auth.uid())));
