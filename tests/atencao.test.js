import test from 'node:test'
import assert from 'node:assert/strict'
import { resumirAtencao, descreverAtencao, agruparAtencaoMensal } from '../src/atencao.js'

test('conta níveis dos check-ins, distingue empate e ignora notas numéricas e checklist', () => {
  const resumo = resumirAtencao([{ atencaoMedia: 9, checklist: [{ categoria: 'Atenção', resposta: 'Alto' }],
    checkins: [{atencao:'Alta'}, {atencao:'Moderada'}, {atencao:'Alta'}, {atencao:8}, null] }])
  assert.equal(resumo.predominante,'Alta')
  assert.equal(resumo.total,3)
  assert.equal(resumo.ignorados,2)
  assert.equal(resumo.contagens.Baixa,0)
  assert.ok(Math.abs(resumo.percentuais.Alta - 200/3)<1e-9)
  assert.equal(resumirAtencao([{checkins:[{atencao:'Baixa'},{atencao:'Alta'}]}]).predominante,'Empate: Baixa e Alta')
  assert.match(descreverAtencao(resumo),/fora dos percentuais/)
})
test('sem respostas não fabrica nível, percentual ou pontuação zero', () => {
  for (const sessoes of [[], [{checkins:2}], [{checkins:[{atencao:10}]}]]) {
    const r=resumirAtencao(sessoes)
    assert.equal(r.predominante,'Sem registros')
    assert.equal(r.total,0)
    assert.equal(r.percentuais.Baixa,null)
  }
})
test('evolução agrupa pela data inicial da sessão e preserva meses sem check-ins', () => {
  const semanas=[{inicio:new Date(2026,9,26),sessoes:[
    {dia:4,checkins:[{atencao:'Baixa'}]}, // 30/10
    {dia:6,checkins:[{atencao:'Alta'},{atencao:'Alta'}]}, // 01/11
  ]}]
  const meses=agruparAtencaoMensal(semanas,3,new Date(2026,10,26))
  assert.equal(meses[0].sessoes,0)
  assert.equal(meses[0].percentuais.Alta,null)
  assert.equal(meses[1].contagens.Baixa,1)
  assert.equal(meses[2].sessoes,1)
  assert.equal(meses[2].percentuais.Alta,100)
})
