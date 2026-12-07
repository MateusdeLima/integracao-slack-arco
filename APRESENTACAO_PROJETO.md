# Roteiro de apresentação — 8 minutos

## Preparação antes da entrevista

- Use uma cópia demonstrativa da planilha e dados fictícios; não use dados internos da Arco Educação.
- Confirme com antecedência disponibilidade de Slack, Metabase e Apps Script, sem imprimir tokens ou URLs privadas na tela.
- Verifique que a escrita principal e os três agendamentos continuam desativados.
- Prefira os comandos de consulta e simulação. `/alertas verificar` pode registrar histórico na planilha, mas não envia notificações; execute somente na cópia demonstrativa.
- Não use `/relatorio enviar`, `/alertas enviar` ou qualquer fluxo de escrita efetiva na demonstração sem autorização explícita. Se alguma integração não estiver disponível, mostre um resultado local simulado, identificando-o como simulado.

## Roteiro cronometrado

### 0:00–0:50 — Contexto e problema de negócio

**Fala sugerida**

> “Este é um projeto demonstrativo de Planejamento e Performance. A proposta foi reunir indicadores regionais, comparação entre fontes e automações em uma interface simples para consultas. Os dados são fictícios e o projeto não se conecta a sistemas internos da Arco Educação.”

Apresente a necessidade de acompanhar meta, realizado, atingimento, gap e prioridades sem misturar dados observados com causas ou tendências não comprovadas.

### 0:50–1:40 — Arquitetura resumida

Mostre o diagrama do [README](./README.md) ou de [ARQUITETURA.md](./ARQUITETURA.md).

**Fala sugerida**

> “O Slack conversa com um serviço Node.js. Para indicadores, o Node consulta perguntas autorizadas no Metabase, que acessa PostgreSQL, ou consulta o Google Sheets pelo Apps Script. Um motor determinístico calcula os indicadores e a Gemini é opcional para interpretar ou organizar uma consulta já limitada.”

Ressalte que o Node não executa SQL arbitrário enviado por usuários e não acessa diretamente o PostgreSQL neste projeto.

### 1:40–2:40 — Dashboards e indicadores

1. Abra o dashboard Metabase do ambiente demonstrativo, se estiver disponível.
2. Mostre o recorte regional e explique meta, realizado, atingimento e gap.
3. Destaque o ranking e como uma região pode ser priorizada por volume de pendências, sem atribuir causa.

**Comando opcional**

```text
/performance metabase resumo
```

Uma alternativa para demonstrar a origem Sheets:

```text
/performance resumo
```

### 2:40–3:40 — Consultas pelo Slack e linguagem natural

Demonstre uma consulta direta e, se Gemini estiver configurada, uma pergunta natural:

```text
/performance regiao Nordeste
/performance Quais regiões devemos priorizar?
```

**Fala sugerida**

> “As consultas conhecidas passam primeiro por regras e cache. A IA só pode mapear a pergunta para intenções autorizadas; a classificação e os cálculos continuam determinísticos. Se a IA falhar, a resposta analítica não depende dela.”

Se a integração de IA não estiver disponível, use `/performance analise resumo` e explique que a consulta estruturada dispensa Gemini.

### 3:40–4:50 — Sincronização em modo simulação

Primeiro, mostre o estado do controle:

```text
/sincronizacao status
```

Em ambiente de demonstração autorizado, a simulação pode ser exibida com:

```text
/sincronizacao simular
```

**Fala sugerida**

> “O cliente valida os registros regionais e assina a requisição com HMAC. O Apps Script valida a assinatura, o timestamp e o nonce; a simulação pode gerar uma aprovação temporária ligada aos dados e ao snapshot atual. A execução real exige outra cadeia de confirmação e permanece bloqueada no ambiente principal.”

O comando de simulação consulta serviços configurados e grava staging/histórico no Apps Script. Se essa gravação não for apropriada para a entrevista, apresente um teste local mockado e diga explicitamente que não é uma execução real.

### 4:50–5:55 — Relatório gerencial e executivo

Em cópia de demonstração da planilha:

```text
/relatorio gerencial
/relatorio executivo
```

Mostre as abas `Relatorio_Gerencial` e `Resumo_Executivo`: consolidado, ranking, regiões críticas, KPIs do Metabase, insights e recomendações.

**Fala sugerida**

> “O relatório valida os valores e a estrutura das abas antes de atualizar os dois destinos. O resumo é gerado pelo motor analítico determinístico e não inventa tendência ou explicação causal.”

### 5:55–6:55 — Alertas proativos

Comece por uma consulta sem distribuição:

```text
/alertas status
/alertas verificar
/alertas historico
```

**Fala sugerida**

> “Os alertas reutilizam os limites de classificação já existentes. O histórico persiste a chave e a classificação; uma condição igual não gera notificações repetidas, e cada canal tem seu próprio estado de entrega.”

Não execute `/alertas enviar` em uma apresentação pública ou sem autorização de entrega real.

### 6:55–7:35 — Decisões técnicas

- Perguntas salvas e autorizadas no Metabase em vez de SQL livre.
- Motor analítico determinístico como fonte de cálculo; Gemini restrita à interpretação/contextualização.
- Validação de esquema e indicadores antes de publicar resultados.
- HMAC, nonce, aprovação e backup para o fluxo de sincronização.
- Sem repetição automática quando o resultado de uma escrita ou entrega externa é incerto.
- Agendamentos desligados por padrão.

### 7:35–8:00 — Competências e conclusão

**Fala sugerida**

> “O projeto me permitiu demonstrar integração de dados e sistemas, análise de metas, qualidade de dados, automação e uso controlado de IA. Também explicita o que ainda precisa de validação: os dados são fictícios, a escrita principal está bloqueada, a validação real de replay está pendente e não há métricas de impacto real.”

Encerre convidando perguntas sobre uma decisão técnica específica, em vez de apresentar resultados fictícios como impacto de negócio.

## Plano alternativo se serviços estiverem indisponíveis

1. Explique a arquitetura com o Mermaid da documentação.
2. Apresente um resultado de teste mockado, identificando dados e envios como simulados.
3. Mostre a estrutura dos testes e os contratos de entrada/saída.
4. Não tente repetidamente uma chamada real de resultado incerto; consulte primeiro o status ou histórico.
