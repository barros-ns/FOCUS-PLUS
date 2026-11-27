import { supabase } from './supabase.js'

export function destinoInicialPaciente(perfil) {
  if (perfil.onboarding_concluido_em) return 'inicio'
  return perfil.consentimento_camera === true ? 'monitoramento' : 'termos'
}

// O banco registra a versão e o horário do consentimento e valida a identidade.
export async function registrarConsentimentoCamera(autorizar) {
  if (typeof autorizar !== 'boolean') throw new Error('Consentimento inválido.')
  const { data, error } = await supabase.rpc('registrar_consentimento_camera', { p_autorizar: autorizar }).single()
  if (error) throw error
  return data
}

export async function salvarConfiguracaoTelas(quantidade, concluir = false) {
  if (!['1', '2', '3+'].includes(quantidade)) throw new Error('Selecione a quantidade de telas.')
  const { data, error } = await supabase.rpc('salvar_configuracao_telas', {
    p_quantidade: quantidade, p_concluir: concluir,
  }).single()
  if (error) throw error
  return data
}
