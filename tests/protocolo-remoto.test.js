import { mock, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { criarProtocoloBase, prepararChecklistIndividual, registrarChecklistIndividual, validarProtocolo } from '../src/protocolo.js'

let usuario, vinculo, registro, erro, consultas
const cliente={auth:{getUser:async()=>({data:{user:usuario}})},from(tabela){
 const filtros=[], builder={
  select(){return builder},eq(c,v){filtros.push([c,v]);return builder},
  insert(dados){builder.tipo='insert';builder.dados=dados;return builder},
  update(dados){builder.tipo='update';builder.dados=dados;return builder},
  async maybeSingle(){
   consultas.push({tabela,filtros,tipo:builder.tipo,dados:builder.dados})
   if(erro)return {error:erro}
   if(tabela==='vinculos')return {data:vinculo}
   if(builder.tipo==='insert'){
    if(registro)return {error:{code:'23505'}}
    registro={...builder.dados,revisao:1};return {data:structuredClone(registro)}
   }
   if(builder.tipo==='update'){
    if(!registro||!filtros.every(([c,v])=>registro[c]===v))return {data:null}
    registro={...registro,...builder.dados,revisao:registro.revisao+1};return {data:structuredClone(registro)}
   }
   return {data:registro?structuredClone(registro):null}
  },
 };return builder
}}
mock.module('../src/supabase.js',{exports:{supabase:cliente}})
const { carregarProtocoloVinculo, carregarChecklistPaciente, salvarProtocoloVinculo, mensagemProtocolo }=await import('../src/protocolo-remoto.js')
const base=[['Sono','Como dormiu?',['Ruim','Regular','Bom']],['Cansaço','Está cansado?',['Pouco','Moderado','Muito']]]
beforeEach(()=>{usuario={id:'paciente-a'};vinculo={id:'vinculo-a',status:'ativo'};registro=null;erro=null;consultas=[]})
test('paciente consulta o vínculo de seu UUID e recebe o protocolo salvo na ordem correta',async()=>{
 const perguntas=criarProtocoloBase(base).reverse();perguntas[0].ativa=false
 registro={vinculo_id:'vinculo-a',revisao:3,perguntas}
 const recebido=await carregarChecklistPaciente(base)
 assert.deepEqual(consultas[0].filtros,[['paciente_id','paciente-a'],['status','ativo']])
 assert.equal(recebido[0].id,'base-1')
 assert.equal(prepararChecklistIndividual(recebido).length,1)
})
test('sem vínculo ou protocolo usa cópia do padrão; falha de consulta não usa padrão silencioso',async()=>{
 vinculo=null
 assert.deepEqual(await carregarChecklistPaciente(base),criarProtocoloBase(base))
 vinculo={id:'vinculo-a',status:'ativo'}
 const padrao=await carregarChecklistPaciente(base);padrao[0].respostas[0]='Mudou'
 assert.equal(base[0][2][0],'Ruim')
 erro={code:'PGRST205'}
 await assert.rejects(()=>carregarChecklistPaciente(base))
 assert.match(mensagemProtocolo(erro),/migração/)
})
test('salva, relê e atualiza protocolo usando revisão anterior',async()=>{
 const p=criarProtocoloBase(base)
 const primeiro=await salvarProtocoloVinculo('vinculo-a',p)
 assert.equal(primeiro.revisao,1)
 p[0].categoria='Descanso'
 const segundo=await salvarProtocoloVinculo('vinculo-a',p,1)
 assert.equal(segundo.revisao,2)
 assert.deepEqual(consultas.at(-1).filtros,[['vinculo_id','vinculo-a'],['revisao',1]])
 assert.equal((await carregarProtocoloVinculo('vinculo-a')).perguntas[0].categoria,'Descanso')
 await assert.rejects(()=>salvarProtocoloVinculo('vinculo-a',p,1),/Recarregue/)
 await assert.rejects(()=>salvarProtocoloVinculo('vinculo-a',p),/Recarregue/)
})
test('sem autenticação não consulta nem salva',async()=>{
 usuario=null
 await assert.rejects(()=>carregarChecklistPaciente(base))
 await assert.rejects(()=>salvarProtocoloVinculo('v',criarProtocoloBase(base)))
 assert.equal(consultas.length,0)
})
test('vínculo inacessível e protocolo corrompido interrompem leitura',async()=>{
 vinculo=null;await assert.rejects(()=>carregarProtocoloVinculo('vinculo-a'),/vínculo/)
 vinculo={id:'vinculo-a',status:'ativo'};registro={revisao:1,perguntas:[{id:'invalida'}]}
 await assert.rejects(()=>carregarChecklistPaciente(base))
})
test('validação protege limites, IDs, opções e descarta campos estranhos',()=>{
 const p=criarProtocoloBase(base);p[0].segredo='não enviar'
 assert.equal(validarProtocolo(p)[0].segredo,undefined)
 for(const alteracao of [q=>{q.categoria=' '},q=>{q.pergunta='x'.repeat(501)},q=>{q.respostas=['a','A','c']},q=>{q.ativa='sim'}]){
  const v=structuredClone(p);alteracao(v[0]);assert.throws(()=>validarProtocolo(v))
 }
 assert.throws(()=>validarProtocolo([p[0],p[0]]))
 const snapshot=registrarChecklistIndividual(prepararChecklistIndividual(p),['Bom','Pouco'])
 p[0].pergunta='Nova pergunta';p[0].respostas[2]='Novo'
 assert.equal(snapshot[0].pergunta,'Como dormiu?')
 assert.equal(snapshot[0].opcoes[2],'Bom')
})
