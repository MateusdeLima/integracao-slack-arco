
const assert = require("node:assert/strict");

const {
  consultarPerformance
} = require("./performance");

// ========================================
// VALIDAR ESTRUTURA DA RESPOSTA
// ========================================

function validarResposta(resposta, tipo) {

  assert.equal(
    resposta.sucesso,
    true,
    "A consulta não foi bem-sucedida."
  );

  assert.equal(
    resposta.versao,
    "2.0",
    "A API não está utilizando a versão 2.0."
  );

  assert.equal(
    resposta.tipo,
    tipo,
    "Tipo de consulta incorreto."
  );

  assert.ok(
    resposta.dados &&
    typeof resposta.dados === "object",
    "Dados estruturados não encontrados."
  );

  assert.equal(
    typeof resposta.resultado,
    "string",
    "Mensagem formatada não encontrada."
  );

  assert.ok(
    resposta.resultado.trim().length > 0,
    "Mensagem formatada vazia."
  );
}

// ========================================
// TESTE 1 - RESUMO GERAL
// ========================================

async function testarResumo() {

  const resposta =
    await consultarPerformance("resumo");

  validarResposta(resposta, "resumo");

  const dados = resposta.dados;

  assert.equal(dados.metaTotal, 604);
  assert.equal(dados.realizadoTotal, 40);
  assert.equal(dados.atingimento, 6.62);
  assert.equal(dados.gap, 564);

  assert.equal(dados.totalRegioes, 5);
  assert.equal(dados.totalRegioesCriticas, 5);

  assert.equal(dados.pendenciasRegionais, 564);
  assert.equal(dados.excedentesRegionais, 0);

  console.log(
    JSON.stringify({
      versao: resposta.versao,
      tipo: resposta.tipo,
      metaTotal: dados.metaTotal,
      realizadoTotal: dados.realizadoTotal,
      atingimento: dados.atingimento,
      gap: dados.gap,
      totalRegioes: dados.totalRegioes
    }, null, 2)
  );
}

// ========================================
// TESTE 2 - CONSULTA REGIONAL
// ========================================

async function testarRegiao() {

  const resposta =
    await consultarPerformance("regiao Sul");

  validarResposta(resposta, "regiao");

  const dados = resposta.dados;

  assert.equal(dados.regiao, "Sul");
  assert.equal(dados.meta, 106);
  assert.equal(dados.realizado, 9);
  assert.equal(dados.atingimento, 8.49);
  assert.equal(dados.gap, 97);
  assert.equal(dados.pendente, 97);
  assert.equal(dados.critica, true);
  assert.equal(dados.participacaoGap, 17.2);

  console.log(
    JSON.stringify(dados, null, 2)
  );
}

// ========================================
// TESTE 3 - REGIÕES CRÍTICAS
// ========================================

async function testarCriticos() {

  const resposta =
    await consultarPerformance("criticos");

  validarResposta(resposta, "criticos");

  const dados = resposta.dados;

  assert.equal(dados.limiteCriticidade, 80);
  assert.equal(dados.totalRegioes, 5);
  assert.equal(dados.totalRegioesCriticas, 5);

  assert.ok(Array.isArray(dados.regioes));

  assert.equal(dados.regioes.length, 5);

  assert.ok(
    dados.regioes.every(
      regiao => regiao.critica === true
    )
  );

  console.log(
    JSON.stringify({
      limiteCriticidade: dados.limiteCriticidade,
      totalRegioes: dados.totalRegioes,
      totalRegioesCriticas:
        dados.totalRegioesCriticas,
      regioes: dados.regioes.map(
        r => r.regiao
      )
    }, null, 2)
  );
}

// ========================================
// TESTE 4 - RANKINGS E INDICADORES
// ========================================

async function testarRankings() {

  const resposta =
    await consultarPerformance("resumo");

  validarResposta(resposta, "resumo");

  const dados = resposta.dados;

  assert.equal(
    dados.melhorRegiao.regiao,
    "Sul"
  );

  assert.equal(
    dados.menorAtingimento.regiao,
    "Nordeste"
  );

  assert.equal(
    dados.maiorGap.regiao,
    "Nordeste"
  );

  assert.equal(
    dados.maiorGap.gap,
    132
  );

  assert.equal(
    dados.maiorRealizado.regiao,
    "Centro-Oeste"
  );

  assert.deepEqual(
    dados.rankingAtingimento.map(
      r => r.regiao
    ),
    [
      "Sul",
      "Centro-Oeste",
      "Sudeste",
      "Norte",
      "Nordeste"
    ]
  );

  assert.deepEqual(
    dados.rankingGap.map(
      r => r.regiao
    ),
    [
      "Nordeste",
      "Centro-Oeste",
      "Norte",
      "Sudeste",
      "Sul"
    ]
  );

  console.table(
    dados.rankingAtingimento.map(
      (r, indice) => ({
        posicao: indice + 1,
        regiao: r.regiao,
        meta: r.meta,
        realizado: r.realizado,
        atingimento: r.atingimento + "%",
        gap: r.gap
      })
    )
  );
}

// ========================================
// TESTE 5 - CONSISTÊNCIA DOS DADOS
// ========================================

async function testarConsistencia() {

  const resposta =
    await consultarPerformance("resumo");

  validarResposta(resposta, "resumo");

  const dados = resposta.dados;

  const somaMetas = dados.regioes.reduce(
    (total, r) => total + r.meta, 0
  );

  const somaRealizados = dados.regioes.reduce(
    (total, r) => total + r.realizado, 0
  );

  const somaPendencias = dados.regioes.reduce(
    (total, r) => total + r.pendente, 0
  );

  const somaExcedentes = dados.regioes.reduce(
    (total, r) => total + r.excedente, 0
  );

  const somaParticipacoes = dados.regioes.reduce(
    (total, r) => total + r.participacaoGap, 0
  );

  const atingimentoCalculado = Number(
    ((somaRealizados / somaMetas) * 100)
      .toFixed(2)
  );

  assert.equal(somaMetas, dados.metaTotal);

  assert.equal(
    somaRealizados,
    dados.realizadoTotal
  );

  assert.equal(
    somaPendencias,
    dados.pendenciasRegionais
  );

  assert.equal(
    somaExcedentes,
    dados.excedentesRegionais
  );

  assert.equal(
    somaMetas - somaRealizados,
    dados.gap
  );

  assert.equal(
    somaPendencias - somaExcedentes,
    dados.gap
  );

  assert.equal(
    atingimentoCalculado,
    dados.atingimento
  );

  assert.ok(
    Math.abs(somaParticipacoes - 100) < 0.1,
    "Participações no gap inconsistentes."
  );

  console.log(
    JSON.stringify({
      somaMetas,
      somaRealizados,
      somaPendencias,
      somaExcedentes,
      somaParticipacoes: Number(
        somaParticipacoes.toFixed(2)
      ),
      atingimentoCalculado,
      consistencia: true
    }, null, 2)
  );
}

// ========================================
// TESTE 6 - REGIÃO INEXISTENTE
// ========================================

async function testarRegiaoInexistente() {

  await assert.rejects(
    () => consultarPerformance(
      "regiao Inexistente"
    ),
    /Região não encontrada/i
  );

  console.log(
    "Erro de região inexistente tratado corretamente."
  );
}

// ========================================
// EXECUTAR TODOS OS TESTES
// ========================================

async function executarTestes() {

  const testes = [
    {
      nome: "Resumo geral",
      executar: testarResumo
    },
    {
      nome: "Consulta regional",
      executar: testarRegiao
    },
    {
      nome: "Regiões críticas",
      executar: testarCriticos
    },
    {
      nome: "Rankings e indicadores",
      executar: testarRankings
    },
    {
      nome: "Consistência dos dados",
      executar: testarConsistencia
    },
    {
      nome: "Região inexistente",
      executar: testarRegiaoInexistente
    }
  ];

  let aprovados = 0;
  let reprovados = 0;

  console.log("================================");
  console.log("TESTE DE INTEGRAÇÃO - API V2.0");
  console.log("================================");
  console.log("Google Apps Script: REAL");
  console.log("Gemini API: NÃO UTILIZADA");
  console.log("================================");

  for (const teste of testes) {

    console.log("\nTESTE:", teste.nome);

    try {

      await teste.executar();

      aprovados++;

      console.log("\nSTATUS: APROVADO");

    } catch (erro) {

      reprovados++;

      console.error("\nSTATUS: REPROVADO");
      console.error("Motivo:", erro.message);

    }

    console.log("--------------------------------");
  }

  const taxaAprovacao =
    (aprovados / testes.length) * 100;

  console.log("\n================================");
  console.log("RESULTADO FINAL DOS TESTES");
  console.log("================================");

  console.log("Total de testes:", testes.length);
  console.log("Testes aprovados:", aprovados);
  console.log("Testes reprovados:", reprovados);

  console.log(
    "Taxa de aprovação:",
    taxaAprovacao.toFixed(2) + "%"
  );

  console.log("\nTESTES FINALIZADOS!");

  process.exitCode = reprovados > 0 ? 1 : 0;
}

executarTestes().catch(erro => {
  console.error("ERRO FATAL:", erro.message);
  process.exitCode = 1;
});
