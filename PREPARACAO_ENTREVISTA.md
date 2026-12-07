# Preparação para entrevista — 25 perguntas e respostas

As respostas abaixo descrevem decisões e limites observáveis neste projeto demonstrativo. Ajuste a linguagem à sua experiência pessoal; não apresente o projeto como experiência profissional em produção nem como trabalho realizado para sistemas internos da Arco Educação.

## Dados, SQL, Metabase e performance

### 1. Como você utilizou PostgreSQL neste projeto?

> “O PostgreSQL é a fonte dos dados, mas neste projeto eu não conectei o Node.js diretamente ao banco. Usei perguntas salvas no Metabase como camada de consulta. Isso deixa a integração concentrada em consultas autorizadas e evita expor SQL arbitrário pelo Slack.”

### 2. Como as consultas chegam ao Metabase?

> “O Node.js chama a API do Metabase com uma chave de API e um catálogo fechado de perguntas. Antes de usar o resultado, o código verifica a pergunta, as colunas, as linhas e os tipos esperados.”

### 3. Quais indicadores de negócio o projeto apresenta?

> “O fluxo regional trabalha com meta, realizado, atingimento, gap e pendências. Há também perguntas de contratos renovados, receita renovada, taxa de renovação, conversão comercial e participação dos professores. São indicadores demonstrativos, não dados internos reais.”

### 4. Como você calcula o atingimento e o gap?

> “O atingimento é realizado dividido pela meta, multiplicado por cem. O gap é meta menos realizado. Eu valido que a meta seja positiva e que os valores sejam numéricos antes de produzir uma análise.”

### 5. Como decide se uma região é crítica?

> “Reutilizo a classificação configurada no motor analítico: abaixo de 80% é crítico e abaixo de 50% é muito crítico. Esses percentuais medem atingimento da meta, não provam atraso no cronograma.”

### 6. Como determina prioridades regionais?

> “O motor ordena regiões com pendências pelo volume pendente e usa o atingimento como critério de desempate. Mostra até duas prioridades e calcula a participação delas nas pendências regionais. Não infiro causa sem dados para sustentá-la.”

### 7. Como verifica a qualidade e a consistência dos dados?

> “Normalizo nomes de região, valido valores inteiros não negativos, rejeito metas zero e regiões duplicadas e comparo os registros das duas fontes. Se a estrutura não corresponde ao contrato esperado, prefiro interromper a análise a devolver um indicador inconsistente.”

### 8. Por que o projeto consulta perguntas salvas em vez de aceitar SQL no Slack?

> “Porque o caso demonstrativo precisa limitar a superfície de consulta e manter os indicadores previsíveis. O usuário seleciona uma intenção ou pergunta autorizada; não transforma texto livre em SQL executável.”

## Apps Script, automação e integrações

### 9. Qual é a responsabilidade do Google Apps Script?

> “Ele serve como API para os dados do Google Sheets e executa operações específicas nas abas de performance, sincronização, relatórios e alertas. Também mantém histórico e propriedades de configuração do lado do Apps Script.”

### 10. Por que dividir o trabalho entre Node.js e Apps Script?

> “O Node.js coordena o Slack, as chamadas ao Metabase, a interpretação e a análise. O Apps Script está próximo da planilha e é responsável pelas operações de leitura e atualização nela. Essa divisão reaproveita o ambiente já existente para Sheets.”

### 11. Como o Slack se integra ao sistema?

> “Uso Slack Bolt em Socket Mode para receber Slash Commands. O handler confirma o recebimento, interpreta o subcomando, chama o serviço correspondente e retorna uma mensagem efêmera. As ações de relatório, sincronização e alertas têm comandos próprios.”

### 12. Como você protege a API do Apps Script?

> “As chamadas enviam uma chave de API validada pelo `doPost`, e a rota de sincronização exige uma chave adicional. O endpoint do Web App está configurado como acessível anonimamente, então essa configuração e a implantação precisam ser revistas antes de qualquer uso real.”

### 13. Como funciona a assinatura HMAC?

> “O cliente cria uma representação canônica da solicitação e assina o conteúdo com HMAC-SHA256 usando um segredo separado das chaves de acesso. O Apps Script valida a mesma estrutura e assinatura. A ordem e a normalização dos campos são importantes para os dois lados calcularem o mesmo resultado.”

### 14. Como o nonce ajuda a evitar replay?

> “Cada solicitação recebe um nonce único e um timestamp. O Apps Script verifica prazo e assinatura sob lock e registra o nonce para rejeitar uma reutilização. Ainda falta validar replay de ponta a ponta em um ambiente real; os testes locais não substituem essa validação.”

### 15. Para que serve a aprovação da sincronização?

> “A simulação autenticada pode emitir uma aprovação temporária vinculada ao identificador da sincronização, aos dados recebidos e ao snapshot atual da base. A aprovação é consumida uma única vez e expira. O cliente também exige confirmação explícita e uma nova extração igual à aprovada.”

### 16. Como você trata idempotência e rollback?

> “O motor compara a carga com os valores atuais e, quando não há diferenças, registra `SEM_ALTERACOES` em vez de reescrever os mesmos dados. Antes de uma escrita autorizada, guarda e verifica um backup; depois verifica o resultado e tenta restaurar o snapshot em caso de falha. Essas propriedades foram exercitadas em ambiente isolado, não na base principal.”

### 17. Por que a escrita de produção está bloqueada?

> “Porque o projeto é demonstrativo e não deve alterar uma base principal sem autorização operacional. O bloqueio é explícito por configuração e o Slack não expõe o comando de execução efetiva. A demonstração fica em consulta e simulação.”

## Inteligência artificial, cache e confiabilidade

### 18. Qual é o papel da Gemini?

> “Ela pode interpretar uma pergunta ainda não coberta pelas regras ou selecionar quais insights existentes destacar. Não calcula indicadores, não executa SQL e não altera as classificações do motor.”

### 19. Como funciona a interpretação por regras, cache e fallback?

> “Primeiro verifico regras locais para os comandos conhecidos. Guardo interpretações válidas em cache em memória, com expiração e limite de tamanho. Só perguntas fora dessas regras podem chamar Gemini. Se a IA falhar ou atingir limite, o sistema informa a limitação e preserva a análise determinística.”

### 20. Como reduz o risco de uma resposta inventada pela IA?

> “Limito as intenções e regiões permitidas, valido o JSON retornado e, na contextualização, aceito somente IDs que já existem nos insights e recomendações calculados. O modelo reorganiza informação existente, não é a fonte dos indicadores.”

### 21. Como lida com falhas de integração e resultados incertos?

> “Valido status HTTP e formato das respostas, exponho uma falha em vez de gerar uma resposta com aparência de sucesso e evito repetir automaticamente uma operação cujo resultado não foi confirmado. No histórico, uma falha ou entrega incerta fica distinta de uma entrega concluída.”

### 22. O que os relatórios e alertas automatizam?

> “Os relatórios montam visões gerencial e executiva a partir dos indicadores consultados e atualizam duas abas específicas após validar estrutura e conteúdo. Os alertas registram condições críticas, controlam duplicidade e acompanham Slack e e-mail separadamente. Os envios usam destinos previamente configurados.”

## Testes, decisões e comportamento

### 23. Como distingue um teste simulado de uma validação real?

> “Verifico se o teste substitui chamadas externas por mocks ou se acessa serviços configurados. Um teste com planilha falsa demonstra a lógica local, mas não confirma implantação, escrita real nem entrega de notificação. Documentei os dois testes legados que ainda falham por incompatibilidade de versão.”

### 24. Conte uma decisão tomada diante de uma limitação de dados.

> “O projeto não tem referência temporal suficiente para afirmar tendência ou atraso. Por isso, mantive as mensagens limitadas a atingimento e valores observados, incluí ressalvas no motor e evitei inventar uma causa para baixo desempenho.”

### 25. O que você melhoraria numa próxima evolução, com autorização?

> “Eu começaria confirmando os contratos e os critérios de negócio com as pessoas responsáveis, atualizaria os testes legados para a versão atual e planejava a validação real de replay em ambiente isolado. Só depois de aprovação e observabilidade adequadas avaliaria qualquer liberação de escrita ou agendamento. Não apresentaria impacto financeiro sem medi-lo.”
