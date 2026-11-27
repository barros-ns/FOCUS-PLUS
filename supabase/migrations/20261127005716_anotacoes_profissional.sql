begin;
create table if not exists public.anotacoes_profissional (
  id uuid primary key default gen_random_uuid(),
  vinculo_id uuid not null references public.vinculos(id),
  sessao_id uuid references public.sessoes(id),
  semana_inicio date,
  texto text not null check (length(btrim(texto)) between 1 and 5000),
  criado_em timestamptz not null default now(),
  check ((sessao_id is not null and semana_inicio is null)
    or (sessao_id is null and semana_inicio is not null and extract(isodow from semana_inicio) = 1))
);
create index if not exists anotacoes_vinculo_data on public.anotacoes_profissional(vinculo_id, criado_em desc, id);
create index if not exists anotacoes_sessao on public.anotacoes_profissional(sessao_id) where sessao_id is not null;
alter table public.anotacoes_profissional enable row level security;
revoke all on public.anotacoes_profissional from anon, authenticated;
grant select on public.anotacoes_profissional to authenticated;
grant insert(id, vinculo_id, sessao_id, semana_inicio, texto) on public.anotacoes_profissional to authenticated;

-- Observações do profissional: não são publicadas para o paciente ou outros profissionais.
drop policy if exists anotacoes_ler_profissional on public.anotacoes_profissional;
create policy anotacoes_ler_profissional on public.anotacoes_profissional for select to authenticated using (
  exists (select 1 from public.vinculos v join public.perfis p on p.id = v.profissional_id
    where v.id = vinculo_id and v.status = 'ativo' and v.profissional_id = (select auth.uid()) and p.tipo = 'profissional')
);
drop policy if exists anotacoes_criar_profissional on public.anotacoes_profissional;
create policy anotacoes_criar_profissional on public.anotacoes_profissional for insert to authenticated with check (
  exists (select 1 from public.vinculos v join public.perfis p on p.id = v.profissional_id
    where v.id = vinculo_id and v.status = 'ativo' and v.profissional_id = (select auth.uid()) and p.tipo = 'profissional'
      and (sessao_id is null or exists (select 1 from public.sessoes s where s.id = sessao_id and s.paciente_id = v.paciente_id)))
);
notify pgrst, 'reload schema';
commit;
