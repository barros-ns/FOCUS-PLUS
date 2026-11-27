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
  await db.exec(sql) // Também verifica a reaplicação pelo SQL Editor.
})
beforeEach(async () => { await db.exec('delete from public.vinculos; update public.sessoes set indicadores_visuais = null') })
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

test('solicitação pendente é visível aos envolvidos e não libera perfil nem sessões', async () => {
  const vinculo = await solicitar()
  assert.equal(vinculo.status, 'pendente')
  assert.equal((await como(paciente, 'select * from public.vinculos')).rows.length, 1)
  assert.equal((await como(outroProfissional, 'select * from public.vinculos')).rows.length, 0)
  assert.equal((await como(profissional, 'select * from public.perfis where id=$1', [paciente])).rows.length, 0)
  assert.equal((await como(profissional, 'select * from public.sessoes')).rows.length, 0)
  assert.equal((await como(paciente, 'select * from public.perfis where id=$1', [profissional])).rows.length, 1)
})
test('após aceite somente o profissional vinculado lê as sessões da pessoa', async () => {
  await aceitar(await solicitar())
  const sessoes = (await como(profissional, 'select * from public.sessoes')).rows
  assert.deepEqual(sessoes.map((s) => s.paciente_id), [paciente])
  assert.equal((await como(outroProfissional, 'select * from public.sessoes')).rows.length, 0)
  assert.equal((await como(profissional, 'select * from public.perfis where id=$1', [paciente])).rows.length, 1)
  assert.equal((await como(paciente, 'select * from public.sessoes')).rows.length, 1)
})
test('profissional e outro paciente não conseguem aceitar em nome do destinatário', async () => {
  const vinculo = await solicitar()
  await assert.rejects(() => como(profissional, 'select * from public.responder_vinculo($1,true)', [vinculo.id]))
  await assert.rejects(() => como(outroPaciente, 'select * from public.responder_vinculo($1,true)', [vinculo.id]))
  assert.equal((await como(profissional, 'select * from public.sessoes')).rows.length, 0)
})
test('repetir a solicitação retorna o mesmo vínculo', async () => {
  assert.equal((await solicitar()).id, (await solicitar()).id)
  assert.equal((await db.query('select * from public.vinculos')).rows.length, 1)
})
test('paciente possui no máximo um profissional ativo', async () => {
  await aceitar(await solicitar())
  const outro = await solicitar(outroProfissional)
  await assert.rejects(() => aceitar(outro), /Já existe um profissional/)
  assert.equal((await como(outroProfissional, 'select * from public.sessoes')).rows.length, 0)
})
test('remover vínculo revoga leitura e preserva sessões no banco', async () => {
  const vinculo = await solicitar()
  await aceitar(vinculo)
  await assert.rejects(() => como(outroProfissional, 'select * from public.remover_vinculo($1)', [vinculo.id]))
  await como(profissional, 'select * from public.remover_vinculo($1)', [vinculo.id])
  assert.equal((await como(profissional, 'select * from public.sessoes')).rows.length, 0)
  assert.equal((await db.query('select * from public.sessoes')).rows.length, 2)
})
test('recusar não libera sessões e permite uma nova solicitação futura', async () => {
  const vinculo = await solicitar()
  await como(paciente, 'select * from public.responder_vinculo($1,false)', [vinculo.id])
  assert.equal((await como(profissional, 'select * from public.sessoes')).rows.length, 0)
  assert.notEqual((await solicitar()).id, vinculo.id)
})
test('sem login ou com tipo paciente não é possível solicitar vínculos', async () => {
  await assert.rejects(() => como(null, "select * from public.solicitar_vinculo('paciente@example.com','Paciente')"))
  await assert.rejects(() => como(null, "select * from public.solicitar_vinculo('paciente@example.com','Paciente')", [], 'anon'))
  await assert.rejects(() => como(paciente, "select * from public.solicitar_vinculo('paciente2@example.com','Paciente')"))
})
test('usuário não consegue ativar um vínculo diretamente nem mudar seu tipo', async () => {
  const vinculo = await solicitar()
  await assert.rejects(() => como(profissional, "update public.vinculos set status='ativo' where id=$1", [vinculo.id]))
  await assert.rejects(() => como(paciente, "update public.perfis set tipo='profissional' where id=$1", [paciente]))
})
test('conta sem perfil de paciente não pode ser vinculada', async () => {
  await assert.rejects(() => como(profissional, 'select * from public.solicitar_vinculo($1,$2)', ['pro2@example.com', 'Outro']), /já cadastrado/)
})

test('JSON da detecção persiste no PostgreSQL e só aparece para a conta autorizada', async () => {
  const indicadores = { mediapipe: { versao: 1, motor: 'MediaPipe Face Landmarker', quadrosAnalisados: 10, quadrosComRosto: 7, quadrosSemRosto: 3 } }
  await db.query('update public.sessoes set indicadores_visuais=$1::jsonb where paciente_id=$2', [JSON.stringify(indicadores), paciente])
  await aceitar(await solicitar())
  const registro = (await como(profissional, 'select indicadores_visuais from public.sessoes where paciente_id=$1', [paciente])).rows[0]
  assert.deepEqual(registro.indicadores_visuais, indicadores)
  assert.equal((await como(outroProfissional, 'select * from public.sessoes where paciente_id=$1', [paciente])).rows.length, 0)
  assert.deepEqual((await como(paciente, 'select indicadores_visuais from public.sessoes')).rows[0].indicadores_visuais, indicadores)
})
