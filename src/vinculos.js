import { supabase } from './supabase.js'

async function identidade() {
  const { data, error } = await supabase.auth.getUser()
  if (error) throw error
  if (!data.user) throw new Error('Entre novamente para acessar os vínculos.')
  return data.user.id
}

export async function listarVinculos(tipo) {
  const id = await identidade()
  const coluna = tipo === 'profissional' ? 'profissional_id' : 'paciente_id'
  const { data, error } = await supabase.from('vinculos').select(`*,
    profissional:perfis!vinculos_profissional_id_fkey(id,nome,profissao),
    paciente:perfis!vinculos_paciente_id_fkey(id,nome)`)
    .eq(coluna, id).in('status', ['pendente', 'ativo']).order('criado_em', { ascending: true })
  if (error) throw error
  return data
}

async function operar(nome, parametros) {
  const { data, error } = await supabase.rpc(nome, parametros).single()
  if (error) throw error
  return data
}
export const solicitarVinculo = (nome, email) => operar('solicitar_vinculo', { p_nome: nome.trim(), p_email: email.trim() })
export const responderVinculo = (id, aceitar) => operar('responder_vinculo', { p_vinculo: id, p_aceitar: aceitar })
export const removerVinculo = (id) => operar('remover_vinculo', { p_vinculo: id })

// Paginação evita truncar relatórios quando houver mais de mil sessões.
export async function carregarSessoesVinculadas(ids) {
  if (!ids.length) return []
  const todas = []
  for (let inicio = 0; ; inicio += 1000) {
    const { data, error } = await supabase.from('sessoes').select('*').in('paciente_id', ids)
      .order('inicio', { ascending: true }).order('id', { ascending: true }).range(inicio, inicio + 999)
    if (error) throw error
    todas.push(...data)
    if (data.length < 1000) return todas
  }
}

export function mensagemVinculos(erro) {
  if (erro?.code === 'P0001') return erro.message
  if (erro?.code === '23505') return 'Já existe um vínculo ativo ou uma solicitação para essa conta.'
  if (['PGRST202', 'PGRST200', 'PGRST205', '42P01'].includes(erro?.code)) return 'A configuração dos vínculos ainda não está disponível. Aplique o SQL desta etapa no Supabase.'
  return 'Não foi possível atualizar os vínculos. Tente novamente.'
}
