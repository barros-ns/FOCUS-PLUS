import { supabase } from './supabase.js'

export const erroNoLink = typeof window !== 'undefined' &&
  new URLSearchParams(window.location.hash.slice(1)).has('error')
let recuperacao = false
let contaRecuperacao = null
let aoRecuperar = null
// Inscrição no carregamento do módulo para não perder o retorno do link de e-mail.
// O callback do Auth não executa outras chamadas assíncronas ao próprio Auth.
supabase.auth.onAuthStateChange((evento, sessao) => {
  if (evento === 'PASSWORD_RECOVERY' && sessao?.user) {
    recuperacao = true
    contaRecuperacao = sessao.user.id
    setTimeout(() => aoRecuperar?.(), 0)
  } else if (evento === 'SIGNED_OUT') {
    recuperacao = false
    contaRecuperacao = null
  }
})
export function aoAbrirRecuperacao(callback) {
  aoRecuperar = callback
  if (recuperacao) setTimeout(callback, 0)
}
export async function enviarRecuperacao(email, redirecionamento) {
  if (typeof email !== 'string' || !email.trim()) throw new Error('Informe seu e-mail.')
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: redirecionamento })
  if (error) throw error
}
export async function enviarTrocaSenha(redirecionamento) {
  const { data, error } = await supabase.auth.getUser()
  if (error) throw error
  if (!data?.user?.email) throw new Error('Entre novamente para alterar sua senha.')
  await enviarRecuperacao(data.user.email, redirecionamento)
}
export async function definirNovaSenha(senha) {
  if (!recuperacao) throw new Error('Abra o link enviado ao seu e-mail para definir uma nova senha.')
  if (typeof senha !== 'string' || senha.length < 8) throw new Error('Use uma senha de pelo menos 8 caracteres.')
  const { data, error } = await supabase.auth.getUser()
  if (error) throw error
  if (!data?.user || data.user.id !== contaRecuperacao) throw new Error('O link não está mais disponível. Solicite outro e-mail de recuperação.')
  const { error: erroSenha } = await supabase.auth.updateUser({ password: senha })
  if (erroSenha) throw erroSenha
  recuperacao = false
  contaRecuperacao = null
}
export function mensagemSeguranca(erro) {
  if (erro?.status === 429 || erro?.code === 'over_email_send_rate_limit') return 'Aguarde um pouco antes de solicitar outro e-mail.'
  if (['otp_expired', 'session_not_found', 'refresh_token_not_found', 'reauthentication_needed'].includes(erro?.code)) return 'O link expirou ou a sessão precisa ser renovada. Solicite outro e-mail de recuperação.'
  if (erro?.code === 'weak_password') return 'A senha não atende às regras de segurança configuradas. Use uma senha mais forte.'
  if (erro?.code === 'same_password') return 'Escolha uma senha diferente da atual.'
  if (erro?.message === 'Failed to fetch') return 'Não foi possível acessar o serviço. Confira sua conexão e tente novamente.'
  return erro?.message || 'Não foi possível concluir. Tente novamente.'
}
