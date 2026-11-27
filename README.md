# FOCUS+

Aplicação web de apoio ao acompanhamento de pessoas com TDAH durante atividades de trabalho. O paciente registra seu checklist e suas sessões; o profissional acompanha os registros após o aceite do vínculo pelo paciente. O projeto é complementar ao acompanhamento profissional e não produz diagnóstico ou pontuação automática de produtividade.

Este README descreve o código atual, sua organização, como executar o projeto e as integrações que ainda faltam.

## Índice

1. [O que já funciona](#o-que-já-funciona)
2. [Executar localmente](#executar-localmente)
3. [Configurar o Supabase](#configurar-o-supabase)
4. [Contas e vínculos](#contas-e-vínculos)
5. [Como ler o código](#como-ler-o-código)
6. [Fluxos e armazenamento](#fluxos-e-armazenamento)
7. [Câmera e MediaPipe](#câmera-e-mediapipe)
8. [Sessões e check-ins](#sessões-e-check-ins)
9. [Testes e build](#testes-e-build)
10. [Problemas frequentes](#problemas-frequentes)
11. [Próximas etapas](#próximas-etapas)

## O que já funciona

| Área | Situação atual |
|---|---|
| Login e saída | Supabase Auth; área de acesso determinada pelo tipo salvo em `perfis`. |
| Minha conta dos dois perfis | Leitura e edição de dados, foto em bucket privado e mudança de e-mail pelo Auth. |
| Primeiro acesso | Consentimento, quantidade de telas e conclusão do fluxo salvos no banco. |
| Vínculo profissional–paciente | Solicitação para paciente existente, aceite/recusa pelo destinatário e remoção pelo profissional. |
| Checklist e check-ins | Respostas incluídas no registro da sessão ao finalizar. |
| Sessões | Salvamento de horários, duração ativa, pausas, checklist, check-ins e indicadores disponíveis. |
| Dashboard e relatórios do profissional | Consultam sessões de pacientes com vínculo ativo; relatórios diário, semanal e mensal, evolução e detalhes. |
| Câmera | Captura local, prévia, escolha de dispositivo, pausa e desligamento. |
| MediaPipe | Pontos faciais e estados de detecção na prévia e na sessão. |
| Editor individual do checklist | Interface e alterações em memória; persistência e distribuição ao paciente ainda pendentes. |
| Anotações e comentários | Permanecem na memória durante a visita. |
| Histórico do paciente | Tela existente; a consulta persistente ainda não está conectada. O card Última sessão já consulta o banco. |
| Recuperação/troca de senha, exportação e exclusão | Interfaces existentes; processamento completo ainda pendente. |
| Aparência, notificações e preferências | Em geral locais à visita. Quantidade de telas já é persistida; câmera escolhida vale para a visita. |

Os indicadores de olhar, saídas do enquadramento, qualidade da captura e tempo observado continuam sem cálculo. A detecção de pontos faciais não preenche essas métricas automaticamente.

## Executar localmente

Use Git e Node.js 24, versão usada nos testes do projeto. O npm acompanha o Node.js.

```powershell
git clone https://github.com/barros-ns/FOCUS-PLUS.git
cd FOCUS-PLUS
npm.cmd ci
```

Se o projeto já está no computador, abra a pasta que contém `package.json`, `index.html` e `src`. Neste ambiente, ela é `M:\VisualStudioCodeApps\FOCUS+\FOCUS_Plus`.

Crie `.env.local` **nessa pasta**, junto de `package.json`:

```dotenv
VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=SUA_CHAVE_PUBLICAVEL
```

Use a URL e a chave publicável do mesmo projeto Supabase. Variáveis com prefixo `VITE_` são expostas ao navegador; não coloque chave secreta ou `service_role` nelas. O arquivo `.env.local` é ignorado pelo Git e precisa ser criado em cada ambiente.

Depois de configurar o banco e as contas, inicie:

```powershell
npm.cmd run dev
```

Abra o endereço **Local** mostrado no terminal, normalmente `http://localhost:5173`. O terminal precisa continuar aberto. `Ctrl+C` encerra o servidor; `npm.cmd run dev` inicia novamente. Reinicie o Vite depois de alterar `.env.local`.

No Linux/macOS, ou em terminais sem bloqueio de `npm.ps1`, pode usar `npm` no lugar de `npm.cmd`. No PowerShell, `npm.cmd` evita esse bloqueio sem mudar a política de execução do sistema.

### Comandos disponíveis

| Comando | Finalidade |
|---|---|
| `npm.cmd ci` | Instala exatamente as dependências do lockfile e prepara os arquivos do MediaPipe. |
| `npm.cmd run dev` | Prepara o MediaPipe e inicia o servidor de desenvolvimento. |
| `npm.cmd test` | Executa os testes locais. |
| `npm.cmd run build` | Prepara o MediaPipe e gera a versão de produção em `dist`. |
| `npm.cmd run preview` | Serve o último build para conferência local. |
| `node scripts/preparar-mediapipe.mjs` | Recria os arquivos WASM locais, quando necessário. |

`preview` precisa de um build anterior. Ele serve para conferir o resultado localmente; a hospedagem de produção deve publicar o conteúdo de `dist` e oferecer HTTPS para acesso à câmera.

## Configurar o Supabase

### Base de um projeto novo

As migrações existentes pressupõem as tabelas `public.perfis` e `public.sessoes`. Se elas já existem no projeto em uso, continue para as migrações. Para um projeto Supabase vazio, o SQL abaixo cria a base esperada pelo aplicativo e suas permissões iniciais. Execute no SQL Editor do seu projeto.

```sql
create table if not exists public.perfis (
  id uuid primary key references auth.users(id),
  nome text not null,
  tipo text not null check (tipo in ('paciente', 'profissional'))
);

create table if not exists public.sessoes (
  id uuid primary key default gen_random_uuid(),
  paciente_id uuid not null references public.perfis(id),
  inicio timestamptz not null,
  fim timestamptz,
  duracao_ativa_ms bigint not null default 0 check (duracao_ativa_ms >= 0),
  pausas integer not null default 0 check (pausas >= 0),
  checklist jsonb not null default '[]'::jsonb,
  checkins jsonb not null default '[]'::jsonb,
  indicadores_visuais jsonb,
  criado_em timestamptz not null default now()
);

alter table public.perfis enable row level security;
alter table public.sessoes enable row level security;

grant select on public.perfis, public.sessoes to authenticated;
grant insert on public.sessoes to authenticated;

drop policy if exists focus_base_perfil_proprio on public.perfis;
create policy focus_base_perfil_proprio on public.perfis
  for select to authenticated using (id = (select auth.uid()));

drop policy if exists focus_base_sessoes_proprias on public.sessoes;
create policy focus_base_sessoes_proprias on public.sessoes
  for select to authenticated using (paciente_id = (select auth.uid()));

drop policy if exists focus_base_inserir_sessao on public.sessoes;
create policy focus_base_inserir_sessao on public.sessoes
  for insert to authenticated with check (
    paciente_id = (select auth.uid())
    and exists (
      select 1 from public.perfis p
      where p.id = (select auth.uid()) and p.tipo = 'paciente'
    )
  );
```

Esse exemplo é para a estrutura esperada pelo código. `create table if not exists` não corrige uma tabela preexistente com colunas diferentes.

### Aplicar as migrações na ordem

Abra cada arquivo, copie o conteúdo para o SQL Editor do **mesmo projeto configurado em `.env.local`** e execute:

1. [`20261126_perfil_paciente.sql`](supabase/migrations/20261126_perfil_paciente.sql): dados pessoais, foto, bucket privado e permissões de edição.
2. [`20261126_primeiro_acesso_profissional.sql`](supabase/migrations/20261126_primeiro_acesso_profissional.sql): consentimento, configuração inicial, quantidade de telas e campos profissionais.
3. [`20261126233618_vinculos_profissional.sql`](supabase/migrations/20261126233618_vinculos_profissional.sql): vínculos e permissões de leitura do profissional.

A instalação de dependências e os testes não executam essas migrações no banco remoto. As migrações antigas foram aplicadas manualmente e compartilham prefixos de data; antes de automatizar tudo pela CLI, será necessário organizar os nomes e conciliar o histórico. O fluxo documentado aqui usa o SQL Editor.

### Estrutura dos dados

| Local | O que contém |
|---|---|
| `auth.users` | Identidade e e-mail de autenticação, gerenciados pelo Supabase Auth. |
| `public.perfis` | Nome, tipo, telefone, nascimento, profissão/registro, caminho da foto, consentimento e configuração inicial. |
| `public.sessoes` | Registros de sessões associados a `paciente_id`, que referencia o ID do perfil. |
| `public.vinculos` | Profissional, paciente e estado da solicitação: pendente, ativo, recusado ou removido. |
| Storage → `fotos-perfil` | Fotos JPEG, PNG ou WebP de até 2 MB, com acesso privado e URL assinada. |

Os campos `checklist`, `checkins` e `indicadores_visuais` da sessão são JSON. O checklist salvo inclui uma cópia das perguntas e respostas usadas naquela sessão. Alterações posteriores de texto não devem reescrever registros anteriores.

A identidade usada nas operações vem do Auth. As políticas RLS restringem as linhas acessíveis no banco. As permissões por coluna impedem alterar o ID e o tipo pela edição da conta. O navegador não cria contas administrativas nem escolhe um UUID arbitrário para salvar a sessão.

## Contas e vínculos

### Criar contas para teste

1. Em Authentication → Users, crie uma conta com e-mail e senha.
2. Copie o UID dessa conta.
3. Em Table Editor → `perfis`, adicione uma linha com esse UID no campo `id`, um `nome` e `tipo` igual a `paciente` ou `profissional`.
4. Confirme o e-mail quando exigido pela configuração do Auth.
5. Entre no FOCUS+ com o e-mail e a senha criados.

O ID de `perfis` é chave primária: existe uma linha por UUID. Se a linha já existe, edite-a. O modelo atual permite apenas um tipo por conta. Para testar paciente e profissional separadamente, use dois usuários com e-mails e UUIDs diferentes.

Não há cadastro público completo no aplicativo. O botão Adicionar paciente solicita um vínculo com uma conta de paciente **já existente**; ele não cria a conta, não gera senha e não envia convite por e-mail.

### Testar o vínculo

1. Entre como profissional: Gerenciar pacientes → Adicionar paciente.
2. Informe nome e e-mail da conta do paciente.
3. Entre como paciente e abra Solicitações de vínculo na homepage. Use Atualizar se necessário.
4. Confira o profissional e aceite ou recuse.
5. Volte à conta profissional e clique em Atualizar dados.
6. Abra a linha do paciente para consultar suas sessões e relatórios.

Solicitação pendente não libera sessões. Cada paciente pode ter um profissional ativo. Remover paciente encerra o vínculo ou cancela a solicitação, preservando as sessões do paciente e bloqueando novas consultas do profissional. A lista é atualizada no login, pelos botões de atualização e após operações de vínculo; não há assinatura em tempo real.

## Como ler o código

### Ordem sugerida

1. Leia `package.json` para entender dependências e comandos.
2. Abra `index.html` para localizar as telas pelos IDs.
3. Leia o início de `src/main.js`: imports, referências DOM, `trocarTela` e login.
4. Acompanhe um fluxo simples, como Minha conta: evento em `main.js` → função de `perfil.js` → consulta no Supabase → atualização da interface.
5. Depois acompanhe checklist, preparação e encerramento da sessão.
6. Leia a cadeia da câmera: `interface-camera.js` → `camera.js` e `monitoramento.js` → `mediapipe.worker.js`.
7. Por fim, leia `vinculos.js`, `dados-profissional.js` e `relatorios.js` para entender a área profissional.
8. Consulte os testes para ver exemplos de entrada, saída e comportamento esperado.

### Mapa de arquivos

| Arquivo/pasta | Responsabilidade |
|---|---|
| [`index.html`](index.html) | Contém as telas, formulários, modais e templates reutilizados. |
| [`src/main.js`](src/main.js) | Coordena navegação, eventos, estado da visita, checklist, relógio, check-ins e atualização das telas. Os comentários separam os blocos. |
| [`src/style.css`](src/style.css) | Estilo visual próprio, complementando o Bootstrap. |
| [`src/supabase.js`](src/supabase.js) | Cria o cliente usando as variáveis de ambiente. |
| [`src/auth.js`](src/auth.js) | Login, carregamento do perfil e saída. |
| [`src/perfil.js`](src/perfil.js) | Leitura/edição dos dados pessoais, mudança de e-mail e upload da foto. |
| [`src/configuracao-inicial.js`](src/configuracao-inicial.js) | Destino após login, consentimento e quantidade de telas. |
| [`src/registros.js`](src/registros.js) | Salva sessões e consulta registros do paciente, incluindo a última sessão. |
| [`src/vinculos.js`](src/vinculos.js) | Solicitações, aceite/recusa, remoção e leitura das sessões autorizadas. |
| [`src/dados-profissional.js`](src/dados-profissional.js) | Transforma registros do banco em totais por paciente e semanas de relatório. |
| [`src/protocolo.js`](src/protocolo.js) | Protocolo base, perguntas ativas, ordenação e cópia das respostas por sessão. |
| [`src/relatorios.js`](src/relatorios.js) | Filtros por período, organização de sessões e consolidação dos indicadores existentes. |
| [`src/indicadores.js`](src/indicadores.js) | Contrato e apresentação dos indicadores; `null` significa não medido e zero é um valor válido. |
| [`src/camera.js`](src/camera.js) | Abre, enumera e encerra dispositivos; trata cancelamento e interrupção da captura. |
| [`src/interface-camera.js`](src/interface-camera.js) | Liga os controles e estados das telas à câmera e ao monitoramento facial. |
| [`src/monitoramento.js`](src/monitoramento.js) | Agenda frames, gerencia o worker, atualiza o estado da detecção e desenha os pontos. |
| [`src/mediapipe.worker.js`](src/mediapipe.worker.js) | Carrega o Face Landmarker e executa a inferência fora da thread da interface. |
| [`src/abertura.js`](src/abertura.js) / [`src/transicoes.js`](src/transicoes.js) | Animação inicial do olho e transições da interface. |
| `src/img/` | Ícones SVG. |
| [`scripts/preparar-mediapipe.mjs`](scripts/preparar-mediapipe.mjs) | Copia os arquivos WASM da versão instalada para a pasta pública. |
| [`public/modelos/`](public/modelos/README.md) | Modelo facial, origem e hash de integridade. |
| `public/mediapipe/wasm/` | Arquivos gerados, ignorados pelo Git e recriados na instalação. |
| `supabase/migrations/` | SQL de estrutura, funções e permissões das integrações. |
| `tests/` | Testes locais das regras e dos módulos. |
| `dist/` / `node_modules/` | Build gerado / dependências instaladas; não são o código-fonte a editar. |

### Navegação e fluxo dos dados

O projeto usa JavaScript sem Vue ou React. Existe um único `index.html`; as telas são seções mostradas ou ocultadas com `hidden`. A função `trocarTela` controla a visibilidade e move o foco. Não existe roteador com uma URL própria para cada tela.

Os IDs do HTML são usados por `querySelector('#id')`. Classes (`.classe`) organizam estilos; atributos `data-*` identificam controles, campos e partes dos templates. Ao renomear um ID ou atributo usado pelo JavaScript, atualize os seletores correspondentes.

O Vite serve os módulos durante o desenvolvimento e empacota a produção. Bootstrap fornece estilos e utilitários; os comportamentos específicos do app são controlados pelo JavaScript do projeto. O Supabase é acessado pelo cliente JavaScript e pelas funções SQL via RPC; não existe um servidor REST próprio neste repositório.

Uma consulta real segue, em geral: evento da tela → módulo de acesso aos dados → Supabase Auth/Database/Storage → resultado → renderização. O estado em variáveis de `main.js` pertence à visita e pode desaparecer ao recarregar ou sair.

## Fluxos e armazenamento

### Paciente

Login → primeiro acesso, quando pendente → homepage → checklist → resumo → preparar sessão → iniciar/pausar/retomar → finalizar → salvar no banco → resumo final.

O primeiro acesso reúne consentimento, explicação, teste de câmera e quantidade de telas. A conclusão é salva após escolher as telas. Nos próximos logins, o paciente entra na homepage. Quem interrompeu o fluxo após salvar o consentimento retoma a explicação. Revogar consentimento preserva a conclusão do primeiro acesso, mas impede novas ativações da câmera até nova autorização.

O checklist base tem Sono, Cansaço, Atenção, Estado emocional, Início das atividades, Refeição e Medicação. O editor do profissional é local; a personalização ainda precisa de persistência e distribuição ao paciente pelo banco.

### Profissional

Login → dashboard → paciente vinculado → relatórios por período, evolução e detalhes das sessões. Minha conta usa os dados do usuário autenticado. Comentários, anotações e edições do protocolo ainda são locais e não devem ser tratados como registros já salvos no Supabase.

### O que uma sessão salva

- UUID da sessão e `paciente_id` do usuário autenticado.
- Início e fim como timestamps, separados da duração ativa.
- Duração ativa em milissegundos e quantidade de pausas.
- Cópia das perguntas e respostas do checklist.
- Check-ins respondidos, com atenção informada, horário e tempo ativo.
- Indicadores visuais disponíveis; nesta etapa, as métricas ainda não são calculadas.

O registro é enviado ao finalizar. Uma falha mantém a opção de tentar novamente; o mesmo UUID é usado para evitar duplicação. Recarregar ou fechar a página antes de salvar não recupera a sessão, pois não existe salvamento contínuo de sessões em andamento.

## Câmera e MediaPipe

A captura usa `getUserMedia` com `audio: false`. A permissão do navegador é separada do consentimento salvo no Supabase. É preciso permitir ambas para iniciar uma sessão com captura.

Para testar a webcam de quem já concluiu o primeiro acesso: Menu → Configurações → Testar câmera → Ativar câmera. É possível selecionar outro dispositivo. Rosto visível, iluminação e enquadramento continuam com confirmação manual no teste. O teste pode ser adiado, mas o início da sessão exige consentimento e câmera funcionando.

O MediaPipe usa `@mediapipe/tasks-vision` 1.2.3 e o Face Landmarker oficial float16 versão 1. O modelo está no repositório e seus arquivos de execução são preparados automaticamente pelo npm. Aguarde Carregando detecção facial; os pontos aparecem sobre o vídeo quando um rosto é detectado. Sem detecção, o desenho é limpo e aparece Rosto não detectado.

O worker processa no máximo um frame por vez, com limite de 10 envios por segundo e sem repetir o mesmo frame. Esse limite é da análise do vídeo e não tem relação com o intervalo de check-in. Pontos e vídeo recebem o mesmo espelhamento visual, mantendo o alinhamento; o frame enviado ao modelo não recebe a transformação de CSS.

Pausar, finalizar, sair, trocar o dispositivo ou revogar o consentimento interrompem a captura e/ou a análise correspondente. A retomada recria o worker. Perder a câmera pausa a sessão ativa. Trocar de aba mantém a sessão em andamento, embora o navegador possa reduzir o agendamento de frames em segundo plano; sair da página libera a câmera.

As imagens e os pontos permanecem na memória do dispositivo. Não são gravados nem enviados ao Supabase. Uma falha na detecção é informada sem ser convertida em pontuação. A ausência de rosto detectado não comprova uma saída do enquadramento, distração ou falta de atenção.

Referências: [Face Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/face_landmarker?tab=Web) e [origem/integridade do modelo](public/modelos/README.md).

## Sessões e check-ins

O relógio usa `performance.now()` para somar intervalos ativos. Horários de calendário são registrados separadamente. Pausas não aumentam a duração ativa.

**O check-in aparece a cada uma hora de tempo ativo acumulado**, quando os lembretes estão habilitados. O modal é silencioso e pergunta Como está sua atenção no momento?, com Baixa, Moderada e Alta. Responder adiciona um check-in; Agora não apenas fecha a janela.

Exemplo: 40 minutos de sessão + 20 minutos pausada + 20 minutos de sessão completam uma hora ativa. A pausa não reinicia a contagem. Uma nova sessão começa a contagem do zero.

O intervalo está em `INTERVALO_CHECKIN_MS`, em `src/main.js`:

```javascript
const INTERVALO_CHECKIN_MS = 60 * 60 * 1000
```

O cálculo usa o relógio da sessão e evita empilhar janelas atrasadas. O modal só abre com a tela da sessão ativa, a aba visível e sem outro diálogo aberto. Se um intervalo vencer sem essas condições, não há notificação do sistema nem garantia de exibição ao voltar à aba; a próxima oportunidade é o próximo intervalo. Notificações em segundo plano são uma etapa pendente.

## Testes e build

```powershell
npm.cmd test
npm.cmd run build
npm.cmd run preview
```

Os testes não acessam o Supabase remoto e não solicitam uma webcam real.

| Arquivo de teste | Cobertura principal |
|---|---|
| `tests/perfil.test.js` | Auth simulado, dados de conta, foto, configuração inicial, consentimento e última sessão. |
| `tests/vinculos-db.test.js` | Migração e RLS em PostgreSQL local em memória com PGlite; aceite, recusa, remoção e isolamento entre contas. |
| `tests/dados-profissional.test.js` | Totais, agrupamento por semana, separação de pacientes e ausência de sessões fictícias. |
| `tests/camera.test.js` | Captura simulada, recusa, desconexão, cancelamento e liberação das tracks. |
| `tests/monitoramento.test.js` | Worker simulado, agendamento, limite de frames, cancelamento e retomada. |

O comando de testes usa o suporte experimental de mocks de módulos do Node.js; por isso pode mostrar um aviso experimental. Além dos testes, o modelo real foi conferido no navegador com uma [imagem pública do Google](https://storage.googleapis.com/mediapipe-assets/portrait.jpg). A imagem não faz parte dos arquivos do aplicativo.

### Conferência manual com as contas reais

1. Edite os dados de cada conta, saia e entre novamente para conferir persistência.
2. Conclua o primeiro acesso do paciente e confirme que não se repete no próximo login.
3. Solicite o vínculo como profissional, aceite como paciente e atualize o dashboard.
4. Ative a câmera, confira os pontos faciais, pause, retome e finalize uma sessão.
5. Confirme duração, pausas, checklist e os check-ins efetivamente respondidos no registro salvo e na área profissional.
6. Remova o vínculo e confira que novas consultas do profissional deixam de acessar as sessões.

O build verifica o empacotamento; os testes locais não substituem a conferência de permissões, políticas e dispositivos no ambiente real.

## Problemas frequentes

| Sintoma | O que conferir |
|---|---|
| Botão Começar não responde | Console do navegador e erro de inicialização; `.env.local` precisa estar junto de `package.json`, com as duas variáveis preenchidas. |
| Login funciona no Auth, mas não no app | Existe uma linha em `perfis` com o mesmo UUID? O `tipo` é `paciente` ou `profissional`? |
| Erro de UUID duplicado | A linha de `perfis` já existe. Edite-a ou use outra conta para o segundo tipo. |
| `PGRST202` ao salvar consentimento | Confira a execução da migração de primeiro acesso no mesmo projeto usado pelo app. |
| Vínculos indisponíveis | Confira a terceira migração e se as contas possuem os tipos corretos. |
| Paciente não aparece no dashboard | A conta precisa existir, aceitar o vínculo e o profissional precisa atualizar os dados. |
| Câmera bloqueada ou ausente | Permissão do navegador, consentimento, localhost/HTTPS, dispositivo conectado e uso por outro aplicativo. |
| MediaPipe não carrega | Rode `node scripts/preparar-mediapipe.mjs`; confira o modelo e os arquivos WASM em `public`. Reinicie o servidor e veja o console. |
| Rosto não detectado | Confira enquadramento e iluminação; isso não equivale a uma avaliação de atenção. |
| Alteração desaparece ao recarregar | Confira na tabela de situação se a funcionalidade ainda fica em memória. |
| Check-in não aparece | Precisa completar uma hora ativa, ter lembretes habilitados, estar na sessão com a aba visível e sem outro diálogo aberto. |

## Próximas etapas

- Definir e validar critérios observacionais para presença e direção visual antes de calcular métricas. Postura corporal exige uma análise adicional; landmarks faciais não medem o corpo inteiro.
- Persistir e distribuir o checklist configurável individualmente.
- Persistir anotações e comentários do profissional.
- Conectar a leitura do histórico do paciente, caso essa funcionalidade seja retomada no escopo.
- Integrar recuperação/troca de senha e processamento de exportação/exclusão.
- Definir recuperação de sessão em andamento, notificações em segundo plano e atualização em tempo real, conforme a necessidade.

A comparação entre autorrelato e observação permanece fora do escopo atual. Não há implementação de criptografia de ponta a ponta no aplicativo; o controle de acesso atual usa Supabase Auth, políticas de banco e armazenamento privado. Não trate textos das telas ou funções locais como prova de uma integração já concluída.
