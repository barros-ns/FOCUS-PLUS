import { beforeEach, mock, test } from 'node:test'
import assert from 'node:assert/strict'

let usuario, linhas, falhar, consultas
const cliente = {
  auth: { getUser: async () => ({ data: { user: usuario }, error: null }) },
  from: () => {
    const filtros = [], ordens = []
    let inserido = null
    const builder = {
      select: () => builder,
      eq: (campo, valor) => { filtros.push([campo, valor]); return builder },
      order: (campo, opcoes) => { ordens.push([campo, opcoes]); return builder },
      insert: (valor) => { inserido = JSON.parse(JSON.stringify(valor)); return builder },
      single: async () => {
        if (falhar) return { data: null, error: new Error('Sem conexão') }
        linhas.push(inserido)
        return { data: inserido, error: null }
      },
      range: async (de, ate) => {
        consultas.push({ filtros, ordens, de, ate })
        if (falhar) return { data: null, error: new Error('Sem conexão') }
        return { data: linhas.filter((linha) => filtros.every(([campo, valor]) => linha[campo] === valor)).slice(de, ate + 1), error: null }
      },
    }
    return builder
  },
}
mock.module('../src/supabase.js', { exports: { supabase: cliente } })
const { salvarSessao, listarSessoesPaciente } = await import('../src/registros.js')
beforeEach(() => { usuario = { id: 'paciente-a' }; linhas = []; consultas = []; falhar = false })

test('salva o resumo JSON e o recupera após nova consulta ao histórico', async () => {
  const registro = { id: 'sessao-1', paciente_id: 'paciente-a', inicio: '2026-11-26T12:00:00Z',
    indicadores_visuais: { mediapipe: { versao: 1, quadrosAnalisados: 3, quadrosComRosto: 2, quadrosSemRosto: 1 } } }
  await salvarSessao(registro)
  registro.indicadores_visuais.mediapipe.quadrosComRosto = 999
  const [persistida] = await listarSessoesPaciente()
  assert.equal(persistida.indicadores_visuais.mediapipe.quadrosComRosto, 2)
  assert.deepEqual(consultas[0].filtros, [['paciente_id', 'paciente-a']])
})
test('histórico usa a identidade atual e separa duas contas', async () => {
  linhas = [{ id: 'a', paciente_id: 'paciente-a' }, { id: 'b', paciente_id: 'paciente-b' }]
  assert.equal((await listarSessoesPaciente())[0].id, 'a')
  usuario = { id: 'paciente-b' }
  assert.equal((await listarSessoesPaciente())[0].id, 'b')
})
test('histórico pagina registros além do limite padrão da API', async () => {
  linhas = Array.from({ length: 1001 }, (_, i) => ({ id: String(i), paciente_id: 'paciente-a' }))
  assert.equal((await listarSessoesPaciente()).length, 1001)
  assert.equal(consultas.length, 2)
  assert.equal(consultas[1].de, 1000)
})
test('sem login não consulta nem salva sessões', async () => {
  usuario = null
  await assert.rejects(listarSessoesPaciente)
  await assert.rejects(() => salvarSessao({ paciente_id: 'paciente-a' }))
  assert.equal(consultas.length, 0)
})
test('falha de consulta é propagada em vez de parecer um histórico vazio', async () => {
  falhar = true
  await assert.rejects(listarSessoesPaciente)
})

test('totais temporais e referência calibrada sobrevivem à gravação e à leitura JSON', async () => {
  const observacao = { versao: 1, tempoComRostoMs: 3000, tempoSemRostoMs: 2000, tempoDirecaoValidaMs: 1000,
    criterios: { ausenciaMinimaMs: 2000 }, referencia: { metodo: 'iris-faixa-calibrada-v1', limites: { xMin: .3, xMax: .7 } } }
  await salvarSessao({ id: 'sessao-observada', paciente_id: 'paciente-a', indicadores_visuais: {
    percentualOlharTela: 75, saidasEnquadramento: 1, tempoObservadoMs: 5000, observacao } })
  observacao.tempoComRostoMs = 999
  const [registro] = await listarSessoesPaciente()
  assert.equal(registro.indicadores_visuais.observacao.tempoComRostoMs, 3000)
  assert.equal(registro.indicadores_visuais.observacao.referencia.limites.xMin, .3)
  assert.equal(registro.indicadores_visuais.percentualOlharTela, 75)
})
