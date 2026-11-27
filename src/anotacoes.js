import { supabase } from './supabase.js'

async function exigirLogin() {
  const { data, error } = await supabase.auth.getUser()
  if (error) throw error
  if (!data?.user) throw new Error('Entre novamente para acessar as anotações.')
}
export async function listarAnotacoes(vinculoId) {
  await exigirLogin()
  const linhas = []
  for (let inicio = 0; ; inicio += 1000) {
    const { data, error } = await supabase.from('anotacoes_profissional').select('*')
      .eq('vinculo_id', vinculoId).order('criado_em', { ascending: false }).order('id', { ascending: false }).range(inicio, inicio + 999)
    if (error) throw error
    linhas.push(...data)
    if (data.length < 1000) return linhas
  }
}
export async function salvarAnotacao({ id, vinculoId, sessaoId = null, semanaInicio = null, texto }) {
  await exigirLogin()
  if (typeof texto !== 'string' || !texto.trim() || [...texto.trim()].length > 5000) throw new Error('Escreva uma observação de até 5.000 caracteres.')
  if (Boolean(sessaoId) === Boolean(semanaInicio)) throw new Error('Escolha a sessão ou a semana da anotação.')
  const registro = { id, vinculo_id: vinculoId, sessao_id: sessaoId, semana_inicio: semanaInicio, texto: texto.trim() }
  const { data, error } = await supabase.from('anotacoes_profissional').insert(registro).select('*').single()
  if (!error) return data
  // A mesma tentativa mantém o UUID, evitando duplicar um salvamento cuja resposta se perdeu.
  if (error.code === '23505') {
    const { data: existente, error: erroLeitura } = await supabase.from('anotacoes_profissional').select('*')
      .eq('id', id).eq('vinculo_id', vinculoId).single()
    if (erroLeitura) throw erroLeitura
    if (!existente || ['sessao_id', 'semana_inicio', 'texto'].some((c) => existente[c] !== registro[c])) throw new Error('Esta tentativa já foi salva com outro conteúdo. Reabra a página da anotação.')
    return existente
  }
  throw error
}
export function mensagemAnotacao(erro) {
  if (['PGRST205', '42P01'].includes(erro?.code)) return 'Aplique a migração anotacoes_profissional no Supabase para habilitar as anotações. Veja o README.'
  if (erro?.code === '42501') return 'Não foi possível salvar: confira se o vínculo está ativo e se a sessão pertence a este paciente.'
  if (erro?.code === '23514') return 'Confira a semana e o texto, com até 5.000 caracteres.'
  return erro?.message === 'Failed to fetch' ? 'Sem conexão com o banco. Seu texto foi mantido; tente novamente.' : erro?.message || 'Não foi possível carregar ou salvar as anotações.'
}

const chaveData = (d) => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-')
export function distribuirAnotacoes(paciente, registros) {
  const semanas = paciente.semanasRelatorio
  for (const semana of semanas) {
    semana.anotacoes = []
    for (const sessao of semana.sessoes) sessao.comentarios = []
  }
  for (const registro of registros) {
    const nota = { id: registro.id, texto: registro.texto, data: registro.criado_em }
    if (registro.sessao_id) {
      const sessao = semanas.flatMap((s) => s.sessoes).find((s) => s.id === registro.sessao_id)
      if (sessao) sessao.comentarios.push(nota)
    } else {
      let semana = semanas.find((s) => chaveData(s.inicio) === registro.semana_inicio)
      if (!semana) {
        semana = { inicio: new Date(registro.semana_inicio + 'T12:00:00'), sessoes: [], anotacoes: [], rascunho: '' }
        semanas.push(semana)
      }
      semana.anotacoes.push(nota)
    }
  }
  semanas.sort((a,b) => b.inicio - a.inicio)
}
