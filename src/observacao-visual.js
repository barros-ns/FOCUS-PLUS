import { CRITERIOS_VISUAIS } from './sinais-visuais.js'

// Integra somente intervalos curtos entre frames recentes. Pausas e lacunas não são interpoladas.
export function criarObservacaoVisual() {
  const referenciasUsadas = []
  let anterior = null, ausenciaMs = 0, contouAusencia = false
  let observadoMs = 0, comRostoMs = 0, semRostoMs = 0, compativelMs = 0, foraMs = 0, periodosSemRosto = 0
  function suspender() { anterior = null; ausenciaMs = 0; contouAusencia = false }
  function registrar(amostra, agoraMs) {
    const { instanteMs, rostoDetectado } = amostra
    if (!Number.isFinite(instanteMs) || !Number.isFinite(agoraMs) || agoraMs < instanteMs || agoraMs - instanteMs > CRITERIOS_VISUAIS.intervaloMaximoMs || typeof rostoDetectado !== 'boolean') { suspender(); return false }
    if (anterior && instanteMs <= anterior.instanteMs) return false
    const direcao = rostoDetectado && ['compativel', 'fora'].includes(amostra.direcao) ? amostra.direcao : 'indisponivel'
    const atual = { instanteMs, rostoDetectado, direcao }
    const intervalo = anterior ? instanteMs - anterior.instanteMs : 0
    if (anterior && intervalo > 0 && intervalo <= CRITERIOS_VISUAIS.intervaloMaximoMs) {
      observadoMs += intervalo
      if (anterior.rostoDetectado) comRostoMs += intervalo
      else semRostoMs += intervalo
      if (direcao !== 'indisponivel' && anterior.direcao !== 'indisponivel') {
        if (anterior.direcao === 'compativel') compativelMs += intervalo
        else foraMs += intervalo
      }
      if (!rostoDetectado && !anterior.rostoDetectado) ausenciaMs += intervalo
      else { ausenciaMs = 0; contouAusencia = false }
      if (!rostoDetectado && !contouAusencia && ausenciaMs >= CRITERIOS_VISUAIS.ausenciaMinimaMs) { periodosSemRosto++; contouAusencia = true }
    } else { ausenciaMs = 0; contouAusencia = false }
    anterior = atual
    return true
  }
  function obterIndicadores(referencia = null) {
    const validoMs = compativelMs + foraMs
    if (referencia && !referenciasUsadas.some((r) => r.criadaEm === referencia.criadaEm)) referenciasUsadas.push(structuredClone(referencia))
    return {
      percentualOlharTela: validoMs > 0 ? compativelMs * 100 / validoMs : null,
      saidasEnquadramento: observadoMs > 0 ? periodosSemRosto : null,
      tempoObservadoMs: observadoMs > 0 ? Math.round(observadoMs) : null,
      observacao: observadoMs > 0 ? {
        versao: 1, criterios: { ...CRITERIOS_VISUAIS },
        tempoComRostoMs: Math.round(comRostoMs), tempoSemRostoMs: Math.round(semRostoMs),
        tempoDirecaoValidaMs: Math.round(validoMs), tempoCompativelMs: Math.round(compativelMs), tempoForaMs: Math.round(foraMs),
        referencia: referencia ? structuredClone(referencia) : null,
        referenciasUsadas: structuredClone(referenciasUsadas),
      } : null,
    }
  }
  return { registrar, suspender, obterIndicadores }
}

export function consolidarObservacoes(sessoes) {
  const validas = sessoes.map((s) => s.indicadoresVisuais?.observacao).filter((o) => o?.versao === 1)
  if (!validas.length) return null
  const totais = { versao: 1, criterios: { ...CRITERIOS_VISUAIS }, referencia: null }
  for (const campo of ['tempoComRostoMs', 'tempoSemRostoMs', 'tempoDirecaoValidaMs', 'tempoCompativelMs', 'tempoForaMs']) {
    totais[campo] = validas.reduce((soma, o) => soma + (Number.isFinite(o[campo]) && o[campo] >= 0 ? o[campo] : 0), 0)
  }
  return totais
}
