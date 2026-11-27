// Resumo de quadros processados; não representa tempo olhando para a tela ou atenção.
export function normalizarResumoMediapipe(valor) {
  if (!valor || valor.versao !== 1) return null
  const { quadrosAnalisados, quadrosComRosto, quadrosSemRosto } = valor
  if (![quadrosAnalisados, quadrosComRosto, quadrosSemRosto].every((n) => Number.isSafeInteger(n) && n >= 0)) return null
  if (!quadrosAnalisados || quadrosComRosto + quadrosSemRosto !== quadrosAnalisados) return null
  return { versao: 1, motor: 'MediaPipe Face Landmarker', modelo: 'face_landmarker/float16/1',
    quadrosAnalisados, quadrosComRosto, quadrosSemRosto }
}

export function criarRegistroDeteccao() {
  let comRosto = 0, semRosto = 0
  return {
    registrar(rostoDetectado) {
      if (typeof rostoDetectado !== 'boolean') return
      if (rostoDetectado) comRosto++
      else semRosto++
    },
    obterResumo() {
      return normalizarResumoMediapipe({ versao: 1,
        quadrosAnalisados: comRosto + semRosto, quadrosComRosto: comRosto, quadrosSemRosto: semRosto })
    },
  }
}

export function somarResumosMediapipe(valores) {
  const validos = valores.map(normalizarResumoMediapipe).filter(Boolean)
  if (!validos.length) return null
  const somas = validos.reduce((soma, item) => ({ versao: 1,
    quadrosAnalisados: soma.quadrosAnalisados + item.quadrosAnalisados,
    quadrosComRosto: soma.quadrosComRosto + item.quadrosComRosto,
    quadrosSemRosto: soma.quadrosSemRosto + item.quadrosSemRosto,
  }), { quadrosAnalisados: 0, quadrosComRosto: 0, quadrosSemRosto: 0 })
  return normalizarResumoMediapipe(somas)
}

// Resumo da análise realizada, sem transformar detecção em qualidade ou atenção.
export function descreverDeteccaoSessao(indicadores) {
  const resumo = normalizarResumoMediapipe(indicadores?.mediapipe)
  if (!resumo) return 'Análise indisponível'
  if (!resumo.quadrosComRosto) return 'Sem rosto detectado nos ' + resumo.quadrosAnalisados + ' quadros analisados.'
  const percentual = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(resumo.quadrosComRosto * 100 / resumo.quadrosAnalisados)
  return 'Rosto detectado em ' + percentual + '% dos quadros (' + resumo.quadrosComRosto + ' de ' + resumo.quadrosAnalisados + ').'
}
