import { normalizarResumoMediapipe } from './deteccao-facial.js'

// Contrato dos indicadores que serão preenchidos pelo monitoramento visual.
// null representa uma medição ausente. Zero representa uma medição válida.
export function criarIndicadoresVisuais() {
  return {
    percentualOlharTela: null,
    saidasEnquadramento: null,
    tempoObservadoMs: null,
    mediapipe: null,
    observacao: null,
  }
}

export function exibirIndicadoresVisuais(container, indicadores) {
  const dados = indicadores ?? {}
  exibirResumoMediapipe(container, dados.mediapipe)
  exibirObservacao(container, dados.observacao)
  const percentual = dados.percentualOlharTela
  const saidas = dados.saidasEnquadramento
  const tempo = dados.tempoObservadoMs
  const formato = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })

  container.querySelector('[data-indicador-olhar]').textContent =
    Number.isFinite(percentual) && percentual >= 0 && percentual <= 100
      ? formato.format(percentual) + '%'
      : 'Não medido'
  container.querySelector('[data-indicador-saidas]').textContent =
    Number.isInteger(saidas) && saidas >= 0 ? String(saidas) : 'Não medido'

  let tempoFormatado = 'Não medido'
  if (Number.isFinite(tempo) && tempo >= 0) {
    const segundos = Math.floor(tempo / 1000)
    tempoFormatado = [
      Math.floor(segundos / 3600),
      Math.floor(segundos / 60) % 60,
      segundos % 60,
    ].map((valor) => String(valor).padStart(2, '0')).join(':')
  }
  container.querySelector('[data-indicador-tempo]').textContent = tempoFormatado
}

function exibirResumoMediapipe(container, valor) {
  let bloco = container.querySelector('[data-resumo-mediapipe]')
  if (!bloco) {
    bloco = document.createElement('section')
    bloco.dataset.resumoMediapipe = ''
    bloco.className = 'border-top pt-3 mt-3'
    bloco.innerHTML = '<h4 class="h6">Detecção facial — MediaPipe</h4>' +
      '<p class="small mb-2" data-mediapipe-estado></p><dl class="row g-2 mb-2">' +
      '<div class="col-12 col-sm-4"><dt class="small fw-normal">Quadros analisados</dt><dd class="fw-bold mb-0" data-mediapipe-total></dd></div>' +
      '<div class="col-12 col-sm-4"><dt class="small fw-normal">Com rosto detectado</dt><dd class="fw-bold mb-0" data-mediapipe-com></dd></div>' +
      '<div class="col-12 col-sm-4"><dt class="small fw-normal">Sem rosto detectado</dt><dd class="fw-bold mb-0" data-mediapipe-sem></dd></div></dl>' +
      '<p class="small mb-0">A proporção considera os quadros processados, sem medir atenção ou tempo de olhar para a tela. Falhas de detecção não comprovam saída do enquadramento.</p>'
    container.append(bloco)
  }
  const dados = normalizarResumoMediapipe(valor)
  const formato = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })
  bloco.querySelector('[data-mediapipe-estado]').textContent = dados
    ? formato.format(dados.quadrosComRosto * 100 / dados.quadrosAnalisados) + '% dos quadros analisados tiveram rosto detectado.'
    : 'Sem registro de detecção facial nesta sessão ou período.'
  for (const [seletor, campo] of [['total', 'quadrosAnalisados'], ['com', 'quadrosComRosto'], ['sem', 'quadrosSemRosto']]) {
    bloco.querySelector('[data-mediapipe-' + seletor + ']').textContent = dados ? formato.format(dados[campo]) : 'Não registrado'
  }
}

function exibirObservacao(container, observacao) {
  let bloco = container.querySelector('[data-observacao-visual]')
  if (!bloco) {
    bloco = document.createElement('section')
    bloco.dataset.observacaoVisual = ''
    bloco.className = 'border-top pt-3 mt-3'
    container.append(bloco)
  }
  if (observacao?.versao !== 1) { bloco.textContent = 'Sem tempos de observação registrados nesta sessão ou período.'; return }
  bloco.replaceChildren()
  const titulo = document.createElement('h4')
  titulo.className = 'h6'; titulo.textContent = 'Cobertura da observação'
  const lista = document.createElement('dl'); lista.className = 'row g-2 mb-3'
  for (const [rotulo, campo] of [['Com rosto detectado', 'tempoComRostoMs'], ['Sem rosto detectado', 'tempoSemRostoMs'], ['Direção válida', 'tempoDirecaoValidaMs']]) {
    const coluna = document.createElement('div'); coluna.className = 'col-12 col-sm-4'
    const termo = document.createElement('dt'); termo.className = 'small fw-normal'; termo.textContent = rotulo
    const valor = document.createElement('dd'); valor.className = 'fw-bold mb-0'
    const ms = observacao[campo], segundos = Math.floor(ms / 1000)
    valor.textContent = Number.isFinite(ms) && ms >= 0 ? [Math.floor(segundos / 3600), Math.floor(segundos / 60) % 60, segundos % 60].map((v) => String(v).padStart(2, '0')).join(':') : 'Não medido'
    coluna.append(termo, valor); lista.append(coluna)
  }
  const nota = document.createElement('p'); nota.className = 'small mb-0'
  nota.textContent = 'Cada período contínuo sem rosto de pelo menos 2 segundos conta uma vez. Lacunas, pausas e aba oculta ficam fora do tempo observado. Falhas de detecção não comprovam ausência física. A direção é uma estimativa experimental calibrada para a janela; não mede atenção, emoção ou produtividade.'
  bloco.append(titulo, lista, nota)
}
