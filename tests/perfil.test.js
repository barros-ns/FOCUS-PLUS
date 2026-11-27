import { test, beforeEach, mock } from 'node:test'
import assert from 'node:assert/strict'

let usuario, registros, erroUpdate, erroEmail, erroUpload, consultas, remocoes, payloadEmail
const chamadasRpc = []
let erroRpc = null
const cliente = {
  rpc(nome, parametros) {
    chamadasRpc.push({ nome, parametros })
    return { single: async () => ({ data: { id: usuario?.id, ...parametros }, error: erroRpc }) }
  },
  auth: {
    getUser: async () => ({ data: { user: usuario }, error: null }),
    updateUser: async (dados) => {
      payloadEmail = dados
      return { data: { user: { ...usuario, new_email: dados.email } }, error: erroEmail }
    },
  },
  from(tabela) {
    const consulta = { tabela, alteracoes: null, id: null }
    consultas.push(consulta)
    const builder = {
      select: () => builder,
      update: (dados) => { consulta.alteracoes = dados; return builder },
      eq: (campo, valor) => { assert.equal(campo, tabela === 'sessoes' ? 'paciente_id' : 'id'); consulta.id = valor; return builder },
      order: (campo, ordem) => { consulta.ordem = { campo, ...ordem }; return builder },
      limit: (valor) => { consulta.limite = valor; return builder },
      maybeSingle: async () => ({ data: null, error: null }),
      single: async () => {
        const erro = consulta.alteracoes && erroUpdate
        if (erro) return { data: null, error: erro }
        const registro = registros.get(consulta.id)
        if (!registro) return { data: null, error: new Error('Sem permissão ou perfil ausente') }
        Object.assign(registro, consulta.alteracoes)
        return { data: { ...registro }, error: null }
      },
    }
    return builder
  },
  storage: { from: () => ({
    upload: async () => ({ error: erroUpload }),
    remove: async (caminhos) => { remocoes.push(...caminhos); return { error: null } },
    createSignedUrl: async (caminho) => ({ data: { signedUrl: 'https://foto.test/' + caminho }, error: null }),
  }) },
}
mock.module('../src/supabase.js', { exports: { supabase: cliente } })
const { carregarPerfil, atualizarPerfil, atualizarFoto } = await import('../src/perfil.js')
beforeEach(() => {
  chamadasRpc.length = 0; erroRpc = null
  usuario = { id: 'paciente-a', email: 'a@example.com' }
  registros = new Map([
    ['paciente-a', { id: 'paciente-a', nome: 'Ana', tipo: 'paciente' }],
    ['paciente-b', { id: 'paciente-b', nome: 'Bruno', tipo: 'paciente' }],
  ])
  erroUpdate = erroEmail = erroUpload = null
  consultas = []; remocoes = []; payloadEmail = null
})
const dados = { nome: ' Ana Silva ', telefone: ' 11999999999 ', nascimento: '2000-01-02', email: 'a@example.com' }

test('carrega o perfil pelo UUID do Auth e obtém o e-mail do Auth', async () => {
  const perfil = await carregarPerfil()
  assert.equal(perfil.nome, 'Ana')
  assert.equal(perfil.email, 'a@example.com')
  assert.equal(consultas[0].id, usuario.id)
})
test('salva campos permitidos e os recarrega sem alterar outro paciente', async () => {
  await atualizarPerfil({ ...dados, id: 'paciente-b', tipo: 'profissional' })
  assert.equal((await carregarPerfil()).nome, 'Ana Silva')
  assert.equal(registros.get('paciente-b').nome, 'Bruno')
  assert.deepEqual(consultas[0].alteracoes, { nome: 'Ana Silva', telefone: '11999999999', nascimento: '2000-01-02' })
})
test('uma segunda conta carrega seus próprios dados', async () => {
  await atualizarPerfil(dados)
  usuario = { id: 'paciente-b', email: 'b@example.com' }
  assert.equal((await carregarPerfil()).nome, 'Bruno')
})
test('nega consulta e edição quando não há usuário autenticado', async () => {
  usuario = null
  await assert.rejects(carregarPerfil)
  await assert.rejects(() => atualizarPerfil(dados))
  assert.equal(consultas.length, 0)
})
test('erro do banco interrompe a edição antes de alterar o e-mail', async () => {
  erroUpdate = new Error('RLS bloqueou')
  await assert.rejects(() => atualizarPerfil({ ...dados, email: 'novo@example.com' }))
  assert.equal(payloadEmail, null)
})
test('e-mail pendente mantém o endereço confirmado na interface', async () => {
  const resultado = await atualizarPerfil({ ...dados, email: 'novo@example.com' })
  assert.equal(resultado.perfil.email, 'a@example.com')
  assert.equal(resultado.perfil.emailPendente, 'novo@example.com')
})
test('falha na alteração de e-mail informa que dados pessoais já foram salvos', async () => {
  erroEmail = new Error('Limite de e-mails')
  const resultado = await atualizarPerfil({ ...dados, email: 'novo@example.com' })
  assert.match(resultado.avisoEmail, /dados pessoais foram salvos/)
  assert.equal(resultado.perfil.nome, 'Ana Silva')
})
test('foto é salva na pasta do próprio usuário e ligada ao perfil', async () => {
  const perfil = await atualizarFoto({ type: 'image/png', size: 100 })
  assert.match(perfil.foto_path, /^paciente-a\/.*\.png$/)
  assert.ok(perfil.fotoUrl)
})
test('foto inválida não faz upload nem atualiza o perfil', async () => {
  await assert.rejects(() => atualizarFoto({ type: 'image/svg+xml', size: 100 }))
  await assert.rejects(() => atualizarFoto({ type: 'image/png', size: 3 * 1024 * 1024 }))
  assert.equal(consultas.length, 0)
})
test('upload sem atualização do perfil remove o arquivo incompleto', async () => {
  erroUpdate = new Error('Sem permissão')
  await assert.rejects(() => atualizarFoto({ type: 'image/png', size: 100 }))
  assert.equal(remocoes.length, 1)
})

const { buscarUltimaSessaoPaciente } = await import('../src/registros.js')
test('última sessão usa o paciente autenticado e limita a consulta ao registro mais recente', async () => {
  assert.equal(await buscarUltimaSessaoPaciente(), null)
  assert.deepEqual(consultas[0], {
    tabela: 'sessoes', alteracoes: null, id: 'paciente-a',
    ordem: { campo: 'inicio', ascending: false }, limite: 1,
  })
})
test('última sessão exige autenticação antes de consultar o banco', async () => {
  usuario = null
  await assert.rejects(buscarUltimaSessaoPaciente)
  assert.equal(consultas.length, 0)
})

const { destinoInicialPaciente, registrarConsentimentoCamera, salvarConfiguracaoTelas } = await import('../src/configuracao-inicial.js')
test('primeiro acesso inicia nos termos e acesso concluído vai direto ao início', () => {
  assert.equal(destinoInicialPaciente({}), 'termos')
  assert.equal(destinoInicialPaciente({ consentimento_camera: true }), 'monitoramento')
  assert.equal(destinoInicialPaciente({ onboarding_concluido_em: '2026-11-26', consentimento_camera: true }), 'inicio')
})
test('revogar consentimento não obriga repetir configuração já concluída', () => {
  assert.equal(destinoInicialPaciente({ onboarding_concluido_em: '2026-11-26', consentimento_camera: false }), 'inicio')
})
test('conclusão envia a escolha das telas e pede gravação do primeiro acesso', async () => {
  await salvarConfiguracaoTelas('3+', true)
  assert.deepEqual(chamadasRpc[0], { nome: 'salvar_configuracao_telas', parametros: { p_quantidade: '3+', p_concluir: true } })
})
test('alterar telas depois não marca o primeiro acesso como concluído', async () => {
  await salvarConfiguracaoTelas('2')
  assert.equal(chamadasRpc[0].parametros.p_concluir, false)
})
test('consentimento é explícito e erros de gravação são propagados', async () => {
  await assert.rejects(() => registrarConsentimentoCamera('sim'))
  assert.equal(chamadasRpc.length, 0)
  await registrarConsentimentoCamera(false)
  assert.equal(chamadasRpc[0].parametros.p_autorizar, false)
  erroRpc = new Error('Sem conexão')
  await assert.rejects(() => registrarConsentimentoCamera(true))
  await assert.rejects(() => salvarConfiguracaoTelas('1', true))
})
test('quantidade inválida não chega ao banco', async () => {
  await assert.rejects(() => salvarConfiguracaoTelas('4'))
  assert.equal(chamadasRpc.length, 0)
})
test('conta profissional salva profissão e registro sem alterar tipo ou nascimento', async () => {
  const resultado = await atualizarPerfil({ nome: 'Aline', email: 'a@example.com', telefone: '', profissao: ' Psicóloga ', tipoRegistro: ' CRP ', numeroRegistro: ' 1234 ', tipo: 'profissional' })
  assert.deepEqual(consultas[0].alteracoes, { nome: 'Aline', telefone: null, profissao: 'Psicóloga', tipo_registro: 'CRP', numero_registro: '1234' })
  assert.equal(resultado.perfil.profissao, 'Psicóloga')
})
test('registro profissional incompleto é rejeitado antes de gravar', async () => {
  await assert.rejects(() => atualizarPerfil({ nome: 'Aline', email: 'a@example.com', telefone: '', profissao: 'Psicóloga', tipoRegistro: 'CRP', numeroRegistro: '' }))
  assert.equal(consultas.length, 0)
})
