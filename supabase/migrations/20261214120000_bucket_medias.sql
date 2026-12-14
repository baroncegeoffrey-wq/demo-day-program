-- Program : espace de stockage des photos et videos (ticket SB-08)
-- Bucket prive "medias". Chaque creatrice a son dossier, nomme par son id :
--   medias/<id de la creatrice>/<id du post>/<fichier>
-- Elle ne peut lire, envoyer, remplacer et supprimer que dans son dossier.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'medias', 'medias', false,
  104857600, -- 100 Mo par fichier (une video de Reel)
  array['image/jpeg','image/png','image/webp','image/heic','video/mp4','video/quicktime']
)
on conflict (id) do nothing;

create policy "medias : lire son dossier" on storage.objects
  for select to authenticated
  using (bucket_id = 'medias' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "medias : envoyer dans son dossier" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'medias' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "medias : remplacer dans son dossier" on storage.objects
  for update to authenticated
  using (bucket_id = 'medias' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'medias' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "medias : supprimer dans son dossier" on storage.objects
  for delete to authenticated
  using (bucket_id = 'medias' and (storage.foldername(name))[1] = (select auth.uid())::text);
