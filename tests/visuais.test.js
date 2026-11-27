import test from 'node:test'
import assert from 'node:assert/strict'
import { extrairSinaisVisuais, criarReferenciaVisual, classificarDirecao } from '../src/sinais-visuais.js'
import { criarObservacaoVisual } from '../src/observacao-visual.js'
import { consolidarIndicadoresRelatorio } from '../src/relatorios.js'

const sinal = (x=.5,y=0) => ({ x,y,hx:0,hy:.45,escala:.2 })
function posicoes() {
  return Object.fromEntries(Object.entries({ centro:sinal(), esquerda:sinal(.4), direita:sinal(.6), cima:sinal(.5,-.03), baixo:sinal(.5,.03) })
    .map(([k,v])=>[k,Array.from({length:20},()=>({...v}))]))
}
function pontos() {
  const p=Array.from({length:478},()=>({x:.5,y:.5}))
  for(const [id,x,y] of [[33,.35,.4],[133,.45,.4],[159,.4,.38],[145,.4,.42],[468,.4,.4],[362,.55,.4],[263,.65,.4],[386,.6,.38],[374,.6,.42],[473,.6,.4],[1,.5,.52]]) p[id]={x,y}
  return p
}
test('geometria respeita proporção e rejeita olhos fechados, landmarks ausentes e inválidos',()=>{
  const s=extrairSinaisVisuais(pontos(),640,480)
  assert.ok(Math.abs(s.x-.5)<1e-9)
  assert.ok(Math.abs(s.hy-.45)<1e-9)
  assert.equal(extrairSinaisVisuais([],640,480),null)
  const p=pontos();p[159]=p[145]
  assert.equal(extrairSinaisVisuais(p,640,480),null)
  p[468]={x:NaN,y:.4}
  assert.equal(extrairSinaisVisuais(p,640,480),null)
})
test('calibração aceita cinco alvos distintos e classifica sem interpretar atenção',()=>{
  const r=criarReferenciaVisual(posicoes(),{telas:'2'},'2026-11-26T12:00:00Z')
  assert.equal(r.telas,'2')
  assert.equal(classificarDirecao(sinal(),r),'compativel')
  assert.equal(classificarDirecao(sinal(.8),r),'fora')
  assert.equal(classificarDirecao({...sinal(),hx:.3},r),'indisponivel')
  assert.equal(classificarDirecao({...sinal(),escala:.4},r),'indisponivel')
  assert.equal(classificarDirecao(null,r),'indisponivel')
  assert.equal(classificarDirecao(sinal(),null),'indisponivel')
  assert.equal(JSON.stringify(r).includes('dispositivo'),false)
})
test('calibração rejeita foto estática, poucas amostras, instabilidade e movimento da cabeça',()=>{
  const estaticas=Object.fromEntries(Object.keys(posicoes()).map(k=>[k,Array.from({length:20},()=>sinal())]))
  assert.throws(()=>criarReferenciaVisual(estaticas,{}),/distinguir/)
  const poucas=posicoes();poucas.centro=[]
  assert.throws(()=>criarReferenciaVisual(poucas,{}),/suficientes/)
  const instaveis=posicoes();instaveis.centro.forEach((s,i)=>{s.x=i%2?.4:.6})
  assert.throws(()=>criarReferenciaVisual(instaveis,{}),/instável/)
  const moveu=posicoes();moveu.baixo.forEach(s=>{s.hx=.3})
  assert.throws(()=>criarReferenciaVisual(moveu,{}),/cabeça/)
})
function enviar(o,t,rosto=true,direcao='indisponivel',agora=t) { return o.registrar({instanteMs:t,rostoDetectado:rosto,direcao},agora) }
test('sem observação não fabrica zeros e sem calibração mantém direção não medida',()=>{
  const o=criarObservacaoVisual()
  assert.equal(o.obterIndicadores().saidasEnquadramento,null)
  enviar(o,0);enviar(o,500)
  const r=o.obterIndicadores()
  assert.equal(r.tempoObservadoMs,500)
  assert.equal(r.saidasEnquadramento,0)
  assert.equal(r.percentualOlharTela,null)
  assert.equal(r.observacao.tempoComRostoMs,500)
})
test('período sem rosto exige 2 segundos contínuos e conta uma vez por episódio',()=>{
  const o=criarObservacaoVisual()
  for(let t=0;t<=4000;t+=500) enviar(o,t,false)
  assert.equal(o.obterIndicadores().saidasEnquadramento,1)
  enviar(o,4500,true)
  for(let t=5000;t<=7000;t+=500) enviar(o,t,false)
  assert.equal(o.obterIndicadores().saidasEnquadramento,2)
  assert.equal(o.obterIndicadores().observacao.tempoSemRostoMs,6500)
})
test('lacunas, pausas e frames atrasados não viram tempo observado nem períodos sem rosto',()=>{
  const o=criarObservacaoVisual()
  enviar(o,0,false);enviar(o,500,false)
  o.suspender()
  enviar(o,5000,false);enviar(o,5500,false)
  enviar(o,8000,false);enviar(o,8500,false)
  assert.equal(enviar(o,9000,false,'indisponivel',11000),false)
  enviar(o,12000,false)
  assert.equal(o.obterIndicadores().tempoObservadoMs,1500)
  assert.equal(o.obterIndicadores().saidasEnquadramento,0)
})
test('percentual usa apenas intervalos com direção válida e salva critérios e referência sem landmarks',()=>{
  const o=criarObservacaoVisual()
  enviar(o,0,true,'compativel');enviar(o,500,true,'compativel');enviar(o,1000,true,'fora');enviar(o,1500,true,'fora')
  enviar(o,2000,true);enviar(o,2500,true)
  const ref=criarReferenciaVisual(posicoes(),{telas:'1'})
  const r=o.obterIndicadores(ref)
  assert.equal(r.tempoObservadoMs,2500)
  assert.equal(r.observacao.tempoDirecaoValidaMs,1500)
  assert.ok(Math.abs(r.percentualOlharTela-1000*100/1500)<1e-9)
  assert.equal(r.observacao.criterios.ausenciaMinimaMs,2000)
  assert.deepEqual(r.observacao.referencia,ref)
  ref.limites.xMin=-99
  assert.notEqual(r.observacao.referencia.limites.xMin,-99)
  assert.equal(JSON.stringify(r).includes('pontos'),false)
})
test('relatório pondera por direção válida, preserva legado e consolida presença',()=>{
  const sessoes=[
    {indicadoresVisuais:{tempoObservadoMs:10000,percentualOlharTela:100,saidasEnquadramento:1,observacao:{versao:1,tempoDirecaoValidaMs:1000,tempoComRostoMs:8000,tempoSemRostoMs:2000}}},
    {indicadoresVisuais:{tempoObservadoMs:3000,percentualOlharTela:0,saidasEnquadramento:0}},
  ]
  const r=consolidarIndicadoresRelatorio(sessoes)
  assert.equal(r.percentualOlharTela,25)
  assert.equal(r.tempoObservadoMs,13000)
  assert.equal(r.observacao.tempoSemRostoMs,2000)
  assert.equal(r.saidasEnquadramento,1)
})

test('frames repetidos e fora de ordem não voltam o relógio nem aumentam os totais',()=>{
  const o=criarObservacaoVisual()
  enviar(o,1000);enviar(o,1500)
  assert.equal(enviar(o,1400),false)
  assert.equal(enviar(o,1500),false)
  enviar(o,2000)
  assert.equal(o.obterIndicadores().tempoObservadoMs,1000)
})
