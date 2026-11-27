import { supabase } from './supabase.js'

// A identidade vem do Auth. O formulário nunca escolhe qual pessoa será alterada.
async function usuarioAtual() {
  const { data, error } = await supabase.auth.getUser()
  if (error) throw error
  if (!data.user) throw new Error('Entre novamente para acessar sua conta.')
  return data.user
}

async function incluirFoto(perfil, usuario) {
  const conta = { ...perfil, email: usuario.email ?? '', emailPendente: usuario.new_email ?? null, fotoUrl: null }
  if (perfil.foto_path) {
    const { data, error } = await supabase.storage.from('fotos-perfil').createSignedUrl(perfil.foto_path, 86400)
    if (!error) conta.fotoUrl = data.signedUrl
    else conta.avisoFoto = 'Não foi possível carregar a foto. Tente entrar novamente.'
  }
  return conta
}

export async function carregarPerfil() {
  const usuario = await usuarioAtual()
  const { data, error } = await supabase.from('perfis').select('*').eq('id', usuario.id).single()
  if (error) throw error
  return incluirFoto(data, usuario)
}

export async function atualizarPerfil(dados) {
  const nome = dados.nome.trim()
  const telefone = dados.telefone.trim()
  if (!nome || nome.length > 150) throw new Error('Informe um nome com até 150 caracteres.')
  if (telefone.length > 30) throw new Error('Informe um telefone com até 30 caracteres.')
  const campos = { nome, telefone: telefone || null }
  if (Object.hasOwn(dados, 'nascimento')) campos.nascimento = dados.nascimento || null
  if (Object.hasOwn(dados, 'profissao')) {
    const profissao = dados.profissao.trim()
    const tipoRegistro = dados.tipoRegistro.trim()
    const numeroRegistro = dados.numeroRegistro.trim()
    if (Boolean(tipoRegistro) !== Boolean(numeroRegistro)) throw new Error('Preencha o tipo e o número do registro.')
    if (profissao.length > 100 || tipoRegistro.length > 30 || numeroRegistro.length > 50) throw new Error('Confira o tamanho dos dados profissionais.')
    Object.assign(campos, { profissao: profissao || null, tipo_registro: tipoRegistro || null, numero_registro: numeroRegistro || null })
  }
  const usuario = await usuarioAtual()
  // Envie apenas os campos editáveis. Tipo e ID continuam controlados pelo banco.
  const { data, error } = await supabase.from('perfis')
    .update(campos)
    .eq('id', usuario.id).select('*').single()
  if (error) throw error

  let contaAuth = usuario
  let avisoEmail = ''
  if (dados.email.trim().toLowerCase() !== usuario.email?.toLowerCase()) {
    const { data: resultado, error: erroEmail } = await supabase.auth.updateUser({ email: dados.email.trim() })
    if (erroEmail) avisoEmail = 'Os dados pessoais foram salvos, mas a alteração do e-mail falhou. Tente editar o e-mail novamente.'
    else contaAuth = resultado.user
  }
  return { perfil: await incluirFoto(data, contaAuth), avisoEmail }
}

export async function atualizarFoto(arquivo) {
  const extensoes = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }
  const extensao = extensoes[arquivo.type]
  if (!extensao || arquivo.size > 2 * 1024 * 1024) {
    throw new Error('Escolha uma imagem JPEG, PNG ou WebP de até 2 MB.')
  }
  const usuario = await usuarioAtual()
  const pasta = supabase.storage.from('fotos-perfil')
  const caminho = usuario.id + '/' + crypto.randomUUID() + '.' + extensao
  const { error: erroUpload } = await pasta.upload(caminho, arquivo, { contentType: arquivo.type, upsert: false })
  if (erroUpload) throw erroUpload
  const { data, error } = await supabase.from('perfis').update({ foto_path: caminho })
    .eq('id', usuario.id).select('*').single()
  if (error) {
    await pasta.remove([caminho])
    throw error
  }
  return incluirFoto(data, usuario)
}
