import { test } from 'node:test'
import assert from 'node:assert/strict'
import { criarCamera, mensagemErroCamera } from '../src/camera.js'

function track(tipo = 'video') {
  const item = new EventTarget()
  Object.assign(item, { kind: tipo, readyState: 'live', enabled: true, muted: false, paradas: 0,
    stop() { this.paradas++; this.readyState = 'ended' },
  })
  return item
}
const stream = (...tracks) => ({ getTracks: () => tracks, getVideoTracks: () => tracks.filter((t) => t.kind === 'video') })
const video = () => ({ srcObject: null, muted: false, pause() {}, async play() {} })
const diferido = () => {
  let resolve, reject
  const promise = new Promise((a, b) => { resolve = a; reject = b })
  return { promise, resolve, reject }
}

test('inicia vídeo local sem solicitar microfone e desliga todas as tracks', async () => {
  const captura = stream(track(), track('audio'))
  let pedido
  const elemento = video()
  const camera = criarCamera(elemento, { contextoSeguro: true, mediaDevices: { getUserMedia: async (dados) => { pedido = dados; return captura } } })
  assert.equal(await camera.iniciar('camera-2'), true)
  assert.equal(pedido.audio, false)
  assert.deepEqual(pedido.video.deviceId, { exact: 'camera-2' })
  assert.equal(elemento.srcObject, captura)
  assert.equal(elemento.muted, true)
  camera.parar()
  assert.equal(camera.estaAtiva(), false)
  assert.equal(elemento.srcObject, null)
  captura.getTracks().forEach((t) => assert.equal(t.paradas, 1))
})
test('permissão concedida depois de sair da tela não reabre a câmera', async () => {
  const pendente = diferido(), captura = stream(track())
  const elemento = video()
  const camera = criarCamera(elemento, { contextoSeguro: true, mediaDevices: { getUserMedia: () => pendente.promise } })
  const iniciando = camera.iniciar()
  camera.parar()
  pendente.resolve(captura)
  assert.equal(await iniciando, false)
  assert.equal(elemento.srcObject, null)
  assert.equal(captura.getTracks()[0].paradas, 1)
})
test('um pedido antigo não substitui a câmera mais recente', async () => {
  const primeiro = diferido(), segundo = diferido()
  const antiga = stream(track()), atual = stream(track())
  let chamada = 0
  const elemento = video()
  const camera = criarCamera(elemento, { contextoSeguro: true, mediaDevices: { getUserMedia: () => ++chamada === 1 ? primeiro.promise : segundo.promise } })
  const a = camera.iniciar(), b = camera.iniciar()
  segundo.resolve(atual)
  assert.equal(await b, true)
  primeiro.resolve(antiga)
  assert.equal(await a, false)
  assert.equal(elemento.srcObject, atual)
  assert.equal(antiga.getTracks()[0].paradas, 1)
  camera.parar()
})
test('sair enquanto o vídeo está abrindo interrompe a captura', async () => {
  const abriu = diferido(), reproduzir = diferido(), captura = stream(track())
  const elemento = video()
  elemento.play = () => { abriu.resolve(); return reproduzir.promise }
  const camera = criarCamera(elemento, { contextoSeguro: true, mediaDevices: { getUserMedia: async () => captura } })
  const pedido = camera.iniciar()
  await abriu.promise
  camera.parar()
  reproduzir.resolve()
  assert.equal(await pedido, false)
  assert.equal(captura.getTracks()[0].paradas, 1)
})
test('desconexão ou bloqueio da track sinaliza interrupção uma única vez', async () => {
  for (const evento of ['ended', 'mute']) {
    const t = track()
    let interrupcoes = 0
    const camera = criarCamera(video(), { contextoSeguro: true, mediaDevices: { getUserMedia: async () => stream(t) }, aoInterromper: () => { interrupcoes++ } })
    await camera.iniciar()
    t.dispatchEvent(new Event(evento))
    t.dispatchEvent(new Event(evento))
    assert.equal(interrupcoes, 1)
    assert.equal(camera.estaAtiva(), false)
  }
})
test('pausa voluntária não é confundida com desconexão', async () => {
  let interrupcoes = 0
  const camera = criarCamera(video(), { contextoSeguro: true, mediaDevices: { getUserMedia: async () => stream(track()) }, aoInterromper: () => { interrupcoes++ } })
  await camera.iniciar()
  camera.parar()
  assert.equal(interrupcoes, 0)
})
test('falha na reprodução libera a câmera e preserva o erro', async () => {
  const captura = stream(track()), elemento = video()
  elemento.play = async () => { throw new Error('Falha ao reproduzir') }
  const camera = criarCamera(elemento, { contextoSeguro: true, mediaDevices: { getUserMedia: async () => captura } })
  await assert.rejects(() => camera.iniciar(), /Falha ao reproduzir/)
  assert.equal(captura.getTracks()[0].paradas, 1)
  assert.equal(elemento.srcObject, null)
})
test('contexto inseguro ou navegador incompatível não solicita câmera', async () => {
  let pediu = false
  const camera = criarCamera(video(), { contextoSeguro: false, mediaDevices: { getUserMedia: async () => { pediu = true } } })
  await assert.rejects(() => camera.iniciar(), /localhost ou HTTPS/)
  assert.equal(pediu, false)
  await assert.rejects(() => criarCamera(video(), { contextoSeguro: true, mediaDevices: {} }).iniciar(), /não oferece acesso/)
})
test('recusa de permissão não deixa a câmera ativa', async () => {
  const erro = Object.assign(new Error('Negado'), { name: 'NotAllowedError' })
  const camera = criarCamera(video(), { contextoSeguro: true, mediaDevices: { getUserMedia: async () => { throw erro } } })
  await assert.rejects(() => camera.iniciar(), erro)
  assert.equal(camera.estaAtiva(), false)
  assert.match(mensagemErroCamera(erro), /Permita o uso/)
})
test('enumera apenas entradas de vídeo', async () => {
  const camera = criarCamera(video(), { contextoSeguro: true, mediaDevices: { enumerateDevices: async () => [{ kind: 'audioinput' }, { kind: 'videoinput', deviceId: 'webcam' }] } })
  assert.deepEqual(await camera.listarDispositivos(), [{ kind: 'videoinput', deviceId: 'webcam' }])
})
