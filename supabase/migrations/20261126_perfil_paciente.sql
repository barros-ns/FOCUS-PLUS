-- Execute no SQL Editor do Supabase. Pressupõe a tabela public.perfis existente.
begin;
alter table public.perfis
  add column if not exists telefone text,
  add column if not exists nascimento date,
  add column if not exists foto_path text;

alter table public.perfis enable row level security;
drop policy if exists focus_perfil_ler_proprio on public.perfis;
create policy focus_perfil_ler_proprio on public.perfis
  for select to authenticated using ((select auth.uid()) = id);
drop policy if exists focus_perfil_editar_proprio on public.perfis;
create policy focus_perfil_editar_proprio on public.perfis
  for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- A permissão por coluna impede alterar tipo, ID ou outros campos administrativos.
revoke update on table public.perfis from public, anon, authenticated;
revoke update (id, tipo) on public.perfis from public, anon, authenticated;
grant select on public.perfis to authenticated;
grant update (nome, telefone, nascimento, foto_path) on public.perfis to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos-perfil', 'fotos-perfil', false, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists focus_foto_ler_propria on storage.objects;
create policy focus_foto_ler_propria on storage.objects for select to authenticated
using (bucket_id = 'fotos-perfil' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists focus_foto_inserir_propria on storage.objects;
create policy focus_foto_inserir_propria on storage.objects for insert to authenticated
with check (bucket_id = 'fotos-perfil' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists focus_foto_excluir_propria on storage.objects;
create policy focus_foto_excluir_propria on storage.objects for delete to authenticated
using (bucket_id = 'fotos-perfil' and (storage.foldername(name))[1] = (select auth.uid())::text);
commit;
