# Alertas proativos de performance

## Regras

- Usa a consulta regional do Metabase e `analise.js`; se a consulta ou os indicadores forem inválidos, a verificação falha sem registrar alerta de negócio.
- Gera alertas consolidados e regionais somente para as classificações `CRÍTICO` e `MUITO CRÍTICO` do motor analítico: atingimento abaixo de 80%, com a faixa muito crítica abaixo de 50%.
- Usa as duas regiões com mais pendências e a concentração calculadas pelo motor existente como contexto, sem criar um limite novo para esses indicadores.
- Não cria alertas independentes para outros KPIs. Não afirma causa, tendência ou atraso temporal.
- Uma mudança de classificação abre um novo registro. Quando uma condição deixa de ser crítica, a situação passa a `RESOLVIDO`; se voltar a ficar crítica, um novo alerta é criado. Variações numéricas dentro da mesma classificação não repetem a notificação.
- Um resultado saudável gera zero alertas e nenhuma distribuição.

## Comandos Slack

- `/alertas status`: consulta o Metabase e apresenta a situação atual e pendências registradas.
- `/alertas verificar`: compara as classificações com o histórico e registra novos alertas como pendentes, sem enviar mensagens.
- `/alertas enviar`: verifica e tenta distribuir alertas pendentes; repete apenas falhas explícitas, nunca canais já confirmados. Resultado incerto não é reenviado automaticamente.
- `/alertas historico [limite]`: mostra até 50 registros recentes; padrão 10.
- `/alertas ajuda`: mostra a ajuda.

A distribuição reutiliza `SLACK_WEBHOOK_URL` nas Script Properties e o e-mail da conta efetiva do Apps Script. Não é possível especificar canal ou destinatário no Slack.

## Registro e duplicidade

O fluxo exige que `Alertas_Performance` já exista e tenha cabeçalho. Preserva as colunas e linhas existentes e acrescenta os campos de histórico à direita; não limpa a aba nem altera `Dados_Renovacoes`.

As linhas legadas A:E são preservadas, mas não são apresentadas como histórico temporal: não têm data confiável associada.

A chave estável do alerta identifica o indicador consolidado ou a região. O último registro da chave evita duplicidade na mesma classificação. Transições de classificação geram um novo registro. O ciclo do alerta (`Situação`) é separado do estado de entrega (`Estado`, Slack e e-mail):

- `ATIVO`, `RESOLVIDO` ou `SUPERADO`: situação da condição monitorada.
- `PENDENTE`: entrega pode ser distribuída.
- `ENVIADO`: entrega confirmada para o canal; não será reenviada.
- `FALHA`: rejeição HTTP explícita do Slack (4xx); somente `/alertas enviar` pode tentar novamente.
- `INCERTO` / `ENVIANDO`: timeout, resposta 5xx ou resultado não confirmado; não há repetição automática para evitar duplicidade.

Se uma execução for interrompida durante um envio, confira o histórico e a caixa/canal antes de alterar manualmente um estado incerto. Após a criação dos novos cabeçalhos, as rotinas legadas `gerarAlertasPerformance` e `executarMonitoramentoDiario` recusam limpar o histórico ou redistribuir os alertas antigos.

## Agendamento

O monitoramento horário roda no processo Node.js e está desativado em `CONFIG_AGENDAMENTO_ALERTAS.habilitado` em `server.js`. Para habilitar:

1. Depois de enviar e autorizar o código, execute `verificarGatilhosAlertasProativos` no editor do Apps Script e confira o registro da execução. O início do agendamento também consulta essa verificação.
2. Revise gatilhos de `executarMonitoramentoDiario`, `gerarAlertasPerformance`, `gerarResumoExecutivo`, `gerarRelatorioGerencial`, `enviarRelatorioPerformance` e `enviarAlertasPerformanceSlack`. Se algum existir, o novo agendamento não inicia. Remova ou desative o legado manualmente somente após confirmar o impacto.
3. Altere `habilitado` para `true` e reinicie o processo Node. A verificação ocorre uma vez por hora, no início da hora em `America/Sao_Paulo`; uma falha não é repetida na mesma hora.
4. Para desabilitar, retorne `habilitado` para `false` e reinicie o Node.

O monitoramento horário distribui apenas registros pendentes; não repete entregas já confirmadas nem falhas/resultados incertos. O processo Node precisa permanecer ativo.

## Preparar implantação e validar

1. Revise `alertas.js`, `server.js`, `apps-script/API_Performance.js`, `apps-script/AlertasProativos.js` e `apps-script/Código.js`.
2. Em `apps-script/`, execute `clasp push` e atualize manualmente a implantação existente do Web App. Esta atividade não executou `clasp push` nem implantou código.
3. Registre `/alertas` no Slack App.
4. Autorize as permissões solicitadas pelo Apps Script. Confirme que as Script Properties existentes para API, Slack e planilha estão configuradas.
5. Valide primeiro `/alertas status` e `/alertas verificar`. Use `/alertas enviar` somente após confirmar que deseja uma distribuição real.

Os testes locais usam respostas Metabase e mocks de Slack, e-mail, planilha e Apps Script; não enviam notificações reais nem ativam agendamentos.
