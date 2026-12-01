-- 0004_storage.sql — приватный бакет для документов базы знаний (только admin)

insert into storage.buckets (id, name, public)
values ('documents', 'documents', false)
on conflict (id) do nothing;

create policy documents_bucket_admin_select on storage.objects
  for select to authenticated
  using (bucket_id = 'documents' and public.auth_role() = 'admin');

create policy documents_bucket_admin_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'documents' and public.auth_role() = 'admin');

create policy documents_bucket_admin_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'documents' and public.auth_role() = 'admin');
