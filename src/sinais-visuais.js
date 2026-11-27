// Critérios operacionais experimentais, não limites clínicos ou de atenção.
export const CRITERIOS_VISUAIS = Object.freeze({
  versao: 1, intervaloMaximoMs: 1000, ausenciaMinimaMs: 2000,
  aberturaMinima: 0.12, larguraMinimaOlhoPx: 8,
  amplitudeMinimaX: 0.06, amplitudeMinimaY: 0.02,
  margemFaixa: 0.2, variacaoCabecaMaxima: 0.15,
  escalaMinima: 0.75, escalaMaxima: 1.35,
})
const media = (a, b) => (a + b) / 2
const pontoValido = (p) => p && Number.isFinite(p.x) && Number.isFinite(p.y) && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1

// Índices do modelo oficial de 478 landmarks. Operamos em pixels para respeitar a proporção do vídeo.
export function extrairSinaisVisuais(pontos, largura, altura) {
  if (!Array.isArray(pontos) || pontos.length < 478 || !Number.isFinite(largura) || !Number.isFinite(altura) || largura <= 0 || altura <= 0) return null
  const pixel = (id) => pontoValido(pontos[id]) ? { x: pontos[id].x * largura, y: pontos[id].y * altura } : null
  function olho(aId, bId, superiorId, inferiorId, irisId) {
    let a = pixel(aId), b = pixel(bId)
    const superior = pixel(superiorId), inferior = pixel(inferiorId), iris = pixel(irisId)
    if (![a, b, superior, inferior, iris].every(Boolean)) return null
    if (a.x > b.x) [a, b] = [b, a]
    const dx = b.x - a.x, dy = b.y - a.y, tamanho = Math.hypot(dx, dy)
    if (tamanho < CRITERIOS_VISUAIS.larguraMinimaOlhoPx || Math.hypot(superior.x - inferior.x, superior.y - inferior.y) / tamanho < CRITERIOS_VISUAIS.aberturaMinima) return null
    const ux = dx / tamanho, uy = dy / tamanho
    const centro = { x: media(a.x, b.x), y: media(a.y, b.y) }
    const x = ((iris.x - a.x) * ux + (iris.y - a.y) * uy) / tamanho
    const y = ((iris.x - centro.x) * -uy + (iris.y - centro.y) * ux) / tamanho
    if (x < 0 || x > 1 || Math.abs(y) > 0.5) return null
    return { x, y, centro }
  }
  const a = olho(33, 133, 159, 145, 468), b = olho(362, 263, 386, 374, 473), nariz = pixel(1)
  if (!a || !b || !nariz || Math.abs(a.x - b.x) > 0.18) return null
  const distancia = Math.hypot(a.centro.x - b.centro.x, a.centro.y - b.centro.y)
  if (distancia < 16) return null
  return { x: media(a.x, b.x), y: media(a.y, b.y),
    hx: (nariz.x - media(a.centro.x, b.centro.x)) / distancia,
    hy: (nariz.y - media(a.centro.y, b.centro.y)) / distancia,
    escala: distancia / largura }
}

export const sinalValido = (s) => Boolean(s && ['x', 'y', 'hx', 'hy', 'escala'].every((campo) => Number.isFinite(s[campo])) && s.escala > 0)
const mediana = (valores) => { const v = [...valores].sort((a, b) => a - b); const m = Math.floor(v.length / 2); return v.length % 2 ? v[m] : media(v[m - 1], v[m]) }

export function criarReferenciaVisual(posicoes, contexto, criadaEm = new Date().toISOString()) {
  const nomes = ['centro', 'esquerda', 'direita', 'cima', 'baixo']
  const centros = {}
  for (const nome of nomes) {
    const amostras = posicoes[nome]
    if (!amostras || amostras.length < 15 || !amostras.every(sinalValido)) throw new Error('Não houve amostras válidas suficientes. Repita com o rosto visível e os olhos abertos.')
    centros[nome] = Object.fromEntries(['x', 'y', 'hx', 'hy', 'escala'].map((campo) => [campo, mediana(amostras.map((s) => s[campo]))]))
    for (const [campo, limite] of [['x', 0.03], ['y', 0.015]]) {
      if (mediana(amostras.map((s) => Math.abs(s[campo] - centros[nome][campo]))) > limite) throw new Error('A referência ficou instável. Mantenha a cabeça confortável e acompanhe o ponto apenas com os olhos.')
    }
  }
  const c = centros.centro
  const xMin = Math.min(centros.esquerda.x, centros.direita.x), xMax = Math.max(centros.esquerda.x, centros.direita.x)
  const yMin = Math.min(centros.cima.y, centros.baixo.y), yMax = Math.max(centros.cima.y, centros.baixo.y)
  if (xMax - xMin < CRITERIOS_VISUAIS.amplitudeMinimaX || yMax - yMin < CRITERIOS_VISUAIS.amplitudeMinimaY || c.x < xMin || c.x > xMax || c.y < yMin || c.y > yMax) {
    throw new Error('Não foi possível distinguir as cinco posições. Maximize a janela, olhe para cada ponto e tente novamente.')
  }
  if (nomes.some((nome) => Math.abs(centros[nome].hx - c.hx) > CRITERIOS_VISUAIS.variacaoCabecaMaxima || Math.abs(centros[nome].hy - c.hy) > CRITERIOS_VISUAIS.variacaoCabecaMaxima)) {
    throw new Error('A posição da cabeça mudou durante a calibração. Repita mantendo a cabeça na mesma posição.')
  }
  const margemX = (xMax - xMin) * CRITERIOS_VISUAIS.margemFaixa, margemY = (yMax - yMin) * CRITERIOS_VISUAIS.margemFaixa
  return { versao: 1, metodo: 'iris-faixa-calibrada-v1', criadaEm, telas: contexto.telas,
    limites: { xMin: xMin - margemX, xMax: xMax + margemX, yMin: yMin - margemY, yMax: yMax + margemY },
    cabeca: { hx: c.hx, hy: c.hy, escala: c.escala } }
}

export function classificarDirecao(sinal, referencia) {
  if (!sinalValido(sinal) || !referencia || referencia.versao !== 1) return 'indisponivel'
  const { cabeca, limites } = referencia
  const escala = sinal.escala / cabeca.escala
  if (Math.abs(sinal.hx - cabeca.hx) > CRITERIOS_VISUAIS.variacaoCabecaMaxima || Math.abs(sinal.hy - cabeca.hy) > CRITERIOS_VISUAIS.variacaoCabecaMaxima || escala < CRITERIOS_VISUAIS.escalaMinima || escala > CRITERIOS_VISUAIS.escalaMaxima) return 'indisponivel'
  return sinal.x >= limites.xMin && sinal.x <= limites.xMax && sinal.y >= limites.yMin && sinal.y <= limites.yMax ? 'compativel' : 'fora'
}
