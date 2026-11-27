begin;

-- Um protocolo por vínculo: um novo profissional começa com o padrão,
-- sem herdar a configuração de um vínculo anterior removido.
create or replace function public.protocolo_checklist_valido(p_perguntas jsonb)
returns boolean language plpgsql immutable strict security invoker set search_path = '' as $$
declare q jsonb; r jsonb; ids text[] := '{}'; alternativas text[];
begin
  if jsonb_typeof(p_perguntas) <> 'array' then return false; end if;
  if jsonb_array_length(p_perguntas) not between 1 and 50 then return false; end if;
  for q in select value from jsonb_array_elements(p_perguntas) loop
    if jsonb_typeof(q) <> 'object' then return false; end if;
    if exists (select 1 from jsonb_object_keys(q) as k(chave)
      where chave not in ('id','categoria','pergunta','respostas','ativa','personalizada')) then return false; end if;
    if q->>'id' is distinct from btrim(q->>'id') then return false; end if;
    if jsonb_typeof(q->'id') is distinct from 'string'
      or jsonb_typeof(q->'categoria') is distinct from 'string'
      or jsonb_typeof(q->'pergunta') is distinct from 'string'
      or jsonb_typeof(q->'ativa') is distinct from 'boolean'
      or jsonb_typeof(q->'personalizada') is distinct from 'boolean'
      or jsonb_typeof(q->'respostas') is distinct from 'array' then return false; end if;
    if length(btrim(q->>'id')) not between 1 and 80
      or length(btrim(q->>'categoria')) not between 1 and 80
      or length(btrim(q->>'pergunta')) not between 1 and 500
      or (q->>'id') = any(ids) then return false; end if;
    ids := array_append(ids, q->>'id');
    if jsonb_array_length(q->'respostas') <> 3 then return false; end if;
    alternativas := '{}';
    for r in select value from jsonb_array_elements(q->'respostas') loop
      if jsonb_typeof(r) <> 'string' then return false; end if;
      if length(btrim(r #>> '{}')) not between 1 and 120
        or lower(btrim(r #>> '{}')) = any(alternativas) then return false; end if;
      alternativas := array_append(alternativas, lower(btrim(r #>> '{}')));
    end loop;
  end loop;
  return true;
end;
$$;
revoke all on function public.protocolo_checklist_valido(jsonb) from public, anon;
grant execute on function public.protocolo_checklist_valido(jsonb) to authenticated;

create table if not exists public.protocolos_checklist (
  vinculo_id uuid primary key references public.vinculos(id),
  perguntas jsonb not null check (public.protocolo_checklist_valido(perguntas)),
  revisao integer not null default 1 check (revisao > 0),
  atualizado_em timestamptz not null default now()
);
alter table public.protocolos_checklist enable row level security;
revoke all on public.protocolos_checklist from anon, authenticated;
grant select on public.protocolos_checklist to authenticated;
grant insert(vinculo_id, perguntas), update(perguntas) on public.protocolos_checklist to authenticated;

drop policy if exists protocolos_ler_ativos on public.protocolos_checklist;
create policy protocolos_ler_ativos on public.protocolos_checklist for select to authenticated using (
  exists (select 1 from public.vinculos v where v.id = vinculo_id and v.status = 'ativo'
    and ((select auth.uid()) = v.paciente_id or (select auth.uid()) = v.profissional_id))
);
drop policy if exists protocolos_inserir_profissional on public.protocolos_checklist;
create policy protocolos_inserir_profissional on public.protocolos_checklist for insert to authenticated with check (
  exists (select 1 from public.vinculos v join public.perfis p on p.id = v.profissional_id
    where v.id = vinculo_id and v.status = 'ativo' and p.tipo = 'profissional' and v.profissional_id = (select auth.uid()))
);
drop policy if exists protocolos_editar_profissional on public.protocolos_checklist;
create policy protocolos_editar_profissional on public.protocolos_checklist for update to authenticated using (
  exists (select 1 from public.vinculos v join public.perfis p on p.id = v.profissional_id
    where v.id = vinculo_id and v.status = 'ativo' and p.tipo = 'profissional' and v.profissional_id = (select auth.uid()))
) with check (
  exists (select 1 from public.vinculos v join public.perfis p on p.id = v.profissional_id
    where v.id = vinculo_id and v.status = 'ativo' and p.tipo = 'profissional' and v.profissional_id = (select auth.uid()))
);

-- A revisão muda no banco; a API usa a revisão anterior como condição de escrita.
create or replace function public.atualizar_revisao_protocolo()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  new.revisao := old.revisao + 1;
  new.atualizado_em := now();
  return new;
end;
$$;
revoke all on function public.atualizar_revisao_protocolo() from public, anon, authenticated;
drop trigger if exists protocolo_revisao on public.protocolos_checklist;
create trigger protocolo_revisao before update on public.protocolos_checklist
for each row execute function public.atualizar_revisao_protocolo();
notify pgrst, 'reload schema';
commit;
