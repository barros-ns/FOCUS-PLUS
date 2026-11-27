import { criarReferenciaVisual, classificarDirecao, sinalValido } from './sinais-visuais.js'

const ALVOS = [
  { id: 'centro', nome: 'centro', x: 50, y: 45 },
  { id: 'esquerda', nome: 'lado esquerdo', x: 8, y: 45 },
  { id: 'direita', nome: 'lado direito', x: 92, y: 45 },
  { id: 'cima', nome: 'parte superior', x: 50, y: 10 },
  { id: 'baixo', nome: 'parte inferior', x: 50, y: 80 },
]

export function criarCalibracaoVisual({ contexto, cameraAtiva }) {
  const dialog = document.querySelector('#dialog-calibracao-visual')
  const ponto = document.querySelector('#alvo-calibracao-visual')
  const mensagem = document.querySelector('#mensagem-calibracao-visual')
  const iniciar = document.querySelector('#iniciar-calibracao-visual')
  const estado = document.querySelector('#estado-calibracao-visual')
  let referencia = null, contextoReferencia = null, etapa = 0, coletando = false, posicoes = {}, liberadaEm = 0, limiteEm = 0, intervalo = null

  function obterReferencia() {
    const atual = contexto()
    return referencia && contextoReferencia && atual.telas === contextoReferencia.telas && atual.dispositivo === contextoReferencia.dispositivo && atual.largura === contextoReferencia.largura && atual.altura === contextoReferencia.altura ? referencia : null
  }
  function atualizarEstado() {
    const ref = obterReferencia()
    estado.textContent = ref ? 'Referência calibrada nesta visita. Recalibre se mudar sua posição ou a janela.' : 'Direção visual sem calibração. Presença pode ser registrada; direção fica não medida.'
  }
  function interromper() {
    coletando = false
    dialog.removeAttribute('data-coletando')
    clearInterval(intervalo)
    intervalo = null
    iniciar.disabled = false
  }
  function cancelar() {
    interromper()
    if (dialog.open) dialog.close()
    atualizarEstado()
  }
  function limpar() { referencia = null; contextoReferencia = null; cancelar() }
  function mudarAlvo() {
    const alvo = ALVOS[etapa]
    ponto.style.left = alvo.x + '%'
    ponto.style.top = alvo.y + '%'
    ponto.hidden = false
    liberadaEm = performance.now() + 1500
    limiteEm = liberadaEm + 8000
    mensagem.textContent = 'Posição ' + (etapa + 1) + ' de 5: acompanhe o ponto: ' + alvo.nome + '. Aguarde a coleta automática.'
  }
  function falhar(texto) {
    interromper()
    ponto.hidden = true
    mensagem.textContent = texto
  }
  iniciar.addEventListener('click', () => {
    if (!cameraAtiva()) { mensagem.textContent = 'Ative a câmera antes de calibrar.'; return }
    referencia = null
    contextoReferencia = null
    etapa = 0; posicoes = Object.fromEntries(ALVOS.map((a) => [a.id, []])); coletando = true
    iniciar.disabled = true
    dialog.dataset.coletando = ''
    mudarAlvo()
    intervalo = setInterval(() => {
      if (!cameraAtiva()) falhar('A câmera foi interrompida. Ative novamente e repita a calibração.')
      else if (performance.now() > limiteEm) falhar('Não houve amostras válidas suficientes. Confira iluminação, enquadramento e olhos visíveis, e tente novamente.')
    }, 250)
  })
  document.querySelector('#cancelar-calibracao-visual').addEventListener('click', cancelar)
  dialog.addEventListener('cancel', () => { interromper(); atualizarEstado() })
  dialog.addEventListener('close', () => { interromper(); atualizarEstado() })
  window.addEventListener('resize', limpar)
  function abrir() {
    if (!cameraAtiva()) { estado.textContent = 'Ative a câmera para calibrar a direção visual.'; return }
    mensagem.textContent = 'Maximize a janela. Mantenha a cabeça confortável e acompanhe os cinco pontos com os olhos. Cada coleta começa após uma breve espera.'
    ponto.hidden = true
    dialog.dataset.bsTheme = document.querySelector('#tela-acesso-paciente')?.dataset.bsTheme ?? 'light'
    dialog.showModal()
  }
  document.querySelector('#calibrar-direcao-visual').addEventListener('click', abrir)
  function receber(sinal) {
    if (!coletando) { atualizarEstado(); return }
    if (performance.now() < liberadaEm || !sinalValido(sinal)) return
    const amostras = posicoes[ALVOS[etapa].id]
    amostras.push({ ...sinal })
    if (amostras.length < 20) return
    etapa++
    if (etapa < ALVOS.length) { mudarAlvo(); return }
    try {
      const ctx = contexto()
      referencia = criarReferenciaVisual(posicoes, ctx)
      contextoReferencia = { ...ctx }
      interromper()
      dialog.close()
      atualizarEstado()
    } catch (erro) { falhar(erro.message) }
  }
  atualizarEstado()
  return { receber, limpar, cancelar, obterReferencia,
    classificar: (sinal) => classificarDirecao(sinal, obterReferencia()),
    estaColetando: () => coletando }
}
