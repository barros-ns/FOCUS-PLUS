mock.module('../src/supabase.js', { exports: { supabase: {} } })
import { before, beforeEach, after, test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

let db
const profissional = '10000000-0000-0000-0000-000000000001'
const outroProfissional = '10000000-0000-0000-0000-000000000002'
const paciente = '20000000-0000-0000-0000-000000000001'
const outroPaciente = '20000000-0000-0000-0000-000000000002'

before(async () => {
  db = await PGlite.create()
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth;
    create table auth.users(id uuid primary key, email text);
    create function auth.uid() returns uuid language sql stable as
      $$select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid$$;
    grant usage on schema auth to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;
    create table public.perfis(id uuid primary key references auth.users(id), nome text, tipo text);
    create table public.sessoes(id uuid primary key default gen_random_uuid(), paciente_id uuid references public.perfis(id), inicio timestamptz, indicadores_visuais jsonb);
    alter table public.perfis enable row level security;
    alter table public.sessoes enable row level security;
    grant select on public.perfis, public.sessoes to authenticated;
    grant update(nome) on public.perfis to authenticated;
    create policy perfil_proprio on public.perfis for select to authenticated using (id = (select auth.uid()));
    create policy sessao_propria on public.sessoes for select to authenticated using (paciente_id = (select auth.uid()));
    insert into auth.users values
      ('${profissional}', 'pro@example.com'), ('${outroProfissional}', 'pro2@example.com'),
      ('${paciente}', 'paciente@example.com'), ('${outroPaciente}', 'paciente2@example.com');
    insert into public.perfis values
      ('${profissional}', 'Profissional 1', 'profissional'), ('${outroProfissional}', 'Profissional 2', 'profissional'),
      ('${paciente}', 'Paciente 1', 'paciente'), ('${outroPaciente}', 'Paciente 2', 'paciente');
    insert into public.sessoes(paciente_id, inicio) values ('${paciente}', now()), ('${outroPaciente}', now());
  `)
  const sql = await readFile(new URL('../supabase/migrations/20261126233618_vinculos_profissional.sql', import.meta.url), 'utf8')
  await db.exec(sql)
  const notasSql = await readFile(new URL('../supabase/migrations/20261127005716_anotacoes_profissional.sql', import.meta.url), 'utf8')
  await db.exec(notasSql)
  await db.exec(notasSql)
})
beforeEach(async () => { await db.exec('delete from public.anotacoes_profissional; delete from public.vinculos; update public.sessoes set indicadores_visuais = null') })
after(async () => { await db?.close() })

async function como(id, sql, parametros = [], role = 'authenticated') {
  return db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [id || ''])
    await tx.exec('set local role ' + role)
    return tx.query(sql, parametros)
  })
}
async function solicitar(pro = profissional) {
  const resultado = await como(pro, 'select * from public.solicitar_vinculo($1,$2)', ['paciente@example.com', 'Nome informado'])
  return resultado.rows[0]
}
async function aceitar(vinculo) {
  return como(paciente, 'select * from public.responder_vinculo($1,true)', [vinculo.id])
}

test('salva e relê anotações da semana e da sessão com data do banco',async()=>{
  const v=await solicitar();await aceitar(v)
  const sessao=(await como(paciente,'select id from public.sessoes')).rows[0].id
  const nota=(await como(profissional,'insert into public.anotacoes_profissional(vinculo_id,semana_inicio,texto) values ($1,$2,$3) returning *',[v.id,'2026-11-23','Observação da semana'])).rows[0]
  const comentario=(await como(profissional,'insert into public.anotacoes_profissional(vinculo_id,sessao_id,texto) values ($1,$2,$3) returning *',[v.id,sessao,'Observação da sessão'])).rows[0]
  assert.ok(nota.criado_em)
  assert.equal(comentario.sessao_id,sessao)
  assert.equal((await como(profissional,'select * from public.anotacoes_profissional where vinculo_id=$1',[v.id])).rows.length,2)
  await assert.rejects(()=>como(profissional,'insert into public.anotacoes_profissional(id,vinculo_id,semana_inicio,texto) values ($1,$2,$3,$4)',[nota.id,v.id,'2026-11-23','Observação da semana']))
})
test('RLS nega outras contas, sessão de outro paciente, vínculo pendente/removido e alterações diretas',async()=>{
  const v=await solicitar()
  const inserir=(id=profissional)=>como(id,'insert into public.anotacoes_profissional(vinculo_id,semana_inicio,texto) values ($1,$2,$3)',[v.id,'2026-11-23','Nota'])
  await assert.rejects(()=>inserir())
  await aceitar(v);await inserir()
  for(const id of [paciente,outroPaciente,outroProfissional]){
    assert.equal((await como(id,'select * from public.anotacoes_profissional')).rows.length,0)
    await assert.rejects(()=>inserir(id))
  }
  await assert.rejects(()=>como(null,'select * from public.anotacoes_profissional',[],'anon'))
  const alheia=(await db.query('select id from public.sessoes where paciente_id=$1',[outroPaciente])).rows[0].id
  await assert.rejects(()=>como(profissional,'insert into public.anotacoes_profissional(vinculo_id,sessao_id,texto) values ($1,$2,$3)',[v.id,alheia,'Inválida']))
  for(const texto of [' ', 'x'.repeat(5001)])await assert.rejects(()=>como(profissional,'insert into public.anotacoes_profissional(vinculo_id,semana_inicio,texto) values ($1,$2,$3)',[v.id,'2026-11-23',texto]))
  await assert.rejects(()=>como(profissional,"update public.anotacoes_profissional set texto='Outra'"))
  await como(profissional,'select * from public.remover_vinculo($1)',[v.id])
  assert.equal((await como(profissional,'select * from public.anotacoes_profissional')).rows.length,0)
  await assert.rejects(()=>inserir())
})
test('reconstitui semanas sem sessões e comentários na origem correta sem duplicar ao recarregar',async()=>{
  const { distribuirAnotacoes }=await import('../src/anotacoes.js')
  const p={semanasRelatorio:[{inicio:new Date('2026-11-23T12:00:00'),sessoes:[{id:'sessao-a'}],anotacoes:[]}]}
  const registros=[{id:'n1',semana_inicio:'2026-11-16',texto:'Nota antiga',criado_em:'2026-11-26T12:00:00Z'},{id:'n2',sessao_id:'sessao-a',texto:'Comentário',criado_em:'2026-11-26T12:00:00Z'}]
  distribuirAnotacoes(p,registros);distribuirAnotacoes(p,registros)
  assert.equal(p.semanasRelatorio.length,2)
  assert.equal(p.semanasRelatorio[0].sessoes[0].comentarios[0].id,'n2')
  assert.equal(p.semanasRelatorio[1].anotacoes.length,1)
  assert.equal(p.semanasRelatorio[1].anotacoes[0].texto,'Nota antiga')
})
