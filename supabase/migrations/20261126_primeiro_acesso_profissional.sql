-- Execute depois de 20261126_perfil_paciente.sql.
begin;
alter table public.perfis
  add column if not exists consentimento_camera boolean not null default false,
  add column if not exists consentimento_em timestamptz,
  add column if not exists consentimento_revogado_em timestamptz,
  add column if not exists termos_versao text,
  add column if not exists onboarding_concluido_em timestamptz,
  add column if not exists quantidade_telas text,
  add column if not exists profissao text,
  add column if not exists tipo_registro text,
  add column if not exists numero_registro text;

grant update (profissao, tipo_registro, numero_registro) on public.perfis to authenticated;
-- Estado do primeiro acesso e consentimento são alterados somente pelas funções abaixo.
revoke update (consentimento_camera, consentimento_em, consentimento_revogado_em,
  termos_versao, onboarding_concluido_em, quantidade_telas) on public.perfis from public, anon, authenticated;

create or replace function public.registrar_consentimento_camera(p_autorizar boolean)
returns setof public.perfis language plpgsql security definer set search_path = '' as $$
declare v_id uuid := auth.uid();
begin
  if v_id is null or p_autorizar is null then raise exception 'Acesso inválido'; end if;
  return query update public.perfis p set
    consentimento_camera = p_autorizar,
    consentimento_em = case when p_autorizar then now() else p.consentimento_em end,
    consentimento_revogado_em = case when p_autorizar then null else now() end,
    termos_versao = case when p_autorizar then '2026-11-26' else p.termos_versao end
  where p.id = v_id and p.tipo = 'paciente' returning p.*;
  if not found then raise exception 'Perfil de paciente não encontrado'; end if;
end;
$$;
revoke all on function public.registrar_consentimento_camera(boolean) from public, anon;
grant execute on function public.registrar_consentimento_camera(boolean) to authenticated;

create or replace function public.salvar_configuracao_telas(p_quantidade text, p_concluir boolean default false)
returns setof public.perfis language plpgsql security definer set search_path = '' as $$
declare v_id uuid := auth.uid();
begin
  if v_id is null or p_quantidade is null or p_quantidade not in ('1', '2', '3+') or p_concluir is null then
    raise exception 'Configuração inválida';
  end if;
  if p_concluir and not exists (
    select 1 from public.perfis p where p.id = v_id and p.tipo = 'paciente'
      and p.consentimento_camera is true and p.termos_versao = '2026-11-26'
  ) then raise exception 'Consentimento necessário para concluir o primeiro acesso'; end if;
  return query update public.perfis p set
    quantidade_telas = p_quantidade,
    onboarding_concluido_em = case when p_concluir then coalesce(p.onboarding_concluido_em, now()) else p.onboarding_concluido_em end
  where p.id = v_id and p.tipo = 'paciente' returning p.*;
  if not found then raise exception 'Perfil de paciente não encontrado'; end if;
end;
$$;
revoke all on function public.salvar_configuracao_telas(text, boolean) from public, anon;
grant execute on function public.salvar_configuracao_telas(text, boolean) to authenticated;
commit;
