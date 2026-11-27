import { supabase } from './supabase.js'

export async function salvarSessao(registro) {
  const { data: dadosAuth, error: erroAuth } =
    await supabase.auth.getUser()

  if (erroAuth) throw erroAuth

  if (!dadosAuth.user || dadosAuth.user.id !== registro.paciente_id) {
    throw new Error('A conta da sessão precisa estar autenticada.')
  }

  const { data, error } = await supabase
    .from('sessoes')
    .insert(registro)
    .select()
    .single()

  if (!error) return data

  // Uma nova tentativa pode encontrar a mesma sessão já gravada.
  if (error.code === '23505') {
    const { data: existente, error: erroConsulta } = await supabase
      .from('sessoes')
      .select()
      .eq('id', registro.id)
      .single()

    if (erroConsulta) throw erroConsulta

    return existente
  }

  throw error
}

export async function listarSessoesPaciente() {
  const { data: dadosAuth, error: erroAuth } = await supabase.auth.getUser()
  if (erroAuth) throw erroAuth
  if (!dadosAuth.user) throw new Error('Entre novamente para acessar seu histórico.')
  const registros = []
  for (let inicio = 0; ; inicio += 1000) {
    const { data, error } = await supabase.from('sessoes').select('*')
      .eq('paciente_id', dadosAuth.user.id)
      .order('inicio', { ascending: false }).order('id', { ascending: false })
      .range(inicio, inicio + 999)
    if (error) throw error
    registros.push(...data)
    if (data.length < 1000) return registros
  }
}

// O card inicial consulta somente a última sessão da conta autenticada.
export async function buscarUltimaSessaoPaciente() {
  const { data: dadosAuth, error: erroAuth } = await supabase.auth.getUser()
  if (erroAuth) throw erroAuth
  if (!dadosAuth.user) throw new Error('Entre novamente para acessar suas sessões.')
  const { data, error } = await supabase.from('sessoes').select('*')
    .eq('paciente_id', dadosAuth.user.id)
    .order('inicio', { ascending: false }).limit(1).maybeSingle()
  if (error) throw error
  return data
}
