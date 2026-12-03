
require("dotenv").config();

const assert = require("node:assert/strict");

const {

  listarConsultasAutorizadas,
  obterConsultaCatalogo

} = require("./catalogo-metabase");

const {

  obterPergunta,
  executarPergunta,
  executarConsultaCatalogo,
  normalizarResultado,
  obterLinkDashboard

} = require("./metabase");

// ========================================
// TESTE DO CATÁLOGO
// ========================================

async function testarCatalogo() {

  const consultas =
    listarConsultasAutorizadas();

  assert.equal(consultas.length, 6);

  assert.deepEqual(

    consultas.map(item => item.id)
      .sort((a, b) => a - b),

    [40, 41, 42, 43, 44, 45]

  );

  console.table(

    consultas.map(consulta => ({

      chave: consulta.chave,
      id: consulta.id,
      categoria: consulta.categoria,
      tipo: consulta.tipo

    }))

  );
}

// ========================================
// VALIDAR METADADOS
// ========================================

async function testarMetadados() {

  const consultas =
    listarConsultasAutorizadas();

  const resultados = [];

  for (const consulta of consultas) {

    const pergunta = await obterPergunta(
      consulta.id
    );

    assert.equal(pergunta.id, consulta.id);

    assert.equal(
      pergunta.database_id,
      consulta.bancoId
    );

    resultados.push({

      id: pergunta.id,
      nome: pergunta.name,
      banco: pergunta.database_id,
      visualizacao: pergunta.display

    });
  }

  console.table(resultados);
}

// ========================================
// EXECUTAR CONSULTA REAL
// ========================================

async function testarConsulta(chave) {

  const configuracao =
    obterConsultaCatalogo(chave);

  const resultado =
    await executarConsultaCatalogo(chave);

  assert.equal(resultado.sucesso, true);

  assert.equal(
    resultado.perguntaId,
    configuracao.id
  );

  assert.equal(resultado.fonte, "metabase");

  assert.ok(
    resultado.colunas.length > 0,
    "Consulta sem colunas."
  );

  assert.ok(
    resultado.totalRegistros > 0,
    "Consulta sem registros."
  );

  assert.equal(

    resultado.totalRegistros,
    resultado.registros.length

  );

  if (configuracao.tipo === "indicador") {

    assert.equal(

      resultado.totalRegistros,
      1,
      "O KPI deveria retornar uma linha."

    );

    assert.equal(

      resultado.colunas.length,
      1,
      "O KPI deveria retornar uma coluna."

    );
  }

  console.log({

    nome: resultado.nome,
    perguntaId: resultado.perguntaId,
    fonte: resultado.fonte,
    categoria: resultado.categoria,
    totalRegistros: resultado.totalRegistros,
    tempoExecucaoMs: resultado.tempoExecucaoMs,
    link: resultado.link

  });

  console.log("\nCOLUNAS:");

  console.table(resultado.colunas);

  console.log("\nREGISTROS:");

  console.table(

    resultado.registros.slice(0, 20)

  );

  if (resultado.totalRegistros > 20) {

    console.log(
      "Exibindo somente os primeiros 20 registros."
    );
  }

  if (chave === "renovacoes_regiao") {

    console.log("\nJSON PARA VALIDAÇÃO:");

    console.log(

      JSON.stringify(
        resultado.registros.slice(0, 20),
        null,
        2
      )

    );
  }
}

// ========================================
// TESTAR BLOQUEIO DE CONSULTAS
// ========================================

async function testarConsultasNaoAutorizadas() {

  await assert.rejects(

    () => executarPergunta(1),
    /não autorizada/

  );

  await assert.rejects(

    () => executarPergunta(999),
    /não autorizada/

  );

  await assert.rejects(

    () => executarPergunta("40"),
    /inválido/

  );

  await assert.rejects(

    () => executarConsultaCatalogo("clientes"),
    /não autorizada/

  );

  await assert.rejects(

    () => executarConsultaCatalogo("constructor"),
    /não autorizada/

  );

  console.log(
    "Consultas não autorizadas bloqueadas corretamente."
  );
}

// ========================================
// TESTAR NORMALIZAÇÃO
// ========================================

async function testarNormalizacao() {

  const respostaSimulada = {

    status: "completed",

    data: {

      cols: [

        {
          name: "regiao",
          base_type: "type/Text"
        },

        {
          name: "meta",
          base_type: "type/Integer"
        },

        {
          name: "realizado",
          base_type: "type/Integer"
        }

      ],

      rows: [

        ["Sul", 106, 9],
        ["Nordeste", 138, 6]

      ]

    }
  };

  const resultado =
    normalizarResultado(respostaSimulada);

  assert.equal(resultado.totalRegistros, 2);

  assert.deepEqual(

    resultado.registros[0],

    {
      regiao: "Sul",
      meta: 106,
      realizado: 9
    }

  );

  assert.throws(

    () => normalizarResultado(null),
    /inválido/

  );

  assert.throws(

    () => normalizarResultado({

      status: "failed"

    }),

    /não concluiu/

  );

  console.table(resultado.registros);

  console.log(
    "Normalização e tratamento de erros aprovados."
  );
}

// ========================================
// TESTAR LINK DO DASHBOARD
// ========================================

async function testarLinkDashboard() {

  const link = obterLinkDashboard();

  assert.equal(

    link,
    "http://127.0.0.1:3000/dashboard/2"

  );

  console.log(link);
}

// ========================================
// EXECUTAR TESTES
// ========================================

async function executarTestes() {

  const testes = [

    {
      nome: "Catálogo de consultas autorizadas",
      executar: testarCatalogo
    },

    {
      nome: "Validação dos metadados",
      executar: testarMetadados
    },

    {
      nome: "Metas e renovações por região",
      executar: () =>
        testarConsulta("renovacoes_regiao")
    },

    {
      nome: "Total de contratos renovados",
      executar: () =>
        testarConsulta("contratos_renovados")
    },

    {
      nome: "Receita anual renovada",
      executar: () =>
        testarConsulta("receita_renovada")
    },

    {
      nome: "Taxa de renovação",
      executar: () =>
        testarConsulta("taxa_renovacao")
    },

    {
      nome: "Conversão comercial",
      executar: () =>
        testarConsulta("conversao_comercial")
    },

    {
      nome: "Participação dos professores",
      executar: () =>
        testarConsulta("participacao_professores")
    },

    {
      nome: "Bloqueio de consultas não autorizadas",
      executar: testarConsultasNaoAutorizadas
    },

    {
      nome: "Normalização dos resultados",
      executar: testarNormalizacao
    },

    {
      nome: "Link do dashboard",
      executar: testarLinkDashboard
    }

  ];

  let aprovados = 0;
  let reprovados = 0;

  console.log("================================");
  console.log("TESTE DE CONSULTAS DO METABASE");
  console.log("================================");
  console.log("Metabase: REAL");
  console.log("PostgreSQL: REAL");
  console.log("Gemini API: NÃO UTILIZADA");
  console.log("Google Apps Script: NÃO UTILIZADO");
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

  console.log("\n================================");
  console.log("RESULTADO FINAL DOS TESTES");
  console.log("================================");

  console.log(
    "Total de testes:", testes.length
  );

  console.log(
    "Testes aprovados:", aprovados
  );

  console.log(
    "Testes reprovados:", reprovados
  );

  console.log(

    "Taxa de aprovação:",

    ((aprovados / testes.length) * 100)
      .toFixed(2) + "%"

  );

  console.log("\nTESTES FINALIZADOS!");

  process.exitCode = reprovados > 0 ? 1 : 0;
}

executarTestes().catch(erro => {

  console.error(
    "ERRO FATAL:", erro.message
  );

  process.exitCode = 1;

});
