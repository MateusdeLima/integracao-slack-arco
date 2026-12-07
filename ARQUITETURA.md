# Arquitetura técnica

## Visão geral

O projeto separa a entrada conversacional, o acesso a dados, a análise e a automação. O Node.js coordena as solicitações e integra Slack, Metabase, Gemini e Apps Script. O PostgreSQL é consultado pelo Metabase; o Apps Script opera sobre Google Sheets e mantém rotinas de sincronização, relatórios e alertas.

O Apps Script Web App está configurado no manifesto para acesso `ANYONE_ANONYMOUS`; o `doPost` valida uma chave de API antes de processar os comandos. A configuração de implantação e os privilégios devem ser revisados antes de qualquer uso real.

## Componentes e responsabilidades

| Componente | Responsabilidade |
|---|---|
| `server.js` | Express health check, Slack Bolt em Socket Mode, roteamento de comandos e agendamentos opcionais |
| `performance.js` | Consulta ao endpoint Apps Script para os dados do Google Sheets |
| `metabase.js` | Autenticação na API do Metabase, execução de perguntas do catálogo e normalização de linhas |
| `catalogo-metabase.js` | Lista fechada de perguntas autorizadas (IDs 40 a 45) |
| `metabase-analise.js` | Validação do esquema da consulta regional e adaptação ao modelo analítico |
| `consistencia.js` | Normalização e comparação entre registros do Sheets e Metabase |
| `analise.js` | Classificações, ranking de prioridades, insights e recomendações determinísticas |
| `interpretador.js` / `cache.js` | Regras locais, cache em memória e fallback para interpretação por IA |
| `gemini.js` / `contextualizacao.js` | Interpretação limitada a consultas permitidas e seleção contextual de itens calculados |
| `sincronizacao.js` / `validacao-sincronizacao.js` | Cliente de sincronização V1.3.1, autenticação de requisições e validação de respostas |
| `relatorios.js` / `alertas.js` | Geração e formatação dos relatórios e alertas antes de encaminhá-los ao Apps Script |
| `apps-script/API_Performance.js` | API `doPost`, autenticação comum, autorização adicional de sincronização e roteamento das ações |
| `apps-script/ConsultasPerformance.js` | Consulta estruturada da aba principal e consolidação dos indicadores no Apps Script |
| `apps-script/Sincronizacao.gs.js` | Staging, comparação, backup, escrita protegida, auditoria e rollback |
| `apps-script/AprovacaoSincronizacao.gs.js` | Assinatura HMAC, nonce, aprovação e controle de uso único |
| `apps-script/SegurancaProducao.gs.js` | Validação do ambiente, da planilha autorizada e do bloqueio de escrita |
| `apps-script/RelatoriosAutomatizados.js` | Validação dos relatórios, atualização das abas e distribuição configurada |
| `apps-script/AlertasProativos.js` | Histórico persistente de alertas, deduplicação, status de entrega e consulta de gatilhos |

## Fluxo PostgreSQL, Metabase, Node.js, Apps Script e Sheets

```mermaid
flowchart LR
    PG[(PostgreSQL)] --> MB[Metabase: perguntas salvas]
    MB -->|API key + card autorizado| NODE[Node.js]
    NODE -->|POST /performance + API key| API[Apps Script doPost]
    API -->|consulta validada| GS[(Google Sheets)]
    GS -->|indicadores estruturados| API
    API --> NODE
    NODE --> ANALISE[Motor analítico determinístico]
    ANALISE --> RESP[Resposta Slack ou relatório]
    NODE -->|rotas /relatorio e /alertas| API
    API -->|atualiza somente abas configuradas| GS
```

### Metabase

- `metabase.js` envia as requisições à API do Metabase com `METABASE_API_KEY`.
- `catalogo-metabase.js` mantém uma lista explícita de perguntas e IDs:
  - 40: metas e realizado de renovações por região.
  - 41: total de contratos renovados.
  - 42: receita anual renovada.
  - 43: taxa de renovação.
  - 44: conversão comercial.
  - 45: participação dos professores por região.
- O código verifica se a pergunta está autorizada e valida colunas, linhas e tipos antes de usar os resultados. Não há endpoint para construir consultas SQL arbitrárias a partir do Slack.
- `metabase-analise.js` valida a estrutura conhecida da pergunta regional; alteração de colunas incompatível interrompe a análise em vez de gerar indicadores com formato incorreto.

### Google Sheets e Apps Script

- A integração de performance envia `comando: "/performance"` e a consulta, com a chave da API do Apps Script. O Apps Script lê `Dados_Renovacoes` e retorna dados estruturados.
- As abas de sincronização são `Dados_Renovacoes`, `Staging_Metabase`, `Historico_Sincronizacao` e `Backup_Renovacoes`.
- Relatórios atualizam `Relatorio_Gerencial` e `Resumo_Executivo`, depois de validar o payload e a estrutura das abas. As demais abas não são o destino dessas atualizações.
- Alertas usam `Alertas_Performance`. Cabeçalhos e registros existentes são preservados; metadados novos são anexados à direita quando necessário.
- O acesso a `/relatorio` e `/alertas` reutiliza a autenticação de API do Web App. A autenticação HMAC adicional pertence ao fluxo de sincronização.

## Slack e Gemini

### Comandos

O Slack Bolt usa Socket Mode e registra `/performance`, `/sincronizacao`, `/relatorio` e `/alertas`. Os handlers confirmam o recebimento do comando e enviam respostas efêmeras. `/performance` inclui consultas ao Sheets, Metabase, análise, consistência e dashboard; os demais comandos oferecem as ações listadas no README.

### Interpretação, cache e fallback

1. `interpretador.js` normaliza o texto e tenta regras locais para consultas conhecidas.
2. Consultas válidas são armazenadas em cache em memória por até 24 horas, limitado a 500 entradas.
3. Perguntas não reconhecidas pelas regras podem ser enviadas ao Gemini. A resposta JSON é validada contra os tipos de consulta e regiões permitidos; não autoriza a execução de SQL fornecido pelo usuário.
4. Gemini pode contextualizar uma análise existente selecionando IDs de insights e recomendações que já vieram do motor analítico.
5. Se o modelo falhar, atingir limite ou devolver estrutura inválida, a análise determinística continua disponível. Um controle temporário evita chamadas repetidas durante a janela de bloqueio por limite.

O modo de IA é opcional. Os comandos estruturados não precisam do Gemini. Relatórios e alertas usam a análise determinística, não Gemini.

## Motor analítico determinístico

`analise.js` define as faixas usadas por consultas, relatórios e alertas:

| Atingimento | Classificação |
|---:|---|
| 100% ou mais | Meta atingida |
| 90% a menos de 100% | Próximo da meta |
| 80% a menos de 90% | Atenção |
| 50% a menos de 80% | Crítico |
| Abaixo de 50% | Muito crítico |

O motor também calcula atingimento, gap, regiões prioritárias (até duas, ordenadas por pendências e depois por atingimento), participação no gap, ranking e recomendações baseadas nos valores disponíveis. As ressalvas do próprio motor deixam explícito que classificação abaixo da meta não prova atraso cronológico, tendência ou causa.

## Sincronização autenticada

### Autenticação e integridade

- A API valida `APPS_SCRIPT_API_KEY`; a rota de sincronização também valida `SINCRONIZACAO_API_KEY`.
- O cliente e o Apps Script compartilham o protocolo `ARCO-SYNC-V1.3` e um segredo HMAC independente, guardado no ambiente Node e em Script Properties.
- A carga canônica assinada inclui protocolo, modo, fonte, registros normalizados em ordem determinística, data de extração, timestamp, nonce e identificador de aprovação quando aplicável. A assinatura é HMAC-SHA256.
- O cliente verifica formato e validade do timestamp, data de extração e assinatura. A janela de requisição é de cinco minutos, a extração tem validade de quinze minutos e a tolerância de timestamp futuro é de trinta segundos.
- O Apps Script revalida assinatura e prazo dentro de `ScriptLock`. Nonces são registrados nas Script Properties e consumidos uma única vez; nonce repetido é rejeitado.

### Aprovação, idempotência e escrita protegida

1. A simulação autenticada de dados do Metabase valida as cinco regiões e os valores, registra staging/histórico e emite uma aprovação temporária vinculada a hashes dos registros recebidos e da base atual.
2. A aprovação expira em quinze minutos, é vinculada à sincronização e à fonte Metabase e só pode ser consumida uma vez.
3. O cliente só aceita a sequência de execução com confirmação explícita, o objeto de simulação aprovada ainda em memória e nova extração idêntica àquela aprovada. O ID de aprovação é necessário; execução direta sem essa cadeia é rejeitada.
4. O motor compara os valores atuais com o snapshot recebido. Se não há diferenças, registra `SEM_ALTERACOES`; essa comparação fornece idempotência funcional para dados iguais, sem alegar que exista uma chave idempotente genérica de API.
5. Antes da escrita, valida a área principal, cria um backup persistente e confirma a leitura do backup. Também valida o hash do snapshot para detectar mudança concorrente.
6. Após a escrita, valida os dados gravados. Em falha depois do início da escrita, tenta restaurar os valores originais e verifica o hash restaurado. Se o rollback não puder ser confirmado, registra a falha e tenta ativar o bloqueio emergencial.

**Estado de operação:** o Apps Script mantém `SINCRONIZACAO_ESCRITA_HABILITADA` como controle explícito, e o ambiente principal permanece bloqueado. `/sincronizacao` no Slack permite status, simulação e histórico, não execução de escrita. Demonstrações de escrita, idempotência e rollback pertencem ao ambiente isolado de testes, não a uma sincronização efetiva na base principal.

### Fluxo de sincronização

```mermaid
sequenceDiagram
    participant Slack
    participant Node
    participant MB as Metabase
    participant API as Apps Script API
    participant Sheets as Google Sheets
    Slack->>Node: /sincronizacao simular
    Node->>MB: Executa pergunta regional autorizada
    MB-->>Node: Cinco registros regionais
    Node->>Node: Normaliza, valida e assina com HMAC
    Node->>API: API key + chave de sync + HMAC + timestamp + nonce
    API->>API: Valida chaves, protocolo, HMAC e nonce sob lock
    API->>Sheets: Valida estrutura; grava staging e histórico
    API->>API: Emite aprovação vinculada a hashes
    API-->>Node: Simulação e aprovação temporária
    Node-->>Slack: Resultado da simulação; sem escrita principal
```

## Relatórios automatizados

1. `relatorios.js` consulta em paralelo a pergunta regional e os cinco KPIs autorizados do Metabase.
2. Valida o resultado e usa `analise.js` para criar ranking, regiões críticas, insights e recomendações. O relatório inclui data de geração e fonte.
3. `RelatoriosAutomatizados.js` valida novamente totais, fórmulas, ranking e conteúdo antes de alterar as abas.
4. A operação de atualização escreve apenas nas abas `Relatorio_Gerencial` e `Resumo_Executivo`. Distribuição utiliza o webhook Slack guardado em Script Properties e o e-mail de `Session.getEffectiveUser()`.
5. Há pré-verificação de gatilhos, `ScriptLock`, controle de dia agendado e restrição a dias úteis. O agendamento de segunda a sexta às 9h em `America/Sao_Paulo` está desligado por padrão no Node.

## Alertas proativos e duplicidade

- `alertas.js` consulta a mesma pergunta regional do Metabase, valida coerência de meta, realizado, atingimento, gap e data, e reutiliza a classificação analítica.
- Só gera alertas de atingimento consolidado ou regional classificados como `CRÍTICO` ou `MUITO CRÍTICO`. Não cria limites novos para outros KPIs.
- A mensagem apresenta valor, limite, região quando aplicável, prioridades, recomendações, fonte, horário de referência e link Metabase se disponível.
- `AlertasProativos.js` grava histórico em `Alertas_Performance`, com chave estável por indicador/região e situação separada do estado de entrega.
- A mesma classificação ainda ativa não gera registro repetido. Mudança de classificação supera o registro anterior e abre outro; recuperação marca o alerta como resolvido; recorrência pode gerar novo registro.
- Slack e e-mail são rastreados independentemente. Entregas confirmadas não são reenviadas. Falha HTTP explícita do Slack (4xx) pode ser tentada manualmente; 5xx, timeout ou resultado incerto não são repetidos automaticamente.
- O agendamento horário é controlado no processo Node, faz pré-verificação dos gatilhos Apps Script existentes e está desativado por padrão.

## Agendamentos

| Fluxo | Frequência prevista | Estado padrão |
|---|---|---|
| Simulação de sincronização | A cada hora | Desativado |
| Relatório | Dias úteis às 9h, `America/Sao_Paulo` | Desativado |
| Monitoramento de alertas | De hora em hora | Desativado |

Os processos dependem do Node permanecer ativo. Antes de habilitar qualquer um, revise gatilhos Apps Script existentes para evitar duplicidade. Nenhum gatilho deve ser habilitado sem autorização operacional.

## Testes, observabilidade e limitações

- Os scripts `testar-*.js` são independentes; `npm test` ainda é um placeholder.
- Há testes unitários e mocks de planilha, HTTP, Slack e e-mail; eles demonstram comportamento local, não uma entrega externa nem escrita real.
- O histórico de validação informado para o projeto registra 29/29 verificações HTTP reais. A validação real de replay permanece pendente.
- Dois scripts legados falham por incompatibilidade de versão: `testar-sincronizacao.js` espera API 1.1 e `testar-sincronizacao-v12.js` espera cliente 1.2; o código atual é motor 1.3 / cliente 1.3.1.
- Não há evidência temporal suficiente para afirmar tendência, atraso ou projeção; não há métricas medidas de economia, custo ou impacto financeiro.
- Dados do projeto são fictícios e não representam sistemas, resultados ou indicadores internos da Arco Educação.
- Escrita de produção permanece bloqueada; validações de escrita, idempotência e rollback são isoladas.

Para a revisão de informações sensíveis e a recomendação sobre o `.env` histórico, consulte a seção correspondente do [README](./README.md).
