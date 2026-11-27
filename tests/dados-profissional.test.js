import { test } from 'node:test'
import assert from 'node:assert/strict'
import { montarPacientes, agruparSessoes } from '../src/dados-profissional.js'

const hoje = new Date(2026, 10, 26, 12)
const registro = (id, paciente, dia, ms = 7200000) => ({
  id, paciente_id: paciente, inicio: new Date(2026, 10, dia, 9).toISOString(),
  fim: new Date(2026, 10, dia, 11).toISOString(), duracao_ativa_ms: ms,
  pausas: 2, checkins: [{ atencao: 'Moderada' }],
  checklist: [{ categoria: 'Sono', resposta: 'Bom' }], indicadores_visuais: { percentualOlharTela: 0 },
})
test('dashboard separa sessões e calcula semana e tempo para cada paciente', () => {
  const vinculos = ['a', 'b'].map((id) => ({ id: id + '-v', paciente_id: id, paciente: { nome: id }, status: 'ativo' }))
  const pacientes = montarPacientes(vinculos, [registro('1', 'a', 23), registro('2', 'a', 16), registro('3', 'b', 24, 60000)], hoje)
  assert.equal(pacientes[0].sessoesSemana, 1)
  assert.equal(pacientes[0].tempoTotal, '4h00min')
  assert.equal(pacientes[1].tempoTotal, '0h01min')
  assert.equal(pacientes[0].semanasRelatorio.flatMap((s) => s.sessoes).length, 2)
})
test('sessão mantém checklist, check-ins, pausas e medição zero', () => {
  const sessao = agruparSessoes([registro('1', 'a', 26)], hoje).flatMap((s) => s.sessoes)[0]
  assert.equal(sessao.pausas, 2)
  assert.equal(sessao.checkins.length, 1)
  assert.equal(sessao.checklist[0].resposta, 'Bom')
  assert.equal(sessao.indicadoresVisuais.percentualOlharTela, 0)
})
test('sem sessões mostra uma semana vazia e não cria registros fictícios', () => {
  const semanas = agruparSessoes([], hoje)
  assert.equal(semanas.length, 1)
  assert.equal(semanas[0].sessoes.length, 0)
})

test('vínculo pendente não recebe sessões mesmo se houver dados no cache', () => {
  const [paciente] = montarPacientes([{ id: 'v', paciente_id: 'a', status: 'pendente', nome_solicitado: 'Ana' }], [registro('1', 'a', 26)], hoje)
  assert.equal(paciente.sessoesSemana, 0)
  assert.equal(paciente.tempoTotal, '0h00min')
  assert.equal(paciente.semanasRelatorio.flatMap((s) => s.sessoes).length, 0)
})
