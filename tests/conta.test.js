import { beforeEach, mock, test } from 'node:test'
import assert from 'node:assert/strict'
let eventoAuth, usuario, falha, chamadas, tabelas
const cliente={auth:{
 onAuthStateChange(callback){eventoAuth=callback;return {data:{subscription:{unsubscribe(){}}}}},
 getUser:async()=>({data:{user:usuario}}),
 resetPasswordForEmail:async(email,opcoes)=>{chamadas.push({email,opcoes});return {error:falha}},
 updateUser:async(dados)=>{chamadas.push(dados);return {error:falha}},
},from(tabela){
 const filtros=[]
 const query={select(){return query},eq(c,v){filtros.push([c,v]);return query},order(){return query},
  async single(){return consultar(true)},async maybeSingle(){return consultar(true)},async range(){return consultar(false)}}
 function consultar(unica){chamadas.push({tabela,filtros});const linhas=(tabelas[tabela]||[]).filter(r=>filtros.every(([c,v])=>r[c]===v));return {data:unica?linhas[0]??null:linhas,error:falha}}
 return query
}}
mock.module('../src/supabase.js',{exports:{supabase:cliente}})
const {enviarRecuperacao,enviarTrocaSenha,definirNovaSenha}=await import('../src/seguranca.js')
const {exportarDadosPaciente}=await import('../src/exportacao.js')
beforeEach(()=>{
 usuario={id:'pac-a',email:'a@example.com',created_at:'2026-01-01',access_token:'não-exportar',user_metadata:{privado:'não-exportar'}}
 falha=null;chamadas=[]
 tabelas={perfis:[{id:'pac-a',tipo:'paciente',nome:'Paciente A'}],sessoes:[{id:'s-a',paciente_id:'pac-a'},{id:'s-b',paciente_id:'pac-b'}],vinculos:[{id:'v-a',paciente_id:'pac-a',status:'ativo'}],protocolos_checklist:[{vinculo_id:'v-a',perguntas:[]}]}
 eventoAuth('SIGNED_OUT',null)
})
test('envia link, exige recuperação válida e confirma senha somente após retorno sem erro',async()=>{
 await enviarRecuperacao(' a@example.com ','https://app.example.com/')
 assert.deepEqual(chamadas[0],{email:'a@example.com',opcoes:{redirectTo:'https://app.example.com/'}})
 await enviarTrocaSenha('https://app.example.com/')
 await assert.rejects(()=>definirNovaSenha('senha-de-teste'),/link/)
 eventoAuth('PASSWORD_RECOVERY',{user:usuario})
 falha={code:'weak_password',message:'Senha fraca'}
 await assert.rejects(()=>definirNovaSenha('senha-de-teste'))
 falha=null
 await definirNovaSenha('senha-de-teste')
 assert.deepEqual(chamadas.at(-1),{password:'senha-de-teste'})
 await assert.rejects(()=>definirNovaSenha('outra-senha'),/link/)
})
test('exporta apenas os dados da conta autenticada, sem tokens ou notas privadas',async()=>{
 const dados=await exportarDadosPaciente()
 assert.deepEqual(dados.sessoes.map(s=>s.id),['s-a'])
 assert.equal(dados.protocolo_atual.vinculo_id,'v-a')
 assert.equal(dados.conta.email,'a@example.com')
 assert.equal(JSON.stringify(dados).includes('não-exportar'),false)
 assert.equal(chamadas.some(c=>c.tabela==='anotacoes_profissional'),false)
 assert.ok(chamadas.filter(c=>['sessoes','vinculos'].includes(c.tabela)).every(c=>c.filtros.some(([k,v])=>k==='paciente_id'&&v==='pac-a')))
})
test('falhas, ausência de login e conta profissional impedem exportação parcial ou indevida',async()=>{
 falha={message:'Sem conexão'}
 await assert.rejects(exportarDadosPaciente)
 falha=null;usuario=null
 await assert.rejects(exportarDadosPaciente,/Entre novamente/)
 await assert.rejects(()=>enviarTrocaSenha('https://app.example.com/'))
 usuario={id:'pac-a',email:'a@example.com'};tabelas.perfis[0].tipo='profissional'
 await assert.rejects(exportarDadosPaciente,/paciente/)
})
