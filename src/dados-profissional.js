function segundaDaSemana(data) {
  const segunda = new Date(data)
  segunda.setHours(0, 0, 0, 0)
  segunda.setDate(segunda.getDate() - (segunda.getDay() + 6) % 7)
  return segunda
}
const chave = (data) => [data.getFullYear(), data.getMonth(), data.getDate()].join('-')
const horario = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' })
const dataHora = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

export function agruparSessoes(registros, hoje = new Date()) {
  const semanas = new Map()
  const ordenadas = [...registros].sort((a, b) => new Date(a.inicio) - new Date(b.inicio))
  ordenadas.forEach((registro, indice) => {
    const data = new Date(registro.inicio)
    const segunda = segundaDaSemana(data)
    const id = chave(segunda)
    if (!semanas.has(id)) semanas.set(id, { inicio: segunda, sessoes: [], anotacoes: [], rascunho: '' })
    semanas.get(id).sessoes.push({
      id: registro.id, numero: indice + 1, dia: (data.getDay() + 6) % 7,
      inicio: horario.format(data), fim: registro.fim ? (chave(data) === chave(new Date(registro.fim)) ? horario.format(new Date(registro.fim)) : dataHora.format(new Date(registro.fim))) : 'Em andamento',
      minutos: Math.floor(registro.duracao_ativa_ms / 60000), pausas: registro.pausas ?? 0,
      checkins: registro.checkins ?? [], qualidade: 'Indisponível',
      indicadoresVisuais: registro.indicadores_visuais ?? {}, checklist: registro.checklist ?? [],
    })
  })
  const atual = segundaDaSemana(hoje)
  if (!semanas.has(chave(atual))) semanas.set(chave(atual), { inicio: atual, sessoes: [], anotacoes: [], rascunho: '' })
  return [...semanas.values()].sort((a, b) => b.inicio - a.inicio)
}

export function montarPacientes(vinculos, sessoes, hoje = new Date()) {
  const inicioSemana = segundaDaSemana(hoje)
  const fimSemana = new Date(inicioSemana)
  fimSemana.setDate(fimSemana.getDate() + 7)
  return vinculos.map((vinculo) => {
    const registros = sessoes.filter((sessao) => vinculo.status === 'ativo' && sessao.paciente_id === vinculo.paciente_id)
      .sort((a, b) => new Date(a.inicio) - new Date(b.inicio))
    const totalMinutos = Math.floor(registros.reduce((total, sessao) => total + sessao.duracao_ativa_ms, 0) / 60000)
    const ultima = registros.at(-1)
    return {
      id: vinculo.paciente_id, vinculoId: vinculo.id, nome: vinculo.paciente?.nome || vinculo.nome_solicitado,
      email: vinculo.email_solicitado, ativo: vinculo.status === 'ativo',
      ultimaSessao: ultima ? 'Última sessão: ' + dataHora.format(new Date(ultima.inicio)) : 'Nenhuma sessão registrada',
      tempoTotal: Math.floor(totalMinutos / 60) + 'h' + String(totalMinutos % 60).padStart(2, '0') + 'min',
      sessoesSemana: registros.filter((sessao) => new Date(sessao.inicio) >= inicioSemana && new Date(sessao.inicio) < fimSemana).length,
      semanasRelatorio: agruparSessoes(registros, hoje),
    }
  })
}
