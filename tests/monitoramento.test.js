import { test } from 'node:test'
import assert from 'node:assert/strict'
import { criarMonitoramento } from '../src/monitoramento.js'

function ambiente(criarImagem = async () => ({ close() {} }), aoResultado = () => {}) {
  const workers = [], agenda = new Map(), arcos = []
  const contexto = { clearRect() {}, beginPath() {}, moveTo() {}, arc(...args) { arcos.push(args) }, fill() {} }
  const video = { paused: false, readyState: 2, videoWidth: 640, videoHeight: 480, currentTime: 1 }
  const canvas = { width: 0, height: 0, hidden: true, getContext: () => contexto }
  const status = { textContent: '' }
  let tempo = 100, id = 0
  const monitor = criarMonitoramento({ video, canvas, status, criarImagem, aoResultado,
    criarWorker: () => {
      const worker = { mensagens: [], terminou: false, postMessage(dados) { this.mensagens.push(dados) }, terminate() { this.terminou = true }, emitir(dados) { this.onmessage({ data: dados }) } }
      workers.push(worker)
      return worker
    },
    agendar: (fn) => { agenda.set(++id, fn); return id }, cancelar: (id) => agenda.delete(id), agora: () => tempo,
    baseUrl: '/focus/', origem: 'https://app.example.test',
  })
  async function tick(instante = tempo) {
    tempo = instante
    const proximo = agenda.entries().next().value
    assert.ok(proximo, 'esperava um frame agendado')
    agenda.delete(proximo[0])
    await proximo[1]()
  }
  return { monitor, workers, video, canvas, status, agenda, arcos, tick }
}

test('carrega modelo e WASM do próprio app e informa detecção', async () => {
  const a = ambiente()
  a.monitor.iniciar()
  const w = a.workers[0]
  assert.deepEqual(w.mensagens[0], { tipo: 'iniciar', wasm: 'https://app.example.test/focus/mediapipe/wasm', modelo: 'https://app.example.test/focus/modelos/face_landmarker.task' })
  w.emitir({ tipo: 'pronto' })
  await a.tick()
  assert.equal(w.mensagens[1].tipo, 'frame')
  w.emitir({ tipo: 'resultado', pontos: [{ x: 0.5, y: 0.25, z: 0 }] })
  assert.equal(a.status.textContent, 'Rosto detectado')
  assert.equal(a.canvas.hidden, false)
  assert.deepEqual(a.arcos[0].slice(0, 2), [320, 120])
  a.monitor.parar()
})
test('sem rosto limpa o desenho e informa ausência de detecção', () => {
  const a = ambiente()
  a.monitor.iniciar()
  a.workers[0].emitir({ tipo: 'resultado', pontos: [] })
  assert.equal(a.canvas.hidden, true)
  assert.equal(a.status.textContent, 'Rosto não detectado')
  a.monitor.parar()
})
test('não acumula frames quando o worker ainda está processando', async () => {
  const a = ambiente()
  a.monitor.iniciar()
  const w = a.workers[0]
  w.emitir({ tipo: 'pronto' })
  await a.tick()
  a.video.currentTime = 2
  await a.tick(250)
  assert.equal(w.mensagens.length, 2)
  w.emitir({ tipo: 'resultado', pontos: [] })
  await a.tick(300)
  assert.equal(w.mensagens.length, 3)
  a.monitor.parar()
})
test('não reprocessa o mesmo frame e limita a frequência', async () => {
  const a = ambiente()
  a.monitor.iniciar()
  const w = a.workers[0]
  w.emitir({ tipo: 'pronto' })
  await a.tick()
  w.emitir({ tipo: 'resultado', pontos: [] })
  await a.tick(300)
  assert.equal(w.mensagens.length, 2)
  a.video.currentTime = 2
  await a.tick(301)
  w.emitir({ tipo: 'resultado', pontos: [] })
  a.video.currentTime = 3
  await a.tick(350)
  assert.equal(w.mensagens.length, 3)
  a.monitor.parar()
})
test('pausa termina worker, limpa canvas e ignora mensagens atrasadas', () => {
  const a = ambiente()
  a.monitor.iniciar()
  const w = a.workers[0]
  w.emitir({ tipo: 'pronto' })
  a.monitor.parar()
  assert.equal(w.terminou, true)
  assert.equal(a.agenda.size, 0)
  w.emitir({ tipo: 'resultado', pontos: [{ x: 0.5, y: 0.5 }] })
  assert.equal(a.status.textContent, 'Detecção facial inativa')
  assert.equal(a.canvas.hidden, true)
})
test('bitmap preparado depois da pausa é fechado e não é enviado', async () => {
  let resolver, fechou = false
  const pendente = new Promise((resolve) => { resolver = resolve })
  const a = ambiente(() => pendente)
  a.monitor.iniciar()
  const w = a.workers[0]
  w.emitir({ tipo: 'pronto' })
  const frame = a.tick()
  a.monitor.parar()
  resolver({ close() { fechou = true } })
  await frame
  assert.equal(fechou, true)
  assert.equal(w.mensagens.length, 1)
})
test('falha do modelo interrompe apenas a detecção e informa o problema', () => {
  const a = ambiente()
  a.monitor.iniciar()
  const w = a.workers[0]
  w.emitir({ tipo: 'erro', mensagem: 'Falha no modelo' })
  assert.equal(a.status.textContent, 'Falha no modelo')
  assert.equal(a.video.paused, false)
  assert.equal(w.terminou, true)
})
test('retomar cria novo worker e não reaproveita callbacks antigos', () => {
  const a = ambiente()
  a.monitor.iniciar()
  const antigo = a.workers[0]
  a.monitor.iniciar()
  assert.equal(antigo.terminou, true)
  antigo.emitir({ tipo: 'pronto' })
  assert.equal(a.agenda.size, 0)
  a.workers[1].emitir({ tipo: 'pronto' })
  assert.equal(a.agenda.size, 1)
  a.monitor.parar()
})

test('notifica estado, instante e sinais sem repassar landmarks e sem callbacks após parar', () => {
  const amostras = []
  const a = ambiente(undefined, (valor) => amostras.push(valor))
  a.monitor.iniciar()
  const w = a.workers[0]
  w.emitir({ tipo: 'resultado', pontos: [{ x: 0.5, y: 0.5 }], tempo: 100, sinais: { x: .5 } })
  w.emitir({ tipo: 'resultado', pontos: [], tempo: 200 })
  a.monitor.parar()
  w.emitir({ tipo: 'resultado', pontos: [] })
  assert.deepEqual(amostras, [{ rostoDetectado: true, instanteMs: 100, sinais: { x: .5 } }, { rostoDetectado: false, instanteMs: 200, sinais: null }])
})
