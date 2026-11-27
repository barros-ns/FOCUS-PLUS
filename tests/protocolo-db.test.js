import { before, beforeEach, after, test } from 'node:test'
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
  await db.exec(sql)
  const protocoloSql = await readFile(new URL('../supabase/migrations/20261127004656_protocolos_checklist.sql', import.meta.url), 'utf8')
  await db.exec(protocoloSql)
  await db.exec(protocoloSql) // Migração reaplicável pelo SQL Editor.
})
beforeEach(async () => { await db.exec('delete from public.protocolos_checklist; delete from public.vinculos; update public.sessoes set indicadores_visuais = null') })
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

const perguntas = [{ id:'base-0', categoria:'Sono', pergunta:'Como dormiu?', respostas:['Ruim','Regular','Bom'], ativa:true, personalizada:false }]
async function inserir(vinculo, conteudo = perguntas, autor = profissional) {
  return (await como(autor, 'insert into public.protocolos_checklist(vinculo_id,perguntas) values ($1,$2) returning *', [vinculo.id,JSON.stringify(conteudo)])).rows[0]
}
test('protocolo salvo pelo profissional ativo é lido pelo paciente e isolado de outras contas',async()=>{
  const v=await solicitar();await aceitar(v)
  const r=await inserir(v)
  assert.equal(r.revisao,1)
  assert.deepEqual((await como(paciente,'select perguntas from public.protocolos_checklist')).rows[0].perguntas,perguntas)
  assert.equal((await como(outroProfissional,'select * from public.protocolos_checklist')).rows.length,0)
  assert.equal((await como(outroPaciente,'select * from public.protocolos_checklist')).rows.length,0)
  await assert.rejects(()=>como(null,'select * from public.protocolos_checklist',[],'anon'))
})
test('vínculo pendente, paciente e profissional alheio não podem criar protocolo',async()=>{
  const v=await solicitar()
  await assert.rejects(()=>inserir(v))
  await aceitar(v)
  await assert.rejects(()=>inserir(v,perguntas,paciente))
  await assert.rejects(()=>inserir(v,perguntas,outroProfissional))
  assert.equal((await db.query('select * from public.protocolos_checklist')).rows.length,0)
})
test('reordenação, ativação e textos persistem; revisão antiga não sobrescreve alteração',async()=>{
  const v=await solicitar();await aceitar(v);await inserir(v)
  const novas=[{...perguntas[0],id:'base-1',ativa:false,categoria:'Descanso'}, {...perguntas[0],pergunta:'Como foi sua noite?',personalizada:true}]
  const r=await como(profissional,'update public.protocolos_checklist set perguntas=$1 where vinculo_id=$2 and revisao=1 returning *',[JSON.stringify(novas),v.id])
  assert.equal(r.rows[0].revisao,2)
  assert.deepEqual(r.rows[0].perguntas,novas)
  const antigo=await como(profissional,'update public.protocolos_checklist set perguntas=$1 where vinculo_id=$2 and revisao=1 returning *',[JSON.stringify(perguntas),v.id])
  assert.equal(antigo.rows.length,0)
  assert.deepEqual((await como(paciente,'select perguntas from public.protocolos_checklist')).rows[0].perguntas,novas)
})
test('paciente e outro profissional não podem modificar, excluir, reatribuir ou forjar a revisão',async()=>{
  const v=await solicitar();await aceitar(v);await inserir(v)
  for(const id of [paciente,outroProfissional]) {
    assert.equal((await como(id,'update public.protocolos_checklist set perguntas=$1 returning *',[JSON.stringify(perguntas)])).rows.length,0)
    await assert.rejects(()=>como(id,'delete from public.protocolos_checklist'))
  }
  await assert.rejects(()=>como(profissional,'update public.protocolos_checklist set revisao=999'))
  await assert.rejects(()=>como(profissional,'update public.protocolos_checklist set vinculo_id=gen_random_uuid()'))
})
test('remover vínculo corta a leitura e escrita; novo vínculo começa sem protocolo antigo',async()=>{
  const v=await solicitar();await aceitar(v);await inserir(v)
  await como(profissional,'select * from public.remover_vinculo($1)',[v.id])
  for(const id of [paciente,profissional]) assert.equal((await como(id,'select * from public.protocolos_checklist')).rows.length,0)
  assert.equal((await como(profissional,'update public.protocolos_checklist set perguntas=$1 returning *',[JSON.stringify(perguntas)])).rows.length,0)
  const novo=await solicitar(outroProfissional);await aceitar(novo)
  assert.equal((await como(outroProfissional,'select * from public.protocolos_checklist')).rows.length,0)
  await inserir(novo,perguntas,outroProfissional)
  assert.equal((await como(paciente,'select * from public.protocolos_checklist')).rows[0].vinculo_id,novo.id)
})
test('banco rejeita JSON inválido, limites, IDs e alternativas repetidos mesmo fora da interface',async()=>{
  const v=await solicitar();await aceitar(v)
  const q=perguntas[0]
  for(const invalido of [{},[],[null],[{...q,ativa:'sim'}],[{...q,categoria:' '}],[{...q,pergunta:'x'.repeat(501)}],[{...q,respostas:['a','b']}],[{...q,respostas:['a','A','c']}],[{...q,respostas:['a','b','x'.repeat(121)]}],[q,q],[{...q,id:" base-0 "}],[{...q,extra:"campo não permitido"}]]) {
    await assert.rejects(()=>inserir(v,invalido))
  }
  await inserir(v,[{...q,ativa:false}]) // Protocolo sem perguntas ativas é uma escolha explícita.
})
test('alterar o protocolo não reescreve o snapshot de uma sessão anterior',async()=>{
  const v=await solicitar();await aceitar(v);await inserir(v)
  await db.exec('alter table public.sessoes add column if not exists checklist jsonb')
  const snapshot=[{categoria:'Sono',pergunta:'Como dormiu?',opcoes:['Ruim','Regular','Bom'],resposta:'Bom'}]
  await db.query('update public.sessoes set checklist=$1 where paciente_id=$2',[JSON.stringify(snapshot),paciente])
  await como(profissional,'update public.protocolos_checklist set perguntas=$1 where vinculo_id=$2',[JSON.stringify([{...perguntas[0],pergunta:'Pergunta nova'}]),v.id])
  assert.deepEqual((await como(paciente,'select checklist from public.sessoes')).rows[0].checklist,snapshot)
})
