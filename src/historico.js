export function mapearSessoesHistorico(registros) {
  return [...registros].sort((a, b) => new Date(a.inicio) - new Date(b.inicio) || a.id.localeCompare(b.id))
    .map((registro, indice) => {
      const segundos = Math.floor(registro.duracao_ativa_ms / 1000)
      return {
        id: registro.id, numero: 'Sessão ' + String(indice + 1).padStart(2, '0'),
        data: new Date(registro.inicio), inicio: registro.inicio, fim: registro.fim,
        pausas: registro.pausas ?? 0, checkins: registro.checkins ?? [],
        checklist: registro.checklist ?? [], indicadoresVisuais: registro.indicadores_visuais ?? {},
        duracao: [Math.floor(segundos / 3600), Math.floor(segundos / 60) % 60, segundos % 60]
          .map((n) => String(n).padStart(2, '0')).join(':'),
        completa: registro.duracao_ativa_ms >= 7200000,
      }
    }).reverse()
}
