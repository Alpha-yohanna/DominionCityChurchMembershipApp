-- Announcement flyers. The bucket is public because live flyers are public
-- church information; file names are random UUIDs, so a draft's flyer cannot be
-- guessed or listed. Only announcements:manage can upload or remove files.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('announcement-images', 'announcement-images', true, 3145728, array['image/jpeg', 'image/png', 'image/webp']);

create policy "Content admins upload flyers" on storage.objects for insert to authenticated
  with check (bucket_id = 'announcement-images' and (select private.has_capability('announcements:manage')));
create policy "Content admins list flyers" on storage.objects for select to authenticated
  using (bucket_id = 'announcement-images' and (select private.has_capability('announcements:manage')));
create policy "Content admins remove flyers" on storage.objects for delete to authenticated
  using (bucket_id = 'announcement-images' and (select private.has_capability('announcements:manage')));
