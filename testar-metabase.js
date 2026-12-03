
require("dotenv").config();

const assert = require("node:assert/strict");

const {

  verificarConexao,

  obterUsuarioAtual,

  listarBancos,

  listarPerguntas,

  listarColecoes,

  obterDashboard,

  obterVersao

} = require("./metabase");

// ========================================
// NORMALIZAR LISTAS
// ========================================

function normalizarLista(resposta) {

  if (Array.isArray(resposta)) {
    return resposta;
  }

  if (Array.isArray(resposta?.data)) {
    return resposta.data;
  }

  throw new Error(
    "Formato de lista não reconhecido."
  );
}

// ========================================
// TESTE 1 - CONEXÃO
// ========================================

async function testarConexao() {

  const resposta = await verificarConexao();

  console.log(resposta);

  assert.equal(resposta.status, "ok");
}

// ========================================
// TESTE 2 - AUTENTICAÇÃO
// ========================================

async function testarAutenticacao() {

  const usuario = await obterUsuarioAtual();

  assert.ok(usuario.id);

  console.log({

    id: usuario.id,

    autenticado: true,

    administrador: usuario.is_superuser

  });
}

// ========================================
// TESTE 3 - VERSÃO
// ========================================

async function testarVersao() {

  const versao = await obterVersao();

  if (!versao) {

    throw new Error(
      "Versão não disponibilizada pelo endpoint."
    );
  }

  console.log(
    JSON.stringify(versao, null, 2)
  );
}

// ========================================
// TESTE 4 - BANCOS DE DADOS
// ========================================

async function testarBancos() {

  const bancos = normalizarLista(
    await listarBancos()
  );

  console.table(

    bancos.map(banco => ({

      id: banco.id,

      nome: banco.name,

      engine: banco.engine

    }))

  );

  assert.ok(
    bancos.length > 0,
    "Nenhum banco disponível."
  );

  console.log(
    "Total de bancos:", bancos.length
  );
}

// ========================================
// TESTE 5 - COLEÇÕES
// ========================================

async function testarColecoes() {

  const colecoes = normalizarLista(
    await listarColecoes()
  );

  console.table(

    colecoes.map(colecao => ({

      id: colecao.id,

      nome: colecao.name,

      localizacao: colecao.location

    }))

  );

  console.log(
    "Total de coleções:", colecoes.length
  );
}

// ========================================
// TESTE 6 - PERGUNTAS SALVAS
// ========================================

async function testarPerguntas() {

  const perguntas = normalizarLista(
    await listarPerguntas()
  );

  console.table(

    perguntas.map(pergunta => ({

      id: pergunta.id,

      nome: pergunta.name,

      banco: pergunta.database_id,

      colecao: pergunta.collection_id,

      visualizacao: pergunta.display

    }))

  );

  console.log(
    "Total de perguntas:", perguntas.length
  );

  if (perguntas.length === 0) {

    console.log(
      "Nenhuma pergunta salva acessível."
    );
  }
}

// ========================================
// TESTE 7 - DASHBOARD
// ========================================

async function testarDashboard() {

  const id = Number(
    process.env.METABASE_DASHBOARD_ID
  );

  const dashboard =
    await obterDashboard(id);

  assert.equal(dashboard.id, id);

  const cards =

    dashboard.dashcards ||

    dashboard.ordered_cards ||

    [];

  console.log({

    id: dashboard.id,

    nome: dashboard.name,

    totalCards: cards.length

  });

  console.table(

    cards.map(item => ({

      dashboardCardId: item.id,

      perguntaId:

        item.card_id ||

        item.card?.id ||

        null,

      nome:

        item.card?.name ||

        "Card sem pergunta associada",

      visualizacao:

        item.card?.display ||

        "Não informado"

    }))

  );
}

// ========================================
// EXECUTAR TODOS OS TESTES
// ========================================

async function executarTestes() {

  const testes = [

    {
      nome: "Conexão com Metabase",
      executar: testarConexao
    },

    {
      nome: "Autenticação por API Key",
      executar: testarAutenticacao
    },

    {
      nome: "Versão do Metabase",
      executar: testarVersao
    },

    {
      nome: "Bancos de dados",
      executar: testarBancos
    },

    {
      nome: "Coleções",
      executar: testarColecoes
    },

    {
      nome: "Perguntas salvas",
      executar: testarPerguntas
    },

    {
      nome: "Dashboard de Performance",
      executar: testarDashboard
    }

  ];

  let aprovados = 0;

  let reprovados = 0;

  console.log("================================");
  console.log("TESTE DE INTEGRAÇÃO COM METABASE");
  console.log("================================");

  console.log(
    "Metabase:", process.env.METABASE_URL
  );

  console.log(
    "Dashboard ID:",
    process.env.METABASE_DASHBOARD_ID
  );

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

      console.error(
        "\nSTATUS: REPROVADO"
      );

      console.error(
        "Motivo:", erro.message
      );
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
