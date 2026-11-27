// Controla somente a captura local. A análise dos frames será integrada depois.
export function criarCamera(video, {
  mediaDevices = globalThis.navigator?.mediaDevices,
  contextoSeguro = globalThis.isSecureContext,
  aoInterromper = () => {},
} = {}) {
  let stream = null
  let versao = 0
  const ouvintes = []

  function parar() {
    versao += 1 // Uma permissão concedida depois de sair da tela não pode reabrir a câmera.
    for (const [track, evento, funcao] of ouvintes.splice(0)) track.removeEventListener(evento, funcao)
    const anterior = stream
    stream = null
    video.pause()
    video.srcObject = null
    anterior?.getTracks().forEach((track) => track.stop())
  }

  function estaAtiva() {
    return Boolean(stream?.getVideoTracks().some((track) => track.readyState === 'live' && track.enabled && !track.muted))
  }

  async function iniciar(dispositivo = '') {
    parar()
    if (!contextoSeguro) throw new Error('Abra o app em localhost ou HTTPS para usar a câmera.')
    if (!mediaDevices?.getUserMedia) throw new Error('Este navegador não oferece acesso à câmera.')
    const pedido = versao
    let recebido = null
    try {
      recebido = await mediaDevices.getUserMedia({
        audio: false,
        video: {
          ...(dispositivo ? { deviceId: { exact: dispositivo } } : {}),
          width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 15, max: 30 },
        },
      })
      if (pedido !== versao) {
        recebido.getTracks().forEach((track) => track.stop())
        return false
      }
      stream = recebido
      video.muted = true
      video.srcObject = stream
      for (const track of stream.getVideoTracks()) {
        for (const evento of ['ended', 'mute']) {
          const interrompida = () => {
            if (pedido !== versao) return
            parar()
            aoInterromper()
          }
          track.addEventListener(evento, interrompida)
          ouvintes.push([track, evento, interrompida])
        }
      }
      await video.play()
      if (pedido !== versao) return false
      if (!estaAtiva()) throw new Error('A câmera não forneceu vídeo. Tente ativá-la novamente.')
      return true
    } catch (erro) {
      if (pedido !== versao) return false
      parar()
      throw erro
    }
  }

  async function listarDispositivos() {
    if (!mediaDevices?.enumerateDevices) return []
    return (await mediaDevices.enumerateDevices()).filter((item) => item.kind === 'videoinput')
  }
  return { iniciar, parar, estaAtiva, listarDispositivos,
    obterDispositivo: () => stream?.getVideoTracks()[0]?.getSettings?.().deviceId ?? '' }
}

export function mensagemErroCamera(erro) {
  const mensagens = {
    NotAllowedError: 'O acesso à câmera foi bloqueado. Permita o uso da câmera nas configurações deste site e tente novamente.',
    NotFoundError: 'Nenhuma câmera foi encontrada. Conecte uma câmera e tente novamente.',
    NotReadableError: 'Não foi possível abrir a câmera. Confira se outro aplicativo está usando o dispositivo.',
    OverconstrainedError: 'A câmera selecionada não está disponível. Selecione a câmera padrão e tente novamente.',
    SecurityError: 'O navegador bloqueou o acesso à câmera neste site.',
    AbortError: 'A ativação da câmera foi interrompida. Tente novamente.',
  }
  return mensagens[erro?.name] || erro?.message || 'Não foi possível ativar a câmera. Tente novamente.'
}
