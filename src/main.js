import { enviarRecuperacao, enviarTrocaSenha, definirNovaSenha, aoAbrirRecuperacao, mensagemSeguranca, erroNoLink } from './seguranca.js'
import { exportarDadosPaciente, baixarExportacao } from './exportacao.js'
import { resumirAtencao, descreverAtencao, agruparAtencaoMensal, desenharDistribuicaoMensal } from './atencao.js'
import { listarAnotacoes, salvarAnotacao, distribuirAnotacoes, mensagemAnotacao } from './anotacoes.js'
import { carregarProtocoloVinculo, carregarChecklistPaciente, salvarProtocoloVinculo, mensagemProtocolo } from './protocolo-remoto.js'
import { criarObservacaoVisual } from './observacao-visual.js'
import 'bootstrap/dist/css/bootstrap.min.css'
import './style.css'
import { criarProtocoloBase, prepararChecklistIndividual, registrarChecklistIndividual, respostasDaSessao, moverPerguntaProtocolo } from './protocolo.js'
import { listarSessoesRelatorios, filtrarSessoesRelatorio, consolidarIndicadoresRelatorio, quantidadeCheckins } from './relatorios.js'
import { criarIndicadoresVisuais, exibirIndicadoresVisuais } from './indicadores.js'
import './transicoes.js'
import { iniciarAbertura } from './abertura.js'
import { entrar, sair } from './auth.js'
import { salvarSessao, listarSessoesPaciente } from './registros.js'
import { mapearSessoesHistorico } from './historico.js'
import { criarRegistroDeteccao, descreverDeteccaoSessao } from './deteccao-facial.js'
import { atualizarPerfil, atualizarFoto } from './perfil.js'
import { listarVinculos, solicitarVinculo, responderVinculo, removerVinculo, carregarSessoesVinculadas, mensagemVinculos } from './vinculos.js'
import { montarPacientes } from './dados-profissional.js'
import { criarInterfaceCamera } from './interface-camera.js'
import { mensagemErroCamera } from './camera.js'
import { destinoInicialPaciente, registrarConsentimentoCamera, salvarConfiguracaoTelas } from './configuracao-inicial.js'


// Abertura visual executada a cada carregamento da Home.
iniciarAbertura()

// Referências às telas iniciais e aos formulários compartilhados de acesso.
const botaoComecar = document.querySelector('#btn-comecar')
const telaInicio = document.querySelector('#tela-inicio')
const telaPerfil = document.querySelector('#tela-perfil')
const telaLogin = document.querySelector('#tela-login')
const tituloPerfil = document.querySelector('#titulo-perfil')
const tituloLogin = document.querySelector('#titulo-login')
const formularioLogin = document.querySelector('#login-form')
const statusLogin = document.querySelector('#login-status')
const formularioRecuperacao = document.querySelector('#recuperar-senha')
const emailLogin = document.querySelector('#login-email')
const emailRecuperacao = document.querySelector('#recuperar-email')
const statusRecuperacao = document.querySelector('#recuperar-status')
const botaoEsqueciSenha = document.querySelector('#esqueci-senha')
const telaTermos = document.querySelector('#tela-termos')
const tituloTermos = document.querySelector('#titulo-termos')
const formularioTermos = document.querySelector('#formulario-termos')
const telaMonitoramento = document.querySelector('#tela-monitoramento')
const tituloMonitoramento = document.querySelector('#titulo-monitoramento')
const telaTesteCamera = document.querySelector('#tela-teste-camera')
const tituloTesteCamera = document.querySelector('#titulo-teste-camera')
const telaConfiguracaoTelas = document.querySelector('#tela-configuracao-telas')
const tituloConfiguracaoTelas = document.querySelector('#titulo-configuracao-telas')
const formularioConfiguracaoTelas = document.querySelector('#formulario-configuracao-telas')
const telaAcessoPaciente = document.querySelector('#tela-acesso-paciente')
const tituloAcessoPaciente = document.querySelector('#titulo-acesso-paciente')
let rotuloLogin = ''
let ultimoPerfil = null
let perfilAtual = null

// Troca a visibilidade das áreas e leva o foco ao título ou controle da próxima tela.
function trocarTela(atual, proxima, foco) {
  atual.hidden = true
  proxima.hidden = false
  foco.focus()
}

botaoComecar.addEventListener('click', () => {
  trocarTela(telaInicio, telaPerfil, tituloPerfil)
})

document.querySelector('#voltar-inicio').addEventListener('click', () => {
  trocarTela(telaPerfil, telaInicio, botaoComecar)
})

for (const opcao of telaPerfil.querySelectorAll('[data-perfil]')) {
  opcao.addEventListener('click', () => {
    ultimoPerfil = opcao
    rotuloLogin = opcao.dataset.perfil === 'paciente'
      ? 'Entrar como paciente'
      : 'Entrar como médico'
    tituloLogin.textContent = rotuloLogin
    formularioLogin.reset()
    formularioLogin.hidden = false
    formularioRecuperacao.reset()
    formularioRecuperacao.hidden = true
    statusRecuperacao.textContent = ''
    statusLogin.textContent = ''
    trocarTela(telaPerfil, telaLogin, tituloLogin)
  })
}

document.querySelector('#voltar-perfis').addEventListener('click', () => {
  trocarTela(telaLogin, telaPerfil, ultimoPerfil ?? tituloPerfil)
})

// Valida a conta apenas quando o formulário de login é enviado.
formularioLogin.addEventListener('submit', async (evento) => {
  evento.preventDefault()
  if (!formularioLogin.reportValidity()) return
  const botaoEntrar = formularioLogin.querySelector('[type="submit"]')
  if (botaoEntrar.disabled) return
  botaoEntrar.disabled = true
  statusLogin.textContent = 'Entrando...'

  try {
    perfilAtual = await entrar(
      emailLogin.value,
      document.querySelector('#login-senha').value,
    )
    document.querySelector('#login-senha').value = ''
    statusLogin.textContent = ''

    // O tipo de conta retornado pelo banco determina a área de acesso.
    if (perfilAtual.tipo === 'paciente') {
      aplicarPerfilPaciente(perfilAtual)
      renderizarUltimaSessao(null)
      sessoesFinalizadas.length = 0
      registrosHistorico.length = 0
      filtroHistorico.reset()
      await atualizarHistoricoPaciente()
      formularioTermos.reset()
      consentimentoCamera = perfilAtual.consentimento_camera === true
      atualizarPrivacidadeConta()
      if (perfilAtual.quantidade_telas) {
        document.querySelector('#form-configuracoes-paciente').elements.monitores.value = perfilAtual.quantidade_telas
      }
      const destino = destinoInicialPaciente(perfilAtual)
      if (destino === 'inicio') {
        mostrarInicioPaciente()
        trocarTela(telaLogin, telaAcessoPaciente, tituloAcessoPaciente)
      } else if (destino === 'monitoramento') {
        trocarTela(telaLogin, telaMonitoramento, tituloMonitoramento)
      } else {
        trocarTela(telaLogin, telaTermos, tituloTermos)
      }
    } else if (perfilAtual.tipo === 'profissional') {
      aplicarPerfilProfissional(perfilAtual)
      formularioLogin.reset()
      voltarDashboardProfissional(false)
      await carregarDashboardProfissional()
      trocarTela(telaLogin, telaProfissional, tituloDashboardProfissional)
    } else {
      await sair()
      perfilAtual = null
      throw new Error('Tipo de perfil desconhecido.')
    }
  } catch {
    statusLogin.textContent = 'Não foi possível entrar. Confira seus dados e tente novamente.'
  } finally {
    botaoEntrar.disabled = false
  }
})

botaoEsqueciSenha.addEventListener('click', () => {
  emailRecuperacao.value = emailLogin.value
  document.querySelector('#login-senha').value = ''
  statusRecuperacao.textContent = ''
  tituloLogin.textContent = 'Recuperar senha'
  trocarTela(formularioLogin, formularioRecuperacao, emailRecuperacao)
})

document.querySelector('#voltar-login').addEventListener('click', () => {
  tituloLogin.textContent = rotuloLogin
  trocarTela(formularioRecuperacao, formularioLogin, botaoEsqueciSenha)
})

const retornoSenha = new URL(import.meta.env.BASE_URL, window.location.origin).href
formularioRecuperacao.addEventListener('submit', async (evento) => {
  evento.preventDefault()
  if (!formularioRecuperacao.reportValidity()) return
  const botao = formularioRecuperacao.querySelector('[type="submit"]')
  if (botao.disabled) return
  botao.disabled = true; statusRecuperacao.textContent = 'Solicitando e-mail de recuperação...'
  try {
    await enviarRecuperacao(emailRecuperacao.value, retornoSenha)
    statusRecuperacao.textContent = 'Se houver uma conta para esse e-mail, você receberá um link para definir uma nova senha. Confira também a pasta de spam.'
  } catch (erro) { statusRecuperacao.textContent = mensagemSeguranca(erro) }
  finally { botao.disabled = false }
})

document.querySelector('#voltar-termos').addEventListener('click', () => {
  trocarTela(telaTermos, telaLogin, tituloLogin)
})

// Primeiro acesso do paciente: consentimento, explicação, câmera e configuração de monitores.
formularioTermos.addEventListener('submit', async (evento) => {
  evento.preventDefault()
  if (!formularioTermos.reportValidity() || !perfilAtual) return
  const botao = formularioTermos.querySelector('[type="submit"]')
  if (botao.disabled) return
  const contaId = perfilAtual.id
  const status = document.querySelector('#status-termos')
  botao.disabled = true
  status.textContent = 'Salvando consentimento...'
  try {
    const dados = await registrarConsentimentoCamera(true)
    if (perfilAtual?.id !== contaId) return
    perfilAtual = { ...perfilAtual, ...dados }
    consentimentoCamera = dados.consentimento_camera === true
    atualizarPrivacidadeConta()
    status.textContent = ''
    trocarTela(telaTermos, telaMonitoramento, tituloMonitoramento)
  } catch {
    status.textContent = 'Não foi possível salvar seu consentimento. Tente novamente.'
  } finally {
    botao.disabled = false
  }
})

let origemTesteCamera = 'primeiro-acesso'
document.querySelector('#continuar-monitoramento').addEventListener('click', () => {
  origemTesteCamera = 'primeiro-acesso'
  document.querySelector('#pular-teste-camera').textContent = 'Configurar câmera depois'
  interfaceCamera.pararTeste()
  trocarTela(telaMonitoramento, telaTesteCamera, tituloTesteCamera)
})

function sairDoTesteCamera() {
  interfaceCamera.pararTeste()
  if (origemTesteCamera === 'sessao') {
    trocarTela(telaTesteCamera, telaAcessoPaciente, tituloSessao)
  } else if (origemTesteCamera === 'configuracoes') {
    trocarTela(telaTesteCamera, telaAcessoPaciente, document.querySelector('#titulo-configuracoes-paciente'))
  } else {
    formularioConfiguracaoTelas.reset()
    trocarTela(telaTesteCamera, telaConfiguracaoTelas, tituloConfiguracaoTelas)
  }
}
document.querySelector('#continuar-teste-camera').addEventListener('click', () => {
  if (interfaceCamera.testePronto()) sairDoTesteCamera()
})
document.querySelector('#pular-teste-camera').addEventListener('click', sairDoTesteCamera)
document.querySelector('#testar-camera-configuracoes').addEventListener('click', () => {
  origemTesteCamera = 'configuracoes'
  document.querySelector('#pular-teste-camera').textContent = 'Voltar às configurações'
  interfaceCamera.pararTodas()
  trocarTela(telaAcessoPaciente, telaTesteCamera, tituloTesteCamera)
})

formularioConfiguracaoTelas.addEventListener('submit', async (evento) => {
  evento.preventDefault()
  if (!formularioConfiguracaoTelas.reportValidity() || !perfilAtual) return
  const botao = formularioConfiguracaoTelas.querySelector('[type="submit"]')
  if (botao.disabled) return
  const contaId = perfilAtual.id
  botao.disabled = true
  const status = document.querySelector('#status-configuracao-inicial')
  status.textContent = 'Salvando configuração...'
  try {
    const quantidade = new FormData(formularioConfiguracaoTelas).get('quantidadeTelas')
    const dados = await salvarConfiguracaoTelas(quantidade, true)
    if (perfilAtual?.id !== contaId) return
    perfilAtual = { ...perfilAtual, ...dados }
    document.querySelector('#form-configuracoes-paciente').elements.monitores.value = dados.quantidade_telas
    status.textContent = ''
    mostrarInicioPaciente()
    trocarTela(telaConfiguracaoTelas, telaAcessoPaciente, tituloAcessoPaciente)
  } catch {
    status.textContent = 'Não foi possível salvar a configuração inicial. Tente novamente.'
  } finally {
    botao.disabled = false
  }
})

// Menu, notificações e saída do paciente.
const menuPaciente = document.querySelector('#menu-paciente')
const notificacoesPaciente = document.querySelector('#notificacoes-paciente')
const botaoTema = document.querySelector('#tema-paciente')

document.querySelector('#abrir-menu-paciente').addEventListener('click', () => {
  notificacoesPaciente.open = false
  menuPaciente.showModal()
})

document.querySelector('#fechar-menu-paciente').addEventListener('click', () => {
  menuPaciente.close()
})

menuPaciente.addEventListener('click', (evento) => {
  if (evento.target === menuPaciente) {
    menuPaciente.close()
    return
  }

  const destino = evento.target.closest('[data-destino-paciente]')
  if (!destino) return
  menuPaciente.close()
  const idDestino = destino.dataset.destinoPaciente
  const tituloDestino = document.getElementById(idDestino)
  const telaDestino = telasMenuPaciente[idDestino]
  if (telaDestino) {
    mostrarTelaMenuPaciente(telaDestino, tituloDestino)
    return
  }
  mostrarInicioPaciente(tituloDestino)
})

document.querySelector('#sair-paciente').addEventListener('click', async () => {
  interfaceCamera.limparPreferencia()
  pararCronometro()
  try {
    await sair()
  } catch {
    document.querySelector('#status-saida-paciente').textContent = 'Não foi possível sair. Tente novamente.'
    return
  }
  perfilAtual = null
  document.querySelector('#status-saida-paciente').textContent = ''
  consentimentoCamera = false
  statusPrivacidadeConta.textContent = ''
  atualizarPrivacidadeConta()
  menuPaciente.close()
  formularioLogin.reset()
  fecharTelaSessao()
  fecharEdicaoConta()
  ocultarTelasMenuPaciente()
  limparFotoPaciente()
  limparDadosContaPaciente()
  sessoesFinalizadas.length = 0
  registrosHistorico.length = 0
  versaoConsultaHistorico++
  document.querySelector('#status-carga-historico').textContent = ''
  filtroHistorico.reset()
  renderizarHistorico()
  ultimoPerfil = null
  respostasChecklist.length = 0
  checklistPaciente.hidden = true
  checklistConcluido.hidden = true
  inicioPaciente.hidden = false
  trocarTela(telaAcessoPaciente, telaInicio, botaoComecar)
})

botaoTema.addEventListener('click', () => alternarTemaConfiguracoes('paciente'))

document.addEventListener('click', (evento) => {
  if (!notificacoesPaciente.contains(evento.target)) notificacoesPaciente.open = false
})

notificacoesPaciente.addEventListener('keydown', (evento) => {
  if (evento.key !== 'Escape' || !notificacoesPaciente.open) return
  notificacoesPaciente.open = false
  notificacoesPaciente.querySelector('summary').focus()
})

// Protocolo base. Cada paciente usa uma cópia individual e cada sessão conserva sua versão.
const perguntasChecklist = [
  ['Sono', 'Como você avalia seu sono na última noite?', ['Ruim', 'Regular', 'Bom']],
  ['Cansaço', 'Quanto cansaço você está sentindo neste momento?', ['Baixo ou nenhum', 'Moderado', 'Alto']],
  ['Atenção', 'Como você avalia seu nível de atenção neste momento?', ['Baixo', 'Moderado', 'Alto']],
  ['Estado emocional', 'Como você está se sentindo emocionalmente neste momento?', ['Negativo', 'Neutro', 'Positivo']],
  ['Início das atividades', 'Você está tendo dificuldade para iniciar suas atividades de trabalho hoje?', ['Não', 'Moderadamente', 'Sim']],
  ['Refeição', 'Você realizou uma refeição antes de iniciar o trabalho?', ['Não', 'Parcialmente', 'Sim']],
  ['Medicação', 'Você tomou a medicação prescrita para o tratamento hoje?', ['Não', 'Ainda não / parcialmente', 'Sim, conforme prescrito']],
]

const inicioPaciente = document.querySelector('#inicio-paciente')
const checklistPaciente = document.querySelector('#checklist-paciente')
const checklistConcluido = document.querySelector('#checklist-concluido')
const perguntaChecklist = document.querySelector('#checklist-pergunta')
const opcoesChecklist = document.querySelector('#checklist-opcoes')
const botaoVoltarChecklist = document.querySelector('#checklist-voltar')
const botaoComecarChecklist = document.querySelector('#comecar-checklist')
const respostasChecklist = []
let indiceChecklist = 0
let perguntasEmUso = []

function mostrarInicioPaciente(foco = tituloAcessoPaciente) {
  void atualizarVinculosPaciente()
  fecharEdicaoConta()
  ocultarTelasMenuPaciente()
  fecharTelaSessao()
  checklistPaciente.hidden = true
  checklistConcluido.hidden = true
  inicioPaciente.hidden = false
  foco.focus()
}

// Renderiza uma pergunta e guarda a resposta escolhida antes de avançar.
function renderizarChecklist() {
  const questao = perguntasEmUso[indiceChecklist]
  const { categoria: topico, pergunta, respostas: opcoes } = questao
  const etapa = indiceChecklist + 1
  const total = perguntasEmUso.length
  document.querySelector('#checklist-etapa').textContent = `Pergunta ${etapa} de ${total}`
  document.querySelector('#checklist-percentual').textContent = `${Math.round(etapa * 100 / total)}%`
  document.querySelector('#checklist-progresso').max = total
  document.querySelector('#checklist-progresso').value = etapa
  document.querySelector('#checklist-topico').textContent = topico
  document.querySelector('#checklist-emocional').hidden = topico !== 'Estado emocional' || questao.personalizada
  perguntaChecklist.textContent = pergunta
  botaoVoltarChecklist.textContent = indiceChecklist === 0 ? '← Voltar ao início' : '← Pergunta anterior'

  opcoesChecklist.replaceChildren(...opcoes.map((opcao) => {
    const botao = document.createElement('button')
    botao.type = 'button'
    botao.className = 'btn checklist-resposta text-start'
    botao.textContent = opcao
    botao.setAttribute('aria-pressed', String(respostasChecklist[indiceChecklist] === opcao))
    botao.addEventListener('click', () => {
      respostasChecklist[indiceChecklist] = opcao
      if (etapa === total) {
        renderizarResumoChecklist()
        trocarTela(checklistPaciente, checklistConcluido, document.querySelector('#titulo-checklist-concluido'))
        return
      }
      indiceChecklist += 1
      renderizarChecklist()
      perguntaChecklist.focus()
    })
    return botao
  }))
}

botaoComecarChecklist.addEventListener('click', async () => {
  if (botaoComecarChecklist.disabled || perfilAtual?.tipo !== 'paciente') return
  const contaId = perfilAtual.id
  const estado = document.querySelector('#status-carregamento-checklist')
  botaoComecarChecklist.disabled = true
  estado.textContent = 'Carregando o checklist definido para sua conta...'
  try {
    const protocolo = await carregarChecklistPaciente(perguntasChecklist)
    if (perfilAtual?.id !== contaId || inicioPaciente.hidden || telaAcessoPaciente.hidden) return
    perguntasEmUso = prepararChecklistIndividual(protocolo)
    indiceChecklist = 0
    respostasChecklist.length = 0
    estado.textContent = ''
    if (!perguntasEmUso.length) {
      renderizarResumoChecklist()
      trocarTela(inicioPaciente, checklistConcluido, document.querySelector('#titulo-checklist-concluido'))
      return
    }
    renderizarChecklist()
    trocarTela(inicioPaciente, checklistPaciente, document.querySelector('#titulo-checklist'))
  } catch (erro) {
    if (perfilAtual?.id === contaId) estado.textContent = mensagemProtocolo(erro)
  } finally { botaoComecarChecklist.disabled = false }
})

botaoVoltarChecklist.addEventListener('click', () => {
  if (indiceChecklist === 0) {
    mostrarInicioPaciente(botaoComecarChecklist)
    return
  }
  indiceChecklist -= 1
  renderizarChecklist()
  perguntaChecklist.focus()
})

// Confirmação do checklist: associa cada resposta ao tópico correspondente.
function renderizarResumoChecklist() {
  const resumo = document.querySelector('#resumo-checklist')
  const linhas = perguntasEmUso.map(({ categoria: topico }, indice) => {
    const linha = document.createElement('div')
    linha.className = 'list-group-item bg-transparent px-0 d-flex flex-wrap justify-content-between gap-2'
    const rotulo = document.createElement('dt')
    rotulo.className = 'fw-normal'
    rotulo.textContent = topico + ':'
    const resposta = document.createElement('dd')
    resposta.className = 'fw-bold mb-0'
    resposta.textContent = respostasChecklist[indice]
    linha.append(rotulo, resposta)
    return linha
  })
  resumo.replaceChildren(...linhas)
  if (!linhas.length) {
    const vazio = document.createElement('p')
    vazio.textContent = 'Nenhuma pergunta habilitada para esta sessão.'
    resumo.append(vazio)
  }
}

// Controles da sessão e estado do cronômetro, das pausas e dos check-ins.
const telaSessao = document.querySelector('#sessao-paciente')
const tituloSessao = document.querySelector('#titulo-sessao')
const tempoSessao = document.querySelector('#tempo-sessao')
const estadoSessao = document.querySelector('#estado-sessao')
const botaoAlternarSessao = document.querySelector('#alternar-sessao')
const botaoFinalizarSessao = document.querySelector('#finalizar-sessao')
const telaSessaoFinalizada = document.querySelector('#sessao-finalizada')
const tituloSessaoFinalizada = document.querySelector('#titulo-sessao-finalizada')
const duracaoSessaoFinalizada = document.querySelector('#duracao-sessao-finalizada')
const botaoVoltarSessao = document.querySelector('#encerrar-visualizacao-sessao')
let indicadoresVisuaisSessao = criarIndicadoresVisuais()
let registroDeteccao = criarRegistroDeteccao()
let observacaoVisual = criarObservacaoVisual()
let ultimaExibicaoDeteccao = -Infinity
let numeroSessao = 0
let tempoAcumulado = 0
let inicioCronometro = null
let intervaloSessao = null
let quantidadePausas = 0
let inicioSessao = null
let fimSessao = null
let idSessao = null
let pacienteIdDaSessao = null
let registroPendente = null
let salvandoSessao = false
// Check-in a cada uma hora de tempo ativo; pausas não entram na contagem.
const INTERVALO_CHECKIN_MS = 60 * 60 * 1000
let proximoCheckin = INTERVALO_CHECKIN_MS
const checkinsSessao = []
let ativandoCameraSessao = false
const interfaceCamera = criarInterfaceCamera({
  podeUsar: () => perfilAtual?.tipo === 'paciente' && consentimentoCamera,
  aoResultadoSessao: (amostra) => {
    const { rostoDetectado } = amostra
    if (inicioCronometro === null || fimSessao !== null || telaSessao.hidden || !consentimentoCamera) return
    if (document.hidden) { observacaoVisual.suspender(); return }
    if (!observacaoVisual.registrar(amostra, performance.now())) return
    Object.assign(indicadoresVisuaisSessao, observacaoVisual.obterIndicadores(interfaceCamera.obterReferenciaVisual()))
    registroDeteccao.registrar(rostoDetectado)
    indicadoresVisuaisSessao.mediapipe = registroDeteccao.obterResumo()
    const agora = performance.now()
    if (agora - ultimaExibicaoDeteccao >= 1000) {
      exibirIndicadoresVisuais(document.querySelector('#indicadores-sessao'), indicadoresVisuaisSessao)
      ultimaExibicaoDeteccao = agora
    }
  },
  aoInterromperSessao: () => {
    if (inicioCronometro !== null) quantidadePausas += 1
    pararCronometro()
    botaoAlternarSessao.textContent = inicioSessao ? 'Retomar monitoramento' : 'Iniciar monitoramento'
    estadoSessao.textContent = 'Captura interrompida. Sessão pausada. Confira a câmera e tente retomar.'
  },
})
document.addEventListener('visibilitychange', () => { if (document.hidden) observacaoVisual.suspender() })
document.querySelector('#calibrar-sessao').addEventListener('click', () => {
  if (ativandoCameraSessao || salvandoSessao || fimSessao !== null) return
  if (inicioCronometro !== null) quantidadePausas += 1
  pararCronometro()
  botaoAlternarSessao.textContent = inicioSessao ? 'Retomar monitoramento' : 'Iniciar monitoramento'
  estadoSessao.textContent = 'Confira a câmera e calibre. Depois, inicie ou retome o monitoramento.'
  origemTesteCamera = 'sessao'
  document.querySelector('#pular-teste-camera').textContent = 'Voltar à sessão'
  trocarTela(telaAcessoPaciente, telaTesteCamera, tituloTesteCamera)
})
window.addEventListener('pagehide', () => {
  if (inicioCronometro !== null) quantidadePausas += 1
  if (inicioSessao && !fimSessao) {
    botaoAlternarSessao.textContent = 'Retomar monitoramento'
    estadoSessao.textContent = 'Sessão pausada. Câmera desligada ao sair da página.'
  }
  interfaceCamera.pararTodas()
  pararCronometro()
})

// Soma intervalos ativos usando performance.now. O horário de calendário é registrado separadamente.
function atualizarCronometro() {
  const tempoEmCurso = inicioCronometro === null ? 0 : performance.now() - inicioCronometro
  const tempoAtivo = tempoAcumulado + tempoEmCurso
  verificarCheckin(tempoAtivo)
  const segundos = Math.floor(tempoAtivo / 1000)
  tempoSessao.textContent = [
    Math.floor(segundos / 3600),
    Math.floor(segundos / 60) % 60,
    segundos % 60,
  ].map((valor) => String(valor).padStart(2, '0')).join(':')
}

// Fecha o check-in e acumula o intervalo ativo antes de suspender a atualização do relógio.
function pararCronometro() {
  observacaoVisual.suspender()
  interfaceCamera.pararSessao()
  if (dialogCheckin.open) dialogCheckin.close()
  if (inicioCronometro === null) return
  tempoAcumulado += performance.now() - inicioCronometro
  inicioCronometro = null
  clearInterval(intervaloSessao)
  intervaloSessao = null
  atualizarCronometro()
}

function fecharTelaSessao() {
  pararCronometro()
  telaSessao.hidden = true
  telaSessaoFinalizada.hidden = true
}

// Cada nova sessão começa com cronômetro, pausas e check-ins zerados.
document.querySelector('#preparar-sessao').addEventListener('click', () => {
  pararCronometro()
  idSessao = crypto.randomUUID()
  pacienteIdDaSessao = perfilAtual.id
  registroPendente = null

  indicadoresVisuaisSessao = criarIndicadoresVisuais()
  registroDeteccao = criarRegistroDeteccao()
  observacaoVisual = criarObservacaoVisual()
  ultimaExibicaoDeteccao = -Infinity
  exibirIndicadoresVisuais(document.querySelector('#indicadores-sessao'), indicadoresVisuaisSessao)
  numeroSessao += 1
  tempoAcumulado = 0
  quantidadePausas = 0
  checkinsSessao.length = 0
  proximoCheckin = INTERVALO_CHECKIN_MS
  inicioSessao = null
  fimSessao = null
  atualizarCronometro()
  tituloSessao.textContent = 'Sessão ' + String(numeroSessao).padStart(2, '0')
  estadoSessao.textContent = 'Pronta para iniciar. A câmera será ativada ao começar o monitoramento.'
  botaoAlternarSessao.textContent = 'Iniciar monitoramento'
  botaoFinalizarSessao.disabled = true
  trocarTela(checklistConcluido, telaSessao, tituloSessao)
  botaoAlternarSessao.disabled = false
})

botaoAlternarSessao.addEventListener('click', async () => {
  if (ativandoCameraSessao || salvandoSessao || fimSessao !== null) return
  if (!consentimentoCamera) {
    estadoSessao.textContent = 'Autorize o uso da câmera em Minha conta antes de iniciar o monitoramento.'
    return
  }
  if (inicioCronometro !== null) {
    pararCronometro()
    quantidadePausas += 1
    botaoAlternarSessao.textContent = 'Retomar monitoramento'
    estadoSessao.textContent = 'Sessão pausada. Câmera desligada.'
    return
  }
  const sessaoSolicitada = idSessao
  const contaId = perfilAtual?.id
  ativandoCameraSessao = true
  botaoAlternarSessao.disabled = true
  botaoFinalizarSessao.disabled = true
  estadoSessao.textContent = 'Aguardando acesso à câmera...'
  try {
    const ativa = await interfaceCamera.iniciarSessao()
    if (!ativa || telaSessao.hidden || perfilAtual?.id !== contaId || idSessao !== sessaoSolicitada || !consentimentoCamera) {
      interfaceCamera.pararSessao()
      return
    }
    if (inicioSessao === null) inicioSessao = new Date()
    inicioCronometro = performance.now()
    intervaloSessao = setInterval(atualizarCronometro, 250)
    botaoAlternarSessao.textContent = 'Pausar monitoramento'
    estadoSessao.textContent = 'Sessão em andamento. Câmera ativa. Confira o estado da detecção abaixo da prévia.'
  } catch (erro) {
    if (perfilAtual?.id === contaId && idSessao === sessaoSolicitada) estadoSessao.textContent = mensagemErroCamera(erro)
  } finally {
    ativandoCameraSessao = false
    if (idSessao === sessaoSolicitada) {
      botaoAlternarSessao.disabled = fimSessao !== null
      botaoFinalizarSessao.disabled = inicioSessao === null || salvandoSessao
    }
  }
})

botaoFinalizarSessao.addEventListener('click', async () => {
  if (inicioSessao === null || salvandoSessao) return

  salvandoSessao = true
  botaoFinalizarSessao.disabled = true
  botaoAlternarSessao.disabled = true

  try {
    if (fimSessao === null) {
      fimSessao = new Date()
      pararCronometro()
    }

    registroPendente ??= {
      id: idSessao,
      paciente_id: pacienteIdDaSessao,
      inicio: inicioSessao.toISOString(),
      fim: fimSessao.toISOString(),
      duracao_ativa_ms: Math.round(tempoAcumulado),
      pausas: quantidadePausas,
      checklist: registrarChecklistIndividual(
        perguntasEmUso,
        respostasChecklist,
      ),
      checkins: checkinsSessao.map((item) => ({ ...item })),
      indicadores_visuais: { ...indicadoresVisuaisSessao },
    }

    const sessaoSalva = await salvarSessao(registroPendente)
    registrarSessaoFinalizada(sessaoSalva)
    renderizarUltimaSessao(sessaoSalva)
    duracaoSessaoFinalizada.textContent = tempoSessao.textContent
    document.querySelector('#horario-sessao-finalizada').textContent = formatarPeriodoSessao(inicioSessao, fimSessao)
    document.querySelector('#pausas-sessao-finalizada').textContent = quantidadePausas
    document.querySelector('#checkins-sessao-finalizada').textContent = checkinsSessao.length + ' registrados'
    document.querySelector('#estado-deteccao-finalizada').textContent = descreverDeteccaoSessao(indicadoresVisuaisSessao)
    exibirIndicadoresVisuais(document.querySelector('#indicadores-resumo-sessao'), indicadoresVisuaisSessao)
    trocarTela(
      telaSessao,
      telaSessaoFinalizada,
      tituloSessaoFinalizada,
    )
  } catch {
    estadoSessao.textContent =
      'Não foi possível salvar. Clique em Finalizar sessão para tentar novamente.'
  } finally {
    salvandoSessao = false
    botaoFinalizarSessao.disabled = false
  }
})

botaoVoltarSessao.addEventListener('click', () => mostrarInicioPaciente())

// Mapa das páginas internas do paciente usado pelos botões do menu.
const telasMenuPaciente = {
  'titulo-configuracoes-paciente': document.querySelector('#configuracoes-paciente'),
  'titulo-meu-historico': document.querySelector('#historico-paciente'),
  'titulo-conta-paciente': document.querySelector('#conta-paciente'),
  'titulo-tratamento-paciente': document.querySelector('#tratamento-paciente'),
  'titulo-seguranca-paciente': document.querySelector('#seguranca-paciente'),
}
const fotoContaPaciente = document.querySelector('#foto-conta-paciente')
const arquivoFotoPaciente = document.querySelector('#arquivo-foto-paciente')
const statusFotoPaciente = document.querySelector('#status-foto-paciente')
const fotoPadraoPaciente = fotoContaPaciente.getAttribute('src')
let fotoLocalPaciente = null

function ocultarTelasMenuPaciente() {
  for (const tela of Object.values(telasMenuPaciente)) tela.hidden = true
}

function mostrarTelaMenuPaciente(tela, titulo) {
  if (tela === telasMenuPaciente['titulo-meu-historico']) void atualizarHistoricoPaciente()
  if (tela === telasMenuPaciente['titulo-conta-paciente']) void atualizarVinculosPaciente()
  fecharEdicaoConta()
  ocultarTelasMenuPaciente()
  fecharTelaSessao()
  checklistPaciente.hidden = true
  checklistConcluido.hidden = true
  trocarTela(inicioPaciente, tela, titulo)
}

// Libera a URL temporária da foto para evitar manter arquivos locais em memória.
function limparFotoPaciente() {
  if (fotoLocalPaciente !== null) URL.revokeObjectURL(fotoLocalPaciente)
  fotoLocalPaciente = null
  fotoContaPaciente.src = fotoPadraoPaciente
  fotoContaPaciente.classList.remove('conta-foto-local')
  arquivoFotoPaciente.value = ''
  statusFotoPaciente.textContent = ''
}

document.querySelector('#alterar-foto-paciente').addEventListener('click', () => {
  arquivoFotoPaciente.click()
})

arquivoFotoPaciente.addEventListener('change', async () => {
  const [arquivo] = arquivoFotoPaciente.files
  if (!arquivo || !perfilAtual || salvandoDadosPaciente) return
  salvandoDadosPaciente = true
  botaoEditarConta.disabled = true
  const contaId = perfilAtual.id
  const botaoFoto = document.querySelector('#alterar-foto-paciente')
  botaoFoto.disabled = true
  statusFotoPaciente.textContent = 'Salvando foto...'
  try {
    const perfil = await atualizarFoto(arquivo)
    if (perfilAtual?.id !== contaId) return
    perfilAtual = { ...perfilAtual, foto_path: perfil.foto_path, fotoUrl: perfil.fotoUrl }
    fotoContaPaciente.src = perfil.fotoUrl || fotoPadraoPaciente
    fotoContaPaciente.classList.toggle('conta-foto-local', Boolean(perfil.fotoUrl))
    statusFotoPaciente.textContent = perfil.avisoFoto || 'Foto salva na sua conta.'
  } catch (erro) {
    if (perfilAtual?.id === contaId) statusFotoPaciente.textContent = erro.message || 'Não foi possível salvar a foto.'
  } finally {
    arquivoFotoPaciente.value = ''
    botaoFoto.disabled = false
    botaoEditarConta.disabled = false
    salvandoDadosPaciente = false
  }
})

// Perfil do paciente: os dados salvos no Supabase alimentam a conta e a saudação.
const botaoEditarConta = document.querySelector('#editar-conta-paciente')
const dadosConta = document.querySelector('#dados-conta-paciente')
const formularioConta = document.querySelector('#form-editar-conta')
const statusEdicaoConta = document.querySelector('#status-edicao-conta')
const campoNomeConta = formularioConta.elements.nome
const dadosIniciaisConta = { nome: '', email: '', telefone: '', nascimento: '' }
let dadosSalvosConta = { ...dadosIniciaisConta }
let salvandoDadosPaciente = false

function renderizarDadosConta() {
  const exibicao = {
    ...dadosSalvosConta,
    telefone: dadosSalvosConta.telefone || 'Não informado',
    nascimento: dadosSalvosConta.nascimento
      ? dadosSalvosConta.nascimento.split('-').reverse().join('/')
      : 'Não informada',
  }

  for (const elemento of dadosConta.querySelectorAll('[data-campo-conta]')) {
    elemento.textContent = exibicao[elemento.dataset.campoConta] || 'Não informado'
  }

  const nome = dadosSalvosConta.nome
  document.querySelector('#nome-avatar-paciente').textContent = nome || 'Minha conta'
  tituloAcessoPaciente.textContent = nome ? 'Olá, ' + nome.split(/\s+/)[0] : 'Olá'
}

function fecharEdicaoConta() {
  formularioConta.hidden = true
  dadosConta.hidden = false
  botaoEditarConta.hidden = false
  statusEdicaoConta.textContent = ''
  campoNomeConta.setCustomValidity('')
}

function renderizarUltimaSessao(sessao) {
  const data = document.querySelector('#ultima-sessao-data')
  const duracao = document.querySelector('#ultima-sessao-duracao')
  const status = document.querySelector('#ultima-sessao-status')
  status.hidden = !sessao
  if (!sessao) {
    data.textContent = 'Nenhuma sessão finalizada.'
    duracao.textContent = ''
    status.textContent = ''
    return
  }
  data.textContent = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(sessao.inicio))
  const minutos = Math.floor(sessao.duracao_ativa_ms / 60000)
  duracao.textContent = 'Duração: ' + Math.floor(minutos / 60) + 'h ' + (minutos % 60) + 'min'
  status.textContent = sessao.duracao_ativa_ms >= 7200000 ? 'Registro completo' : 'Registro parcial'
}

function aplicarPerfilPaciente(perfil) {
  dadosSalvosConta = {
    nome: perfil.nome ?? '',
    email: perfil.email ?? '',
    telefone: perfil.telefone ?? '',
    nascimento: perfil.nascimento ?? '',
  }
  limparFotoPaciente()
  fotoContaPaciente.src = perfil.fotoUrl || fotoPadraoPaciente
  fotoContaPaciente.classList.toggle('conta-foto-local', Boolean(perfil.fotoUrl))
  statusFotoPaciente.textContent = perfil.avisoFoto || ''
  document.querySelector('#email-pendente-conta').textContent = perfil.emailPendente
    ? 'Confirme a alteração para ' + perfil.emailPendente + ' pelo link enviado por e-mail.'
    : ''
  renderizarDadosConta()
}

function limparDadosContaPaciente() {
  renderizarUltimaSessao(null)
  document.querySelector('#email-pendente-conta').textContent = ''
  for (const lista of document.querySelectorAll('[data-lista-vinculos]')) lista.replaceChildren()
  for (const status of document.querySelectorAll('[data-status-vinculos]')) status.textContent = ''
  for (const elemento of document.querySelectorAll('[data-profissional-vinculado]')) elemento.textContent = 'Nenhum profissional vinculado'
  dadosSalvosConta = { ...dadosIniciaisConta }
  renderizarDadosConta()
}

botaoEditarConta.addEventListener('click', () => {
  for (const [campo, valor] of Object.entries(dadosSalvosConta)) {
    formularioConta.elements.namedItem(campo).value = valor
  }
  statusEdicaoConta.textContent = ''
  dadosConta.hidden = true
  botaoEditarConta.hidden = true
  formularioConta.hidden = false
  campoNomeConta.focus()
})

campoNomeConta.addEventListener('input', () => campoNomeConta.setCustomValidity(''))

document.querySelector('#cancelar-edicao-conta').addEventListener('click', () => {
  fecharEdicaoConta()
  botaoEditarConta.focus()
})

formularioConta.addEventListener('submit', async (evento) => {
  evento.preventDefault()
  if (!perfilAtual || salvandoDadosPaciente) return
  const dados = Object.fromEntries(new FormData(formularioConta))
  dados.nome = dados.nome.trim()
  campoNomeConta.setCustomValidity(dados.nome ? '' : 'Informe seu nome completo.')
  if (!formularioConta.reportValidity()) return
  salvandoDadosPaciente = true
  document.querySelector('#alterar-foto-paciente').disabled = true
  const contaId = perfilAtual.id
  const controles = Array.from(formularioConta.querySelectorAll('input, button'))
  formularioConta.setAttribute('aria-busy', 'true')
  controles.forEach((controle) => { controle.disabled = true })
  statusEdicaoConta.textContent = 'Salvando informações...'
  try {
    const { perfil, avisoEmail } = await atualizarPerfil(dados)
    if (perfilAtual?.id !== contaId) return
    perfilAtual = perfil
    aplicarPerfilPaciente(perfil)
    fecharEdicaoConta()
    statusEdicaoConta.textContent = avisoEmail || (perfil.emailPendente
      ? 'Dados salvos. Confira seu e-mail para confirmar a alteração do endereço.'
      : 'Informações salvas com sucesso.')
    botaoEditarConta.focus()
  } catch (erro) {
    if (perfilAtual?.id === contaId) {
      statusEdicaoConta.textContent = ['42703', 'PGRST204', '42501'].includes(erro.code)
        ? 'Não foi possível salvar. Confira os campos e permissões do banco usando o SQL de configuração do perfil.'
        : 'Não foi possível salvar suas informações. Tente novamente.'
    }
  } finally {
    salvandoDadosPaciente = false
    document.querySelector('#alterar-foto-paciente').disabled = false
    formularioConta.removeAttribute('aria-busy')
    controles.forEach((controle) => { controle.disabled = false })
  }
})

// Histórico persistente da conta autenticada. A lista de exibição é derivada dos registros do banco.
const sessoesFinalizadas = []
const registrosHistorico = []
let versaoConsultaHistorico = 0
const filtroHistorico = document.querySelector('#filtro-historico')
const datasHistorico = document.querySelector('#datas-historico')
const dataDeHistorico = document.querySelector('#historico-de')
const dataAteHistorico = document.querySelector('#historico-ate')
const estadoHistorico = document.querySelector('#estado-historico')
const listaHistorico = document.querySelector('#lista-historico')
const modeloHistorico = document.querySelector('#item-historico')
const formatoDia = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' })

function chaveDataLocal(data) {
  return [
    data.getFullYear(),
    String(data.getMonth() + 1).padStart(2, '0'),
    String(data.getDate()).padStart(2, '0'),
  ].join('-')
}

function aplicarRegistrosHistorico(registros) {
  registrosHistorico.splice(0, registrosHistorico.length, ...registros)
  sessoesFinalizadas.splice(0, sessoesFinalizadas.length, ...mapearSessoesHistorico(registros))
  renderizarHistorico()
}

async function atualizarHistoricoPaciente() {
  if (perfilAtual?.tipo !== 'paciente') return
  const contaId = perfilAtual.id
  const consulta = ++versaoConsultaHistorico
  const status = document.querySelector('#status-carga-historico')
  const botao = document.querySelector('#atualizar-historico-paciente')
  botao.disabled = true
  status.textContent = 'Carregando sessões salvas...'
  try {
    const registros = await listarSessoesPaciente()
    if (perfilAtual?.id !== contaId || consulta !== versaoConsultaHistorico) return
    aplicarRegistrosHistorico(registros)
    renderizarUltimaSessao(registros[0] ?? null)
    status.textContent = 'Histórico atualizado.'
  } catch {
    if (perfilAtual?.id === contaId && consulta === versaoConsultaHistorico) {
      status.textContent = 'Não foi possível atualizar o histórico. Tente novamente.'
      if (!registrosHistorico.length) document.querySelector('#ultima-sessao-data').textContent = 'Não foi possível carregar a última sessão.'
    }
  } finally {
    if (consulta === versaoConsultaHistorico) botao.disabled = false
  }
}
document.querySelector('#atualizar-historico-paciente').addEventListener('click', atualizarHistoricoPaciente)

function registrarSessaoFinalizada(registro) {
  versaoConsultaHistorico++ // Uma consulta anterior não pode apagar uma sessão recém-salva.
  document.querySelector('#atualizar-historico-paciente').disabled = false
  const registros = registrosHistorico.filter((item) => item.id !== registro.id)
  aplicarRegistrosHistorico([...registros, registro])
  document.querySelector('#status-carga-historico').textContent = 'Sessão salva na sua conta.'
}

function criarItemHistorico(sessao) {
  const item = modeloHistorico.content.cloneNode(true)
  const data = formatoDia.format(sessao.data).replace('.', '')
  item.querySelector('[data-sessao-data]').textContent = data.charAt(0).toUpperCase() + data.slice(1)
  item.querySelector('[data-sessao-status]').textContent = sessao.completa ? 'Completo' : 'Parcial'
  item.querySelector('[data-sessao-duracao]').textContent = sessao.duracao
  item.querySelector('[data-sessao-numero]').textContent = sessao.numero
  item.querySelector('[data-sessao-deteccao]').textContent = descreverDeteccaoSessao(sessao.indicadoresVisuais)
  item.querySelector('[data-sessao-pausas]').textContent = sessao.pausas
  item.querySelector('[data-sessao-checkins]').textContent = (sessao.checkins?.length ?? 0) + ' registrados'
  item.querySelector('[data-sessao-horario]').textContent = sessao.fim
    ? formatarPeriodoSessao(new Date(sessao.inicio), new Date(sessao.fim)) : 'Horário final não registrado'

  exibirIndicadoresVisuais(item.querySelector('[data-indicadores-historico]'), sessao.indicadoresVisuais)
  const checklist = item.querySelector('[data-sessao-checklist]')
  respostasDaSessao(sessao, perguntasChecklist).forEach(({ categoria: topico, pergunta, resposta: textoResposta }) => {
    const rotulo = document.createElement('dt')
    rotulo.textContent = topico
    rotulo.title = pergunta
    const resposta = document.createElement('dd')
    resposta.textContent = textoResposta ?? 'Não respondida'
    checklist.append(rotulo, resposta)
  })
  return item
}

// Filtra pelo dia local de início da sessão e valida o intervalo personalizado.
function renderizarHistorico() {
  const periodo = new FormData(filtroHistorico).get('periodo')
  const personalizado = periodo === 'personalizado'
  datasHistorico.hidden = !personalizado
  listaHistorico.replaceChildren()

  const hoje = new Date()
  const inicio = new Date(hoje)
  if (periodo === 'semana') inicio.setDate(hoje.getDate() - (hoje.getDay() + 6) % 7)
  if (periodo === 'mes') inicio.setDate(1)

  const de = personalizado ? dataDeHistorico.value : chaveDataLocal(inicio)
  const ate = personalizado ? dataAteHistorico.value : chaveDataLocal(hoje)
  if (!de || !ate || de > ate) {
    estadoHistorico.textContent = 'Selecione um intervalo de datas válido.'
    return
  }

  const sessoesDoPeriodo = sessoesFinalizadas.filter(({ data }) => {
    const dia = chaveDataLocal(data)
    return dia >= de && dia <= ate
  })
  estadoHistorico.textContent = sessoesDoPeriodo.length ? '' : 'Nenhuma sessão finalizada neste período.'
  listaHistorico.replaceChildren(...sessoesDoPeriodo.map(criarItemHistorico))
}

filtroHistorico.addEventListener('change', renderizarHistorico)
filtroHistorico.addEventListener('submit', (evento) => evento.preventDefault())
document.querySelector('#abrir-historico-paciente').addEventListener('click', () => {
  mostrarTelaMenuPaciente(telasMenuPaciente['titulo-meu-historico'], document.querySelector('#titulo-meu-historico'))
})
renderizarHistorico()

function formatarPeriodoSessao(inicio, fim) {
  const horario = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  if (chaveDataLocal(inicio) === chaveDataLocal(fim)) {
    return horario.format(inicio) + ' até ' + horario.format(fim)
  }
  const dataHora = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'medium' })
  return dataHora.format(inicio) + ' até ' + dataHora.format(fim)
}

// Cada lista pertence ao profissional autenticado e é consultada no banco.
const pacientesProfissional = []
let carregandoDashboard = false

const telaProfissional = document.querySelector('#tela-profissional')
const tituloDashboardProfissional = document.querySelector('#titulo-dashboard-profissional')
const menuProfissional = document.querySelector('#menu-profissional')
const notificacoesProfissional = document.querySelector('#notificacoes-profissional')
const temaProfissional = document.querySelector('#tema-profissional')

async function carregarDashboardProfissional() {
  if (perfilAtual?.tipo !== 'profissional' || carregandoDashboard) return
  const contaId = perfilAtual.id
  const status = document.querySelector('#status-dashboard-profissional')
  const botao = document.querySelector('#atualizar-dashboard-profissional')
  carregandoDashboard = true
  botao.disabled = true
  pacientesProfissional.length = 0
  renderizarDashboardProfissional()
  status.textContent = 'Carregando pacientes e sessões...'
  try {
    const vinculos = await listarVinculos('profissional')
    const sessoes = await carregarSessoesVinculadas(vinculos.filter((v) => v.status === 'ativo').map((v) => v.paciente_id))
    if (perfilAtual?.id !== contaId) return
    pacientesProfissional.push(...montarPacientes(vinculos, sessoes))
    renderizarDashboardProfissional()
    status.textContent = 'Dados atualizados.'
  } catch (erro) {
    if (perfilAtual?.id === contaId) status.textContent = mensagemVinculos(erro)
  } finally {
    carregandoDashboard = false
    botao.disabled = false
  }
}
document.querySelector('#atualizar-dashboard-profissional').addEventListener('click', carregarDashboardProfissional)

async function atualizarVinculosPaciente() {
  if (perfilAtual?.tipo !== 'paciente') return
  const contaId = perfilAtual.id
  const statusLista = [...document.querySelectorAll('[data-status-vinculos]')]
  const listas = [...document.querySelectorAll('[data-lista-vinculos]')]
  statusLista.forEach((status) => { status.textContent = 'Carregando vínculos...' })
  listas.forEach((lista) => lista.replaceChildren())
  try {
    const vinculos = await listarVinculos('paciente')
    if (perfilAtual?.id !== contaId) return
    const ativo = vinculos.find((v) => v.status === 'ativo')
    for (const elemento of document.querySelectorAll('[data-profissional-vinculado]')) {
      elemento.textContent = ativo?.profissional?.nome || 'Nenhum profissional vinculado'
    }
    for (const lista of listas) {
      for (const vinculo of vinculos.filter((v) => v.status === 'pendente')) {
        const card = document.createElement('article')
        card.className = 'border rounded-3 p-3 mb-2'
        const nome = document.createElement('p')
        nome.className = 'fw-bold mb-1'
        nome.textContent = vinculo.profissional?.nome || 'Profissional de saúde'
        const descricao = document.createElement('p')
        descricao.className = 'small'
        descricao.textContent = 'Solicita acesso às suas sessões, respostas do checklist e check-ins para seu acompanhamento. Aceite somente se reconhecer este profissional.'
        const mensagem = document.createElement('p')
        mensagem.className = 'small mb-0'
        mensagem.setAttribute('role', 'status')
        const controles = document.createElement('div')
        controles.className = 'd-flex gap-2 mb-2'
        for (const [aceitar, rotulo] of [[true, 'Aceitar vínculo'], [false, 'Recusar']]) {
          const botao = document.createElement('button')
          botao.type = 'button'
          botao.className = aceitar ? 'btn login-entrar rounded-pill' : 'btn paciente-controle rounded-pill'
          botao.textContent = rotulo
          botao.addEventListener('click', async () => {
            const botoes = [...controles.querySelectorAll('button')]
            botoes.forEach((b) => { b.disabled = true })
            try {
              await responderVinculo(vinculo.id, aceitar)
              if (perfilAtual?.id === contaId) await atualizarVinculosPaciente()
            } catch (erro) {
              mensagem.textContent = mensagemVinculos(erro)
              botoes.forEach((b) => { b.disabled = false })
            }
          })
          controles.append(botao)
        }
        card.append(nome, descricao, controles, mensagem)
        lista.append(card)
    }
    }
    statusLista.forEach((status) => { status.textContent = ativo
      ? 'Vínculo ativo. Seu profissional pode consultar as sessões salvas.'
      : vinculos.some((v) => v.status === 'pendente') ? 'Confira as solicitações abaixo para vincular sua conta.'
      : 'Nenhum vínculo ativo. Peça ao profissional que solicite o vínculo usando o e-mail desta conta.' })
  } catch (erro) {
    if (perfilAtual?.id === contaId) statusLista.forEach((status) => { status.textContent = mensagemVinculos(erro) })
  }
}
for (const botao of document.querySelectorAll('[data-atualizar-vinculos]')) botao.addEventListener('click', atualizarVinculosPaciente)

// Calcula indicadores e cria os cartões de pacientes a partir da lista do profissional.
function renderizarDashboardProfissional() {
  document.querySelector('#profissional-pacientes-ativos').textContent =
    pacientesProfissional.filter((paciente) => paciente.ativo).length
  document.querySelector('#profissional-sessoes-semana').textContent =
    pacientesProfissional.reduce((total, paciente) => total + paciente.sessoesSemana, 0)
  document.querySelector('#profissional-solicitacoes').textContent =
    pacientesProfissional.filter((paciente) => !paciente.ativo).length

  const modelo = document.querySelector('#profissional-item-paciente')
  const pacientesOrdenados = pacientesProfissional.filter((paciente) => paciente.ativo)
  if (preferenciasProfissional.ordem === 'nome') pacientesOrdenados.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  const itens = pacientesOrdenados.map((paciente) => {
    const item = modelo.content.cloneNode(true)
    item.querySelector('[data-abrir-paciente]').addEventListener('click', () => abrirPerfilPaciente(paciente))
    item.querySelector('[data-paciente-nome]').textContent = paciente.nome
    item.querySelector('[data-paciente-ultima-sessao]').textContent = paciente.ultimaSessao
    item.querySelector('[data-paciente-tempo]').textContent = paciente.tempoTotal
    return item
  })
  if (!itens.length) {
    const vazio = document.createElement('p')
    vazio.textContent = 'Nenhum paciente ativo vinculado. Em Gerenciar pacientes, solicite o vínculo com o e-mail de uma conta de paciente. O paciente precisa aceitar para liberar suas sessões.'
    itens.push(vazio)
  }
  document.querySelector('#profissional-lista-pacientes').replaceChildren(...itens)
  renderizarSolicitacoesPacientes()
}

document.querySelector('#abrir-menu-profissional').addEventListener('click', () => {
  notificacoesProfissional.open = false
  menuProfissional.showModal()
})
document.querySelector('#fechar-menu-profissional').addEventListener('click', () => menuProfissional.close())
menuProfissional.addEventListener('click', (evento) => {
  if (evento.target === menuProfissional) menuProfissional.close()
})
document.querySelector('#inicio-profissional').addEventListener('click', () => {
  menuProfissional.close()
  voltarDashboardProfissional()
  void carregarDashboardProfissional()
})
document.querySelector('#sair-profissional').addEventListener('click', async () => {
  try {
    await sair()
  } catch {
    document.querySelector('#status-saida-profissional').textContent = 'Não foi possível sair. Tente novamente.'
    return
  }
  perfilAtual = null
  pacientesProfissional.length = 0
  pacienteSelecionado = null
  versaoCargaAnotacoes++
  versaoCargaProtocolo++
  campoAnotacaoSemanal.value = campoComentarioSessao.value = ''
  listaAnotacoesSemanais.replaceChildren()
  listaComentariosSessao.replaceChildren()
  for (const id of ['anotacoes-relatorios-lista', 'anotacoes-sessoes-lista']) document.getElementById(id).replaceChildren()
  sessaoComentada = null
  listaProtocolo.replaceChildren()
  perguntasPerfilPaciente.replaceChildren()
  statusProtocolo.textContent = ''
  document.querySelector('#status-protocolo-perfil').textContent = ''
  renderizarDashboardProfissional()
  reiniciarContaProfissional()
  menuProfissional.close()
  notificacoesProfissional.open = false
  formularioLogin.reset()
  ultimoPerfil = null
  trocarTela(telaProfissional, telaInicio, botaoComecar)
})
temaProfissional.addEventListener('click', () => alternarTemaConfiguracoes('profissional'))
document.addEventListener('click', (evento) => {
  if (!notificacoesProfissional.contains(evento.target)) notificacoesProfissional.open = false
})
notificacoesProfissional.addEventListener('keydown', (evento) => {
  if (evento.key !== 'Escape' || !notificacoesProfissional.open) return
  notificacoesProfissional.open = false
  notificacoesProfissional.querySelector('summary').focus()
})

// Navegação entre dashboard e perfil individual dentro da área profissional.
const dashboardProfissional = document.querySelector('#dashboard-profissional')
const perfilProfissionalPaciente = document.querySelector('#perfil-profissional-paciente')
const tituloPerfilProfissionalPaciente = document.querySelector('#titulo-perfil-profissional-paciente')
const perguntasPerfilPaciente = document.querySelector('#perfil-checklist')
const botaoTodasPerguntas = document.querySelector('#perfil-todas-perguntas')

function voltarDashboardProfissional(focar = true) {
  fecharEdicaoProfissional()
  document.querySelector('#configuracoes-profissional').hidden = true
  telaContaProfissional.hidden = true
  telaAnotacoesProfissional.hidden = true
  telaEvolucaoPaciente.hidden = true
  telaSessoesDia.hidden = true
  telaDetalheSessao.hidden = true
  telaRelatorioSemanal.hidden = true
  configuracaoProtocolo.hidden = true
  perfilProfissionalPaciente.hidden = true
  dashboardProfissional.hidden = false
  if (focar) tituloDashboardProfissional.focus()
}

function abrirPerfilPaciente(paciente) {
  if (salvandoProtocolo) return
  pacienteSelecionado = paciente
  fecharEdicaoProfissional()
  document.querySelector('#configuracoes-profissional').hidden = true
  telaContaProfissional.hidden = true
  telaAnotacoesProfissional.hidden = true
  telaEvolucaoPaciente.hidden = true
  telaSessoesDia.hidden = true
  telaDetalheSessao.hidden = true
  telaRelatorioSemanal.hidden = true
  configuracaoProtocolo.hidden = true
  tituloPerfilProfissionalPaciente.textContent = paciente.nome
  document.querySelector('#perfil-sessoes-semana').textContent = paciente.sessoesSemana
  document.querySelector('#perfil-tempo-total').textContent = paciente.tempoTotal
  document.querySelector('#perfil-ultima-sessao').textContent = paciente.ultimaSessao.replace('Última sessão: ', '')
  trocarTela(dashboardProfissional, perfilProfissionalPaciente, tituloPerfilProfissionalPaciente)
  void carregarProtocoloSelecionado(paciente)
  void carregarAnotacoesPaciente(paciente)
}

botaoTodasPerguntas.addEventListener('click', () => {
  const expandido = botaoTodasPerguntas.getAttribute('aria-expanded') !== 'true'
  Array.from(perguntasPerfilPaciente.children).forEach((item, indice) => {
    item.hidden = !expandido && indice >= 3
  })
  botaoTodasPerguntas.setAttribute('aria-expanded', String(expandido))
  botaoTodasPerguntas.textContent = expandido ? 'Mostrar apenas 3 perguntas' : 'Ver todas as ' + pacienteSelecionado.protocolo.length + ' perguntas'
})

document.querySelector('#voltar-dashboard-profissional').addEventListener('click', () => voltarDashboardProfissional())

const configuracaoProtocolo = document.querySelector('#configuracao-protocolo')
const tituloConfiguracaoProtocolo = document.querySelector('#titulo-configuracao-protocolo')
const listaProtocolo = document.querySelector('#lista-protocolo')
const modeloPerguntaProtocolo = document.querySelector('#modelo-pergunta-protocolo')
const statusProtocolo = document.querySelector('#status-protocolo')
let pacienteSelecionado = null

// O banco confirma a alteração antes de atualizar os cartões. Uma revisão evita
// sobrescrever mudanças feitas em outra aba. A sessão conserva sua própria cópia.
let versaoCargaProtocolo = 0
let salvandoProtocolo = false
const botaoRestaurarProtocolo = document.querySelector('#restaurar-protocolo')

function renderizarProtocoloPerfil() {
  const protocolo = pacienteSelecionado?.protocolo ?? []
  perguntasPerfilPaciente.replaceChildren(...protocolo.map(({ categoria, pergunta, ativa }, indice) => {
    const item = document.createElement('li')
    item.className = 'protocolo-bloco p-3 rounded-3'
    item.textContent = categoria + (ativa ? ' · Ativa' : ' · Inativa') + ' — ' + pergunta
    item.hidden = indice >= 3
    return item
  }))
  botaoTodasPerguntas.setAttribute('aria-expanded', 'false')
  botaoTodasPerguntas.textContent = 'Ver todas as ' + protocolo.length + ' perguntas'
  botaoTodasPerguntas.disabled = !protocolo.length
}
async function carregarProtocoloSelecionado(paciente = pacienteSelecionado) {
  if (!paciente || perfilAtual?.tipo !== 'profissional' || salvandoProtocolo) return
  const contaId = perfilAtual.id, versao = ++versaoCargaProtocolo
  const estadoPerfil = document.querySelector('#status-protocolo-perfil')
  document.querySelector('#editar-protocolo').disabled = true
  botaoRestaurarProtocolo.disabled = true
  botaoTodasPerguntas.disabled = true
  listaProtocolo.replaceChildren()
  paciente.protocolo = null
  perguntasPerfilPaciente.replaceChildren()
  estadoPerfil.textContent = statusProtocolo.textContent = 'Carregando protocolo salvo...'
  try {
    const registro = await carregarProtocoloVinculo(paciente.vinculoId)
    if (perfilAtual?.id !== contaId || pacienteSelecionado !== paciente || versao !== versaoCargaProtocolo) return
    paciente.protocoloRegistro = registro
    paciente.protocolo = registro?.perguntas ?? criarProtocoloBase(perguntasChecklist)
    renderizarProtocoloPerfil()
    if (!configuracaoProtocolo.hidden) renderizarEditorProtocolo()
    document.querySelector('#editar-protocolo').disabled = false
    botaoRestaurarProtocolo.disabled = false
    estadoPerfil.textContent = statusProtocolo.textContent = registro
      ? 'Protocolo salvo · revisão ' + registro.revisao + '. Alterações valem para os próximos checklists.'
      : 'Protocolo padrão. As alterações serão salvas para este paciente.'
  } catch (erro) {
    if (perfilAtual?.id === contaId && pacienteSelecionado === paciente && versao === versaoCargaProtocolo) {
      estadoPerfil.textContent = statusProtocolo.textContent = mensagemProtocolo(erro)
    }
  }
}
function renderizarEditorProtocolo(posicoes = null) {
  listaProtocolo.replaceChildren(...pacienteSelecionado.protocolo.map(criarCartaoProtocolo))
  if (!posicoes || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  for (const elemento of listaProtocolo.children) {
    const antes = posicoes.get(elemento.dataset.questao)
    const deslocamento = antes - elemento.getBoundingClientRect().top
    if (!Number.isFinite(deslocamento) || Math.abs(deslocamento) < 1) continue
    elemento.animate([{ transform: 'translateY(' + deslocamento + 'px)' }, { transform: 'translateY(0)' }],
      { duration: 350, easing: 'cubic-bezier(.22, 1, .36, 1)' })
  }
}
async function gravarAlteracaoProtocolo(proximo, mensagem, posicoes = null, focoId = null) {
  if (salvandoProtocolo || !pacienteSelecionado?.protocolo || perfilAtual?.tipo !== 'profissional') return false
  const paciente = pacienteSelecionado, contaId = perfilAtual.id
  salvandoProtocolo = true
  const controles = [...listaProtocolo.querySelectorAll('input,textarea,button'), botaoRestaurarProtocolo,
    document.querySelector('#recarregar-protocolo'), document.querySelector('#recarregar-protocolo-perfil')]
  const estados = controles.map((el) => [el, el.disabled])
  controles.forEach((el) => { el.disabled = true })
  statusProtocolo.textContent = 'Salvando protocolo...'
  try {
    const registro = await salvarProtocoloVinculo(paciente.vinculoId, proximo, paciente.protocoloRegistro?.revisao ?? null)
    if (perfilAtual?.id !== contaId || pacienteSelecionado !== paciente) return false
    paciente.protocoloRegistro = registro
    paciente.protocolo = registro.perguntas
    renderizarEditorProtocolo(posicoes)
    renderizarProtocoloPerfil()
    statusProtocolo.textContent = mensagem + ' Salvo no banco (revisão ' + registro.revisao + ').'
    document.querySelector('#status-protocolo-perfil').textContent = 'Protocolo salvo · revisão ' + registro.revisao + '.'
    const cartao = [...listaProtocolo.children].find((el) => el.dataset.questao === focoId)
    cartao?.querySelector('[data-editar]')?.focus({ preventScroll: true })
    return true
  } catch (erro) {
    if (perfilAtual?.id === contaId && pacienteSelecionado === paciente) statusProtocolo.textContent = mensagemProtocolo(erro)
    return false
  } finally {
    salvandoProtocolo = false
    for (const [el, estado] of estados) if (el.isConnected) el.disabled = estado
  }
}
function criarCartaoProtocolo(questao) {
  const fragmento = modeloPerguntaProtocolo.content.cloneNode(true)
  const cartao = fragmento.querySelector('article')
  cartao.dataset.questao = questao.id
  const leitura = cartao.querySelector('[data-leitura]'), formulario = cartao.querySelector('form')
  const editar = cartao.querySelector('[data-editar]'), ativa = cartao.querySelector('[data-ativa]')
  const indice = pacienteSelecionado.protocolo.indexOf(questao)
  cartao.querySelector('[data-numero-pergunta]').textContent = String(indice + 1).padStart(2, '0')
  cartao.querySelector('[data-numero-pergunta]').setAttribute('aria-label', 'Posição ' + (indice + 1))
  cartao.querySelector('[data-categoria]').textContent = questao.categoria
  cartao.querySelector('[data-origem]').textContent = questao.personalizada ? 'Personalizada' : 'Base'
  cartao.querySelector('[data-pergunta]').textContent = questao.pergunta
  cartao.querySelector('[data-status-ativa]').textContent = questao.ativa ? 'Ativa' : 'Inativa'
  ativa.checked = questao.ativa
  const subir = cartao.querySelector('[data-subir]'), descer = cartao.querySelector('[data-descer]')
  subir.disabled = indice === 0; descer.disabled = indice === pacienteSelecionado.protocolo.length - 1
  subir.setAttribute('aria-label', 'Subir pergunta de ' + questao.categoria)
  descer.setAttribute('aria-label', 'Descer pergunta de ' + questao.categoria)
  for (const [botao, direcao] of [[subir, -1], [descer, 1]]) botao.addEventListener('click', async () => {
    if (salvandoProtocolo) return
    if (listaProtocolo.querySelector('form:not([hidden])')) {
      statusProtocolo.textContent = 'Salve ou cancele a edição antes de reorganizar as perguntas.'; return
    }
    const proximo = structuredClone(pacienteSelecionado.protocolo)
    const novaPosicao = moverPerguntaProtocolo(proximo, proximo[indice], direcao)
    const posicoes = new Map([...listaProtocolo.children].map((el) => [el.dataset.questao, el.getBoundingClientRect().top]))
    for (const el of listaProtocolo.children) for (const animacao of el.getAnimations()) animacao.cancel()
    await gravarAlteracaoProtocolo(proximo, questao.categoria + ' agora está na posição ' + (novaPosicao + 1) + '.', posicoes, questao.id)
  })
  cartao.querySelector('[data-respostas]').replaceChildren(...questao.respostas.map((texto) => {
    const bloco = document.createElement('span'); bloco.className = 'protocolo-bloco protocolo-resposta'; bloco.textContent = texto; return bloco
  }))
  ativa.addEventListener('change', async () => {
    if (salvandoProtocolo) return
    if (listaProtocolo.querySelector('form:not([hidden])')) {
      ativa.checked = questao.ativa; statusProtocolo.textContent = 'Salve ou cancele a edição antes de alterar a ativação.'; return
    }
    const proximo = structuredClone(pacienteSelecionado.protocolo)
    proximo[indice].ativa = ativa.checked
    if (!await gravarAlteracaoProtocolo(proximo, 'Ativação atualizada.', null, questao.id)) ativa.checked = questao.ativa
  })
  editar.addEventListener('click', () => {
    if (salvandoProtocolo) return
    if (listaProtocolo.querySelector('form:not([hidden])')) {
      statusProtocolo.textContent = 'Salve ou cancele a edição atual antes de editar outra pergunta.'; return
    }
    formulario.elements.categoria.value = questao.categoria
    formulario.elements.pergunta.value = questao.pergunta
    questao.respostas.forEach((r,i) => { formulario.elements.namedItem('resposta' + (i + 1)).value = r })
    for (const campo of formulario.elements) campo.setCustomValidity?.('')
    trocarTela(leitura, formulario, formulario.elements.pergunta)
  })
  cartao.querySelector('[data-cancelar]').addEventListener('click', () => trocarTela(formulario, leitura, editar))
  formulario.addEventListener('input', (e) => e.target.setCustomValidity(''))
  formulario.addEventListener('submit', async (e) => {
    e.preventDefault()
    if (salvandoProtocolo) return
    for (const campo of formulario.elements) if (campo.required) campo.setCustomValidity(campo.value.trim() ? '' : 'Preencha este campo.')
    if (!formulario.reportValidity()) return
    const proximo = structuredClone(pacienteSelecionado.protocolo), q = proximo[indice]
    q.categoria = formulario.elements.categoria.value.trim()
    q.pergunta = formulario.elements.pergunta.value.trim()
    q.respostas = [1,2,3].map((i) => formulario.elements.namedItem('resposta' + i).value.trim())
    const base = perguntasChecklist.find((_,i) => q.id === 'base-' + i)
    q.personalizada = !base || q.categoria !== base[0] || q.pergunta !== base[1] || q.respostas.some((r,i) => r !== base[2][i])
    await gravarAlteracaoProtocolo(proximo, 'Pergunta atualizada.', null, questao.id)
  })
  return fragmento
}
document.querySelector('#editar-protocolo').addEventListener('click', () => {
  if (!pacienteSelecionado?.protocolo) return
  document.querySelector('#subtitulo-configuracao-protocolo').textContent = 'Personalize as perguntas do checklist para ' + pacienteSelecionado.nome
  statusProtocolo.textContent = 'Cada alteração confirmada é salva no banco e vale para novos checklists.'
  renderizarEditorProtocolo()
  trocarTela(perfilProfissionalPaciente, configuracaoProtocolo, tituloConfiguracaoProtocolo)
})
document.querySelector('#voltar-perfil-protocolo').addEventListener('click', () => {
  if (!salvandoProtocolo) abrirPerfilPaciente(pacienteSelecionado)
})
for (const id of ['#recarregar-protocolo', '#recarregar-protocolo-perfil']) document.querySelector(id).addEventListener('click', () => carregarProtocoloSelecionado())
botaoRestaurarProtocolo.addEventListener('click', async () => {
  if (listaProtocolo.querySelector('form:not([hidden])')) {
    statusProtocolo.textContent = 'Salve ou cancele a edição antes de restaurar o padrão.'; return
  }
  await gravarAlteracaoProtocolo(criarProtocoloBase(perguntasChecklist), 'As sete perguntas foram restauradas e reativadas.')
})

// Relatórios reutilizam as sessões; anotações são carregadas do vínculo no banco.
const telaRelatorioSemanal = document.querySelector('#relatorio-semanal')
const seletorSemanaRelatorio = document.querySelector('#relatorio-semana')
const campoAnotacaoSemanal = document.querySelector('#anotacao-semanal')
const statusAnotacaoSemanal = document.querySelector('#status-anotacao-semanal')
const listaAnotacoesSemanais = document.querySelector('#lista-anotacoes-semanais')
const botaoVerAnotacoes = document.querySelector('#ver-anotacoes-semanais')
const dataCurtaRelatorio = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })

// As semanas são derivadas exclusivamente das sessões carregadas do banco.
function montarSemanasRelatorio() {

  const opcoes = pacienteSelecionado.semanasRelatorio.map((semana, indice) => {
    const opcao = document.createElement('option')
    opcao.value = indice
    opcao.textContent = periodoRelatorio(semana)
    return opcao
  })
  seletorSemanaRelatorio.replaceChildren(...opcoes)
}

function semanaRelatorioAtual() {
  return pacienteSelecionado.semanasRelatorio[Number(seletorSemanaRelatorio.value)]
}

function periodoRelatorio(semana) {
  const fim = new Date(semana.inicio)
  fim.setDate(fim.getDate() + 6)
  return 'Semana de ' + dataCurtaRelatorio.format(semana.inicio) + ' a ' + dataCurtaRelatorio.format(fim)
}

// Desenha eixos, linha e pontos em SVG. Pontos e botões dos dias abrem as sessões correspondentes.
function desenharGraficoSemanal(minutos) {
  const svg = document.querySelector('#relatorio-grafico')
  svg.replaceChildren()
  const ns = 'http://www.w3.org/2000/svg'
  function adicionar(tag, atributos, texto) {
    const elemento = document.createElementNS(ns, tag)
    for (const [nome, valor] of Object.entries(atributos)) elemento.setAttribute(nome, valor)
    if (texto !== undefined) elemento.textContent = texto
    svg.append(elemento)
    return elemento
  }
  const teto = Math.max(60, Math.ceil(Math.max(...minutos) / 60) * 60)
  const dias = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']
  for (let indice = 0; indice <= 4; indice += 1) {
    const y = 225 - indice * 45
    adicionar('line', { x1: 55, y1: y, x2: 615, y2: y, stroke: 'currentColor', opacity: '.18' })
    adicionar('text', { x: 44, y: y + 4, 'text-anchor': 'end', fill: 'currentColor', 'font-size': 12 }, Math.round(teto * indice / 4))
  }
  const pontos = minutos.map((valor, indice) => [55 + indice * 560 / 6, 225 - valor / teto * 180])
  adicionar('polyline', { points: pontos.map((ponto) => ponto.join(',')).join(' '), fill: 'none', stroke: 'currentColor', 'stroke-width': 3 })
  pontos.forEach(([x, y], indice) => {
    const ponto = adicionar('circle', { cx: x, cy: y, r: 4, fill: 'currentColor' })
    const titulo = document.createElementNS(ns, 'title')
    titulo.textContent = dias[indice] + ': ' + minutos[indice] + ' minutos'
    ponto.append(titulo)
    ponto.setAttribute('r', '7')
    ponto.setAttribute('tabindex', '0')
    ponto.setAttribute('role', 'button')
    ponto.setAttribute('aria-label', 'Abrir sessões de ' + dias[indice])
    ponto.style.cursor = 'pointer'
    ponto.addEventListener('click', () => abrirSessoesDia(indice))
    ponto.addEventListener('keydown', (evento) => {
      if (evento.key !== 'Enter' && evento.key !== ' ') return
      evento.preventDefault()
      abrirSessoesDia(indice)
    })
    adicionar('text', { x, y: 252, 'text-anchor': 'middle', fill: 'currentColor', 'font-size': 12 }, dias[indice])
  })
  renderizarBotoesDias(dias)
  adicionar('text', { x: 55, y: 25, fill: 'currentColor', 'font-size': 12 }, 'Minutos')
  document.querySelector('#relatorio-dados-grafico').textContent =
    dias.map((dia, indice) => dia + ': ' + minutos[indice] + ' min').join(' · ')
}

function renderizarAnotacoesSemanais() {
  if (!pacienteSelecionado.anotacoesCarregadas) {
    listaAnotacoesSemanais.textContent = pacienteSelecionado.erroAnotacoes || 'Carregando anotações...'; return
  }
  const anotacoes = semanaRelatorioAtual().anotacoes
  const itens = anotacoes.map((anotacao) => {
    const bloco = document.createElement('p')
    bloco.className = 'protocolo-bloco rounded-3 p-3 mb-0 relatorio-anotacao'
    bloco.textContent = typeof anotacao === 'string' ? anotacao : formatoComentarioSessao.format(new Date(anotacao.data)) + ' — ' + anotacao.texto
    return bloco
  })
  if (!itens.length) {
    const vazio = document.createElement('p')
    vazio.textContent = 'Nenhuma anotação nesta semana.'
    itens.push(vazio)
  }
  listaAnotacoesSemanais.replaceChildren(...itens)
}

function renderizarRelatorioSemanal() {
  const semana = semanaRelatorioAtual()
  const minutos = Array(7).fill(0)
  for (const sessao of semana.sessoes) minutos[sessao.dia] += sessao.minutos
  const totalMinutos = minutos.reduce((total, valor) => total + valor, 0)
  document.querySelector('#relatorio-periodo').textContent = periodoRelatorio(semana)
  document.querySelector('#relatorio-total').textContent = semana.sessoes.length
  document.querySelector('#relatorio-tempo').textContent = Math.floor(totalMinutos / 60) + 'h' + String(totalMinutos % 60).padStart(2, '0') + 'min'
  document.querySelector('#relatorio-checkins').textContent = semana.sessoes.reduce((total, sessao) => total + quantidadeCheckins(sessao), 0)
  campoAnotacaoSemanal.value = semana.rascunho
  campoAnotacaoSemanal.setCustomValidity('')
  statusAnotacaoSemanal.textContent = ''
  listaAnotacoesSemanais.hidden = true
  botaoVerAnotacoes.setAttribute('aria-expanded', 'false')
  desenharGraficoSemanal(minutos)
  renderizarAnotacoesSemanais()
  renderizarRelatorioPorPeriodo()
  atualizarEstadoAnotacoes()
}

document.querySelector('#abrir-relatorio-semanal').addEventListener('click', () => {
  tipoRelatorio.value = 'semanal'
  diaRelatorio.value = chaveDataLocal(new Date())
  mesRelatorio.value = chaveDataLocal(new Date()).slice(0, 7)
  montarSemanasRelatorio()
  renderizarRelatorioSemanal()
  trocarTela(perfilProfissionalPaciente, telaRelatorioSemanal, document.querySelector('#titulo-relatorio-semanal'))
})
document.querySelector('#relatorio-voltar').addEventListener('click', () => abrirPerfilPaciente(pacienteSelecionado))
seletorSemanaRelatorio.addEventListener('change', renderizarRelatorioSemanal)
campoAnotacaoSemanal.addEventListener('input', () => {
  campoAnotacaoSemanal.setCustomValidity('')
  semanaRelatorioAtual().rascunho = campoAnotacaoSemanal.value
  semanaRelatorioAtual().idAnotacaoPendente = null
})
botaoVerAnotacoes.addEventListener('click', () => {
  const abrir = listaAnotacoesSemanais.hidden
  listaAnotacoesSemanais.hidden = !abrir
  botaoVerAnotacoes.setAttribute('aria-expanded', String(abrir))
})

const telaSessoesDia = document.querySelector('#profissional-sessoes-dia')
const telaDetalheSessao = document.querySelector('#profissional-detalhe-sessao')
const tituloSessoesDia = document.querySelector('#titulo-profissional-sessoes-dia')
const tituloDetalheSessao = document.querySelector('#titulo-profissional-detalhe-sessao')
const formatoDataSessaoProfissional = new Intl.DateTimeFormat('pt-BR', {
  weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric',
})

function dataDiaRelatorio(indice) {
  const data = new Date(semanaRelatorioAtual().inicio)
  data.setDate(data.getDate() + indice)
  return formatoDataSessaoProfissional.format(data)
}

function renderizarBotoesDias(dias) {
  const botoes = dias.map((dia, indice) => {
    const botao = document.createElement('button')
    botao.type = 'button'
    botao.className = 'btn paciente-controle rounded-pill'
    botao.textContent = dia
    botao.setAttribute('aria-label', 'Abrir sessões de ' + dataDiaRelatorio(indice))
    botao.addEventListener('click', () => abrirSessoesDia(indice))
    return botao
  })
  document.querySelector('#relatorio-dias').replaceChildren(...botoes)
}

function abrirSessoesDia(indice) {
  const sessoes = semanaRelatorioAtual().sessoes.filter((sessao) => sessao.dia === indice)
  document.querySelector('#data-profissional-sessoes-dia').textContent = dataDiaRelatorio(indice)
  document.querySelector('#vazio-profissional-sessoes-dia').hidden = sessoes.length > 0
  const itens = sessoes.map((sessao) => {
    const botao = document.createElement('button')
    botao.type = 'button'
    botao.className = 'paciente-card profissional-paciente-botao w-100 text-start'
    const data = document.createElement('span')
    data.className = 'h5 d-inline-block me-2'
    data.textContent = dataDiaRelatorio(indice)
    const status = document.createElement('span')
    status.className = 'paciente-status rounded-pill px-3 py-1'
    status.textContent = sessao.minutos >= 120 ? 'Completa' : 'Parcial'
    const duracao = document.createElement('span')
    duracao.className = 'd-block mt-2'
    duracao.textContent = 'Duração: ' + Math.floor(sessao.minutos / 60) + 'h' + String(sessao.minutos % 60).padStart(2, '0') + 'min'
    botao.append(data, status, duracao)
    botao.addEventListener('click', () => abrirDetalheSessaoProfissional(sessao, botao))
    return botao
  })
  document.querySelector('#lista-profissional-sessoes-dia').replaceChildren(...itens)
  trocarTela(telaRelatorioSemanal, telaSessoesDia, tituloSessoesDia)
}

let botaoSessaoSelecionada = null

function abrirDetalheSessaoProfissional(sessao, botao) {
  botaoSessaoSelecionada = botao
  sessaoComentada = sessao
  campoComentarioSessao.value = sessao.rascunhoComentario ?? ''
  campoComentarioSessao.setCustomValidity('')
  statusComentarioSessao.textContent = ''
  renderizarComentariosSessao()
  atualizarEstadoAnotacoes()
  tituloDetalheSessao.textContent = 'Sessão ' + sessao.numero
  document.querySelector('#profissional-sessao-horario').textContent = sessao.inicio + ' até ' + sessao.fim
  document.querySelector('#profissional-sessao-pausas').textContent = sessao.pausas
  document.querySelector('#profissional-sessao-checkins').textContent = quantidadeCheckins(sessao)
  document.querySelector('#profissional-sessao-deteccao').textContent = descreverDeteccaoSessao(sessao.indicadoresVisuais)

  exibirIndicadoresVisuais(document.querySelector('#indicadores-profissional'), sessao.indicadoresVisuais)
  const respostas = document.querySelector('#profissional-sessao-respostas')
  respostas.replaceChildren()
  respostasDaSessao(sessao, perguntasChecklist).forEach(({ categoria, pergunta, resposta }) => {
    const rotulo = document.createElement('dt')
    rotulo.textContent = categoria
    rotulo.title = pergunta
    const valor = document.createElement('dd')
    valor.textContent = resposta ?? 'Não respondida'
    respostas.append(rotulo, valor)
  })
  trocarTela(telaSessoesDia, telaDetalheSessao, tituloDetalheSessao)
}

document.querySelector('#voltar-relatorio-dia').addEventListener('click', () => {
  trocarTela(telaSessoesDia, telaRelatorioSemanal, document.querySelector('#relatorio-semana'))
})
document.querySelector('#voltar-sessoes-dia').addEventListener('click', () => {
  trocarTela(telaDetalheSessao, telaSessoesDia, botaoSessaoSelecionada ?? tituloSessoesDia)
})


// Comentários e rascunho pertencem à sessão, separados das anotações semanais.
let sessaoComentada = null
const campoComentarioSessao = document.querySelector('#comentario-sessao')
const statusComentarioSessao = document.querySelector('#status-comentario-sessao')
const listaComentariosSessao = document.querySelector('#lista-comentarios-sessao')
const formatoComentarioSessao = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

function renderizarComentariosSessao() {
  if (!pacienteSelecionado.anotacoesCarregadas) {
    listaComentariosSessao.textContent = pacienteSelecionado.erroAnotacoes || 'Carregando comentários...'; return
  }
  const comentarios = sessaoComentada.comentarios ?? []
  const itens = comentarios.map((comentario) => {
    const bloco = document.createElement('div')
    bloco.className = 'protocolo-bloco rounded-3 p-3'
    const data = document.createElement('time')
    data.className = 'small d-block mb-2'
    data.dateTime = comentario.data
    data.textContent = formatoComentarioSessao.format(new Date(comentario.data))
    const texto = document.createElement('p')
    texto.className = 'relatorio-anotacao mb-0'
    texto.textContent = comentario.texto
    bloco.append(data, texto)
    return bloco
  })
  if (!itens.length) {
    const vazio = document.createElement('p')
    vazio.className = 'small mb-0'
    vazio.textContent = 'Nenhum comentário nesta sessão.'
    itens.push(vazio)
  }
  listaComentariosSessao.replaceChildren(...itens)
}

campoComentarioSessao.addEventListener('input', () => {
  campoComentarioSessao.setCustomValidity('')
  sessaoComentada.rascunhoComentario = campoComentarioSessao.value
  sessaoComentada.idComentarioPendente = null
})

// Carrega observações do vínculo atual. Erros não são apresentados como lista vazia.
let versaoCargaAnotacoes = 0
async function carregarAnotacoesPaciente(paciente = pacienteSelecionado) {
  if (!paciente || perfilAtual?.tipo !== 'profissional') return
  const contaId = perfilAtual.id, versao = ++versaoCargaAnotacoes
  paciente.anotacoesCarregadas = false
  paciente.erroAnotacoes = 'Carregando anotações...'
  document.querySelector('#status-carga-anotacoes').textContent = paciente.erroAnotacoes
  atualizarEstadoAnotacoes()
  try {
    const registros = await listarAnotacoes(paciente.vinculoId)
    if (perfilAtual?.id !== contaId || pacienteSelecionado !== paciente || versao !== versaoCargaAnotacoes) return
    const semanaAntes = seletorSemanaRelatorio.options.length ? chaveDataLocal(semanaRelatorioAtual()?.inicio ?? new Date()) : null
    paciente.registrosAnotacoes = registros
    distribuirAnotacoes(paciente, registros)
    paciente.anotacoesCarregadas = true
    paciente.erroAnotacoes = ''
    document.querySelector('#status-carga-anotacoes').textContent = 'Anotações atualizadas.'
    montarSemanasRelatorio()
    const indice = paciente.semanasRelatorio.findIndex((s) => chaveDataLocal(s.inicio) === semanaAntes)
    seletorSemanaRelatorio.value = Math.max(0, indice)
    if (!telaRelatorioSemanal.hidden) renderizarRelatorioSemanal()
    if (!telaAnotacoesProfissional.hidden) renderizarPaginaAnotacoes()
    if (!telaDetalheSessao.hidden && sessaoComentada) renderizarComentariosSessao()
  } catch (erro) {
    if (perfilAtual?.id !== contaId || pacienteSelecionado !== paciente || versao !== versaoCargaAnotacoes) return
    paciente.erroAnotacoes = mensagemAnotacao(erro)
    document.querySelector('#status-carga-anotacoes').textContent = paciente.erroAnotacoes
    if (!telaAnotacoesProfissional.hidden) renderizarPaginaAnotacoes()
  }
  if (perfilAtual?.id === contaId && pacienteSelecionado === paciente && versao === versaoCargaAnotacoes) atualizarEstadoAnotacoes()
}
function atualizarEstadoAnotacoes() {
  const pronta = pacienteSelecionado?.anotacoesCarregadas === true
  for (const id of ['#form-anotacao-semanal', '#form-comentario-sessao']) {
    const form = document.querySelector(id)
    for (const controle of form.querySelectorAll('textarea,button[type="submit"]')) controle.disabled = !pronta || form.dataset.salvando === 'true'
  }
  if (!pronta) {
    statusAnotacaoSemanal.textContent = statusComentarioSessao.textContent = pacienteSelecionado?.erroAnotacoes || 'Carregando anotações...'
  }
}
document.querySelector('#recarregar-anotacoes').addEventListener('click', () => carregarAnotacoesPaciente())

document.querySelector('#form-anotacao-semanal').addEventListener('submit', async (evento) => {
  evento.preventDefault()
  const form = evento.currentTarget
  if (form.dataset.salvando === 'true' || !pacienteSelecionado?.anotacoesCarregadas) return
  const texto = campoAnotacaoSemanal.value.trim()
  campoAnotacaoSemanal.setCustomValidity(texto ? '' : 'Escreva sua observação.')
  if (!form.reportValidity()) return
  const paciente = pacienteSelecionado, contaId = perfilAtual?.id, semana = semanaRelatorioAtual()
  semana.idAnotacaoPendente ??= crypto.randomUUID()
  form.dataset.salvando = 'true'
  atualizarEstadoAnotacoes()
  statusAnotacaoSemanal.textContent = 'Salvando anotação...'
  try {
    const registro = await salvarAnotacao({ id: semana.idAnotacaoPendente, vinculoId: paciente.vinculoId, semanaInicio: chaveDataLocal(semana.inicio), texto })
    if (perfilAtual?.id !== contaId || pacienteSelecionado !== paciente) return
    if (!semana.anotacoes.some((a) => a.id === registro.id)) semana.anotacoes.unshift({ id: registro.id, texto: registro.texto, data: registro.criado_em })
    semana.rascunho = ''; semana.idAnotacaoPendente = null
    if (semanaRelatorioAtual() === semana) {
      campoAnotacaoSemanal.value = ''
      statusAnotacaoSemanal.textContent = 'Anotação salva no banco.'
      renderizarAnotacoesSemanais()
    }
  } catch (erro) {
    if (perfilAtual?.id === contaId && pacienteSelecionado === paciente && semanaRelatorioAtual() === semana) statusAnotacaoSemanal.textContent = mensagemAnotacao(erro)
  } finally {
    form.dataset.salvando = 'false'
    atualizarEstadoAnotacoes()
  }
})
document.querySelector('#form-comentario-sessao').addEventListener('submit', async (evento) => {
  evento.preventDefault()
  const form = evento.currentTarget
  if (form.dataset.salvando === 'true' || !pacienteSelecionado?.anotacoesCarregadas || !sessaoComentada) return
  const texto = campoComentarioSessao.value.trim()
  campoComentarioSessao.setCustomValidity(texto ? '' : 'Escreva seu comentário.')
  if (!form.reportValidity()) return
  const paciente = pacienteSelecionado, contaId = perfilAtual?.id, sessao = sessaoComentada
  sessao.idComentarioPendente ??= crypto.randomUUID()
  form.dataset.salvando = 'true'; atualizarEstadoAnotacoes()
  statusComentarioSessao.textContent = 'Salvando comentário...'
  try {
    const registro = await salvarAnotacao({ id: sessao.idComentarioPendente, vinculoId: paciente.vinculoId, sessaoId: sessao.id, texto })
    if (perfilAtual?.id !== contaId || pacienteSelecionado !== paciente) return
    sessao.comentarios ??= []
    if (!sessao.comentarios.some((c) => c.id === registro.id)) sessao.comentarios.unshift({ id: registro.id, texto: registro.texto, data: registro.criado_em })
    sessao.rascunhoComentario = ''; sessao.idComentarioPendente = null
    if (sessaoComentada === sessao) {
      campoComentarioSessao.value = ''
      renderizarComentariosSessao()
      statusComentarioSessao.textContent = 'Comentário salvo no banco.'
    }
  } catch (erro) {
    if (perfilAtual?.id === contaId && pacienteSelecionado === paciente && sessaoComentada === sessao) statusComentarioSessao.textContent = mensagemAnotacao(erro)
  } finally {
    form.dataset.salvando = 'false'; atualizarEstadoAnotacoes()
  }
})


// Evolução usa sessões e frequências categóricas dos check-ins, sem pontuação numérica.
const telaEvolucaoPaciente = document.querySelector('#evolucao-paciente')
const tituloEvolucaoPaciente = document.querySelector('#titulo-evolucao-paciente')

function dadosEvolucaoPaciente(quantidadeMeses) {
  return agruparAtencaoMensal(pacienteSelecionado.semanasRelatorio, quantidadeMeses)
}

// Desenha a quantidade de sessões por mês.
function desenharGraficoEvolucao(id, titulo, descricao, meses, valores, teto, unidade) {
  const svg = document.getElementById(id)
  svg.replaceChildren()
  function adicionar(tag, atributos, texto) {
    const elemento = document.createElementNS('http://www.w3.org/2000/svg', tag)
    for (const [nome, valor] of Object.entries(atributos)) elemento.setAttribute(nome, valor)
    if (texto !== undefined) elemento.textContent = texto
    svg.append(elemento)
    return elemento
  }

  adicionar('title', { id: 'titulo-' + id }, titulo)
  adicionar('desc', { id: 'descricao-' + id }, descricao)
  adicionar('text', { x: 55, y: 22, fill: 'currentColor', 'font-size': 12 }, unidade)
  const passo = unidade === 'Sessões' ? Math.max(1, Math.ceil(teto / 4)) : 2
  for (let valor = 0; valor <= teto; valor += passo) {
    const y = 225 - valor / teto * 180
    adicionar('line', { x1: 55, x2: 615, y1: y, y2: y, stroke: 'currentColor', opacity: '.18' })
    adicionar('text', { x: 44, y: y + 4, fill: 'currentColor', 'text-anchor': 'end', 'font-size': 12 }, valor)
  }

  let anterior = null
  meses.forEach((mes, indice) => {
    const x = meses.length === 1 ? 335 : 55 + indice * 560 / (meses.length - 1)
    adicionar('text', { x, y: 253, fill: 'currentColor', 'text-anchor': 'middle', 'font-size': 12 }, mes.rotulo)
    const valor = valores[indice]
    if (valor === null) {
      anterior = null
      return
    }
    const y = 225 - valor / teto * 180
    if (anterior) adicionar('line', {
      x1: anterior.x, y1: anterior.y, x2: x, y2: y, stroke: 'currentColor', 'stroke-width': 3,
    })
    const ponto = adicionar('circle', { cx: x, cy: y, r: 5, fill: 'currentColor' })
    const dica = document.createElementNS('http://www.w3.org/2000/svg', 'title')
    dica.textContent = mes.rotulo + ': ' + valor.toLocaleString('pt-BR', { maximumFractionDigits: 1 })
    ponto.append(dica)
    anterior = { x, y }
  })
}

// Cada gráfico consulta seu próprio período selecionado.
function renderizarEvolucaoPaciente() {
  const mesesSessoes = dadosEvolucaoPaciente(Number(document.querySelector('#periodo-evolucao-sessoes').value))
  const mesesAtencao = dadosEvolucaoPaciente(Number(document.querySelector('#periodo-evolucao-atencao').value))
  const sessoes = mesesSessoes.map((mes) => mes.sessoes)
  const descricaoSessoes = mesesSessoes.map((mes) => mes.rotulo + ': ' + mes.sessoes + ' sessões').join(' · ')
  const descricaoAtencao = mesesAtencao.map((mes) => mes.rotulo + ': ' + descreverAtencao(mes)).join(' · ')
  desenharGraficoEvolucao(
    'grafico-evolucao-sessoes', 'Número de Sessões por Mês', descricaoSessoes,
    mesesSessoes, sessoes, Math.max(4, Math.ceil(Math.max(...sessoes) / 4) * 4), 'Sessões',
  )
  desenharDistribuicaoMensal(document.querySelector('#grafico-evolucao-atencao'), mesesAtencao)
  document.querySelector('#resumo-evolucao-sessoes').textContent = descricaoSessoes
  document.querySelector('#resumo-evolucao-atencao').textContent =
    mesesAtencao.every((mes) => mes.total === 0 && mes.ignorados === 0)
      ? 'Sem check-ins de atenção registrados neste período.'
      : descricaoAtencao
}
document.querySelector('#abrir-evolucao-paciente').addEventListener('click', () => {
  montarSemanasRelatorio()
  aplicarPeriodoPreferido()
  renderizarEvolucaoPaciente()
  trocarTela(perfilProfissionalPaciente, telaEvolucaoPaciente, tituloEvolucaoPaciente)
})
document.querySelector('#voltar-evolucao-paciente').addEventListener('click', () => abrirPerfilPaciente(pacienteSelecionado))


// Os filtros são independentes para permitir comparar períodos diferentes.
document.querySelector('#periodo-evolucao-sessoes').addEventListener('change', renderizarEvolucaoPaciente)
document.querySelector('#periodo-evolucao-atencao').addEventListener('change', renderizarEvolucaoPaciente)

const telaAnotacoesProfissional = document.querySelector('#anotacoes-profissional')
const tituloAnotacoesProfissional = document.querySelector('#titulo-anotacoes-profissional')

function criarAnotacaoComOrigem(texto, origem, href, abrirOrigem) {
  const bloco = document.createElement('div')
  bloco.className = 'protocolo-bloco rounded-3 p-3'
  const paragrafo = document.createElement('p')
  paragrafo.className = 'relatorio-anotacao mb-2'
  paragrafo.textContent = texto
  const link = document.createElement('a')
  link.href = href
  link.className = 'btn paciente-controle text-start'
  link.textContent = origem
  link.addEventListener('click', (evento) => {
    evento.preventDefault()
    fecharEdicaoProfissional()
  document.querySelector('#configuracoes-profissional').hidden = true
  telaContaProfissional.hidden = true
  telaAnotacoesProfissional.hidden = true
    montarSemanasRelatorio()
    abrirOrigem()
  })
  bloco.append(paragrafo, link)
  return bloco
}

// Agrupa observações por origem e cria links que restauram a semana e a sessão corretas.
function renderizarPaginaAnotacoes() {
  if (!pacienteSelecionado.anotacoesCarregadas) {
    for (const id of ['anotacoes-relatorios-lista', 'anotacoes-sessoes-lista']) document.getElementById(id).textContent = pacienteSelecionado.erroAnotacoes || 'Carregando anotações...'
    return
  }
  const notas = []
  const comentarios = []
  pacienteSelecionado.semanasRelatorio.forEach((semana, indiceSemana) => {
    function selecionarRelatorioOrigem() {
      tipoRelatorio.value = 'semanal'
      seletorSemanaRelatorio.value = indiceSemana
      renderizarRelatorioSemanal()
    }
    for (const anotacao of semana.anotacoes) {
      const texto = typeof anotacao === 'string' ? anotacao : anotacao.texto
      notas.push(criarAnotacaoComOrigem(
        texto, 'Abrir relatório · ' + periodoRelatorio(semana), '#relatorio-semanal', () => {
          selecionarRelatorioOrigem()
          telaRelatorioSemanal.hidden = false
          document.querySelector('#titulo-relatorio-semanal').focus()
        },
      ))
    }
    for (const sessao of semana.sessoes) {
      for (const comentario of sessao.comentarios ?? []) {
        const data = new Date(semana.inicio)
        data.setDate(data.getDate() + sessao.dia)
        comentarios.push(criarAnotacaoComOrigem(
          comentario.texto,
          'Abrir sessão ' + sessao.numero + ' · ' + dataCurtaRelatorio.format(data),
          '#profissional-detalhe-sessao',
          () => {
            selecionarRelatorioOrigem()
            abrirSessoesDia(sessao.dia)
            abrirDetalheSessaoProfissional(sessao, tituloSessoesDia)
          },
        ))
      }
    }
  })
  for (const [id, itens, vazio] of [
    ['anotacoes-relatorios-lista', notas, 'Nenhuma anotação em relatórios semanais.'],
    ['anotacoes-sessoes-lista', comentarios, 'Nenhum comentário em sessões.'],
  ]) {
    if (!itens.length) {
      const mensagem = document.createElement('p')
      mensagem.className = 'mb-0'
      mensagem.textContent = vazio
      itens.push(mensagem)
    }
    document.getElementById(id).replaceChildren(...itens)
  }
}

document.querySelector('#abrir-anotacoes-profissional').addEventListener('click', () => {
  montarSemanasRelatorio()
  renderizarPaginaAnotacoes()
  trocarTela(perfilProfissionalPaciente, telaAnotacoesProfissional, tituloAnotacoesProfissional)
})
document.querySelector('#voltar-anotacoes-profissional').addEventListener('click', () => abrirPerfilPaciente(pacienteSelecionado))

document.querySelector('#pacientes-menu-profissional').addEventListener('click', () => {
  menuProfissional.close()
  voltarDashboardProfissional(false)
  document.querySelector('#titulo-lista-pacientes-profissional').focus()
})

// Perfil do profissional: dados, edição e foto temporária.
const telaContaProfissional = document.querySelector('#conta-profissional')
const formularioContaProfissional = document.querySelector('#form-conta-profissional')
const dadosContaProfissional = document.querySelector('#dados-conta-profissional')
const editarContaProfissional = document.querySelector('#editar-conta-profissional')
const statusContaProfissional = document.querySelector('#status-conta-profissional')
const fotoContaProfissional = document.querySelector('#foto-conta-profissional')
const arquivoFotoProfissional = document.querySelector('#arquivo-foto-profissional')
const statusFotoProfissional = document.querySelector('#status-foto-profissional')
const dadosIniciaisProfissional = { nome: '', email: '', telefone: '', profissao: '', tipoRegistro: '', numeroRegistro: '' }
let dadosSalvosProfissional = { ...dadosIniciaisProfissional }
let fotoLocalProfissional = null
let salvandoContaProfissional = false

function fecharEdicaoProfissional() {
  formularioContaProfissional.hidden = true
  dadosContaProfissional.hidden = false
  editarContaProfissional.hidden = false
  statusContaProfissional.textContent = ''
}

function renderizarContaProfissional() {
  const dados = {
    ...dadosSalvosProfissional,
    telefone: dadosSalvosProfissional.telefone || 'Não informado',
    profissao: dadosSalvosProfissional.profissao || 'Não informada',
    registro: dadosSalvosProfissional.tipoRegistro
      ? dadosSalvosProfissional.tipoRegistro + ': ' + dadosSalvosProfissional.numeroRegistro
      : 'Não informado',
  }
  for (const campo of dadosContaProfissional.querySelectorAll('[data-campo-profissional]')) {
    campo.textContent = dados[campo.dataset.campoProfissional] || 'Não informado'
  }
  document.querySelector('#nome-avatar-profissional').textContent = dados.nome || 'Minha conta'
}

function aplicarPerfilProfissional(perfil) {
  dadosSalvosProfissional = {
    nome: perfil.nome ?? '', email: perfil.email ?? '', telefone: perfil.telefone ?? '',
    profissao: perfil.profissao ?? '', tipoRegistro: perfil.tipo_registro ?? '', numeroRegistro: perfil.numero_registro ?? '',
  }
  fotoContaProfissional.src = perfil.fotoUrl || '/src/img/person.svg'
  fotoContaProfissional.classList.toggle('conta-foto-local', Boolean(perfil.fotoUrl))
  statusFotoProfissional.textContent = perfil.avisoFoto || ''
  document.querySelector('#email-pendente-profissional').textContent = perfil.emailPendente
    ? 'Confirme a alteração para ' + perfil.emailPendente + ' pelo link enviado por e-mail.' : ''
  renderizarContaProfissional()
}

function reiniciarContaProfissional() {
  fecharEdicaoProfissional()
  document.querySelector('#configuracoes-profissional').hidden = true
  telaContaProfissional.hidden = true
  document.querySelector('#email-pendente-profissional').textContent = ''
  dadosSalvosProfissional = { ...dadosIniciaisProfissional }
  renderizarContaProfissional()
  if (fotoLocalProfissional) URL.revokeObjectURL(fotoLocalProfissional)
  fotoLocalProfissional = null
  fotoContaProfissional.src = '/src/img/person.svg'
  fotoContaProfissional.classList.remove('conta-foto-local')
  arquivoFotoProfissional.value = ''
  statusFotoProfissional.textContent = ''
}

document.querySelector('#abrir-conta-profissional').addEventListener('click', () => {
  menuProfissional.close()
  voltarDashboardProfissional(false)
  renderizarContaProfissional()
  trocarTela(dashboardProfissional, telaContaProfissional, document.querySelector('#titulo-conta-profissional'))
})

editarContaProfissional.addEventListener('click', () => {
  for (const [nome, valor] of Object.entries(dadosSalvosProfissional)) {
    const campo = formularioContaProfissional.elements.namedItem(nome)
    campo.value = valor
    campo.setCustomValidity('')
  }
  statusContaProfissional.textContent = ''
  dadosContaProfissional.hidden = true
  editarContaProfissional.hidden = true
  formularioContaProfissional.hidden = false
  formularioContaProfissional.elements.nome.focus()
})
document.querySelector('#cancelar-conta-profissional').addEventListener('click', () => {
  fecharEdicaoProfissional()
  editarContaProfissional.focus()
})
formularioContaProfissional.addEventListener('input', () => {
  for (const campo of formularioContaProfissional.querySelectorAll('input')) campo.setCustomValidity('')
})
formularioContaProfissional.addEventListener('submit', async (evento) => {
  evento.preventDefault()
  if (!perfilAtual || salvandoContaProfissional) return
  const dados = Object.fromEntries(Array.from(new FormData(formularioContaProfissional), ([nome, valor]) => [nome, valor.trim()]))
  formularioContaProfissional.elements.nome.setCustomValidity(dados.nome ? '' : 'Informe o nome completo.')
  formularioContaProfissional.elements.numeroRegistro.setCustomValidity(
    Boolean(dados.tipoRegistro) === Boolean(dados.numeroRegistro) ? '' : 'Preencha o tipo e o número do registro.',
  )
  if (!formularioContaProfissional.reportValidity()) return
  const contaId = perfilAtual.id
  salvandoContaProfissional = true
  const controles = [...formularioContaProfissional.querySelectorAll('input, button'), document.querySelector('#alterar-foto-profissional')]
  controles.forEach((controle) => { controle.disabled = true })
  statusContaProfissional.textContent = 'Salvando informações...'
  try {
    const { perfil, avisoEmail } = await atualizarPerfil(dados)
    if (perfilAtual?.id !== contaId) return
    perfilAtual = perfil
    aplicarPerfilProfissional(perfil)
    fecharEdicaoProfissional()
    statusContaProfissional.textContent = avisoEmail || (perfil.emailPendente ? 'Dados salvos. Confirme a alteração pelo e-mail enviado.' : 'Informações salvas com sucesso.')
    editarContaProfissional.focus()
  } catch {
    if (perfilAtual?.id === contaId) statusContaProfissional.textContent = 'Não foi possível salvar suas informações. Tente novamente.'
  } finally {
    salvandoContaProfissional = false
    controles.forEach((controle) => { controle.disabled = false })
  }
})

document.querySelector('#alterar-foto-profissional').addEventListener('click', () => arquivoFotoProfissional.click())
arquivoFotoProfissional.addEventListener('change', async () => {
  const [arquivo] = arquivoFotoProfissional.files
  if (!arquivo || !perfilAtual || salvandoContaProfissional) return
  const contaId = perfilAtual.id
  salvandoContaProfissional = true
  const botao = document.querySelector('#alterar-foto-profissional')
  botao.disabled = editarContaProfissional.disabled = true
  statusFotoProfissional.textContent = 'Salvando foto...'
  try {
    const perfil = await atualizarFoto(arquivo)
    if (perfilAtual?.id !== contaId) return
    perfilAtual = { ...perfilAtual, foto_path: perfil.foto_path, fotoUrl: perfil.fotoUrl }
    fotoContaProfissional.src = perfil.fotoUrl || '/src/img/person.svg'
    fotoContaProfissional.classList.toggle('conta-foto-local', Boolean(perfil.fotoUrl))
    statusFotoProfissional.textContent = perfil.avisoFoto || 'Foto salva na sua conta.'
  } catch {
    if (perfilAtual?.id === contaId) statusFotoProfissional.textContent = 'Não foi possível salvar a foto. Use JPEG, PNG ou WebP de até 2 MB e tente novamente.'
  } finally {
    salvandoContaProfissional = false
    arquivoFotoProfissional.value = ''
    botao.disabled = editarContaProfissional.disabled = false
  }
})

// Preferências por perfil, mantidas em memória nesta demonstração.
const preferenciasProfissional = { ordem: 'padrao', periodo: '5' }
const preferenciaTema = { paciente: 'light', profissional: 'light' }
const temaSistema = window.matchMedia('(prefers-color-scheme: dark)')

function aplicarTemaConfiguracoes(perfil, tema) {
  preferenciaTema[perfil] = tema
  const escuro = tema === 'dark' || (tema === 'auto' && temaSistema.matches)
  const tela = perfil === 'paciente' ? telaAcessoPaciente : telaProfissional
  const botao = perfil === 'paciente' ? botaoTema : temaProfissional
  tela.dataset.bsTheme = escuro ? 'dark' : 'light'
  botao.setAttribute('aria-pressed', String(escuro))
  document.querySelector('#tema-configuracoes-' + perfil).value = tema
}

function alternarTemaConfiguracoes(perfil) {
  const tela = perfil === 'paciente' ? telaAcessoPaciente : telaProfissional
  aplicarTemaConfiguracoes(perfil, tela.dataset.bsTheme === 'dark' ? 'light' : 'dark')
}

function aplicarPeriodoPreferido() {
  document.querySelector('#periodo-evolucao-sessoes').value = preferenciasProfissional.periodo
  document.querySelector('#periodo-evolucao-atencao').value = preferenciasProfissional.periodo
}

function aplicarConfiguracoes(perfil) {
  const formulario = document.querySelector('#form-configuracoes-' + perfil)
  aplicarTemaConfiguracoes(perfil, formulario.elements.tema.value)
  if (perfil === 'profissional') {
    preferenciasProfissional.periodo = formulario.elements.periodo.value
    preferenciasProfissional.ordem = formulario.elements.ordem.value
    renderizarDashboardProfissional()
  } else {
    const valor = formulario.elements.monitores.value
    formularioConfiguracaoTelas.querySelector('input[value="' + valor + '"]').checked = true
  }
}

for (const perfil of ['paciente', 'profissional']) {
  const formulario = document.querySelector('#form-configuracoes-' + perfil)
  const status = document.querySelector('#status-configuracoes-' + perfil)
  formulario.elements.tema.addEventListener('change', () => {
    aplicarTemaConfiguracoes(perfil, formulario.elements.tema.value)
  })
  formulario.addEventListener('submit', async (evento) => {
    evento.preventDefault()
    const botao = formulario.querySelector('[type="submit"]')
    if (botao.disabled) return
    if (perfil === 'paciente') {
      const contaId = perfilAtual?.id
      if (!contaId) return
      botao.disabled = true
      try {
        const dados = await salvarConfiguracaoTelas(formulario.elements.monitores.value)
        if (perfilAtual?.id !== contaId) return
        perfilAtual = { ...perfilAtual, ...dados }
        aplicarConfiguracoes(perfil)
        status.textContent = 'Quantidade de telas salva na conta. Outras preferências aplicadas nesta visita.'
      } catch {
        status.textContent = 'Não foi possível salvar a quantidade de telas. Tente novamente.'
      } finally {
        botao.disabled = false
      }
    } else {
      aplicarConfiguracoes(perfil)
      status.textContent = 'Preferências aplicadas nesta visita.'
    }
  })
  formulario.addEventListener('reset', () => {
    queueMicrotask(() => {
      aplicarConfiguracoes(perfil)
      status.textContent = 'Preferências restauradas ao padrão.'
    })
  })
}
temaSistema.addEventListener('change', () => {
  for (const perfil of ['paciente', 'profissional']) {
    if (preferenciaTema[perfil] === 'auto') aplicarTemaConfiguracoes(perfil, 'auto')
  }
})

// A quantidade de telas é persistida pelo formulário de configuração inicial.

document.querySelector('#abrir-configuracoes-profissional').addEventListener('click', () => {
  menuProfissional.close()
  voltarDashboardProfissional(false)
  trocarTela(
    dashboardProfissional,
    document.querySelector('#configuracoes-profissional'),
    document.querySelector('#titulo-configuracoes-profissional'),
  )
})


// A troca usa um link de recuperação validado pelo Supabase Auth.
const dialogNovaSenha = document.querySelector('#dialog-nova-senha')
const formularioNovaSenha = document.querySelector('#form-nova-senha')
const novaSenha = document.querySelector('#nova-senha')
const confirmarNovaSenha = document.querySelector('#confirmar-nova-senha')
const mostrarNovaSenha = document.querySelector('#mostrar-nova-senha')
const statusNovaSenha = document.querySelector('#status-nova-senha')
const conteudoNovaSenha = document.querySelector('#conteudo-nova-senha')
const confirmacaoNovaSenha = document.querySelector('#confirmacao-nova-senha')
const tituloConfirmacaoNovaSenha = document.querySelector('#titulo-confirmacao-nova-senha')

function limparFormularioNovaSenha() {
  conteudoNovaSenha.hidden = false
  confirmacaoNovaSenha.hidden = true
  dialogNovaSenha.setAttribute('aria-labelledby', 'titulo-nova-senha')
  formularioNovaSenha.reset()
  novaSenha.type = 'password'
  confirmarNovaSenha.type = 'password'
  confirmarNovaSenha.setCustomValidity('')
  statusNovaSenha.textContent = ''
}

for (const botao of document.querySelectorAll('[data-abrir-nova-senha]')) {
  botao.addEventListener('click', async () => {
    if (botao.disabled || !perfilAtual) return
    const contaId = perfilAtual.id
    const estado = document.getElementById(botao.getAttribute('aria-describedby'))
    botao.disabled = true
    estado.textContent = 'Solicitando link de alteração...'
    try {
      await enviarTrocaSenha(retornoSenha)
      if (perfilAtual?.id === contaId) estado.textContent = 'Solicitação enviada. Confira seu e-mail e abra o link para definir a nova senha.'
    } catch (erro) { if (perfilAtual?.id === contaId) estado.textContent = mensagemSeguranca(erro) }
    finally { botao.disabled = false }
  })
}
aoAbrirRecuperacao(() => {
  document.querySelector('.abertura-pular')?.click()
  document.querySelectorAll('dialog[open]').forEach((dialog) => dialog.close())
  limparFormularioNovaSenha()
  dialogNovaSenha.showModal()
  novaSenha.focus()
})
for (const id of ['fechar-nova-senha', 'cancelar-nova-senha']) {
  document.getElementById(id).addEventListener('click', () => dialogNovaSenha.close())
}
dialogNovaSenha.addEventListener('close', limparFormularioNovaSenha)
dialogNovaSenha.addEventListener('cancel', (evento) => {
  if (formularioNovaSenha.querySelector('[type="submit"]').disabled) evento.preventDefault()
})
mostrarNovaSenha.addEventListener('change', () => {
  const tipo = mostrarNovaSenha.checked ? 'text' : 'password'
  novaSenha.type = tipo
  confirmarNovaSenha.type = tipo
})
for (const campo of [novaSenha, confirmarNovaSenha]) {
  campo.addEventListener('input', () => {
    confirmarNovaSenha.setCustomValidity('')
    statusNovaSenha.textContent = ''
  })
}
formularioNovaSenha.addEventListener('submit', async (evento) => {
  evento.preventDefault()
  confirmarNovaSenha.setCustomValidity(
    novaSenha.value === confirmarNovaSenha.value ? '' : 'As senhas precisam ser iguais.',
  )
  if (!formularioNovaSenha.reportValidity()) return
  const botao = formularioNovaSenha.querySelector('[type="submit"]')
  if (botao.disabled) return
  const controles = [...formularioNovaSenha.querySelectorAll('input,button'), document.querySelector('#fechar-nova-senha')]
  controles.forEach((el) => { el.disabled = true })
  statusNovaSenha.textContent = 'Salvando nova senha...'
  try {
    await definirNovaSenha(novaSenha.value)
    novaSenha.value = confirmarNovaSenha.value = ''
    dialogNovaSenha.setAttribute('aria-labelledby', 'titulo-confirmacao-nova-senha')
    trocarTela(conteudoNovaSenha, confirmacaoNovaSenha, tituloConfirmacaoNovaSenha)
  } catch (erro) { statusNovaSenha.textContent = mensagemSeguranca(erro) }
  finally { controles.forEach((el) => { el.disabled = false }) }
})

document.querySelector('#concluir-nova-senha').addEventListener('click', () => dialogNovaSenha.close())


// O relógio da sessão determina os lembretes. Pausas não contam para o intervalo.
const dialogCheckin = document.querySelector('#checkin-atencao')
const lembretesCheckin = document.querySelector('#form-configuracoes-paciente').elements.lembretes

// Considera somente tempo ativo e impede repetição de janelas enquanto há um diálogo aberto.
function verificarCheckin(tempoAtivo) {
  if (inicioCronometro === null || fimSessao !== null || telaSessao.hidden || tempoAtivo < proximoCheckin) return

  // Avança para o próximo intervalo e evita acumular modais em abas suspensas.
  proximoCheckin = (Math.floor(tempoAtivo / INTERVALO_CHECKIN_MS) + 1) * INTERVALO_CHECKIN_MS
  if (!lembretesCheckin.checked || dialogCheckin.open || document.hidden) return
  if (document.querySelector('dialog[open]')) return

  const tema = telaAcessoPaciente.dataset.bsTheme ?? 'light'
  dialogCheckin.dataset.bsTheme = tema
  dialogCheckin.showModal()
}

for (const botao of dialogCheckin.querySelectorAll('[data-atencao]')) {
  botao.addEventListener('click', () => {
    if (inicioCronometro === null || fimSessao !== null) {
      dialogCheckin.close()
      return
    }
    checkinsSessao.push({
      atencao: botao.dataset.atencao,
      horario: new Date().toISOString(),
      tempoAtivoMs: Math.round(tempoAcumulado + performance.now() - inicioCronometro),
    })
    dialogCheckin.close()
  })
}

document.querySelector('#fechar-checkin').addEventListener('click', () => dialogCheckin.close())


// Credenciais temporárias são exibidas apenas no modal; o backend criará a conta.
const dialogAdicionarPaciente = document.querySelector('#dialog-adicionar-paciente')
const formularioAdicionarPaciente = document.querySelector('#form-adicionar-paciente')
const nomeAdicionarPaciente = document.querySelector('#nome-adicionar-paciente')
const emailAdicionarPaciente = document.querySelector('#email-adicionar-paciente')
const resultadoAdicionarPaciente = document.querySelector('#resultado-adicionar-paciente')
const statusAdicionarPaciente = document.querySelector('#status-adicionar-paciente')

// As contas são criadas no Auth; aqui o profissional solicita vínculo com uma conta existente.

function renderizarSolicitacoesPacientes() {
  const pendentes = pacientesProfissional.filter((paciente) => !paciente.ativo)
  document.querySelector('#solicitacoes-pacientes').hidden = pendentes.length === 0
  const itens = pendentes.map((paciente) => {
    const bloco = document.createElement('div')
    bloco.className = 'paciente-card'
    const nome = document.createElement('p')
    nome.className = 'fw-bold mb-1'
    nome.textContent = paciente.nome
    const email = document.createElement('p')
    email.className = 'mb-1 text-break'
    email.textContent = paciente.email
    const status = document.createElement('span')
    status.className = 'small'
    status.textContent = 'Aguardando ativação pelo paciente'
    bloco.append(nome, email, status)
    return bloco
  })
  document.querySelector('#lista-solicitacoes-pacientes').replaceChildren(...itens)
}

function limparConvitePaciente() {
  formularioAdicionarPaciente.reset()
  nomeAdicionarPaciente.setCustomValidity('')
  emailAdicionarPaciente.setCustomValidity('')
  document.querySelector('#resumo-adicionar-paciente').textContent = ''
  formularioAdicionarPaciente.hidden = false
  resultadoAdicionarPaciente.hidden = true
  statusAdicionarPaciente.textContent = ''
}

document.querySelector('#adicionar-paciente').addEventListener('click', () => {
  menuGerenciarPacientes.open = false
  limparConvitePaciente()
  dialogAdicionarPaciente.showModal()
  nomeAdicionarPaciente.focus()
})
for (const id of ['fechar-adicionar-paciente', 'concluir-adicionar-paciente']) {
  document.getElementById(id).addEventListener('click', () => dialogAdicionarPaciente.close())
}
dialogAdicionarPaciente.addEventListener('close', limparConvitePaciente)
formularioAdicionarPaciente.addEventListener('input', () => {
  nomeAdicionarPaciente.setCustomValidity('')
  emailAdicionarPaciente.setCustomValidity('')
})
formularioAdicionarPaciente.addEventListener('submit', async (evento) => {
  evento.preventDefault()
  if (!formularioAdicionarPaciente.reportValidity() || perfilAtual?.tipo !== 'profissional') return
  const botao = formularioAdicionarPaciente.querySelector('[type="submit"]')
  if (botao.disabled) return
  const contaId = perfilAtual.id
  botao.disabled = true
  statusAdicionarPaciente.textContent = 'Registrando solicitação...'
  try {
    const vinculo = await solicitarVinculo(nomeAdicionarPaciente.value, emailAdicionarPaciente.value)
    if (perfilAtual?.id !== contaId) return
    await carregarDashboardProfissional()
    document.querySelector('#resumo-adicionar-paciente').textContent = vinculo.status === 'ativo'
      ? 'Este paciente já está vinculado à sua conta.' : 'Solicitação registrada. O paciente poderá aceitar na página inicial do FOCUS+.'
    statusAdicionarPaciente.textContent = ''
    trocarTela(formularioAdicionarPaciente, resultadoAdicionarPaciente, document.querySelector('#titulo-resultado-paciente'))
  } catch (erro) {
    if (perfilAtual?.id === contaId) statusAdicionarPaciente.textContent = mensagemVinculos(erro)
  } finally {
    botao.disabled = false
  }
})

// Consentimento persistido e exportação local; exclusão automática permanece indisponível.
let consentimentoCamera = false
let acaoPrivacidade = null
const dialogPrivacidade = document.querySelector('#dialog-privacidade')
const statusPrivacidadeConta = document.querySelector('#status-privacidade-conta')
const botaoRevogarConsentimento = document.querySelector('#revogar-consentimento')
const botaoAutorizarConsentimento = document.querySelector('#autorizar-consentimento')
const botoesPedidosPrivacidade = {
  exportacao: document.querySelector('#solicitar-exportacao'),
}
const acoesPrivacidade = {
  revogar: {
    titulo: 'Revogar consentimento?',
    descricao: 'O monitoramento será interrompido e dependerá de uma nova autorização para ser retomado.',
  },
  autorizar: {
    titulo: 'Autorizar o uso da câmera?',
    descricao: 'Você autoriza o uso da câmera durante as sessões para observar direção visual, postura, presença e expressões faciais. Você pode pausar ou revogar esta autorização quando desejar.',
  },
  exportacao: {
    titulo: 'Baixar seus dados?',
    descricao: 'Será gerado um arquivo JSON com seus dados de conta, sessões salvas, checklist, check-ins, indicadores, vínculos e protocolo atual. O arquivo será baixado neste dispositivo; não inclui vídeos, o arquivo da foto ou notas privadas do profissional.',
  },
  exclusao: {
    titulo: 'Solicitar exclusão dos dados?',
    descricao: 'A exclusão da conta e de seus registros ainda não está disponível nesta versão. Nenhum pedido será registrado pelo aplicativo.',
  },
}

// Não apresenta confirmações de pedidos que ainda não têm processamento.
function atualizarPrivacidadeConta() {
  document.querySelector('#estado-consentimento-conta').textContent =
    consentimentoCamera ? 'Consentimento da câmera ativo.' : 'Consentimento da câmera revogado ou pendente.'
  botaoRevogarConsentimento.disabled = !consentimentoCamera
  botaoAutorizarConsentimento.hidden = consentimentoCamera
  document.querySelector('#solicitar-exclusao').disabled = true
  document.querySelector('#solicitacoes-privacidade').textContent = 'Exclusão de conta e dados: funcionalidade futura. Nenhum pedido é registrado nesta versão.'

}

function confirmarAcaoPrivacidade(acao) {
  acaoPrivacidade = acao
  document.querySelector('#titulo-dialog-privacidade').textContent = acoesPrivacidade[acao].titulo
  document.querySelector('#descricao-dialog-privacidade').textContent = acoesPrivacidade[acao].descricao
  const confirmar = document.querySelector('#confirmar-privacidade')
  confirmar.className = acao === 'revogar' || acao === 'exclusao'
    ? 'btn btn-danger rounded-pill'
    : 'btn login-entrar rounded-pill'
  dialogPrivacidade.showModal()
}

botaoRevogarConsentimento.addEventListener('click', () => confirmarAcaoPrivacidade('revogar'))
botaoAutorizarConsentimento.addEventListener('click', () => confirmarAcaoPrivacidade('autorizar'))
for (const [tipo, botao] of Object.entries(botoesPedidosPrivacidade)) {
  botao.addEventListener('click', () => confirmarAcaoPrivacidade(tipo))
}
document.querySelector('#cancelar-privacidade').addEventListener('click', () => dialogPrivacidade.close())
dialogPrivacidade.addEventListener('close', () => { acaoPrivacidade = null })

document.querySelector('#confirmar-privacidade').addEventListener('click', async () => {
  document.querySelector('#status-confirmacao-privacidade').textContent = ''
  const acao = acaoPrivacidade
  const botao = document.querySelector('#confirmar-privacidade')
  if (!acao || !perfilAtual || botao.disabled) return
  const contaId = perfilAtual.id
  botao.disabled = true
  if (acao === 'revogar') {
    interfaceCamera.pararTodas()
    // A pausa ocorre imediatamente, mesmo que a rede esteja indisponível.
    consentimentoCamera = false
    pararCronometro()
    botaoAlternarSessao.textContent = 'Retomar monitoramento'
    estadoSessao.textContent = 'Monitoramento interrompido após a revogação do consentimento.'
    atualizarPrivacidadeConta()
  }
  try {
    if (acao === 'revogar' || acao === 'autorizar') {
      const dados = await registrarConsentimentoCamera(acao === 'autorizar')
      if (perfilAtual?.id !== contaId) return
      perfilAtual = { ...perfilAtual, ...dados }
      consentimentoCamera = dados.consentimento_camera === true
      formularioTermos.reset()
      statusPrivacidadeConta.textContent = consentimentoCamera ? 'Consentimento autorizado e salvo na sua conta.' : 'Consentimento revogado e salvo na sua conta.'
    } else if (acao === 'exportacao') {
      const dados = await exportarDadosPaciente()
      if (perfilAtual?.id !== contaId) return
      baixarExportacao(dados)
      statusPrivacidadeConta.textContent = 'Arquivo JSON gerado. Confira os downloads do navegador.'
    }
    atualizarPrivacidadeConta()
    dialogPrivacidade.close()
  } catch (erro) {
    if (perfilAtual?.id === contaId) {
      const status = document.querySelector('#status-confirmacao-privacidade')
      status.textContent = acao === 'revogar'
        ? 'Monitoramento pausado. Não foi possível salvar a revogação na conta. Tente novamente.'
        : acao === 'exportacao' ? 'Não foi possível exportar seus dados. Confira a conexão e as migrações do banco.' : 'Não foi possível salvar sua escolha. Tente novamente.'
    }
  } finally {
    botao.disabled = false
  }
})

atualizarPrivacidadeConta()


// Gerenciamento dos vínculos em memória; a futura API aplicará a autorização.
const menuGerenciarPacientes = document.querySelector('#gerenciar-pacientes')
const dialogRemoverPaciente = document.querySelector('#dialog-remover-paciente')
const formularioRemoverPaciente = document.querySelector('#form-remover-paciente')
const selecionarRemoverPaciente = document.querySelector('#selecionar-remover-paciente')
const confirmarRemoverPaciente = document.querySelector('#confirmar-remover-paciente')
const efetivarRemoverPaciente = document.querySelector('#efetivar-remover-paciente')
const descricaoRemoverPaciente = document.querySelector('#descricao-remover-paciente')
let pacientesParaRemocao = []
let pacienteParaRemover = null

function atualizarConfirmacaoRemocao() {
  const selecionado = selecionarRemoverPaciente.value
  pacienteParaRemover = selecionado === '' ? null : pacientesParaRemocao[Number(selecionado)]
  confirmarRemoverPaciente.checked = false
  confirmarRemoverPaciente.disabled = !pacienteParaRemover
  efetivarRemoverPaciente.disabled = !pacienteParaRemover
  descricaoRemoverPaciente.textContent = pacienteParaRemover
    ? (pacienteParaRemover.ativo
      ? 'O vínculo com ' + pacienteParaRemover.nome + ' será removido. As sessões do paciente serão preservadas.'
      : 'A solicitação pendente de ' + pacienteParaRemover.nome + ' será cancelada.')
    : 'Selecione um paciente para continuar.'
}

document.querySelector('#abrir-remover-paciente').addEventListener('click', () => {
  menuGerenciarPacientes.open = false
  formularioRemoverPaciente.reset()
  pacientesParaRemocao = [...pacientesProfissional]
  const vazio = document.createElement('option')
  vazio.value = ''
  vazio.textContent = pacientesParaRemocao.length ? 'Selecione um paciente' : 'Nenhum paciente disponível'
  const opcoes = pacientesParaRemocao.map((paciente, indice) => {
    const opcao = document.createElement('option')
    opcao.value = indice
    opcao.textContent = paciente.nome + (paciente.email ? ' · ' + paciente.email : '') +
      (paciente.ativo ? ' · Ativo' : ' · Pendente')
    return opcao
  })
  selecionarRemoverPaciente.replaceChildren(vazio, ...opcoes)
  selecionarRemoverPaciente.disabled = !pacientesParaRemocao.length
  atualizarConfirmacaoRemocao()
  dialogRemoverPaciente.showModal()
  if (pacientesParaRemocao.length) selecionarRemoverPaciente.focus()
  else document.querySelector('#cancelar-remover-paciente').focus()
})
selecionarRemoverPaciente.addEventListener('change', atualizarConfirmacaoRemocao)
document.querySelector('#cancelar-remover-paciente').addEventListener('click', () => dialogRemoverPaciente.close())
dialogRemoverPaciente.addEventListener('close', () => {
  pacienteParaRemover = null
  pacientesParaRemocao = []
  formularioRemoverPaciente.reset()
})
formularioRemoverPaciente.addEventListener('submit', async (evento) => {
  evento.preventDefault()
  if (!pacienteParaRemover || !formularioRemoverPaciente.reportValidity() || efetivarRemoverPaciente.disabled) return
  const paciente = pacienteParaRemover
  const contaId = perfilAtual?.id
  efetivarRemoverPaciente.disabled = true
  const status = document.querySelector('#status-remover-vinculo')
  status.textContent = 'Removendo vínculo...'
  try {
    await removerVinculo(paciente.vinculoId)
    if (perfilAtual?.id !== contaId) return
    if (pacienteSelecionado === paciente) pacienteSelecionado = null
    await carregarDashboardProfissional()
    dialogRemoverPaciente.close()
    document.querySelector('#status-gerenciar-pacientes').textContent = 'Vínculo removido. As sessões do paciente foram preservadas.'
  } catch (erro) {
    status.textContent = mensagemVinculos(erro)
  } finally {
    efetivarRemoverPaciente.disabled = false
  }
})

document.addEventListener('click', (evento) => {
  if (!menuGerenciarPacientes.contains(evento.target)) menuGerenciarPacientes.open = false
})
menuGerenciarPacientes.addEventListener('keydown', (evento) => {
  if (evento.key !== 'Escape' || !menuGerenciarPacientes.open) return
  menuGerenciarPacientes.open = false
  menuGerenciarPacientes.querySelector('summary').focus()
})


// Diário e mensal reutilizam os mesmos registros e detalhes do relatório semanal.
const tipoRelatorio = document.querySelector('#relatorio-tipo')
const diaRelatorio = document.querySelector('#relatorio-data')
const mesRelatorio = document.querySelector('#relatorio-mes')
const dataRelatorioCompleta = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long' })

function renderizarRelatorioPorPeriodo() {
  const tipo = tipoRelatorio.value
  const sessoes = listarSessoesRelatorios(pacienteSelecionado.semanasRelatorio)
  const indiceSemana = Number(seletorSemanaRelatorio.value)
  const filtradas = tipo === 'semanal'
    ? sessoes.filter((sessao) => sessao.indiceSemana === indiceSemana)
    : filtrarSessoesRelatorio(sessoes, tipo, tipo === 'diario' ? diaRelatorio.value : mesRelatorio.value)

  document.querySelector('#filtro-relatorio-diario').hidden = tipo !== 'diario'
  document.querySelector('#filtro-relatorio-mensal').hidden = tipo !== 'mensal'
  for (const bloco of telaRelatorioSemanal.querySelectorAll('[data-exclusivo-semanal]')) bloco.hidden = tipo !== 'semanal'
  const titulos = { diario: 'Relatório Diário', semanal: 'Relatório Semanal', mensal: 'Relatório Mensal' }
  document.querySelector('#titulo-relatorio-semanal').textContent = titulos[tipo]
  let periodo = periodoRelatorio(semanaRelatorioAtual())
  if (tipo === 'diario') periodo = diaRelatorio.value ? dataRelatorioCompleta.format(new Date(diaRelatorio.value + 'T12:00:00')) : 'Selecione um dia.'
  if (tipo === 'mensal') periodo = mesRelatorio.value
    ? new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(new Date(mesRelatorio.value + '-01T12:00:00'))
    : 'Selecione um mês.'
  document.querySelector('#relatorio-periodo').textContent = periodo

  const minutos = filtradas.reduce((total, sessao) => total + sessao.minutos, 0)
  document.querySelector('#relatorio-total').textContent = filtradas.length
  document.querySelector('#relatorio-tempo').textContent = Math.floor(minutos / 60) + 'h' + String(minutos % 60).padStart(2, '0') + 'min'
  document.querySelector('#relatorio-checkins').textContent = filtradas.reduce((total, sessao) => total + quantidadeCheckins(sessao), 0)
  const indicadores = consolidarIndicadoresRelatorio(filtradas)
  exibirIndicadoresVisuais(document.querySelector('#indicadores-relatorio'), indicadores)
  document.querySelector('#relatorio-cobertura').textContent =
    'Percentual ponderado pelo tempo com direção válida: ' + indicadores.sessoesComOlhar + ' de ' + filtradas.length +
    ' sessões com medição válida. Períodos sem rosto e tempo observado somam apenas os dados disponíveis.'

  const atencao = resumirAtencao(filtradas)
  document.querySelector('#relatorio-atencao-nivel').textContent = atencao.predominante
  document.querySelector('#relatorio-atencao-origem').textContent = atencao.total
    ? 'Nível mais frequente em ' + atencao.total + ' check-in(s) válido(s).'
    : 'Sem check-ins com nível de atenção reconhecido.'
  document.querySelector('#relatorio-checkins-distribuicao').textContent = 'Atenção informada nos check-ins: ' + descreverAtencao(atencao)
  document.querySelector('#relatorio-vazio').textContent = filtradas.length ? '' : 'Nenhuma sessão neste período.'
  renderizarComparacaoRelatorio(filtradas)
}

// Cartões compactos mantêm os indicadores visíveis e revelam o checklist sob demanda.
function renderizarComparacaoRelatorio(sessoes) {
  const container = document.querySelector('#relatorio-comparacao')
  const modelo = document.querySelector('#cartao-comparacao-sessao')
  const cartoes = sessoes.map((sessao) => {
    const cartao = modelo.content.cloneNode(true)
    cartao.querySelector('[data-comparacao-data]').textContent = dataRelatorioCompleta.format(sessao.data)
    cartao.querySelector('[data-comparacao-titulo]').textContent = 'Sessão ' + sessao.numero
    cartao.querySelector('[data-comparacao-duracao]').textContent =
      Math.floor(sessao.minutos / 60) + 'h' + String(sessao.minutos % 60).padStart(2, '0') + 'min'

    const percentual = sessao.indicadoresVisuais?.percentualOlharTela
    cartao.querySelector('[data-comparacao-olhar]').textContent =
      Number.isFinite(percentual) && percentual >= 0 && percentual <= 100
        ? percentual.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%' : 'Não medido'
    const saidas = sessao.indicadoresVisuais?.saidasEnquadramento
    cartao.querySelector('[data-comparacao-saidas]').textContent =
      Number.isInteger(saidas) && saidas >= 0 ? String(saidas) : 'Não medido'
    cartao.querySelector('[data-comparacao-checkins]').textContent = quantidadeCheckins(sessao)

    const respostas = cartao.querySelector('[data-comparacao-respostas]')
    respostasDaSessao(sessao, perguntasChecklist).forEach(({ categoria, pergunta, resposta }) => {
      const grupo = document.createElement('div')
      const rotulo = document.createElement('dt')
      rotulo.textContent = categoria
    rotulo.title = pergunta
      const valor = document.createElement('dd')
      valor.textContent = resposta ?? 'Não respondida'
      grupo.append(rotulo, valor)
      respostas.append(grupo)
    })
    const abrir = cartao.querySelector('[data-comparacao-abrir]')
    abrir.setAttribute('aria-label', 'Ver sessão ' + sessao.numero + ' de ' + dataCurtaRelatorio.format(sessao.data))
    abrir.addEventListener('click', () => {
      seletorSemanaRelatorio.value = sessao.indiceSemana
      abrirSessoesDia(sessao.dia)
      abrirDetalheSessaoProfissional(sessao.origem, tituloSessoesDia)
    })
    return cartao
  })
  container.replaceChildren(...cartoes)
}
for (const campo of [tipoRelatorio, diaRelatorio, mesRelatorio]) {
  campo.addEventListener('change', renderizarRelatorioPorPeriodo)
}


// Links expirados não abrem um formulário capaz de confirmar uma troca inexistente.
if (erroNoLink) {
  document.querySelector('.abertura-pular')?.click()
  trocarTela(telaInicio, telaLogin, tituloLogin)
  formularioLogin.hidden = true
  formularioRecuperacao.hidden = false
  tituloLogin.textContent = 'Recuperar senha'
  statusRecuperacao.textContent = 'O link expirou ou não é válido. Solicite um novo e-mail de recuperação.'
  history.replaceState(null, '', window.location.pathname + window.location.search)
}
