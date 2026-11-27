begin;
create schema if not exists private;

create table if not exists public.vinculos (
  id uuid primary key default gen_random_uuid(),
  profissional_id uuid not null references public.perfis(id),
  paciente_id uuid not null references public.perfis(id),
  nome_solicitado text not null,
  email_solicitado text not null,
  status text not null default 'pendente' check (status in ('pendente', 'ativo', 'recusado', 'removido')),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  check (profissional_id <> paciente_id)
);
create unique index if not exists vinculos_par_aberto on public.vinculos(profissional_id, paciente_id)
  where status in ('pendente', 'ativo');
create unique index if not exists vinculos_um_profissional_ativo on public.vinculos(paciente_id)
  where status = 'ativo';
create index if not exists vinculos_paciente_status on public.vinculos(paciente_id, status);
create index if not exists sessoes_paciente_inicio on public.sessoes(paciente_id, inicio);

alter table public.vinculos enable row level security;
revoke all on public.vinculos from anon, authenticated;
grant select on public.vinculos to authenticated;
drop policy if exists vinculos_ler_participantes on public.vinculos;
create policy vinculos_ler_participantes on public.vinculos for select to authenticated
using (profissional_id = (select auth.uid()) or paciente_id = (select auth.uid()));

-- Paciente vê o solicitante. Profissional só vê o perfil do paciente após aceite.
drop policy if exists perfis_ler_vinculados on public.perfis;
create policy perfis_ler_vinculados on public.perfis for select to authenticated using (
  exists (select 1 from public.vinculos v where v.profissional_id = (select auth.uid())
    and v.paciente_id = perfis.id and v.status = 'ativo')
  or exists (select 1 from public.vinculos v where v.paciente_id = (select auth.uid())
    and v.profissional_id = perfis.id and v.status in ('pendente', 'ativo'))
);
alter table public.sessoes enable row level security;
grant select on public.sessoes to authenticated;
drop policy if exists sessoes_ler_profissional_vinculado on public.sessoes;
create policy sessoes_ler_profissional_vinculado on public.sessoes for select to authenticated using (
  exists (select 1 from public.vinculos v where v.profissional_id = (select auth.uid())
    and v.paciente_id = sessoes.paciente_id and v.status = 'ativo')
);

-- Implementações privilegiadas ficam fora do schema exposto pela API.
create or replace function private.solicitar_vinculo(p_email text, p_nome text)
returns setof public.vinculos language plpgsql security definer set search_path = '' as $$
declare v_prof uuid := auth.uid(); v_paciente uuid;
begin
  if v_prof is null or not exists (select 1 from public.perfis where id = v_prof and tipo = 'profissional') then
    raise exception 'Acesso restrito ao profissional';
  end if;
  if p_email is null or length(trim(p_email)) > 254 or p_nome is null or length(trim(p_nome)) not between 1 and 150 then
    raise exception 'Confira o nome e o e-mail';
  end if;
  select u.id into v_paciente from auth.users u join public.perfis p on p.id = u.id
    where lower(u.email) = lower(trim(p_email)) and p.tipo = 'paciente';
  if v_paciente is null then raise exception 'Informe o e-mail de um paciente já cadastrado no FOCUS+'; end if;
  -- Serializa pedidos e aceite sobre a mesma pessoa.
  perform 1 from public.perfis where id = v_paciente for update;
  if exists (select 1 from public.vinculos where profissional_id = v_prof and paciente_id = v_paciente and status in ('pendente', 'ativo')) then
    return query select * from public.vinculos where profissional_id = v_prof and paciente_id = v_paciente and status in ('pendente', 'ativo');
    return;
  end if;
  return query insert into public.vinculos (profissional_id, paciente_id, nome_solicitado, email_solicitado)
    values (v_prof, v_paciente, trim(p_nome), lower(trim(p_email))) returning *;
end;
$$;

create or replace function private.responder_vinculo(p_vinculo uuid, p_aceitar boolean)
returns setof public.vinculos language plpgsql security definer set search_path = '' as $$
declare v_paciente uuid := auth.uid();
begin
  if v_paciente is null or p_aceitar is null or not exists (select 1 from public.perfis where id = v_paciente and tipo = 'paciente') then
    raise exception 'Acesso restrito ao paciente';
  end if;
  perform 1 from public.perfis where id = v_paciente for update;
  if p_aceitar and exists (select 1 from public.vinculos where paciente_id = v_paciente and status = 'ativo' and id <> p_vinculo) then
    raise exception 'Já existe um profissional vinculado à sua conta';
  end if;
  return query update public.vinculos v set status = case when p_aceitar then 'ativo' else 'recusado' end, atualizado_em = now()
    where v.id = p_vinculo and v.paciente_id = v_paciente and v.status = 'pendente' returning v.*;
  if not found then raise exception 'Solicitação indisponível'; end if;
end;
$$;

create or replace function private.remover_vinculo(p_vinculo uuid)
returns setof public.vinculos language plpgsql security definer set search_path = '' as $$
declare v_prof uuid := auth.uid();
begin
  if v_prof is null or not exists (select 1 from public.perfis where id = v_prof and tipo = 'profissional') then
    raise exception 'Acesso restrito ao profissional';
  end if;
  return query update public.vinculos v set status = 'removido', atualizado_em = now()
    where v.id = p_vinculo and v.profissional_id = v_prof and v.status in ('ativo', 'pendente') returning v.*;
  if not found then raise exception 'Vínculo indisponível'; end if;
end;
$$;

create or replace function public.solicitar_vinculo(p_email text, p_nome text)
returns setof public.vinculos language sql security invoker set search_path = ''
as $$ select * from private.solicitar_vinculo(p_email, p_nome); $$;
create or replace function public.responder_vinculo(p_vinculo uuid, p_aceitar boolean)
returns setof public.vinculos language sql security invoker set search_path = ''
as $$ select * from private.responder_vinculo(p_vinculo, p_aceitar); $$;
create or replace function public.remover_vinculo(p_vinculo uuid)
returns setof public.vinculos language sql security invoker set search_path = ''
as $$ select * from private.remover_vinculo(p_vinculo); $$;

revoke all on function private.solicitar_vinculo(text,text), private.responder_vinculo(uuid,boolean), private.remover_vinculo(uuid) from public, anon;
revoke all on function public.solicitar_vinculo(text,text), public.responder_vinculo(uuid,boolean), public.remover_vinculo(uuid) from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.solicitar_vinculo(text,text), private.responder_vinculo(uuid,boolean), private.remover_vinculo(uuid) to authenticated;
grant execute on function public.solicitar_vinculo(text,text), public.responder_vinculo(uuid,boolean), public.remover_vinculo(uuid) to authenticated;
notify pgrst, 'reload schema';
commit;
