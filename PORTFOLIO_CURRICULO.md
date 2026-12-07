# Portfólio e currículo

## Português

### Descrição curta para currículo

**Projeto demonstrativo — Planejamento e Performance:** integração de PostgreSQL via Metabase, Google Sheets/Apps Script e consultas pelo Slack, com indicadores regionais, análise determinística, relatórios automatizados, alertas proativos e sincronização autenticada em modo de simulação. Escrita na base principal bloqueada.

### Descrição técnica para portfólio

Desenvolvi um projeto demonstrativo que integra PostgreSQL por meio de perguntas autorizadas no Metabase, Google Sheets e Apps Script com uma interface de consultas Slack construída em Node.js. O motor analítico determinístico calcula atingimento, gap, classificações e prioridades regionais; consultas em linguagem natural podem usar Gemini para interpretar intenções permitidas ou contextualizar resultados já calculados. O projeto também inclui comparação entre fontes, geração de relatórios gerencial e executivo, alertas com histórico e controle de duplicidade, e um fluxo de sincronização autenticado com HMAC, nonce, aprovação, staging, backup e rollback. A escrita na base principal permanece bloqueada; dados e demonstrações são fictícios e não representam sistemas internos ou impacto real da Arco Educação.

### Descrição para LinkedIn

Estou desenvolvendo um projeto demonstrativo de Planejamento e Performance para explorar a integração entre dados, automação e consultas conversacionais. A solução reúne PostgreSQL via Metabase, Google Sheets/Apps Script, Node.js, Slack e uso opcional de Gemini. Inclui indicadores determinísticos, validação de consistência entre fontes, relatórios automatizados, alertas proativos e sincronização autenticada em modo de simulação. O projeto utiliza dados fictícios; a escrita na base principal e os agendamentos permanecem desativados.

### Competências demonstradas

- Análise de metas, realizado, atingimento, gap e prioridades regionais.
- Modelagem e validação de indicadores e esquemas de dados.
- Consultas PostgreSQL disponibilizadas pelo Metabase e integração via API.
- Integração Node.js, Express, Slack Bolt e Google Apps Script.
- Automação com Google Sheets, relatórios e alertas.
- Uso controlado de IA generativa, com regras, validação e fallback determinístico.
- Autenticação HMAC-SHA256, nonce, aprovação de uso único e auditoria.
- Testes automatizados, mocks, validação de falhas e documentação de limitações.

### Tópicos para apresentar na entrevista

1. Como converter metas e realizado em indicadores compreensíveis para gestão.
2. Por que o motor analítico é determinístico e a IA tem escopo restrito.
3. Como perguntas autorizadas no Metabase limitam o acesso aos dados.
4. Como compara Google Sheets e Metabase sem assumir equivalência de regras.
5. Como a simulação, o HMAC e a aprovação protegem a sincronização.
6. Como staging, backup, validação e rollback foram preparados para testes isolados.
7. Como o histórico evita alertas repetidos e diferencia entrega incerta.
8. Quais validações reais ainda faltam e por que a escrita continua bloqueada.

## English

### Short résumé description

**Demonstration project — Planning & Performance:** integrated PostgreSQL through Metabase, Google Sheets/Apps Script, and Slack queries. Includes regional KPI analysis, automated reports, proactive alerts, and authenticated synchronization in simulation mode. Writes to the primary dataset remain blocked.

### Technical portfolio description

Built a demonstration project connecting PostgreSQL through authorized Metabase questions, Google Sheets and Apps Script, and a Slack query interface implemented with Node.js. A deterministic analytics engine calculates target attainment, gaps, classifications, and regional priorities. Optional Gemini calls interpret constrained intents or contextualize already-computed results. The project also includes cross-source consistency checks, management and executive reports, persistent alerts with duplicate control, and an authenticated synchronization flow using HMAC, nonces, approvals, staging, backups, and rollback. Writes to the primary dataset remain blocked. The data is fictional and does not represent Arco Educação internal systems or measured business impact.

### LinkedIn description

I am building a Planning & Performance demonstration project to explore data integration, automation, and conversational analytics. It brings together PostgreSQL through Metabase, Google Sheets/Apps Script, Node.js, Slack, and optional Gemini capabilities. The project includes deterministic KPI analysis, cross-source consistency checks, automated reports, proactive alerts, and authenticated synchronization in simulation mode. It uses fictional data; primary-dataset writes and optional schedules remain disabled.

### Demonstrated skills

- Target, actual, attainment, gap, and regional-priority analysis.
- KPI and data-schema validation.
- PostgreSQL analytics exposed through authorized Metabase questions and APIs.
- Node.js, Express, Slack Bolt, and Google Apps Script integration.
- Google Sheets automation, reporting, and alert history.
- Constrained generative-AI use with validation and deterministic fallback.
- HMAC-SHA256 authentication, nonce handling, one-time approval, and audit history.
- Automated testing with mocks, failure handling, and explicit limitation reporting.

### Interview discussion topics

1. Translating targets and actuals into management indicators.
2. Keeping KPI calculations deterministic while constraining AI.
3. Using an allowlist of Metabase questions instead of arbitrary SQL.
4. Comparing Sheets and Metabase without assuming their business rules are identical.
5. Protecting synchronization with simulation, HMAC, nonce, and approval.
6. Testing staging, backup, validation, and rollback in an isolated environment.
7. Preventing duplicate notifications while tracking uncertain delivery.
8. Explaining remaining real-world validation and why production writes remain blocked.
