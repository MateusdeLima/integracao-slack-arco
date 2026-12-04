# Relatórios automatizados

## Comandos Slack

- `/relatorio gerencial`: consulta o Metabase, atualiza as duas abas de relatório e responde com o relatório gerencial.
- `/relatorio executivo`: atualiza as mesmas abas e responde com o resumo executivo.
- `/relatorio enviar`: atualiza as abas e envia o relatório gerencial ao webhook Slack configurado e ao e-mail da conta efetiva do Apps Script.
- `/relatorio ajuda`: mostra a ajuda.

Os comandos não aceitam destinatários nem canais na mensagem. A distribuição usa somente `SLACK_WEBHOOK_URL` nas Script Properties e a conta retornada por `Session.getEffectiveUser()`. Os geradores não usam Gemini: insights e recomendações vêm do motor analítico determinístico.

## Preparar a implantação

1. Revise os arquivos locais, especialmente `apps-script/API_Performance.js`, `apps-script/Código.js` e `apps-script/RelatoriosAutomatizados.js`.
2. Na pasta `apps-script`, execute `clasp push` para enviar o código ao projeto Clasp; depois atualize a implantação do Web App existente para incluir a nova rota `/relatorio`. Nenhum envio ao Google foi feito durante esta atividade.
3. Registre `/relatorio` como Slash Command no Slack App, mantendo a configuração Socket Mode existente.
4. Autorize o Apps Script quando solicitado. Confirme que as Script Properties já usadas para a API, webhook Slack e planilha estão configuradas; o e-mail será o da conta efetiva do script.
5. Valide primeiro `/relatorio gerencial` e `/relatorio executivo`. Ambos atualizam apenas `Relatorio_Gerencial` e `Resumo_Executivo`; se as abas estiverem ausentes ou a estrutura for insuficiente, a operação é rejeitada antes de limpar qualquer conteúdo.
6. Faça `/relatorio enviar` apenas quando houver autorização para um envio real. Os testes desta etapa usam mocks e não enviam e-mail nem mensagens.

## Agendamento

O agendamento roda no processo Node.js e fica desativado em `CONFIG_AGENDAMENTO_RELATORIO.habilitado`, em `server.js`. Para habilitá-lo, altere esse valor para `true` e mantenha o servidor Node em execução. Ele verifica dias úteis às 9h no fuso `America/Sao_Paulo`, atualiza as abas e distribui pelo mesmo webhook e e-mail autorizados.

Antes de iniciar, o servidor consulta os gatilhos do Apps Script e não agenda se encontrar um handler existente de monitoramento ou relatório. O Apps Script também verifica novamente antes da execução agendada e registra o dia processado para evitar duplicidade. Se a verificação remota falhar, o agendamento não inicia. Uma falha diária não é repetida automaticamente.

## Testes locais

Na raiz do projeto:

```powershell
node .\testar-relatorios-automatizados.js
node .\testar-comandos-sincronizacao-slack.js
```

Os testes mockam o Metabase, Apps Script, envio Slack e e-mail.
