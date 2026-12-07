# Planejamento e Performance — Integração com Slack

Projeto demonstrativo de análise de planejamento e performance, desenvolvido para apresentar uma integração entre dados analíticos, automação de planilhas, consultas conversacionais e controles de sincronização.

> **Contexto e limites:** este repositório usa dados fictícios e não possui vínculo com sistemas internos da Arco Educação. A escrita na base principal está bloqueada no ambiente principal. Consulte [Limitações conhecidas](#limitações-conhecidas) e a revisão de segurança antes de publicar o repositório.

## Problema de negócio

Indicadores de metas e resultados podem ficar distribuídos entre bases, planilhas e dashboards. Isso dificulta acompanhar atingimento, comparar regiões, encontrar divergências entre fontes e compartilhar uma leitura executiva de forma consistente.

O projeto demonstra como organizar esses fluxos sem permitir que uma interpretação de linguagem natural substitua as regras de negócio ou altere dados sem controles explícitos.

## Objetivos

- Consultar indicadores de planejamento e performance por região e de forma consolidada.
- Facilitar consultas operacionais pelo Slack, inclusive em linguagem natural.
- Centralizar consultas analíticas autorizadas no Metabase.
- Verificar consistência entre Google Sheets e Metabase.
- Preparar uma sincronização autenticada, auditável e protegida contra repetição acidental.
- Gerar relatórios e alertas a partir de indicadores validados.

## Solução desenvolvida

O Node.js recebe comandos Slack pelo Socket Mode, encaminha consultas para o Apps Script ou para a API do Metabase e formata as respostas. O Apps Script consulta e atualiza abas específicas do Google Sheets. A análise determinística calcula indicadores, classificações, prioridades e recomendações. Gemini é opcional: interpreta perguntas não cobertas pelas regras e pode reorganizar insights já calculados, sem substituir os valores ou classificações do motor analítico.

A sincronização possui uma rota autenticada com HMAC e controles de nonce, aprovação e backup. A escrita efetiva na base principal permanece bloqueada no ambiente principal; os comandos Slack oferecem consulta e simulação, não escrita de produção.

## Principais funcionalidades

- Consultas de resumo, região e regiões críticas, com fonte Google Sheets ou Metabase.
- Indicadores Metabase pré-autorizados: contratos renovados, receita renovada, taxa de renovação, conversão comercial e participação de professores.
- Análise determinística de atingimento, gap, ranking e prioridades regionais.
- Perguntas em linguagem natural com interpretação por regras, cache e fallback; contextualização opcional por Gemini.
- Comparação de dados regionais do Sheets e Metabase.
- Sincronização autenticada em modo de simulação, status e histórico.
- Relatórios gerencial e executivo com atualização das abas `Relatorio_Gerencial` e `Resumo_Executivo`.
- Alertas proativos com histórico, prevenção de duplicidade e estados de entrega por canal.
- Agendamentos de simulação, relatórios e alertas desativados por padrão.

## Stack tecnológica

| Camada | Tecnologia e uso |
|---|---|
| Banco de dados | PostgreSQL, consultado por meio das perguntas salvas no Metabase |
| BI e consultas | Metabase API, usando um catálogo de perguntas autorizadas |
| Integração | Node.js, Express e Slack Bolt |
| Interface conversacional | Slack Slash Commands em Socket Mode |
| Planilhas e API | Google Sheets e Google Apps Script |
| Inteligência artificial | Google Gemini (`gemini-2.5-flash`), opcional |
| Testes | Scripts Node.js com `node:assert`; vários fluxos usam mocks |

O Node.js não se conecta diretamente ao PostgreSQL neste projeto. Ele consulta a API do Metabase; o Metabase é que executa as perguntas sobre a base configurada.

## Arquitetura

```mermaid
flowchart LR
    U[Pessoa usuária] --> S[Slack Slash Commands]
    S <-->|Socket Mode| N[Node.js + Slack Bolt]
    N -->|Perguntas autorizadas| M[Metabase API]
    M --> P[(PostgreSQL)]
    N -->|API autenticada| A[Google Apps Script]
    A --> G[(Google Sheets)]
    N -->|Interpretação ou contextualização opcional| I[Gemini API]
    N --> D[Motor analítico determinístico]
    M --> D
    G --> D
    D --> N
```

Consulte [ARQUITETURA.md](./ARQUITETURA.md) para responsabilidades, protocolos, fluxos de sincronização e diagramas complementares.

## Fluxos de dados

1. **Consulta de performance:** Slack → Node.js → Metabase ou API do Apps Script → indicadores validados → motor analítico → resposta Slack.
2. **Linguagem natural:** Node.js tenta regras locais e cache; se necessário, Gemini seleciona uma consulta permitida. A resposta continua baseada em dados retornados pela fonte e análise determinística.
3. **Consistência:** o Node.js compara registros regionais do Sheets e do Metabase, além de reportar uma comparação auxiliar de contratos sem afirmar equivalência de regra de negócio.
4. **Sincronização:** Metabase → cliente Node.js V1.3.1 → API Apps Script com protocolo `ARCO-SYNC-V1.3` → staging, histórico e fluxo controlado de aprovação. A execução efetiva continua bloqueada no ambiente principal.
5. **Relatórios e alertas:** Node.js consulta dados e gera conteúdo determinístico; Apps Script atualiza as abas configuradas e, quando solicitado, usa os destinos previamente configurados.

## Estrutura do repositório

```text
.
├── server.js                         # Slack Bolt, roteamento e agendamentos opcionais
├── analise.js                        # Classificação e análise determinística
├── assistente.js                     # Coordenação de interpretação, análise e contexto
├── interpretador.js                  # Regras, cache, Gemini e fallback
├── cache.js                          # Cache em memória das interpretações
├── gemini.js                         # Integração com Gemini
├── metabase.js                       # API Metabase e catálogo de perguntas
├── metabase-analise.js               # Adaptação e validação dos indicadores Metabase
├── consistencia.js                   # Comparação Sheets x Metabase
├── sincronizacao.js                  # Cliente de sincronização V1.3.1
├── relatorios.js                     # Geração de relatórios
├── alertas.js                        # Geração de alertas
├── apps-script/                      # API, Sheets, sincronização, relatórios e alertas
├── testar-*.js                       # Testes unitários, simulados e de integração
├── ALERTAS_PROATIVOS.md              # Operação e implantação manual dos alertas
└── RELATORIOS_AUTOMATIZADOS.md       # Operação e implantação manual dos relatórios
```

Há arquivos `.bak` e `.backup` de versões anteriores; eles são referências históricas, não o ponto de entrada recomendado para a operação atual.

## Instalação e configuração

### Pré-requisitos

- Node.js 18 ou superior.
- Um workspace Slack com Socket Mode e Slash Commands configuráveis.
- Metabase conectado à base PostgreSQL e com as perguntas salvas do catálogo disponíveis.
- Projeto Apps Script e planilha Google configurados para as abas usadas.
- Credenciais próprias para os serviços que forem utilizados.

### Instalação local

```powershell
npm install
```

Crie um `.env` local, ignorado pelo Git, e configure as variáveis listadas abaixo. **Não copie credenciais para este README, para os testes ou para o histórico Git.** O repositório não contém um `.env.example`.

Inicie o servidor:

```powershell
node .\server.js
```

O servidor Express expõe um health check em `/`; os comandos Slack são recebidos pelo Slack Bolt em Socket Mode. Registre cada Slash Command no Slack App e aponte para o processo devidamente configurado.

### Variáveis de ambiente do Node.js

| Variável | Necessidade | Uso |
|---|---|---|
| `PORT` | Opcional | Porta do health check Express; padrão `3001` |
| `SLACK_BOT_TOKEN` | Obrigatória para Slack | Token do bot Slack |
| `SLACK_APP_TOKEN` | Obrigatória para Socket Mode | Token de conexão do Slack App |
| `METABASE_URL` | Obrigatória para consultas Metabase | URL base do Metabase |
| `METABASE_API_KEY` | Obrigatória para consultas Metabase | Autenticação na API do Metabase |
| `METABASE_DASHBOARD_ID` | Opcional | ID do dashboard para formar links |
| `APPS_SCRIPT_URL` | Obrigatória para recursos Apps Script | URL de implantação do Web App |
| `APPS_SCRIPT_API_KEY` | Obrigatória para recursos Apps Script | Chave de acesso da API Apps Script |
| `GEMINI_API_KEY` | Opcional | Interpretação/contextualização por Gemini |
| `SINCRONIZACAO_API_KEY` | Obrigatória para sincronização | Autorização adicional da rota de sincronização |
| `SINCRONIZACAO_HMAC_SECRET` | Obrigatória para sincronização | Segredo HMAC-SHA256, independente das outras chaves |

### Script Properties do Apps Script

Configure os nomes necessários no projeto Apps Script sem inserir valores em arquivos versionados. O código referencia `APPS_SCRIPT_API_KEY`, `SINCRONIZACAO_API_KEY`, `SINCRONIZACAO_HMAC_SECRET`, `SLACK_WEBHOOK_URL`, `AMBIENTE`, `PLANILHA_PRODUCAO_ID` e `SINCRONIZACAO_ESCRITA_HABILITADA`, entre outras propriedades de aprovação e agendamento. A planilha de destino e permissões devem ser verificadas pelo responsável do ambiente.

O manifesto [apps-script/appsscript.json](./apps-script/appsscript.json) declara acesso Web App `ANYONE_ANONYMOUS`; as requisições passam pela validação de chave da API no código. Revise a política de acesso da implantação e os escopos antes de qualquer implantação real.

## Comandos Slack

### `/performance`

| Exemplo | Ação |
|---|---|
| `/performance resumo` | Resumo do Google Sheets |
| `/performance regiao Nordeste` | Consulta regional do Google Sheets |
| `/performance criticos` | Regiões abaixo do limite de criticidade |
| `/performance analise resumo` | Resumo com análise determinística |
| `/performance ia Quais regiões devemos priorizar?` | Consulta interpretada e contextualizada, se disponível |
| `/performance metabase resumo` | Indicadores regionais via Metabase |
| `/performance metabase receita` | KPI de receita renovada |
| `/performance consistencia` | Comparação entre fontes |
| `/performance dashboard` | Link do dashboard configurado |
| `/performance ajuda` | Lista de comandos |

Também estão disponíveis os KPIs Metabase `contratos`, `receita`, `renovacao`, `conversao` e `professores`.

### `/sincronizacao`

- `/sincronizacao status`
- `/sincronizacao simular`
- `/sincronizacao historico [limite]`
- `/sincronizacao ajuda`

A simulação autentica e registra o cenário no histórico; não solicita escrita na base principal. O Slack não expõe o comando de execução efetiva.

### `/relatorio`

- `/relatorio gerencial`
- `/relatorio executivo`
- `/relatorio enviar`
- `/relatorio ajuda`

### `/alertas`

- `/alertas status`
- `/alertas verificar`
- `/alertas enviar`
- `/alertas historico [limite]`
- `/alertas ajuda`

`enviar` utiliza apenas o webhook Slack e o e-mail efetivo configurados no Apps Script. Use apenas com autorização para distribuição real.

## Segurança e confiabilidade

- Segredos de execução devem permanecer em variáveis de ambiente ou Script Properties; respostas e logs não devem registrar valores de credenciais.
- O catálogo do Metabase restringe as perguntas disponíveis; os adaptadores validam formato, colunas e valores antes de analisar resultados.
- O motor analítico é determinístico. Gemini não executa SQL, não calcula indicadores e não altera as classificações.
- A sincronização usa chaves separadas, HMAC-SHA256, timestamp, nonce de uso único, aprovação vinculada a hashes e lock Apps Script.
- A base principal é comparada com os dados recebidos; staging, backup persistente, validação pós-escrita, histórico e rollback fazem parte do fluxo implementado. A escrita principal continua bloqueada no ambiente principal.
- Relatórios validam abas e indicadores antes de atualizar as duas abas de destino. Alertas preservam registros e acompanham a entrega por canal.
- Os agendamentos opcionais estão desativados no código por padrão.
- Resultados de falha ou entrega incerta não devem ser tratados como sucesso nem repetidos automaticamente.

### Revisão de arquivos sensíveis antes da publicação

- **`.env` — credenciais/configuração potencialmente expostas no histórico Git:** o arquivo não está no índice atual e é ignorado, mas um commit histórico contém 11 atribuições preenchidas. Trate os valores como potencialmente expostos: revogue/rotacione as credenciais e faça a limpeza do histórico Git por processo autorizado antes de tornar o repositório público.
- **`apps-script/.clasp.json` — identificador do projeto Apps Script:** é metadado de projeto, não uma chave de autenticação. Se o repositório for público, substitua-o por configuração local/privada e mantenha o identificador fora do histórico público.
- **`apps-script/appsscript.json` — endpoint Web App anônimo:** `ANYONE_ANONYMOUS` amplia a superfície de acesso; a API exige chave no payload, mas a política de implantação deve ser avaliada antes de uso real.
- **Fixtures em `apps-script/TestesAPIV13.gs.js` e `testar-implantacao-v13.js` — literais com aparência de credencial em testes:** são usados em casos de teste de autenticação. Mantenha-os estritamente fictícios; nunca substitua os valores por credenciais reais.

Nenhum valor de credencial é publicado neste documento. A revisão não modificou `.env`, arquivos de configuração, código nem histórico.

## Testes e validações

O `package.json` ainda possui um script `npm test` placeholder; ele não executa a suíte do projeto. Os testes são scripts independentes `node .\testar-*.js`.

Exemplos de suítes que usam mocks ou fixtures locais:

```powershell
node .\testar-alertas-proativos.js
node .\testar-relatorios-automatizados.js
node .\testar-comandos-sincronizacao-slack.js
node .\testar-comandos-metabase.js
node .\testar-fluxo-integrado-v131.js
```

Esses resultados não comprovam entrega real a Slack/e-mail, implantação Apps Script nem replay real. Scripts de integração como `testar-hmac-real-v13.js`, `testar-metabase.js` e `testar-sincronizacao.js` podem acessar serviços configurados: revise-os e obtenha autorização antes de executá-los.

**Estado observado nesta atividade de documentação:**

- `node --check .\server.js`: aprovado.
- `node .\testar-sincronizacao.js`: 14 de 15 verificações executadas passaram; o teste interrompeu as 5 restantes por incompatibilidade de versão (esperava API 1.1, encontrou motor 1.3). Antes de interromper, consultou dados do Metabase e status Apps Script em modo somente leitura. Nenhuma execução de escrita foi chamada.
- `node .\testar-sincronizacao-v12.js`: falhou imediatamente por incompatibilidade de versão (esperava cliente 1.2, encontrou 1.3.1).
- O contexto das etapas anteriores registra 29/29 verificações HTTP reais aprovadas; isso não substitui a validação real de replay, que continua pendente.

Os números acima não são somados entre si nem apresentados como uma taxa global. Testes simulados e chamadas reais de leitura são identificados separadamente.

## Resultados demonstrativos

Os cenários de teste usam dados fictícios. Um fixture de análise, por exemplo, contém meta 604, realizado 40, atingimento de 6,62% e gap 564. É um exemplo de saída do motor, **não um resultado real de operação, impacto financeiro ou desempenho da Arco Educação**.

## Limitações conhecidas

- Dados demonstrativos fictícios, sem conexão com sistemas internos reais da Arco Educação.
- Escrita efetiva na base principal bloqueada no ambiente principal; escrita, idempotência e rollback foram demonstrados em ambiente isolado.
- Agendamentos opcionais desativados.
- Validação real de replay pendente.
- Dois testes legados de sincronização ainda falham por expectativas de versões anteriores (`testar-sincronizacao.js` e `testar-sincronizacao-v12.js`).
- Não há referência temporal suficiente para inferir atrasos, tendências ou projeções.
- Não há métricas comprovadas de economia de tempo, redução de custos ou impacto financeiro real.
- Dependência da disponibilidade e da configuração correta de Slack, Metabase, Apps Script, planilha e Gemini opcional.

## Documentação complementar

- [ARQUITETURA.md](./ARQUITETURA.md) — componentes, integrações e protocolos.
- [APRESENTACAO_PROJETO.md](./APRESENTACAO_PROJETO.md) — roteiro de demonstração de 5–10 minutos.
- [PREPARACAO_ENTREVISTA.md](./PREPARACAO_ENTREVISTA.md) — 25 perguntas e respostas.
- [PORTFOLIO_CURRICULO.md](./PORTFOLIO_CURRICULO.md) — versões de apresentação em português e inglês.
- [RELATORIOS_AUTOMATIZADOS.md](./RELATORIOS_AUTOMATIZADOS.md) — operação dos relatórios.
- [ALERTAS_PROATIVOS.md](./ALERTAS_PROATIVOS.md) — operação dos alertas.
