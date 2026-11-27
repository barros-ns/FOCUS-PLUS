import { listarSessoesRelatorios } from './relatorios.js'

export const NIVEIS_ATENCAO = ['Baixa', 'Moderada', 'Alta']
const formato = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })

// Frequências de respostas categóricas. Não converte níveis em notas numéricas.
export function resumirAtencao(sessoes) {
  const contagens = { Baixa: 0, Moderada: 0, Alta: 0 }
  let ignorados = 0
  for (const sessao of sessoes) {
    for (const checkin of Array.isArray(sessao.checkins) ? sessao.checkins : []) {
      const nivel = checkin?.atencao
      if (NIVEIS_ATENCAO.includes(nivel)) contagens[nivel]++
      else ignorados++
    }
  }
  const total = Object.values(contagens).reduce((a,b) => a + b, 0)
  const maior = Math.max(...Object.values(contagens))
  const predominantes = total ? NIVEIS_ATENCAO.filter((nivel) => contagens[nivel] === maior) : []
  return {
    contagens, total, ignorados,
    percentuais: Object.fromEntries(NIVEIS_ATENCAO.map((n) => [n, total ? contagens[n] * 100 / total : null])),
    predominante: !total ? 'Sem registros' : predominantes.length === 1 ? predominantes[0] : 'Empate: ' + predominantes.join(' e '),
  }
}
export function descreverAtencao(resumo) {
  const distribuicao = resumo.total
    ? NIVEIS_ATENCAO.map((n) => n + ': ' + resumo.contagens[n] + ' (' + formato.format(resumo.percentuais[n]) + '%)').join(' · ') + ' · Total válido: ' + resumo.total + '.'
    : 'Sem check-ins de atenção válidos.'
  return distribuicao + (resumo.ignorados ? ' ' + resumo.ignorados + ' resposta(s) sem nível reconhecido, fora dos percentuais.' : '')
}
export function agruparAtencaoMensal(semanas, quantidadeMeses, hoje = new Date()) {
  const sessoes = listarSessoesRelatorios(semanas)
  const rotulo = new Intl.DateTimeFormat('pt-BR', { month: 'short', year: '2-digit' })
  return Array.from({ length: quantidadeMeses }, (_,indice) => {
    const data = new Date(hoje.getFullYear(), hoje.getMonth() - quantidadeMeses + 1 + indice, 1)
    const filtradas = sessoes.filter((s) => s.data.getFullYear() === data.getFullYear() && s.data.getMonth() === data.getMonth())
    return { rotulo: rotulo.format(data).replace('.', ''), sessoes: filtradas.length, ...resumirAtencao(filtradas) }
  })
}

export function desenharDistribuicaoMensal(svg, meses) {
  svg.replaceChildren()
  const cores = { Baixa: '#8d7970', Moderada: '#b39a57', Alta: '#4f8077' }
  function adicionar(tag, atributos, texto) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag)
    for (const [nome,valor] of Object.entries(atributos)) el.setAttribute(nome, valor)
    if (texto !== undefined) el.textContent = texto
    svg.append(el); return el
  }
  adicionar('title', { id: 'titulo-grafico-evolucao-atencao' }, 'Distribuição mensal da atenção informada nos check-ins')
  adicionar('desc', { id: 'descricao-grafico-evolucao-atencao' }, meses.map((m) => m.rotulo + ': ' + descreverAtencao(m)).join(' '))
  adicionar('text', { x:55,y:22,fill:'currentColor','font-size':12 }, 'Check-ins válidos (%)')
  for (const valor of [0,25,50,75,100]) {
    const y = 225 - valor * 1.8
    adicionar('line', { x1:55,x2:615,y1:y,y2:y,stroke:'currentColor',opacity:'.18' })
    adicionar('text', { x:44,y:y+4,fill:'currentColor','font-size':12,'text-anchor':'end' }, valor + '%')
  }
  const largura = Math.min(64, 460 / meses.length)
  meses.forEach((mes,i) => {
    const x = 55 + (i + .5) * 560 / meses.length
    adicionar('text', { x,y:253,fill:'currentColor','font-size':12,'text-anchor':'middle' }, mes.rotulo)
    if (!mes.total) {
      adicionar('rect', { x:x-largura/2,y:45,width:largura,height:180,fill:'none',stroke:'currentColor','stroke-dasharray':'3 4',opacity:'.3' })
      adicionar('text', { x,y:140,fill:'currentColor','font-size':10,'text-anchor':'middle' }, 'Sem registros')
      return
    }
    let acumulado = 0
    for (const nivel of NIVEIS_ATENCAO) {
      const percentual = mes.percentuais[nivel]
      if (!mes.contagens[nivel]) continue
      const barra = adicionar('rect', { x:x-largura/2,y:225-(acumulado+percentual)*1.8,width:largura,height:percentual*1.8,fill:cores[nivel] })
      const dica = document.createElementNS('http://www.w3.org/2000/svg', 'title')
      dica.textContent = mes.rotulo + ' · ' + nivel + ': ' + mes.contagens[nivel] + ' de ' + mes.total + ' (' + formato.format(percentual) + '%)'
      barra.append(dica); acumulado += percentual
    }
    adicionar('text', { x,y:34,fill:'currentColor','font-size':11,'text-anchor':'middle' }, 'n=' + mes.total)
  })
}
