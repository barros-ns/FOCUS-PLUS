import { supabase } from './supabase.js'

async function usuarioAtual() {
  const { data, error } = await supabase.auth.getUser()
  if (error) throw error
  if (!data?.user) throw new Error('Entre novamente para exportar seus dados.')
  return data.user
}
async function listarDaConta(tabela, coluna, id) {
  const linhas = []
  for (let inicio = 0; ; inicio += 1000) {
    const { data, error } = await supabase.from(tabela).select('*').eq(coluna,id)
      .order('id', { ascending:true }).range(inicio,inicio + 999)
    if (error) throw error
    linhas.push(...data)
    if (data.length < 1000) return linhas
  }
}
export async function exportarDadosPaciente() {
  const usuario = await usuarioAtual()
  const { data: perfil, error } = await supabase.from('perfis').select('*').eq('id',usuario.id).single()
  if (error) throw error
  if (perfil.tipo !== 'paciente') throw new Error('Esta exportação está disponível na conta do paciente.')
  const [sessoes,vinculos] = await Promise.all([
    listarDaConta('sessoes','paciente_id',usuario.id),
    listarDaConta('vinculos','paciente_id',usuario.id),
  ])
  const ativo = vinculos.find((v) => v.status === 'ativo')
  let protocolo = null
  if (ativo) {
    const { data, error: erroProtocolo } = await supabase.from('protocolos_checklist').select('*').eq('vinculo_id',ativo.id).maybeSingle()
    if (erroProtocolo) throw erroProtocolo
    protocolo = data
  }
  if ((await usuarioAtual()).id !== usuario.id) throw new Error('A conta mudou durante a exportação. Tente novamente.')
  // Lista explícita do Auth: nunca exportar sessão, tokens ou metadados de autenticação.
  return { formato:'FOCUS+ JSON', versao:1, gerado_em:new Date().toISOString(),
    conta:{ id:usuario.id, email:usuario.email, criado_em:usuario.created_at },
    perfil,sessoes,vinculos,protocolo_atual:protocolo,
    escopo:'Dados estruturados da conta do paciente. Não inclui imagens, vídeos, arquivo da foto de perfil, notas privadas do profissional ou sessões ainda não salvas.',
  }
}
export function baixarExportacao(dados) {
  const arquivo = new Blob([JSON.stringify(dados,null,2)], { type:'application/json;charset=utf-8' })
  const url = URL.createObjectURL(arquivo)
  const link = document.createElement('a')
  link.href = url
  link.download = 'FOCUS-dados-' + new Date().toISOString().slice(0,10) + '.json'
  document.body.append(link); link.click(); link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
