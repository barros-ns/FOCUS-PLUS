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
| MediaPipe | Pontos faciais, presença estimada, períodos sem rosto e direção experimental calibrada, salvos por sessão. |
| Editor individual do checklist | Categoria, texto, respostas, ativação, ordem e restauração persistem por vínculo; o paciente consulta o protocolo ao iniciar um checklist. Requer a quarta migração. |
| Anotações e comentários | Observações semanais e comentários das sessões salvos por vínculo, com data, horário e links para a origem. Requer a quinta migração. |
| Histórico do paciente | Consulta as sessões da conta autenticada, com atualização, filtros e detalhes do MediaPipe. |
| Conta e privacidade | Recuperação/troca via link do Supabase Auth e exportação JSON do paciente. Exclusão de conta/dados explicitamente indisponível nesta versão. |
| Aparência, notificações e preferências | Em geral locais à visita. Quantidade de telas já é persistida; câmera escolhida vale para a visita. |

Presença, tempo observado e períodos sem rosto já são estimados a partir das amostras. A direção visual usa calibração opcional e critérios geométricos experimentais, descritos abaixo. Qualidade da captura e postura corporal continuam sem cálculo.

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
4. [`20261127004656_protocolos_checklist.sql`](supabase/migrations/20261127004656_protocolos_checklist.sql): protocolo individual, validação, revisão e permissões por vínculo ativo.
5. [`20261127005716_anotacoes_profissional.sql`](supabase/migrations/20261127005716_anotacoes_profissional.sql): anotações semanais e comentários das sessões, restritos ao profissional do vínculo ativo.

A instalação de dependências e os testes não executam essas migrações no banco remoto. As migrações antigas foram aplicadas manualmente e compartilham prefixos de data; antes de automatizar tudo pela CLI, será necessário organizar os nomes e conciliar o histórico. O fluxo documentado aqui usa o SQL Editor.

### Estrutura dos dados

| Local | O que contém |
|---|---|
| `auth.users` | Identidade e e-mail de autenticação, gerenciados pelo Supabase Auth. |
| `public.perfis` | Nome, tipo, telefone, nascimento, profissão/registro, caminho da foto, consentimento e configuração inicial. |
| `public.sessoes` | Registros de sessões associados a `paciente_id`, que referencia o ID do perfil. |
| `public.vinculos` | Profissional, paciente e estado da solicitação: pendente, ativo, recusado ou removido. |
| `public.protocolos_checklist` | Perguntas ordenadas em JSON, revisão e horário da alteração, associados ao vínculo profissional–paciente. |
| `public.anotacoes_profissional` | Texto e data da observação, vinculados ao acompanhamento e à semana ou sessão de origem. |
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
| [`src/protocolo-remoto.js`](src/protocolo-remoto.js) | Consulta do protocolo por vínculo/conta, salvamento e detecção de conflitos de revisão. |
| [`src/anotacoes.js`](src/anotacoes.js) | Salvamento, tentativas sem duplicação, leitura paginada e distribuição das anotações nas semanas/sessões. |
| [`src/protocolo.js`](src/protocolo.js) | Protocolo base, perguntas ativas, ordenação e cópia das respostas por sessão. |
| [`src/relatorios.js`](src/relatorios.js) | Filtros por período, organização de sessões e consolidação dos indicadores existentes. |
| [`src/deteccao-facial.js`](src/deteccao-facial.js) | Valida e acumula o resumo dos quadros processados pelo MediaPipe. |
| [`src/historico.js`](src/historico.js) | Converte sessões persistidas para exibição no histórico. |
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

Login → dashboard → paciente vinculado → relatórios por período, evolução e detalhes das sessões. Minha conta usa os dados do usuário autenticado. Protocolo individual, anotações semanais e comentários das sessões são salvos no banco após aplicar suas respectivas migrações.

### O que uma sessão salva

- UUID da sessão e `paciente_id` do usuário autenticado.
- Início e fim como timestamps, separados da duração ativa.
- Duração ativa em milissegundos e quantidade de pausas.
- Cópia das perguntas e respostas do checklist.
- Check-ins respondidos, com atenção informada, horário e tempo ativo.
- Resumo de detecção, tempos com/sem rosto, períodos contínuos sem rosto e estimativa de direção quando calibrada.

O registro é enviado ao finalizar. Uma falha mantém a opção de tentar novamente; o mesmo UUID é usado para evitar duplicação. Recarregar ou fechar a página antes de salvar não recupera a sessão, pois não existe salvamento contínuo de sessões em andamento.

## Câmera e MediaPipe

A captura usa `getUserMedia` com `audio: false`. A permissão do navegador é separada do consentimento salvo no Supabase. É preciso permitir ambas para iniciar uma sessão com captura.

Para testar a webcam de quem já concluiu o primeiro acesso: Menu → Configurações → Testar câmera → Ativar câmera. É possível selecionar outro dispositivo. Rosto visível, iluminação e enquadramento continuam com confirmação manual no teste. O teste pode ser adiado, mas o início da sessão exige consentimento e câmera funcionando.

O MediaPipe usa `@mediapipe/tasks-vision` 1.2.3 e o Face Landmarker oficial float16 versão 1. O modelo está no repositório e seus arquivos de execução são preparados automaticamente pelo npm. Aguarde Carregando detecção facial; os pontos aparecem sobre o vídeo quando um rosto é detectado. Sem detecção, o desenho é limpo e aparece Rosto não detectado.

O worker processa no máximo um frame por vez, com limite de 10 envios por segundo e sem repetir o mesmo frame. Esse limite é da análise do vídeo e não tem relação com o intervalo de check-in. Pontos e vídeo recebem o mesmo espelhamento visual, mantendo o alinhamento; o frame enviado ao modelo não recebe a transformação de CSS.

Pausar, finalizar, sair, trocar o dispositivo ou revogar o consentimento interrompem a captura e/ou a análise correspondente. A retomada recria o worker. Perder a câmera pausa a sessão ativa. Trocar de aba mantém a sessão em andamento, embora o navegador possa reduzir o agendamento de frames em segundo plano; sair da página libera a câmera.

As imagens e as coordenadas dos pontos permanecem na memória do dispositivo. O resumo numérico da detecção é salvo com a sessão ao finalizar; imagens e coordenadas não são enviados ao Supabase. Uma falha na detecção é informada sem ser convertida em pontuação. A ausência de rosto detectado não comprova uma saída do enquadramento, distração ou falta de atenção.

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
| `tests/conta.test.js` | Três testes focados em recuperação, atualização da senha, isolamento e escopo da exportação. |
| `tests/anotacoes.test.js` | Três testes focados: persistência, permissões e reconstrução das origens. |
| `tests/protocolo-db.test.js` | Migração em PostgreSQL, RLS, validação, revisão, remoção de vínculo e preservação de sessões anteriores. |
| `tests/protocolo-remoto.test.js` | API simulada, carregamento do paciente, padrão, erros e cópias independentes. |
| `tests/perfil.test.js` | Auth simulado, dados de conta, foto, configuração inicial, consentimento e última sessão. |
| `tests/vinculos-db.test.js` | Migração e RLS em PostgreSQL local em memória com PGlite; aceite, recusa, remoção e isolamento entre contas. |
| `tests/dados-profissional.test.js` | Totais, agrupamento por semana, separação de pacientes e ausência de sessões fictícias. |
| `tests/camera.test.js` | Captura simulada, recusa, desconexão, cancelamento e liberação das tracks. |
| `tests/monitoramento.test.js` | Worker simulado, agendamento, limite de frames, cancelamento, retomada e emissão das amostras. |
| `tests/deteccao-historico.test.js` | Resumo de detecção, consolidação e conversão dos registros do histórico. |
| `tests/visuais.test.js` | Geometria, cinco alvos, ausência contínua, lacunas, direção válida e ponderação nos relatórios. |
| `tests/registros.test.js` | Salvamento JSON, leitura paginada e separação do histórico por conta autenticada. |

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

- Validar experimentalmente os indicadores visuais em dispositivos e condições reais; os critérios implementados são operacionais e não foram validados clinicamente. Postura corporal exige uma análise adicional; landmarks faciais não medem o corpo inteiro.
- Expandir os filtros e a apresentação do histórico do paciente conforme a necessidade.
- Implementar o serviço administrativo de exclusão de conta/dados e seu atendimento antes de habilitar esse controle.
- Definir recuperação de sessão em andamento, notificações em segundo plano e atualização em tempo real, conforme a necessidade.

A comparação entre autorrelato e observação permanece fora do escopo atual. Não há implementação de criptografia de ponta a ponta no aplicativo; o controle de acesso atual usa Supabase Auth, políticas de banco e armazenamento privado. Não trate textos das telas ou funções locais como prova de uma integração já concluída.

## Resumo do MediaPipe salvo e histórico integrado

Ao finalizar uma sessão, o campo JSON existente `sessoes.indicadores_visuais.mediapipe` recebe um resumo:

```json
{
  "versao": 1,
  "motor": "MediaPipe Face Landmarker",
  "modelo": "face_landmarker/float16/1",
  "quadrosAnalisados": 100,
  "quadrosComRosto": 80,
  "quadrosSemRosto": 20
}
```

O percentual exibido é calculado pelos totais de quadros. Ele não é um percentual de atenção, de tempo observado ou de olhar para a tela. Frames da prévia, câmera desligada, pausas, carregamento e falhas do modelo não entram na contagem. Uma sessão sem amostras ou anterior a esta integração aparece como Sem registro de detecção facial; ela não recebe uma detecção zero inventada.

O resumo é imutável depois do encerramento e segue o mesmo salvamento e as mesmas permissões da sessão. Não há nova tabela nem nova migração para esta etapa. Se as três migrações anteriores já foram aplicadas e a coluna JSON `indicadores_visuais` existe, use a estrutura atual. O histórico consulta registros pelo UUID autenticado, pagina além de mil sessões, mostra a nova sessão assim que o salvamento retorna e consulta novamente no próximo login ou em Atualizar histórico. As sessões antigas continuam disponíveis.

Solicitações e estado do vínculo aparecem na homepage e em Minha conta do paciente. Para integrar as duas contas: profissional → Gerenciar pacientes → Adicionar paciente → e-mail do paciente já cadastrado; paciente → Solicitações de vínculo → Aceitar vínculo; profissional → Atualizar dados. O nome do profissional aparece na conta do paciente quando o vínculo fica ativo. Os relatórios e detalhes do profissional recebem o mesmo resumo do MediaPipe, com proporções consolidadas pelos totais de quadros, respeitando o vínculo ativo.

Validação desta etapa: testes locais de gravação/consulta com API simulada, serialização JSON em PostgreSQL em memória e isolamento de leitura entre contas. O fluxo de interface foi conferido com contas simuladas e modelo real sobre uma imagem pública, incluindo aceite do vínculo, encerramento, recarregamento do app, histórico e detalhes do profissional. O Supabase remoto precisa ser conferido com as contas reais; os testes de interface não escrevem no projeto remoto.

## Indicadores visuais e calibração experimental

Arquivos para ler nesta ordem: `src/sinais-visuais.js` (geometria e critérios), `src/calibracao-visual.js` (cinco alvos), `src/observacao-visual.js` (integração temporal), `src/interface-camera.js` (câmera e callbacks), `src/main.js` (ciclo da sessão), `src/indicadores.js` e `src/relatorios.js` (exibição e consolidação). Os testes adicionais estão em `tests/visuais.test.js`.

### Uso

Na prévia da câmera, ative a captura e escolha **Calibrar direção visual**. Também é possível abrir a prévia pelo botão **Conferir câmera e calibrar direção**, na sessão; uma sessão em andamento é pausada e deve ser retomada após voltar. A prévia e a calibração não entram nos indicadores da sessão.

Maximize a janela, mantenha a cabeça na mesma posição confortável e acompanhe cinco pontos: centro, esquerda, direita, cima e baixo. Cada alvo espera 1,5 segundo e coleta 20 amostras válidas. O prazo de coleta por alvo é de 8 segundos após a espera. Sem amostras suficientes, sem variação entre alvos ou com instabilidade, a referência é recusada. A calibração é opcional: sem ela, direção fica **Não medido**, enquanto presença pode ser registrada.

A referência vale apenas nesta visita, câmera, quantidade de telas e tamanho da janela. Trocar a câmera, sair da conta ou redimensionar a janela invalida a referência. Mudar a posição da pessoa, a posição da janela ou o arranjo físico dos monitores exige recalibração manual. Não identifica em qual monitor a pessoa está olhando.

### Como os valores são calculados

- **Tempo observado:** soma somente intervalos positivos de até 1.000 ms entre resultados recentes da sessão ativa. Carregamento, erros, lacunas maiores, pausas e aba oculta não são interpolados. É tempo amostrado, não toda a duração da sessão.
- **Com/sem rosto:** estimativa temporal que atribui cada intervalo ao resultado do frame anterior. Ausência de detecção também pode decorrer de iluminação, oclusão e falhas do modelo; não comprova saída física.
- **Períodos sem rosto ≥2 s:** cada sequência contínua de resultados sem rosto com duração de pelo menos 2.000 ms conta uma vez. Retorno do rosto, pausa ou lacuna interrompe a sequência. Ausência de dados aparece como não medida, e não como zero.
- **Direção compatível com a janela:** razão entre tempo estimado dentro da faixa calibrada e tempo total com direção válida. Os dois extremos do intervalo precisam ter direção válida. Olhos fechados, geometria inválida, mudança relevante da cabeça/distância ou falta de calibração ficam fora desse denominador. Os relatórios ponderam por esse tempo válido; registros antigos preservam o denominador legado.

São usados centros das íris (landmarks 468/473), cantos/pálpebras dos olhos e nariz, em coordenadas corrigidas pela proporção do vídeo. A referência contém medianas dos alvos e faixas com margem de 20%. Os limites operacionais atuais incluem abertura ocular relativa mínima de 0,12, largura de olho mínima de 8 pixels, amplitudes de calibração X/Y de 0,06/0,02, variação da posição relativa do nariz de até 0,15 e escala entre 0,75 e 1,35 da referência. A estabilidade por alvo usa desvio absoluto mediano máximo X/Y de 0,03/0,015. Esses parâmetros estão centralizados ou próximos de seu uso em `sinais-visuais.js`; são heurísticas experimentais, não escalas de atenção nem limites clínicos.

**Limitação:** o Face Landmarker detecta pontos; a estimativa de direção é uma camada geométrica própria, que requer validação com pessoas, óculos, iluminação, distâncias e monitores reais. Não representa diagnóstico, emoção, distração ou produtividade. Postura e expressões faciais não são inferidas nesta etapa.

### Armazenamento

Os totais, versão dos critérios e referências usadas ficam em `sessoes.indicadores_visuais.observacao`, junto dos campos existentes `percentualOlharTela`, `saidasEnquadramento` e `tempoObservadoMs`. Os nomes legados dos campos são mantidos por compatibilidade; a interface usa as descrições acima. O resumo de quadros do MediaPipe continua separado em `mediapipe`. Não são gravados imagens, vídeos, landmarks de cada frame ou identificador da câmera. A referência geométrica e os totais seguem as mesmas permissões da sessão.

Não é necessário executar SQL novo: é utilizado o JSON existente. Histórico do paciente e detalhes/relatórios do profissional recebem os mesmos totais. Sessões antigas não recebem cálculos retroativos inventados. Valide o fluxo remoto com as contas reais antes da entrega.

### Conferência manual desta etapa

1. Sem calibrar, faça uma sessão curta: presença deve aparecer e direção deve continuar não medida.
2. Calibre os cinco pontos; inicie a sessão e confira a cobertura de direção válida. Olhos fechados ou mudança grande de posição devem reduzir a cobertura, sem serem rotulados como distração.
3. Oculte o rosto por mais de dois segundos e retorne: deve surgir um período sem rosto, sem contagens repetidas enquanto continuar oculto.
4. Pause, mude de aba e retome: os intervalos sem observação não devem virar tempo observado ou períodos sem rosto.
5. Finalize e recarregue. Confira os totais no histórico, no detalhe do profissional vinculado e no relatório.
6. Troque a câmera ou redimensione a janela: refaça a calibração.

## Checklist individual integrado ao banco

### Ativar esta etapa no Supabase

As três migrações anteriores continuam sendo pré-requisitos. Abra [`20261127004656_protocolos_checklist.sql`](supabase/migrations/20261127004656_protocolos_checklist.sql), copie **todo** o SQL e execute no SQL Editor do projeto configurado em `.env.local`. O arquivo cria `public.protocolos_checklist`, sua validação, trigger de revisão, grants e políticas RLS. Não altere as tabelas pelo navegador para contornar uma falha de permissão.

A migração é aditiva: não apaga sessões nem altera checklists já registrados. Pode ser reaplicada pelo SQL Editor. Ela foi verificada em PostgreSQL local em memória; testes e build não a aplicam ao banco remoto. A aplicação no projeto remoto precisa ser feita com uma conexão administrativa autorizada, indisponível nesta sessão.

### Como funciona

1. O profissional abre um paciente com vínculo ativo. O app busca o protocolo desse vínculo; se ele ainda não tiver configuração salva, exibe as sete perguntas padrão.
2. Em **Editar**, salvar uma pergunta, ativar/desativar, mover e **Restaurar padrão** gravam o protocolo completo. A confirmação aparece somente após o banco retornar. Cada mudança incrementa a revisão no servidor.
3. O paciente clica **Começar checklist**. O app usa o UUID do Auth para encontrar o vínculo ativo e busca o protocolo novamente. Apenas perguntas ativas entram no fluxo, na ordem configurada.
4. O checklist mantém uma cópia das perguntas durante o preenchimento. O snapshot completo segue em `sessoes.checklist` ao finalizar; edições posteriores não modificam as sessões anteriores.

Sem vínculo ativo ou sem protocolo salvo para esse vínculo, o paciente recebe o padrão. Erros de rede, migração ausente ou configuração inválida exibem uma mensagem e impedem iniciar com um padrão silenciosamente incorreto. Se todas as perguntas forem desativadas explicitamente pelo profissional, o fluxo mostra o resumo sem perguntas e permite preparar a sessão.

### Dados e permissões

`protocolos_checklist.vinculo_id` é chave primária e referência para `vinculos.id`; assim cada relação de acompanhamento tem sua própria configuração. `perguntas` contém ID estável, categoria, pergunta, três respostas, ativação e indicação de personalização. A ordem no array determina a apresentação. `revisao` começa em 1; `atualizado_em` é definido pelo banco.

O paciente pode ler o protocolo de seu vínculo ativo; somente o profissional desse vínculo pode criar e editar. Outros pacientes/profissionais, vínculos pendentes/removidos e visitantes não acessam o registro. Remover o vínculo corta o acesso e preserva o protocolo antigo no banco. Um novo vínculo começa pelo padrão e não herda configurações do acompanhamento anterior.

As escritas usam a revisão carregada como condição. Uma alteração concorrente retorna conflito; o editor preserva a edição que falhou e orienta usar **Recarregar do banco** antes de tentar novamente. Não há sincronização em tempo real; checklists já abertos continuam com sua cópia.

Categoria: até 80 caracteres. Pergunta: até 500. Cada uma das três respostas diferentes: até 120. A validação existe no JavaScript e como constraint no PostgreSQL. O schema aceita de 1 a 50 perguntas; a interface atual edita as sete existentes, sem acrescentar ou excluir perguntas. Desativar mantém a pergunta no protocolo.

### Conferência com as contas reais

1. Aplique a quarta migração. Entre como profissional, abra o paciente e edite categoria, pergunta e respostas. Confira a confirmação de salvamento.
2. Mude a ordem e desative uma pergunta. Saia e entre novamente: a configuração deve permanecer.
3. Entre como paciente, inicie um novo checklist e confira textos, ordem e quantidade de perguntas ativas.
4. Finalize uma sessão. Edite o protocolo novamente como profissional e confirme que a sessão anterior preserva os textos originais.
5. Use **Restaurar padrão** e confira que as sete perguntas voltam ativas no próximo checklist.
6. Abra duas abas do editor. Salve uma mudança na primeira e tente salvar na segunda sem recarregar: deve aparecer o conflito, preservando a primeira alteração.

Validação automatizada: serviço com API simulada e execução da migração real em PGlite/PostgreSQL, incluindo tentativas de acesso entre contas. O fluxo de interface foi conferido com contas simuladas: edição de categoria/texto, alteração de ordem, ativação, reabertura e carregamento no paciente com seis perguntas ativas. Esses testes não gravam no projeto Supabase remoto.

## Anotações e comentários integrados

Para ativar, copie todo o SQL de [`20261127005716_anotacoes_profissional.sql`](supabase/migrations/20261127005716_anotacoes_profissional.sql) e execute no SQL Editor do mesmo projeto configurado no app. As migrações anteriores continuam sendo pré-requisitos. A migração não foi aplicada ao Supabase remoto nesta sessão; não há uma conexão administrativa disponível. Os testes locais não executam SQL no projeto remoto.

O profissional abre o paciente e o app consulta as observações do vínculo. **Atualizar anotações**, no perfil do paciente, permite repetir essa consulta. Erros de carga são mostrados e os formulários ficam desabilitados até uma consulta bem-sucedida; falha de rede não é apresentada como ausência de observações.

- **Relatório semanal:** salva texto associado à segunda-feira da semana selecionada, inclusive semanas sem sessões. As anotações semanais continuam sendo exclusivas da visualização semanal.
- **Sessão:** salva texto associado ao UUID da sessão. O banco verifica que a sessão pertence ao paciente do vínculo.
- **Página Anotações:** mantém separados relatórios e comentários; os links reabrem o relatório ou a sessão de origem, inclusive após um novo login.

Cada observação aceita de 1 a 5.000 caracteres, recebe data/horário do banco e é confirmada na interface somente depois do salvamento. Durante a gravação, o formulário impede envios repetidos. Uma tentativa cujo resultado foi perdido mantém o UUID para evitar duplicação; falhas conservam o texto para nova tentativa. Rascunhos não enviados continuam apenas na visita. Edição e exclusão de observações já salvas não fazem parte desta etapa.

As políticas RLS permitem consultar e criar somente ao profissional do vínculo ativo. Pacientes, outros profissionais e visitantes não acessam essas observações. Remover o vínculo revoga o acesso e preserva os registros; um novo profissional não recebe as notas do vínculo anterior. Não são concedidas permissões de atualização/exclusão pela API.

Conferência após aplicar o SQL: entre como profissional, salve uma observação semanal e um comentário de sessão; saia e entre novamente. Confira ambos na página Anotações e abra os links de origem. As sessões e respostas do paciente permanecem separadas das observações profissionais.

Validação desta etapa: três testes direcionados em PostgreSQL local/PGlite e build de produção. Não foi repetida a suíte completa nem realizado teste com contas do Supabase remoto.

## Atenção nos relatórios

Relatórios diário, semanal e mensal apresentam o nível mais frequente e a distribuição de **Baixa, Moderada e Alta**, usando exclusivamente respostas válidas dos check-ins. Empates são informados explicitamente. O checklist é exibido separadamente nos detalhes da sessão; suas respostas não são misturadas aos check-ins.

A evolução mostra barras mensais com a proporção de cada nível e a quantidade de respostas válidas (n). Meses sem respostas não recebem uma pontuação zero: aparecem como **Sem registros**. Respostas antigas em formatos não reconhecidos ficam fora dos percentuais e sua quantidade é informada. Não existe conversão para média de 0 a 10.

O agrupamento segue o restante dos relatórios: cada sessão pertence à data em que começou. Assim, seus check-ins aparecem no período dessa sessão, inclusive quando ela atravessa a meia-noite. Cada resposta válida tem o mesmo peso; os percentuais representam frequência de respostas, não proporção de tempo ou produtividade.

O cálculo está em `src/atencao.js`, com três testes direcionados em `tests/atencao.test.js`. Esta etapa usa os check-ins já salvos e não exige SQL novo.

## Recuperação de senha, exportação e exclusão

### Configuração necessária no Supabase Auth

**Situação atual: configuração remota pendente.** Nesta sessão não foi possível configurar as URLs de retorno nem o SMTP: o CLI não estava autenticado, o conector não disponibilizou ferramentas administrativas e o controle do navegador foi interrompido por não conseguir identificar com segurança a URL da janela. Nenhuma configuração remota foi alterada. Para retomar, é necessário acesso administrativo ao projeto e, para SMTP personalizado, um provedor configurado. Isso é uma limitação do acesso disponível nesta sessão, não uma impossibilidade do Supabase.

A integração de senha está no código, mas envio/recebimento do e-mail e recuperação real ainda **não foram validados**. Essa pendência não impede validar login com contas existentes, sessões, protocolos, anotações, vínculo e câmera. A exclusão de conta/dados permanece indisponível, conforme a seção própria.


Em **Authentication → URL Configuration**, configure **Site URL** com a URL pública do app. Em **Redirect URLs**, autorize também o endereço de desenvolvimento, por exemplo `http://localhost:5173/`, e a URL publicada. A porta e o caminho devem corresponder ao endereço efetivamente aberto no navegador. O app usa a origem atual com `import.meta.env.BASE_URL` como destino do link. Confira o template **Reset Password** para que o link de confirmação do Supabase seja preservado.

Para uso fora de testes, configure o serviço SMTP do projeto e confira as restrições de envio do Supabase. Esta sessão não alterou configurações remotas, não enviou e-mails reais e não alterou senhas de contas reais.

**Esqueci minha senha** chama `resetPasswordForEmail`. Em Minha conta, **Alterar senha** também envia um link ao e-mail autenticado, para ambos os perfis. Ao abrir um link válido, o evento `PASSWORD_RECOVERY` exibe o formulário de nova senha. A confirmação aparece somente após `updateUser` retornar sem erro. O app exige pelo menos oito caracteres; as regras adicionais configuradas no Auth continuam sendo aplicadas pelo servidor. Links expirados pedem um novo envio. O botão de demonstração do formulário foi removido.

Referências oficiais: [recuperação de senha](https://supabase.com/docs/reference/javascript/auth-resetpasswordforemail) e [atualização do usuário](https://supabase.com/docs/reference/javascript/auth-updateuser).

### Exportação do paciente

Minha conta → **Baixar meus dados** → Confirmar consulta a conta autenticada e gera um arquivo JSON local contendo os dados persistidos do perfil, sessões, checklist/check-ins/indicadores, vínculos e protocolo atual acessível. A consulta de sessões/vínculos é paginada. Antes de gerar o download, o app confere se a identidade continua sendo a mesma. Não usa chave administrativa nem solicita um UUID arbitrário ao usuário.

O arquivo não inclui tokens, senhas, metadados internos do Auth, imagens/vídeos, o arquivo binário da foto, notas privadas do profissional ou sessões ainda não finalizadas/salvas. O caminho da foto permanece nos dados estruturados do perfil. Não é um backup administrativo completo. As tabelas e as migrações já documentadas precisam estar disponíveis; uma falha impede o download parcial. Esta etapa não exige SQL novo.

### Exclusão de conta/dados

**Funcionalidade futura, explicitamente desabilitada na interface.** O app não registra um pedido fictício nem confirma exclusão. O processamento exige um serviço administrativo que trate Auth, fotos, vínculos e registros relacionados, com regras claras de retenção e revogação de sessões. Não coloque uma chave secreta no frontend para executar essa operação.

### Conferência antes da entrega

1. Configure as URLs e o e-mail do Supabase. Solicite recuperação com uma conta de teste e abra o link recebido.
2. Salve uma senha nova, confira a confirmação e faça um novo login usando-a. Repita pelo botão Alterar senha em cada perfil.
3. Como paciente, baixe o JSON e confira seus próprios dados. Verifique outra conta separadamente.
4. Confira que a exclusão aparece como indisponível e não emite confirmação de processamento.

Validação local: três testes direcionados com API simulada e build. E-mail, redirecionamento e troca de senha ainda precisam de conferência com uma conta real após a configuração remota.

## Item 6 — Validação com contas e webcam reais

Use contas de demonstração distintas: uma de paciente e uma de profissional. Uma terceira conta de paciente permite conferir isolamento. Utilize dados fictícios nessas contas. Abra as contas em perfis ou janelas de navegador separados para manter as sessões de login independentes. Não compartilhe senhas no chat.

Antes de começar, confira as cinco migrações listadas em **Aplicar as migrações na ordem**. Se faltarem, aplique em especial as migrações de protocolo individual e anotações. Inicie o app com `npm.cmd run dev` e use o endereço Local mostrado pelo Vite.

| Conferência manual | Resultado esperado | Situação |
|---|---|---|
| Login e edição da conta; sair e entrar novamente | Cada conta recupera somente suas próprias informações e alterações salvas. | Pendente com contas reais |
| Profissional solicita vínculo; paciente aceita | Antes do aceite não há acesso às sessões. Depois do aceite, o paciente aparece no dashboard. | Pendente com contas reais |
| Alterar categoria/texto, ordem e ativação do protocolo | Um novo checklist do paciente recebe a configuração salva; uma sessão anterior mantém os textos originais. | Pendente com contas reais |
| Sessão curta com a webcam; pausar, retomar e finalizar | Horários, duração ativa, pausas e indicadores disponíveis são preservados no histórico após novo login e nos detalhes do profissional. | Pendente com contas reais |
| Calibração, rosto oculto por mais de 2 segundos e retorno | Direção só aparece quando calibrada e válida; um período contínuo sem rosto conta uma vez. Não implica ausência física ou distração. | Pendente com webcam real |
| Iluminação normal/reduzida, óculos quando aplicável, movimentos e permissão recusada | Mensagens e disponibilidade dos indicadores refletem a captura; falhas não viram atenção baixa. | Pendente com webcam real |
| Nota semanal e comentário de sessão; sair e entrar novamente | Ambos persistem, separados por origem, e seus links abrem a semana/sessão correta. | Pendente com contas reais |
| Baixar meus dados na conta do paciente | JSON contém os registros dessa conta, sem notas privadas do profissional ou dados de outro paciente. | Pendente com contas reais |
| Remover vínculo e atualizar os dados do profissional | Novas consultas deixam de acessar as sessões, protocolos e notas do vínculo removido. O paciente conserva seu histórico. | Pendente com contas reais |
| Check-in ao completar uma hora ativa | Modal silencioso, com Baixa/Moderada/Alta; somente respostas efetivas entram na sessão e nos relatórios. Não reduzir o intervalo na versão de entrega. | Pendente em sessão real de uma hora |
| Recuperação e troca de senha por e-mail | Link retorna ao app e a nova senha permite entrar. | Bloqueado pela configuração remota de Auth/e-mail |

Faça primeiro um ciclo curto: vínculo → protocolo → sessão → histórico → observações → novo login. Depois confira os cenários de captura, isolamento e remoção do vínculo. Não é necessário repetir toda a suíte automatizada para cada conferência manual. Se surgir um problema, registre tela, ação, resultado esperado e mensagem de erro, sem copiar tokens ou senhas; corrija e repita somente o fluxo afetado.

Os testes locais descritos no README não comprovam que esta tabela foi aprovada no Supabase remoto. Atualize o status dos itens somente após observar o resultado com as contas/dispositivos reais.

## Estado da detecção nas sessões

O campo estático de qualidade foi substituído pelo estado real da análise: **Rosto detectado**, **Sem rosto detectado** ou **Análise indisponível**. Carregamento e falhas mantêm suas mensagens detalhadas. Ao pausar ou encerrar a análise, o estado ao vivo deixa de indicar detecção ativa.

O resumo final, o histórico do paciente e os detalhes do profissional mostram a proporção de quadros com rosto ao longo da sessão, calculada a partir do resumo MediaPipe já salvo. Sem amostras válidas, mostram análise indisponível. Isso descreve detecção e não avalia iluminação, nitidez, atenção ou qualidade da câmera. Não há novo campo no banco nem nova migração.
