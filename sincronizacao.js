require("dotenv").config();

const crypto = require("node:crypto");

const {
  executarConsultaCatalogo
} = require("./metabase");

const {
  validarSegurancaResposta
} = require("./validacao-sincronizacao");

// ========================================
// CONFIGURAÇÃO V1.3
// ========================================

const CONFIG_SINCRONIZACAO = Object.freeze({
  versao: "1.3.1",
 versaoMotor: "1.3",
 protocolo: "ARCO-SYNC-V1.3",

  validadeAprovacaoMs: 15 * 60 * 1000,
  validadeRequisicaoMs: 5 * 60 * 1000,
  validadeExtracaoMs: 15 * 60 * 1000,
  toleranciaFuturoMs: 30 * 1000,

  consultaMetabase: "renovacoes_regiao",
  perguntaId: 40,
  timeoutMs: 60000,

  regioes: Object.freeze([
    "Centro-Oeste",
    "Nordeste",
    "Norte",
    "Sudeste",
    "Sul"
  ]),

  acoes: Object.freeze([
    "simular",
    "executar",
    "status",
    "historico"
  ])
});

// ========================================
// FUNÇÃO AUXILIAR
// ========================================

function exigir(condicao, mensagem) {
  if (!condicao) {
    throw new Error(mensagem);
  }
}

// ========================================
// NORMALIZAR REGIÃO
// ========================================

function normalizarRegiao(regiao) {
  return String(regiao)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

// ========================================
// VALIDAR CONFIGURAÇÃO
// ========================================

function validarConfiguracao() {
  const obrigatorias = [
    "APPS_SCRIPT_URL",
    "APPS_SCRIPT_API_KEY",
    "SINCRONIZACAO_API_KEY",
    "SINCRONIZACAO_HMAC_SECRET"
  ];

  const ausentes = obrigatorias.filter(
    nome => !process.env[nome]?.trim()
  );

  exigir(
    ausentes.length === 0,
    "Variáveis ausentes: " + ausentes.join(", ")
  );

  const url = new URL(
    process.env.APPS_SCRIPT_URL
  );

  exigir(
    url.protocol === "https:" &&
    url.hostname === "script.google.com" &&
    url.pathname.endsWith("/exec") &&
    !url.username &&
    !url.password &&
    !url.port,
    "URL da API de sincronização inválida."
  );

  const segredo =
    process.env.SINCRONIZACAO_HMAC_SECRET;

  exigir(
    /^[a-f0-9]{64}$/.test(segredo),
    "Configuração HMAC inválida."
  );

  const credenciais = [
    process.env.APPS_SCRIPT_API_KEY,
    process.env.SINCRONIZACAO_API_KEY,
    segredo
  ];

  exigir(
    new Set(credenciais).size === 3,
    "As credenciais devem ser independentes."
  );

  return true;
}

// ========================================
// VALIDAR REGISTROS
// ========================================

function validarRegistros(registros) {
  const regioes =
    CONFIG_SINCRONIZACAO.regioes;

  exigir(
    Array.isArray(registros),
    "Registros devem ser um array."
  );

  exigir(
    registros.length === regioes.length,
    "Esperados exatamente cinco registros."
  );

  const encontrados = new Set();

  const resultado = registros.map(registro => {
    exigir(
      registro &&
      typeof registro.regiao === "string",
      "Registro ou região inválida."
    );

    const chave = normalizarRegiao(
      registro.regiao
    );

    const regiao = regioes.find(
      nome => normalizarRegiao(nome) === chave
    );

    exigir(
      regiao,
      "Região não autorizada."
    );

    exigir(
      !encontrados.has(chave),
      "Região duplicada: " + regiao
    );

    encontrados.add(chave);

    const meta = registro.meta;
    const realizado = registro.realizado;

    exigir(
      Number.isSafeInteger(meta) && meta > 0,
      "Meta inválida: " + regiao
    );

    exigir(
      Number.isSafeInteger(realizado) &&
      realizado >= 0,
      "Realizado inválido: " + regiao
    );

    return {
      regiao,
      meta,
      realizado
    };
  });

  const metaTotal = resultado.reduce(
    (total, r) => total + r.meta,
    0
  );

  const realizadoTotal = resultado.reduce(
    (total, r) => total + r.realizado,
    0
  );

  exigir(
    Number.isSafeInteger(metaTotal) &&
    Number.isSafeInteger(realizadoTotal),
    "Totais fora do limite numérico."
  );

  // Ordenação determinística compatível
  // com o protocolo do Apps Script.

  return resultado.sort((a, b) =>
    a.regiao < b.regiao
      ? -1
      : a.regiao > b.regiao
        ? 1
        : 0
  );
}

// ========================================
// CONSOLIDAR REGISTROS
// ========================================

function consolidarRegistros(registros) {
  const dados = validarRegistros(registros);

  const metaTotal = dados.reduce(
    (total, r) => total + r.meta,
    0
  );

  const realizadoTotal = dados.reduce(
    (total, r) => total + r.realizado,
    0
  );

  return {
    totalRegioes: dados.length,
    metaTotal,
    realizadoTotal,

    atingimento: Number(
      (
        realizadoTotal / metaTotal * 100
      ).toFixed(2)
    ),

    gap: metaTotal - realizadoTotal
  };
}

// ========================================
// TRANSFORMAR DADOS DO METABASE
// ========================================

function transformarDadosMetabase(resposta) {
  exigir(
    resposta && resposta.sucesso === true,
    "Resposta inválida do Metabase."
  );

  exigir(
    resposta.perguntaId ===
      CONFIG_SINCRONIZACAO.perguntaId,
    "Pergunta do Metabase não autorizada."
  );

  exigir(
    Array.isArray(resposta.colunas) &&
    Array.isArray(resposta.registros),
    "Estrutura inválida do Metabase."
  );

  const esperadas = [
    ["regiao", "Regiao"],
    ["sum", "Soma de Meta"],
    ["sum_2", "Soma de Realizado"]
  ];

  const colunasValidas = esperadas.every(
    ([nome, exibicao]) =>
      resposta.colunas.some(
        coluna =>
          coluna.nome === nome &&
          coluna.exibicao === exibicao
      )
  );

  exigir(
    colunasValidas &&
    resposta.colunas.length === 3,
    "Colunas inesperadas no Metabase."
  );

  const registros = resposta.registros.map(
    registro => ({
      regiao: registro.regiao,
      meta: registro.sum,
      realizado: registro.sum_2
    })
  );

  return validarRegistros(registros);
}

// ========================================
// EXTRAIR DADOS REAIS DO METABASE
// ========================================

async function extrairDadosMetabase() {
  console.log(
    "[SINCRONIZAÇÃO] Extraindo dados do Metabase..."
  );

  const resposta =
    await executarConsultaCatalogo(
      CONFIG_SINCRONIZACAO.consultaMetabase
    );

  const registros =
    transformarDadosMetabase(resposta);

  return {
    sucesso: true,
    fonte: "Metabase",
    perguntaId: resposta.perguntaId,
    dataExtracao: new Date().toISOString(),
    tempoConsultaMs: resposta.tempoExecucaoMs,
    registros,
    indicadores: consolidarRegistros(registros)
  };
}

// ========================================
// VALIDAR UUID
// ========================================

function validarUuid(valor) {
  return (
    typeof valor === "string" &&
    /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/
      .test(valor)
  );
}

// ========================================
// GERAR NONCE
// ========================================

function gerarNonce() {
  return crypto.randomUUID();
}

// ========================================
// VALIDAR TIMESTAMP
// ========================================

function validarTimestamp(
  timestamp,
  agora = Date.now()
) {
  exigir(
    Number.isSafeInteger(timestamp) &&
    timestamp > 0,
    "Timestamp inválido."
  );

  exigir(
    timestamp - agora <=
      CONFIG_SINCRONIZACAO.toleranciaFuturoMs,
    "Timestamp futuro."
  );

  exigir(
    agora - timestamp <=
      CONFIG_SINCRONIZACAO.validadeRequisicaoMs,
    "Requisição expirada."
  );

  return true;
}

// ========================================
// VALIDAR DATA DA EXTRAÇÃO
// ========================================

function validarDataExtracao(
  dataExtracao,
  agora = Date.now()
) {
  exigir(
    typeof dataExtracao === "string" &&
    Number.isFinite(Date.parse(dataExtracao)),
    "Data de extração inválida."
  );

  const timestamp = Date.parse(dataExtracao);

  exigir(
    timestamp - agora <=
      CONFIG_SINCRONIZACAO.toleranciaFuturoMs &&
    agora - timestamp <=
      CONFIG_SINCRONIZACAO.validadeExtracaoMs,
    "Extração fora da validade."
  );

  return new Date(timestamp).toISOString();
}

// ========================================
// CONSTRUIR MENSAGEM CANÔNICA
// ========================================

function construirMensagemSincronizacao(
  solicitacao
) {
  exigir(
    solicitacao &&
    typeof solicitacao === "object" &&
    !Array.isArray(solicitacao),
    "Solicitação inválida."
  );

  const modo =
    solicitacao.modo ?? solicitacao.acao;

  exigir(
    ["simular", "executar"].includes(modo),
    "Modo de assinatura inválido."
  );

  exigir(
    solicitacao.fonte === "Metabase",
    "Fonte não autorizada para assinatura."
  );

  exigir(
    validarUuid(solicitacao.nonce),
    "Nonce inválido."
  );

  const idAprovacao =
    solicitacao.idAprovacao === undefined
      ? ""
      : solicitacao.idAprovacao;

  if (modo === "simular") {
    exigir(
      idAprovacao === "",
      "Simulação não aceita aprovação anterior."
    );
  } else {
    exigir(
      validarUuid(idAprovacao),
      "Aprovação do servidor obrigatória."
    );
  }

  // A ordem das propriedades deve ser
  // idêntica à utilizada no Apps Script.

  return JSON.stringify({
    protocolo: CONFIG_SINCRONIZACAO.protocolo,
    modo,
    fonte: solicitacao.fonte,
    registros: validarRegistros(
      solicitacao.registros
    ),
    dataExtracao: solicitacao.dataExtracao,
    timestamp: solicitacao.timestamp,
    nonce: solicitacao.nonce,
    idAprovacao
  });
}

// ========================================
// GERAR HMAC-SHA256
// ========================================

function gerarHmac(mensagem, segredo) {
  exigir(
    typeof mensagem === "string" &&
    typeof segredo === "string" &&
    segredo.length > 0,
    "Parâmetros de assinatura inválidos."
  );

  return crypto
    .createHmac("sha256", segredo)
    .update(mensagem, "utf8")
    .digest("hex");
}

// ========================================
// COMPARAR ASSINATURAS
// ========================================

function compararAssinaturas(a, b) {
  const formato = /^[a-f0-9]{64}$/;

  if (
    typeof a !== "string" ||
    typeof b !== "string" ||
    !formato.test(a) ||
    !formato.test(b)
  ) {
    return false;
  }

  return crypto.timingSafeEqual(
    Buffer.from(a, "hex"),
    Buffer.from(b, "hex")
  );
}

// ========================================
// ASSINAR SOLICITAÇÃO
// ========================================

function assinarSolicitacao(solicitacao) {
  const segredo =
    process.env.SINCRONIZACAO_HMAC_SECRET;

  exigir(
    typeof segredo === "string" &&
    /^[a-f0-9]{64}$/.test(segredo),
    "Configuração HMAC inválida."
  );

  validarTimestamp(solicitacao.timestamp);

  validarDataExtracao(
    solicitacao.dataExtracao
  );

  const mensagem =
    construirMensagemSincronizacao(
      solicitacao
    );

  return gerarHmac(mensagem, segredo);
}

// ========================================
// AUTORIZAÇÃO INTERNA
// ========================================

const AUTORIZACAO_INTERNA = Symbol(
  "execucao autorizada"
);

// ========================================
// COMUNICAR COM APPS SCRIPT
// ========================================

async function requisitarSincronizacao(
  acao,
  opcoes = {},
  autorizacao
) {
  exigir(
    acao !== "executar" ||
    autorizacao === AUTORIZACAO_INTERNA,
    "Execução direta proibida."
  );

  validarConfiguracao();

  exigir(
    CONFIG_SINCRONIZACAO.acoes.includes(acao),
    "Ação de sincronização inválida."
  );

  const payload = {
    apiKey: process.env.APPS_SCRIPT_API_KEY,

    sincronizacaoApiKey:
      process.env.SINCRONIZACAO_API_KEY,

    comando: "/sincronizacao",
    acao
  };

  if (
    acao === "simular" ||
    acao === "executar"
  ) {
    exigir(
      ["Metabase", "Simulacao"].includes(
        opcoes.fonte
      ),
      "Fonte de dados inválida ou ausente."
    );

    exigir(
      acao !== "executar" ||
      opcoes.fonte === "Metabase",
      "Execução de dados simulados proibida."
    );

    payload.fonte = opcoes.fonte;

    payload.registros =
      validarRegistros(opcoes.registros);

    payload.dataExtracao =
      validarDataExtracao(opcoes.dataExtracao);

    if (payload.fonte === "Metabase") {
      payload.timestamp = Date.now();
      payload.nonce = gerarNonce();

      payload.idAprovacao =
        acao === "executar"
          ? opcoes.idAprovacao
          : "";

      payload.assinatura =
        assinarSolicitacao(payload);
    }
  }

  if (acao === "historico") {
    const limite = opcoes.limite ?? 10;

    exigir(
      Number.isSafeInteger(limite) &&
      limite >= 1 &&
      limite <= 50,
      "Limite de histórico inválido."
    );

    payload.limite = limite;
  }

  console.log(
    "[SINCRONIZAÇÃO] Ação solicitada: " + acao
  );

  const resposta = await fetch(
    process.env.APPS_SCRIPT_URL,
    {
      method: "POST",

      headers: {
        "Content-Type": "application/json"
      },

      body: JSON.stringify(payload),

      redirect: "follow",

      signal: AbortSignal.timeout(
        CONFIG_SINCRONIZACAO.timeoutMs
      )
    }
  );

  exigir(
    resposta.ok,
    "Falha HTTP na sincronização: " +
      resposta.status
  );

  const conteudo = await resposta.text();

  let dados;

  try {
    dados = JSON.parse(conteudo);
  } catch {
    throw new Error(
      "A API não retornou um JSON válido."
    );
  }

    return validarRespostaSincronizacao(
    acao,
    dados,
    payload
  );

  return dados;
}

// ========================================
// CONSULTAR STATUS
// ========================================

async function consultarStatusSincronizacao() {
  return requisitarSincronizacao("status");
}

// ========================================
// CONSULTAR HISTÓRICO
// ========================================

async function consultarHistoricoSincronizacao(
  limite = 10
) {
  return requisitarSincronizacao(
    "historico",
    { limite }
  );
}

// ========================================
// VALIDAR APROVAÇÃO DO SERVIDOR
// ========================================

function validarAprovacaoServidor(
  aprovacao,
  idSincronizacao,
  agora = Date.now()
) {
  exigir(
    aprovacao &&
    typeof aprovacao === "object" &&
    !Array.isArray(aprovacao),
    "Aprovação do servidor ausente."
  );

  exigir(
    validarUuid(aprovacao.idAprovacao),
    "Identificador de aprovação inválido."
  );

  exigir(
    aprovacao.idSincronizacao === idSincronizacao,
    "Aprovação vinculada a outra sincronização."
  );

  exigir(
    typeof aprovacao.expiraEm === "string" &&
    Number.isFinite(Date.parse(aprovacao.expiraEm)),
    "Validade da aprovação inválida."
  );

  const expiraEm = Date.parse(
    aprovacao.expiraEm
  );

  exigir(
    expiraEm > agora,
    "Aprovação do servidor expirada."
  );

  exigir(
    expiraEm - agora <=
      CONFIG_SINCRONIZACAO.validadeAprovacaoMs +
      CONFIG_SINCRONIZACAO.toleranciaFuturoMs,
    "Validade da aprovação incompatível."
  );

  return {
    idAprovacao: aprovacao.idAprovacao,
    idSincronizacao,
    expiraEm
  };
}

// ========================================
// VALIDAR RESPOSTA DO MOTOR V1.3
// CLIENTE V1.3.1
// ========================================

function validarRespostaSincronizacao(
  acao,
  dados,
  payload = {}
) {
  exigir(
    dados &&
    typeof dados.sucesso === "boolean",
    "Resposta inválida."
  );

  // ======================================
  // VALIDAÇÃO COMPLEMENTAR DE SEGURANÇA
  // ======================================

  const segurancaResposta =
    validarSegurancaResposta(
      acao,
      dados,
      payload
    );

  function finalizarResposta() {
    return {
      ...dados,
      validacaoCliente: segurancaResposta
    };
  }

  // Preservar respostas de falha.
  // Execuções não confirmadas exigem
  // conferência antes de uma nova tentativa.

  if (!dados.sucesso) {
    return finalizarResposta();
  }

  exigir(
    dados.versao ===
      CONFIG_SINCRONIZACAO.versaoMotor,
    "Versão remota incompatível."
  );

  // ======================================
  // CONSULTA DE STATUS
  // ======================================

  if (acao === "status") {
    exigir(
      typeof dados.escritaHabilitada === "boolean",
      "Status inválido."
    );

    return finalizarResposta();
  }

  // ======================================
  // CONSULTA DE HISTÓRICO
  // ======================================

  if (acao === "historico") {
    exigir(
      Array.isArray(dados.historico),
      "Histórico inválido."
    );

    return finalizarResposta();
  }

  // ======================================
  // VALIDAR TOTAIS E ESTRUTURA
  // ======================================

  const totais = consolidarRegistros(
    payload.registros
  );

  exigir(
    dados.modo === acao &&
    dados.fonte === payload.fonte &&
    validarUuid(dados.idSincronizacao) &&
    dados.registrosExtraidos === 5 &&
    dados.metaTotal === totais.metaTotal &&
    dados.realizadoTotal === totais.realizadoTotal &&
    Array.isArray(dados.alteracoes) &&
    typeof dados.historicoRegistrado === "boolean",
    "Relatório incompatível."
  );

  // ======================================
  // VALIDAR ALTERAÇÕES REGIONAIS
  // ======================================

  const vistos = new Set();

  for (const r of dados.alteracoes) {
    exigir(
      r &&
      typeof r === "object" &&
      !Array.isArray(r),
      "Registro de alteração inválido."
    );

    const novo = payload.registros.find(
      n => n.regiao === r.regiao
    );

    exigir(
      novo &&
      !vistos.has(r.regiao) &&
      r.alterado === true &&
      typeof r.percentualAlterado === "boolean" &&
      Number.isSafeInteger(r.metaAnterior) &&
      r.metaAnterior > 0 &&
      Number.isSafeInteger(r.realizadoAnterior) &&
      r.realizadoAnterior >= 0 &&
      r.metaNova === novo.meta &&
      r.realizadoNovo === novo.realizado &&
      r.diferencaMeta ===
        r.metaNova - r.metaAnterior &&
      r.diferencaRealizado ===
        r.realizadoNovo - r.realizadoAnterior &&
      (
        r.percentualAlterado ||
        r.metaAnterior !== r.metaNova ||
        r.realizadoAnterior !== r.realizadoNovo
      ),
      "Alteração inválida no relatório."
    );

    vistos.add(r.regiao);
  }

  // ======================================
  // VALIDAR STATUS E CONTAGENS
  // ======================================

  exigir(
    acao === "simular"
      ? (
          dados.status === "SIMULADO" &&
          dados.registrosAtualizados === 0
        )
      : (
          (
            dados.status === "SUCESSO" &&
            dados.alteracoes.length > 0 &&
            dados.registrosAtualizados ===
              dados.alteracoes.length
          ) ||
          (
            dados.status === "SEM_ALTERACOES" &&
            dados.alteracoes.length === 0 &&
            dados.registrosAtualizados === 0
          )
        ),
    "Status ou contagem incompatível."
  );

  // ======================================
  // VALIDAR APROVAÇÃO DO SERVIDOR
  // ======================================

  if (
    acao === "simular" &&
    payload.fonte === "Metabase"
  ) {
    validarAprovacaoServidor(
      dados.aprovacao,
      dados.idSincronizacao
    );
  }

  // ======================================
  // IMPEDIR APROVAÇÃO FICTÍCIA
  // ======================================

  if (
    acao === "simular" &&
    payload.fonte === "Simulacao"
  ) {
    exigir(
      dados.aprovacao === null,
      "Simulação fictícia não pode gerar aprovação."
    );
  }

  return finalizarResposta();
}

// ========================================
// ASSINATURA DOS REGISTROS
// ========================================

function assinaturaRegistros(registros) {
  return JSON.stringify(
    validarRegistros(registros)
  );
}

// ========================================
// ASSINATURA DAS ALTERAÇÕES
// ========================================

function assinaturaAlteracoes(alteracoes) {
  return JSON.stringify(
    alteracoes.map(r => ({
      regiao: r.regiao,
      metaAnterior: r.metaAnterior,
      metaNova: r.metaNova,
      realizadoAnterior: r.realizadoAnterior,
      realizadoNovo: r.realizadoNovo,
      percentualAlterado: r.percentualAlterado
    })).sort((a, b) =>
      a.regiao < b.regiao
        ? -1
        : a.regiao > b.regiao
          ? 1
          : 0
    )
  );
}

// ========================================
// CONTROLE LOCAL DE APROVAÇÕES
// ========================================

const aprovacoes = new WeakMap();

// ========================================
// SIMULAR SINCRONIZAÇÃO REAL
// ========================================

async function simularSincronizacao() {
  const extracao =
    await extrairDadosMetabase();

  const resposta =
    await requisitarSincronizacao(
      "simular",
      extracao
    );

  const resultado = {
    ...resposta,
    extracao: extracao.indicadores,
    perguntaId: extracao.perguntaId
  };

  if (
    resposta.sucesso &&
    resposta.historicoRegistrado
  ) {
    const aprovacao =
      validarAprovacaoServidor(
        resposta.aprovacao,
        resposta.idSincronizacao
      );

    aprovacoes.set(resultado, {
      registros: assinaturaRegistros(
        extracao.registros
      ),

      alteracoes: assinaturaAlteracoes(
        resposta.alteracoes
      ),

      idAprovacao: aprovacao.idAprovacao,

      idSincronizacao:
        aprovacao.idSincronizacao,

      expiraEm: aprovacao.expiraEm,

      criadaEm: Date.now()
    });
  }

  return resultado;
}

// ========================================
// EXECUTAR SINCRONIZAÇÃO AUTORIZADA
// ========================================

async function executarSincronizacao(
  opcoes = {}
) {
  exigir(
    opcoes.confirmar === true,
    "Confirmação explícita obrigatória."
  );

  const aprovada = aprovacoes.get(
    opcoes.simulacaoAprovada
  );

  exigir(
    aprovada,
    "Simulação aprovada obrigatória no mesmo processo."
  );

  // Consumo único da aprovação local.

  aprovacoes.delete(
    opcoes.simulacaoAprovada
  );

  const verificarValidade = () => {
    const agora = Date.now();

    exigir(
      agora < aprovada.expiraEm &&
      agora - aprovada.criadaEm <=
        CONFIG_SINCRONIZACAO.validadeAprovacaoMs,
      "Aprovação expirada."
    );
  };

  verificarValidade();

  const status =
    await consultarStatusSincronizacao();

  exigir(
    status.sucesso === true &&
    status.escritaHabilitada === true,
    "Escrita desabilitada ou status indisponível."
  );

  // Nova extração da fonte autorizada.

  const extracao =
    await extrairDadosMetabase();

  exigir(
    assinaturaRegistros(extracao.registros) ===
      aprovada.registros,
    "Dados do Metabase mudaram. Nova aprovação necessária."
  );

  verificarValidade();

  // O servidor compara o hash da base atual
  // com o snapshot da simulação original.
  //
  // Não emitir uma nova aprovação
  // automaticamente durante a execução.

  try {
    const resposta =
      await requisitarSincronizacao(
        "executar",
        {
          ...extracao,

          idAprovacao:
            aprovada.idAprovacao
        },
        AUTORIZACAO_INTERNA
      );

    if (resposta.sucesso) {
      exigir(
        assinaturaAlteracoes(
          resposta.alteracoes
        ) === aprovada.alteracoes,
        "Relatório final divergente da aprovação."
      );
    }

    return resposta;

  } catch (erro) {
    // Não repetir automaticamente.
    // Uma falha de comunicação pode ocorrer
    // depois de uma escrita efetiva.

    const falha = new Error(
      "Resultado remoto não confirmado. " +
      "Consulte o histórico e a base antes de repetir. " +
      erro.message
    );

    falha.codigoErro =
      "RESULTADO_REMOTO_NAO_CONFIRMADO";

    throw falha;
  }
}

// ========================================
// FORMATAR RELATÓRIO V1.3.1
// ========================================

function formatarRelatorioSincronizacao(
  relatorio
) {
  const linhas = [
    "🔄 RELATÓRIO DE SINCRONIZAÇÃO",
    "",

    "Status: " +
      (relatorio.status || "INDEFINIDO"),

    "Sucesso: " +
      (relatorio.sucesso ? "SIM" : "NÃO"),

    "Fonte: " +
      (relatorio.fonte || "-"),

    "Modo: " +
      (relatorio.modo || "-"),

    "ID: " +
      (relatorio.idSincronizacao || "-"),

    "",

    "Registros extraídos: " +
      (relatorio.registrosExtraidos ?? "-"),

    "Registros atualizados: " +
      (relatorio.registrosAtualizados ?? "-"),

    "Meta total: " +
      (relatorio.metaTotal ?? "-"),

    "Realizado total: " +
      (relatorio.realizadoTotal ?? "-"),

    "Duração: " +
      (relatorio.duracaoMs ?? "-") + " ms",

    "",

    "Histórico registrado: " +
      (
        relatorio.historicoRegistrado
          ? "SIM"
          : "NÃO"
      ),

    "Mensagem: " +
      (
        relatorio.mensagem ||
        relatorio.erro ||
        "-"
      )
  ];

  // ======================================
  // CÓDIGO DE ERRO
  // ======================================

  if (relatorio.codigoErro) {
    linhas.push(
      "Código de erro: " +
        relatorio.codigoErro
    );
  }

  // ======================================
  // VALIDAÇÃO DO CLIENTE
  // ======================================

  if (relatorio.validacaoCliente) {
    linhas.push(
      "",
      "VALIDAÇÃO DO CLIENTE",

      "Classificação: " +
        relatorio.validacaoCliente.classificacao
    );
  }

  // ======================================
  // CONFIRMAÇÕES DE SEGURANÇA
  // ======================================

  if (
    relatorio.fonte === "Metabase" &&
    ["simular", "executar"].includes(
      relatorio.modo
    )
  ) {
    linhas.push(
      "",
      "SEGURANÇA",

      "Autenticação HMAC confirmada: " +
        (relatorio.autenticada === true
          ? "SIM"
          : "NÃO"),

      "Nonce consumido: " +
        (relatorio.nonceConsumido === true
          ? "SIM"
          : "NÃO"),

      "Aprovação consumida: " +
        (relatorio.aprovacaoConsumida === true
          ? "SIM"
          : "NÃO")
    );
  }

  // ======================================
  // APROVAÇÃO EMITIDA
  // ======================================

  if (
    relatorio.sucesso === true &&
    relatorio.aprovacao &&
    relatorio.historicoRegistrado === true &&
    relatorio.validacaoCliente?.valida === true &&
    relatorio.validacaoCliente?.classificacao ===
      "SIMULACAO_VALIDADA"
  ) {
    linhas.push(
      "",
      "Aprovação do servidor: EMITIDA",

      "Validade: " +
        relatorio.aprovacao.expiraEm
    );
  }

  // ======================================
  // BLOQUEIO EMERGENCIAL
  // ======================================

  if (relatorio.bloqueioEmergencial === true) {
    linhas.push(
      "",
      "BLOQUEIO EMERGENCIAL CONFIRMADO.",
      "Novas escritas foram bloqueadas."
    );
  }

  if (relatorio.bloqueioEmergencial === false) {
    linhas.push(
      "",
      "ATENÇÃO: BLOQUEIO EMERGENCIAL NÃO CONFIRMADO.",
      "Verifique imediatamente a autorização de escrita."
    );
  }

  // ======================================
  // CONFERÊNCIA MANUAL
  // ======================================

  const requerVerificacaoManual =
    relatorio.validacaoCliente
      ?.requerVerificacaoManual === true ||
    (
      relatorio.modo === "executar" &&
      !relatorio.historicoRegistrado
    );

  if (requerVerificacaoManual) {
    linhas.push(
      "",
      "ATENÇÃO: CONFERÊNCIA MANUAL NECESSÁRIA."
    );

    if (relatorio.codigoErro === "FALHA_AUDITORIA") {
      linhas.push(
        "O registro de auditoria não foi confirmado.",
        "A escrita pode ter sido realizada."
      );
    }

    if (
      relatorio.codigoErro ===
      "ROLLBACK_NAO_CONFIRMADO"
    ) {
      linhas.push(
        "A restauração da base não foi confirmada."
      );
    }

    linhas.push(
      "Confira a base, o histórico e o backup.",
      "Não repita a execução automaticamente."
    );
  }

  // ======================================
  // ALTERAÇÕES IDENTIFICADAS
  // ======================================

  if (
    Array.isArray(relatorio.alteracoes) &&
    relatorio.alteracoes.length > 0
  ) {
    linhas.push(
      "",
      "ALTERAÇÕES IDENTIFICADAS"
    );

    relatorio.alteracoes.forEach(r => {
      linhas.push(
        `${r.regiao}: ` +
        `Meta ${r.metaAnterior} → ${r.metaNova}; ` +
        `Realizado ${r.realizadoAnterior} → ` +
        `${r.realizadoNovo}` +
        (
          r.percentualAlterado
            ? "; Percentual: correção identificada"
            : ""
        )
      );
    });
  }

  return linhas.join("\n");
}

// ========================================
// EXPORTAÇÕES
// ========================================

module.exports = {
  CONFIG_SINCRONIZACAO,

  validarConfiguracao,
  validarRespostaSincronizacao,

  normalizarRegiao,
  validarRegistros,
  consolidarRegistros,

  transformarDadosMetabase,
  extrairDadosMetabase,

  requisitarSincronizacao,
  consultarStatusSincronizacao,
  consultarHistoricoSincronizacao,

  simularSincronizacao,
  executarSincronizacao,
  formatarRelatorioSincronizacao,

  // Novas funções V1.3.

  validarUuid,
  gerarNonce,
  validarTimestamp,
  validarDataExtracao,
  construirMensagemSincronizacao,
  gerarHmac,
  compararAssinaturas,
  assinarSolicitacao,
  validarAprovacaoServidor
};