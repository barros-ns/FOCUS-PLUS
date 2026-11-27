const criarWorkerPadrao = () => new Worker(new URL('./mediapipe.worker.js', import.meta.url), { type: 'module' })

// Esta etapa desenha landmarks e informa detecção. Não calcula atenção ou olhar.
export function criarMonitoramento({
  video, canvas, status,
  aoResultado = () => {},
  aoEstado = () => {},
  criarWorker = criarWorkerPadrao,
  criarImagem = (origem) => createImageBitmap(origem),
  agendar = (callback) => requestAnimationFrame(callback),
  cancelar = (id) => cancelAnimationFrame(id),
  agora = () => performance.now(),
  baseUrl = import.meta.env?.BASE_URL ?? '/',
  origem = globalThis.location?.origin ?? 'http://localhost',
}) {
  let worker = null
  let geracao = 0
  let animacao = null
  let timeout = null
  let ocupado = false
  let ultimoFrame = -1
  let ultimoEnvio = -Infinity
  const contexto = canvas.getContext('2d')

  function escrever(mensagem) {
    if (status.textContent !== mensagem) status.textContent = mensagem
    aoEstado(mensagem)
  }
  function limpar() {
    contexto?.clearRect(0, 0, canvas.width, canvas.height)
    canvas.hidden = true
  }
  function parar(mensagem = 'Detecção facial inativa') {
    geracao++
    if (animacao !== null) cancelar(animacao)
    animacao = null
    clearTimeout(timeout)
    timeout = null
    worker?.terminate()
    worker = null
    ocupado = false
    ultimoFrame = -1
    ultimoEnvio = -Infinity
    limpar()
    escrever(mensagem)
  }
  function desenhar(pontos) {
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    contexto.clearRect(0, 0, canvas.width, canvas.height)
    canvas.hidden = pontos.length === 0
    if (!pontos.length) return
    contexto.fillStyle = '#e4e9a5'
    const raio = Math.max(1.2, canvas.width / 600)
    contexto.beginPath()
    for (const ponto of pontos) {
      if (!Number.isFinite(ponto.x) || !Number.isFinite(ponto.y)) continue
      const x = ponto.x * canvas.width, y = ponto.y * canvas.height
      contexto.moveTo(x + raio, y)
      contexto.arc(x, y, raio, 0, 2 * Math.PI)
    }
    contexto.fill()
  }

  function iniciar() {
    parar()
    const pedido = geracao
    escrever('Carregando detecção facial...')
    if (!contexto) { parar('Seu navegador não oferece a prévia da detecção facial.'); return }
    try {
      worker = criarWorker()
      const atual = worker
      timeout = setTimeout(() => {
        if (pedido === geracao) parar('A detecção demorou para carregar. Desligue e ative a câmera para tentar novamente.')
      }, 30000)
      function repetir() {
        if (pedido === geracao) animacao = agendar(processar)
      }
      async function processar() {
        animacao = null
        if (pedido !== geracao) return
        const tempo = agora()
        if (!video.paused && video.readyState >= 2 && video.videoWidth > 0 && video.currentTime !== ultimoFrame && !ocupado && tempo - ultimoEnvio >= 100) {
          ocupado = true
          ultimoFrame = video.currentTime
          ultimoEnvio = tempo
          let imagem = null
          try {
            imagem = await criarImagem(video)
            if (pedido !== geracao) { imagem.close(); return }
            atual.postMessage({ tipo: 'frame', imagem, tempo }, [imagem])
          } catch {
            imagem?.close()
            if (pedido === geracao) parar('Não foi possível analisar os frames. Pause e retome a câmera para tentar novamente.')
          }
        }
        repetir()
      }
      atual.onmessage = ({ data }) => {
        if (pedido !== geracao) return
        if (data.tipo === 'pronto') {
          clearTimeout(timeout)
          timeout = null
          escrever('Aguardando o primeiro frame...')
          repetir()
        } else if (data.tipo === 'resultado') {
          ocupado = false
          desenhar(data.pontos)
          escrever(data.pontos.length ? 'Rosto detectado' : 'Rosto não detectado')
          aoResultado({ rostoDetectado: data.pontos.length > 0, instanteMs: data.tempo, sinais: data.sinais ?? null })
        } else if (data.tipo === 'erro') {
          parar(data.mensagem)
        }
      }
      atual.onerror = () => {
        if (pedido === geracao) parar('A detecção facial não está disponível neste navegador. Tente ativar a câmera novamente.')
      }
      const base = new URL(baseUrl, origem)
      atual.postMessage({ tipo: 'iniciar',
        wasm: new URL('mediapipe/wasm', base).href,
        modelo: new URL('modelos/face_landmarker.task', base).href,
      })
    } catch {
      parar('A detecção facial não está disponível neste navegador. A câmera continua funcionando.')
    }
  }
  return { iniciar, parar }
}
