
const assert = require("node:assert/strict");

const {
  consultarPerformance
} = require("./performance");

const {
  gerarAnalisePerformance,
  formatarAnalisePerformance
} = require("./analise");

const {
  contextualizarAnalise
} = require("./contextualizacao");

const {
  consultarGemini
} = require("./gemini");

// ========================================
// CONFIGURAÇÃO DO TESTE
// ========================================

const PERGUNTA =
  "Quais regiões devemos priorizar para melhorar o atingimento da meta de renovações?";

let chamadasGemini = 0;

// ========================================
// CONSULTA CONTROLADA À GEMINI REAL
// ========================================

async function consultarGeminiControlada(prompt) {

  chamadasGemini++;

  console.log(
    "Requisição à Gemini:",
    chamadasGemini
  );

  return await consultarGemini(prompt);
}

// ========================================
// VALIDAR INTEGRIDADE DA ANÁLISE
// ========================================

function validarIntegridade(
  resultado,
  analise
) {

  const grupos = [

    analise.diagnostico,

    analise.insights,

    analise.recomendacoes,

    analise.ressalvas

  ];

  for (const grupo of grupos) {

    for (const texto of grupo) {

      assert.ok(

        resultado.includes(texto),

        `Informação original não preservada: ${texto}`

      );
    }
  }

  assert.ok(

    resultado.includes(
      analise.classificacao
    ),

    "Classificação original não preservada."

  );

  for (const prioridade of analise.prioridades) {

    assert.ok(

      resultado.includes(
        `${prioridade.prioridade}º — ${prioridade.regiao}`
      ),

      "Prioridade regional não preservada."

    );
  }

  console.log(
    "Integridade da análise: APROVADA"
  );
}

// ========================================
// EXECUTAR TESTE
// ========================================

async function executarTeste() {

  console.log("================================");

  console.log(
    "TESTE REAL DE CONTEXTUALIZAÇÃO"
  );

  console.log("================================");

  console.log("Google Apps Script: REAL");

  console.log("Gemini API: REAL");

  console.log(
    "Máximo de chamadas à função Gemini: 1"
  );

  console.log("================================");

  // ======================================
  // ETAPA 1 - CONSULTAR INDICADORES
  // ======================================

  console.log("\nETAPA 1 - CONSULTA À API");

  const resposta =
    await consultarPerformance("resumo");

  assert.equal(resposta.sucesso, true);

  assert.equal(resposta.versao, "2.0");

  assert.equal(resposta.tipo, "resumo");

  console.log(

    JSON.stringify({

      meta: resposta.dados.metaTotal,

      realizado:
        resposta.dados.realizadoTotal,

      atingimento:
        resposta.dados.atingimento,

      gap: resposta.dados.gap

    }, null, 2)

  );

  // ======================================
  // ETAPA 2 - GERAR ANÁLISE ORIGINAL
  // ======================================

  console.log(
    "\nETAPA 2 - MOTOR ANALÍTICO"
  );

  const analise =
    gerarAnalisePerformance(resposta);

  const analiseOriginal =
    formatarAnalisePerformance(analise);

  const snapshotOriginal =
    JSON.stringify(analise);

  console.log(

    JSON.stringify({

      classificacao:
        analise.classificacao,

      totalInsights:
        analise.insights.length,

      totalRecomendacoes:
        analise.recomendacoes.length,

      prioridades:
        analise.prioridades.map(
          r => r.regiao
        )

    }, null, 2)

  );

  // ======================================
  // ETAPA 3 - CONTEXTUALIZAÇÃO REAL
  // ======================================

  console.log(
    "\nETAPA 3 - CONTEXTUALIZAÇÃO COM IA"
  );

  console.log("\nPERGUNTA:");

  console.log(PERGUNTA);

  const contextualizacao =
    await contextualizarAnalise(

      PERGUNTA,

      analise,

      {

        usarIA: true,

        consultarIA:
          consultarGeminiControlada

      }

    );

  // ======================================
  // ETAPA 4 - VALIDAR RESULTADO
  // ======================================

  console.log(
    "\nETAPA 4 - VALIDAÇÃO"
  );

  assert.equal(

    JSON.stringify(analise),

    snapshotOriginal,

    "A análise original foi modificada."

  );

  assert.ok(

    chamadasGemini <= 1,

    "Quantidade excessiva de chamadas."

  );

  validarIntegridade(

    contextualizacao.resultado,

    analise

  );

  if (contextualizacao.contextualizada) {

    assert.equal(chamadasGemini, 1);

    assert.equal(

      contextualizacao.origem,

      "gemini_contextualizada"

    );

    assert.ok(

      [

        "executiva",

        "operacional",

        "priorizacao"

      ].includes(
        contextualizacao.abordagem
      )

    );

    console.log(
      "\nSeleção realizada pela Gemini:"
    );

    console.log(

      JSON.stringify(

        contextualizacao.selecao,

        null,

        2

      )

    );

  } else {

    assert.equal(

      contextualizacao.origem,

      "motor_analitico"

    );

    assert.equal(

      contextualizacao.resultado,

      analiseOriginal,

      "O fallback não preservou a análise."

    );

    console.warn(

      "Contextualização indisponível:",

      contextualizacao.motivo

    );

    console.log(
      "Fallback: APROVADO"
    );
  }

  // ======================================
  // ETAPA 5 - EXIBIR RESPOSTA FINAL
  // ======================================

  console.log("\n================================");

  console.log("RESPOSTA FINAL");

  console.log("================================\n");

  console.log(
    contextualizacao.resultado
  );

  // ======================================
  // RESULTADO DO TESTE
  // ======================================

  console.log("\n================================");

  console.log("RESULTADO FINAL DO TESTE");

  console.log("================================");

  console.log(

    "Origem da análise:",

    contextualizacao.origem

  );

  console.log(

    "Contextualizada:",

    contextualizacao.contextualizada

  );

  console.log(

    "Abordagem:",

    contextualizacao.abordagem || "Não aplicada"

  );

  console.log(

    "Chamadas à função Gemini:",

    chamadasGemini

  );

  console.log(
    "Integridade dos dados: APROVADA"
  );

  if (contextualizacao.contextualizada) {

    console.log(
      "STATUS: APROVADO"
    );

    process.exitCode = 0;

  } else {

    console.log(
      "STATUS: CONTEXTUALIZAÇÃO PENDENTE"
    );

    console.log(

      "Motivo:",

      contextualizacao.motivo

    );

    console.log(
      "O assistente permaneceu operacional."
    );

    process.exitCode = 2;
  }

  console.log("\nTESTE FINALIZADO!");
}

executarTeste().catch(erro => {

  console.error(
    "\nSTATUS: REPROVADO"
  );

  console.error(
    "ERRO:",
    erro.message
  );

  process.exitCode = 1;
});
