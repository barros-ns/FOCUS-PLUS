import { criarCalibracaoVisual } from './calibracao-visual.js'
import { criarCamera, mensagemErroCamera } from './camera.js'
import { criarMonitoramento } from './monitoramento.js'

// Liga captura e landmarks às telas. Estima direção apenas com referência calibrada; não classifica atenção ou emoção.
export function criarInterfaceCamera({ podeUsar, aoInterromperSessao, aoResultadoSessao = () => {} }) {
  const videoTeste = document.querySelector('#video-teste-camera')
  const videoSessao = document.querySelector('#video-sessao-camera')
  const estadoTeste = document.querySelector('#status-teste-camera')
  const seloSessao = document.querySelector('#estado-camera-sessao')
  const ativarTeste = document.querySelector('#ativar-teste-camera')
  const desligarTeste = document.querySelector('#desligar-teste-camera')
  const confirmar = [...document.querySelectorAll('[data-confirmar-camera]')]
  const seletores = [document.querySelector('#dispositivo-teste-camera'), document.querySelector('#camera-configuracoes-paciente')]
  let preferida = ''
  let testando = false

  const monitorTeste = criarMonitoramento({ video: videoTeste,
    canvas: document.querySelector('#pontos-teste-camera'), status: document.querySelector('#deteccao-teste-camera'),
    aoResultado: ({ sinais, instanteMs }) => {
      if (!document.hidden && Number.isFinite(instanteMs) && performance.now() - instanteMs <= 1000) calibracao.receber(sinais)
    } })
  const monitorSessao = criarMonitoramento({ video: videoSessao,
    canvas: document.querySelector('#pontos-sessao-camera'), status: document.querySelector('#deteccao-sessao-camera'),
    aoEstado: (mensagem) => {
      const estados = { 'Rosto detectado': 'Rosto detectado', 'Rosto não detectado': 'Sem rosto detectado' }
      document.querySelector('#estado-deteccao').textContent = estados[mensagem] ?? 'Análise indisponível'
      // Carregamento e falhas preservam a explicação detalhada abaixo do estado.
      document.querySelector('#deteccao-sessao-camera').hidden = Boolean(estados[mensagem]) || mensagem === 'Detecção facial inativa'
    },
    aoResultado: (amostra) => aoResultadoSessao({ ...amostra, direcao: calibracao.classificar(amostra.sinais) }) })

  const cameraTeste = criarCamera(videoTeste, { aoInterromper: () => {
    monitorTeste.parar()
    atualizarTeste()
    estadoTeste.textContent = 'A captura foi interrompida. Confira a conexão da câmera e ative novamente.'
  } })
  const cameraSessao = criarCamera(videoSessao, { aoInterromper: () => {
    monitorSessao.parar()
    atualizarSessao()
    aoInterromperSessao()
  } })

  // Device ID só em memória, para invalidar a referência ao trocar a câmera.
  let dispositivoAtual = ''
  const calibracao = criarCalibracaoVisual({
    contexto: () => ({ dispositivo: dispositivoAtual,
      telas: document.querySelector('#telas-configuracoes-paciente').value, largura: window.innerWidth, altura: window.innerHeight }),
    cameraAtiva: () => cameraTeste.estaAtiva(),
  })
  function conferirDispositivo(camera) {
    const dispositivo = camera.obterDispositivo()
    if (dispositivo !== dispositivoAtual) { dispositivoAtual = dispositivo; calibracao.limpar() }
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) calibracao.cancelar() })
  document.querySelector('#telas-configuracoes-paciente').addEventListener('change', () => calibracao.limpar())

  function atualizarTeste() {
    const ativa = cameraTeste.estaAtiva()
    videoTeste.hidden = !ativa
    document.querySelector('#quadro-teste-camera').hidden = !ativa
    document.querySelector('#placeholder-teste-camera').hidden = ativa
    desligarTeste.disabled = !ativa
    for (const campo of confirmar) {
      campo.disabled = !ativa
      if (!ativa) campo.checked = false
    }
    document.querySelector('[data-verificacao="camera"] .badge').textContent = ativa ? 'Funcionando' : 'Inativa'
    const pronta = ativa && confirmar.every((campo) => campo.checked)
    document.querySelector('#camera-pronta').hidden = !pronta
    document.querySelector('#continuar-teste-camera').disabled = !pronta
  }

  function atualizarSessao() {
    const ativa = cameraSessao.estaAtiva()
    videoSessao.hidden = !ativa
    document.querySelector('#quadro-sessao-camera').hidden = !ativa
    document.querySelector('#placeholder-sessao-camera').hidden = ativa
    seloSessao.textContent = ativa ? 'Câmera ativa' : 'Câmera inativa'
    seloSessao.classList.toggle('camera-ativa', ativa)
  }

  async function atualizarDispositivos() {
    try {
      const dispositivos = await cameraTeste.listarDispositivos()
      for (const seletor of seletores) {
        const padrao = document.createElement('option')
        padrao.value = ''
        padrao.textContent = 'Câmera padrão do dispositivo'
        const opcoes = dispositivos.map((item, indice) => {
          const opcao = document.createElement('option')
          opcao.value = item.deviceId
          opcao.textContent = item.label || 'Câmera ' + (indice + 1)
          return opcao
        })
        seletor.replaceChildren(padrao, ...opcoes)
        seletor.value = dispositivos.some((item) => item.deviceId === preferida) ? preferida : ''
      }
    } catch {
      // A câmera padrão pode funcionar mesmo quando a enumeração é bloqueada.
    }
  }

  for (const seletor of seletores) seletor.addEventListener('change', () => {
    calibracao.limpar()
    preferida = seletor.value
    for (const outro of seletores) outro.value = preferida
    monitorTeste.parar()
    cameraTeste.parar()
    atualizarTeste()
    estadoTeste.textContent = 'Câmera selecionada. Clique em Ativar câmera para testar.'
  })
  for (const campo of confirmar) campo.addEventListener('change', atualizarTeste)
  ativarTeste.addEventListener('click', async () => {
    if (testando) return
    if (!podeUsar()) {
      estadoTeste.textContent = 'Autorize o uso da câmera em Minha conta antes de ativá-la.'
      return
    }
    testando = true
    ativarTeste.disabled = true
    seletores.forEach((seletor) => { seletor.disabled = true })
    estadoTeste.textContent = 'Aguardando acesso à câmera...'
    try {
      monitorTeste.parar()
      const iniciando = cameraTeste.iniciar(preferida)
      atualizarTeste()
      const ativa = await iniciando
      if (ativa && !podeUsar()) cameraTeste.parar()
      atualizarTeste()
      if (cameraTeste.estaAtiva()) {
        conferirDispositivo(cameraTeste)
        monitorTeste.iniciar()
        estadoTeste.textContent = 'Câmera ativa. Confira a prévia e confirme os três itens abaixo.'
        await atualizarDispositivos()
      }
    } catch (erro) {
      atualizarTeste()
      estadoTeste.textContent = mensagemErroCamera(erro)
    } finally {
      testando = false
      ativarTeste.disabled = false
      seletores.forEach((seletor) => { seletor.disabled = false })
    }
  })
  desligarTeste.addEventListener('click', () => {
    calibracao.cancelar()
    monitorTeste.parar()
    cameraTeste.parar()
    atualizarTeste()
    estadoTeste.textContent = 'Câmera desligada.'
  })

  function pararTeste() {
    calibracao.cancelar()
    monitorTeste.parar()
    cameraTeste.parar()
    atualizarTeste()
    estadoTeste.textContent = ''
  }
  function pararSessao() {
    monitorSessao.parar()
    cameraSessao.parar()
    atualizarSessao()
  }
  function pararTodas() { pararTeste(); pararSessao() }
  async function iniciarSessao() {
    pararTeste()
    if (!podeUsar()) throw new Error('Autorize o uso da câmera em Minha conta antes de iniciar.')
    monitorSessao.parar()
    const ativa = await cameraSessao.iniciar(preferida)
    if (ativa && !podeUsar()) { pararSessao(); return false }
    atualizarSessao()
    if (ativa) {
      conferirDispositivo(cameraSessao)
      monitorSessao.iniciar()
      void atualizarDispositivos()
    }
    return ativa
  }
  function limparPreferencia() {
    calibracao.limpar()
    pararTodas()
    preferida = ''
    for (const seletor of seletores) seletor.value = ''
  }
  document.querySelector('#form-configuracoes-paciente').addEventListener('reset', () => {
    calibracao.limpar()
    preferida = ''
    for (const seletor of seletores) seletor.value = ''
  })
  atualizarTeste()
  atualizarSessao()
  return { obterReferenciaVisual: () => calibracao.obterReferencia(), iniciarSessao, pararSessao, pararTeste, pararTodas, limparPreferencia, atualizarDispositivos,
    testePronto: () => cameraTeste.estaAtiva() && confirmar.every((campo) => campo.checked) }
}
