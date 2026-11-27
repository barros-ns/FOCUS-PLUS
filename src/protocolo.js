// Cada paciente recebe arrays próprios, sem compartilhar respostas com o protocolo base.
export function criarProtocoloBase(base) {
  return base.map(([categoria, pergunta, respostas], indice) => ({
    id: 'base-' + indice,
    categoria,
    pergunta,
    respostas: [...respostas],
    ativa: true,
    personalizada: false,
  }))
}

export function prepararChecklistIndividual(protocolo) {
  return protocolo.filter((questao) => questao.ativa).map((questao) => ({
    ...questao,
    respostas: [...questao.respostas],
  }))
}

// A sessão guarda os textos e as opções usados na ocasião, inclusive sua ordem.
export function registrarChecklistIndividual(perguntas, respostas) {
  return perguntas.map((questao, indice) => ({
    id: questao.id,
    categoria: questao.categoria,
    pergunta: questao.pergunta,
    opcoes: [...questao.respostas],
    resposta: respostas[indice] ?? null,
  }))
}

// Sessões anteriores ao protocolo individual continuam legíveis pelo modelo base.
export function respostasDaSessao(sessao, base) {
  if (Array.isArray(sessao.checklist)) return sessao.checklist
  return base.map(([categoria, pergunta], indice) => ({
    categoria,
    pergunta,
    resposta: sessao.respostas?.[indice] ?? null,
  }))
}

export function moverPerguntaProtocolo(protocolo, questao, direcao) {
  const atual = protocolo.indexOf(questao)
  const destino = atual + direcao
  if (atual < 0 || destino < 0 || destino >= protocolo.length) return atual
  protocolo.splice(atual, 1)
  protocolo.splice(destino, 0, questao)
  return destino
}

// Validação anterior ao envio. O banco repete essas regras para proteger a API.
export function validarProtocolo(protocolo) {
  if (!Array.isArray(protocolo) || protocolo.length < 1 || protocolo.length > 50) throw new Error('O protocolo precisa conter entre 1 e 50 perguntas.')
  const ids = new Set()
  const texto = (valor, maximo, nome) => {
    if (typeof valor !== 'string' || !valor.trim() || [...valor.trim()].length > maximo) throw new Error(nome + ': informe de 1 a ' + maximo + ' caracteres.')
    return valor.trim()
  }
  return protocolo.map((q) => {
    if (!q || typeof q !== 'object' || typeof q.ativa !== 'boolean' || typeof q.personalizada !== 'boolean') throw new Error('Configuração de pergunta inválida.')
    const id = texto(q.id, 80, 'Identificador')
    if (ids.has(id)) throw new Error('As perguntas precisam ter identificadores diferentes.')
    ids.add(id)
    if (!Array.isArray(q.respostas) || q.respostas.length !== 3) throw new Error('Cada pergunta precisa de três respostas.')
    const respostas = q.respostas.map((r) => texto(r, 120, 'Resposta'))
    if (new Set(respostas.map((r) => r.toLowerCase())).size !== 3) throw new Error('As três respostas precisam ser diferentes.')
    return { id, categoria: texto(q.categoria, 80, 'Categoria'), pergunta: texto(q.pergunta, 500, 'Pergunta'), respostas, ativa: q.ativa, personalizada: q.personalizada }
  })
}
