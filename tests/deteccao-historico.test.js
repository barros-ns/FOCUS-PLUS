import { test } from 'node:test'
import assert from 'node:assert/strict'
import { criarRegistroDeteccao, normalizarResumoMediapipe, somarResumosMediapipe } from '../src/deteccao-facial.js'
import { mapearSessoesHistorico } from '../src/historico.js'
import { consolidarIndicadoresRelatorio } from '../src/relatorios.js'

test('sem frames processados não fabrica uma medição', () => {
  assert.equal(criarRegistroDeteccao().obterResumo(), null)
  assert.equal(normalizarResumoMediapipe(null), null)
  assert.equal(somarResumosMediapipe([null, undefined]), null)
})
test('resume resultados reais e separa zero detecções de ausência de medição', () => {
  const registro = criarRegistroDeteccao()
  registro.registrar(false)
  registro.registrar(false)
  const semRosto = registro.obterResumo()
  assert.equal(semRosto.quadrosAnalisados, 2)
  assert.equal(semRosto.quadrosComRosto, 0)
  registro.registrar(true)
  registro.registrar('sim')
  const resumo = registro.obterResumo()
  assert.equal(resumo.quadrosAnalisados, 3)
  assert.equal(resumo.quadrosSemRosto, 2)
  assert.equal(semRosto.quadrosAnalisados, 2, 'snapshot anterior não deve ser alterado')
  assert.ok(!('pontos' in resumo))
  assert.ok(!('imagem' in resumo))
  assert.ok(!('percentualOlharTela' in resumo))
})
test('rejeita contadores inconsistentes e calcula relatório pelos totais de frames', () => {
  assert.equal(normalizarResumoMediapipe({ versao: 1, quadrosAnalisados: 2, quadrosComRosto: 2, quadrosSemRosto: 2 }), null)
  const um = criarRegistroDeteccao(), nove = criarRegistroDeteccao()
  um.registrar(true)
  for (let i = 0; i < 9; i++) nove.registrar(false)
  const consolidado = consolidarIndicadoresRelatorio([
    { indicadoresVisuais: { mediapipe: um.obterResumo() } },
    { indicadoresVisuais: { mediapipe: nove.obterResumo() } },
    { indicadoresVisuais: {} },
  ])
  assert.equal(consolidado.mediapipe.quadrosAnalisados, 10)
  assert.equal(consolidado.mediapipe.quadrosComRosto, 1)
  assert.equal(consolidado.percentualOlharTela, null)
  assert.equal(consolidado.saidasEnquadramento, null)
})
test('histórico converte o registro persistido com resumo, checklist e horários', () => {
  const coletor = criarRegistroDeteccao(); coletor.registrar(true)
  const registro = { id: 'a', inicio: '2026-11-26T12:00:00Z', fim: '2026-11-26T14:00:00Z',
    duracao_ativa_ms: 7200000, pausas: 1, checkins: [{ atencao: 'Moderada' }],
    checklist: [{ categoria: 'Sono', resposta: 'Bom' }], indicadores_visuais: { mediapipe: coletor.obterResumo() } }
  const [sessao] = mapearSessoesHistorico([JSON.parse(JSON.stringify(registro))])
  assert.equal(sessao.duracao, '02:00:00')
  assert.equal(sessao.completa, true)
  assert.equal(sessao.pausas, 1)
  assert.equal(sessao.checkins.length, 1)
  assert.equal(sessao.checklist[0].resposta, 'Bom')
  assert.equal(sessao.indicadoresVisuais.mediapipe.quadrosComRosto, 1)
  assert.equal(sessao.fim, registro.fim)
})
test('histórico ordena mais recente primeiro e aceita registros anteriores ao MediaPipe', () => {
  const antes = { id: 'a', inicio: '2026-11-25T12:00:00Z', fim: null, duracao_ativa_ms: 61000 }
  const depois = { ...antes, id: 'b', inicio: '2026-11-26T12:00:00Z' }
  const historico = mapearSessoesHistorico([depois, antes])
  assert.equal(historico[0].id, 'b')
  assert.equal(historico[0].numero, 'Sessão 02')
  assert.equal(historico[1].duracao, '00:01:01')
  assert.equal(historico[1].indicadoresVisuais.mediapipe, undefined)
  assert.equal(historico[1].fim, null)
})
