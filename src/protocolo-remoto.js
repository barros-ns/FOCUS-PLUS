import { supabase } from './supabase.js'
import { criarProtocoloBase, validarProtocolo } from './protocolo.js'

const COLUNAS = 'vinculo_id,perguntas,revisao,atualizado_em'
async function identidade() {
  const { data, error } = await supabase.auth.getUser()
  if (error) throw error
  if (!data?.user) throw new Error('Entre novamente para acessar o checklist.')
  return data.user.id
}
function normalizar(registro) {
  if (!registro) return null
  if (!Number.isInteger(registro.revisao) || registro.revisao < 1) throw new Error('O protocolo recebido é inválido. Peça ao profissional para conferir a configuração.')
  return { ...registro, perguntas: validarProtocolo(registro.perguntas) }
}
export async function carregarProtocoloVinculo(vinculoId) {
  await identidade()
  const { data: vinculo, error: erroVinculo } = await supabase.from('vinculos').select('id,status')
    .eq('id', vinculoId).eq('status', 'ativo').maybeSingle()
  if (erroVinculo) throw erroVinculo
  if (!vinculo) throw new Error('O vínculo não está ativo ou não está disponível para esta conta.')
  const { data, error } = await supabase.from('protocolos_checklist').select(COLUNAS).eq('vinculo_id', vinculoId).maybeSingle()
  if (error) throw error
  return normalizar(data)
}
export async function carregarChecklistPaciente(base) {
  const pacienteId = await identidade()
  const { data: vinculo, error } = await supabase.from('vinculos').select('id,status')
    .eq('paciente_id', pacienteId).eq('status', 'ativo').maybeSingle()
  if (error) throw error
  // Sem vínculo ativo usa o padrão. Erros de rede/banco nunca viram padrão silenciosamente.
  if (!vinculo) return criarProtocoloBase(base)
  const registro = await carregarProtocoloVinculo(vinculo.id)
  return registro ? registro.perguntas : criarProtocoloBase(base)
}
export async function salvarProtocoloVinculo(vinculoId, perguntas, revisao = null) {
  await identidade()
  const validas = validarProtocolo(perguntas)
  let consulta
  if (revisao === null) {
    consulta = supabase.from('protocolos_checklist').insert({ vinculo_id: vinculoId, perguntas: validas })
  } else {
    if (!Number.isInteger(revisao) || revisao < 1) throw new Error('Revisão do protocolo inválida.')
    consulta = supabase.from('protocolos_checklist').update({ perguntas: validas }).eq('vinculo_id', vinculoId).eq('revisao', revisao)
  }
  const { data, error } = await consulta.select(COLUNAS).maybeSingle()
  if (error?.code === '23505' || (!error && !data)) {
    throw new Error('O protocolo mudou ou o vínculo foi removido. Recarregue o protocolo antes de editar novamente.')
  }
  if (error) throw error
  return normalizar(data)
}
export function mensagemProtocolo(erro) {
  if (['42P01', 'PGRST205', 'PGRST204'].includes(erro?.code)) return 'O checklist individual ainda precisa da migração protocolos_checklist no Supabase. Confira o README.'
  if (erro?.code === '42501') return 'Esta conta não tem permissão para alterar o protocolo. Confira o vínculo ativo e as políticas do banco.'
  if (erro?.code === '23514') return 'Confira os campos: categoria até 80 caracteres, pergunta até 500 e três respostas diferentes de até 120 caracteres.'
  return erro?.message?.includes('Failed to fetch') ? 'Não foi possível consultar o banco. Confira sua conexão e tente novamente.' : erro?.message || 'Não foi possível salvar o protocolo. Tente novamente.'
}
