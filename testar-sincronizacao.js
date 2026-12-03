require("dotenv").config();

const assert = require("node:assert/strict");

const {
  validarConfiguracao,
  validarRegistros,
  consolidarRegistros,
  transformarDadosMetabase,
  extrairDadosMetabase,
  requisitarSincronizacao,
  consultarStatusSincronizacao,
  consultarHistoricoSincronizacao,
  simularSincronizacao,
  executarSincronizacao,
  formatarRelatorioSincronizacao
} = require("./sincronizacao");

const {
  consultarPerformance
} = require("./performance");

// ========================================
// CONTROLE DOS TESTES
// ========================================

let aprovados = 0;
let reprovados = 0;

const inicio = Date.now();

let extracaoReal = null;
let snapshotOriginal = null;
let idUltimaSimulacao = null;

// ========================================
// DADOS FICTÍCIOS PARA TESTES LOCAIS
// ========================================

const registrosTeste = [
  {
    regiao: "Centro-Oeste",
    meta: 132,
    realizado: 10
  },
  {
    regiao: "Nordeste",
    meta: 138,
    realizado: 6
  },
  {
    regiao: "Norte",
    meta: 118,
    realizado: 7
  },
  {
    regiao: "Sudeste",
    meta: 110,
    realizado: 8
  },
  {
    regiao: "Sul",
    meta: 106,
    realizado: 9
  }
];

function copiarRegistros() {
  return registrosTeste.map(
    r => ({ ...r })
  );
}

// ========================================
// FUNÇÕES AUXILIARES
// ========================================

async function executarTeste(nome, funcao) {

  console.log("\nTESTE: " + nome);

  try {

    await funcao();

    aprovados++;

    console.log("STATUS: APROVADO");

  } catch (erro) {

    reprovados++;

    console.error("STATUS: REPROVADO");

    console.error(
      "Motivo: " + erro.message
    );
  }

  console.log(
    "--------------------------------"
  );
}

function gerarRespostaMetabaseSimulada() {

  return {
    sucesso: true,

    perguntaId: 40,

    colunas: [
      {
        nome: "regiao",
        exibicao: "Regiao"
      },
      {
        nome: "sum",
        exibicao: "Soma de Meta"
      },
      {
        nome: "sum_2",
        exibicao: "Soma de Realizado"
      }
    ],

    registros: registrosTeste.map(r => ({
      regiao: r.regiao,
      sum: r.meta,
      sum_2: r.realizado
    }))
  };
}

async function obterSnapshotPrincipal() {

  const resposta =
    await consultarPerformance("resumo");

  assert.equal(
    resposta.sucesso,
    true
  );

  assert.ok(
    Array.isArray(resposta.dados.regioes)
  );

  return validarRegistros(
    resposta.dados.regioes.map(r => ({
      regiao: r.regiao,
      meta: r.meta,
      realizado: r.realizado
    }))
  );
}

async function verificarBasePreservada() {

  assert.ok(
    snapshotOriginal,
    "Snapshot original não disponível."
  );

  const atual =
    await obterSnapshotPrincipal();

  assert.deepEqual(
    atual,
    snapshotOriginal,
    "A base principal foi modificada."
  );
}

// ========================================
// EXECUÇÃO PRINCIPAL
// ========================================

async function main() {

  console.log("================================");
  console.log("TESTES DE SINCRONIZAÇÃO V1.1");
  console.log("================================");

  console.log("Metabase: REAL + SIMULAÇÕES");
  console.log("Apps Script: REAL");
  console.log("Gemini API: NÃO UTILIZADA");
  console.log("Escrita na base principal: DEVE ESTAR BLOQUEADA");
  console.log("Identificação de origem: HABILITADA");

  // ======================================
  // TESTE 1
  // ======================================

  await executarTeste(
    "Configuração das variáveis de ambiente",
    () => {

      assert.equal(
        validarConfiguracao(),
        true
      );
    }
  );

  // ======================================
  // TESTE 2
  // ======================================

  await executarTeste(
    "Registros válidos",
    () => {

      const resultado =
        validarRegistros(registrosTeste);

      assert.equal(resultado.length, 5);

      assert.deepEqual(
        resultado,
        registrosTeste
      );
    }
  );

  // ======================================
  // TESTE 3
  // ======================================

  await executarTeste(
    "Região ausente",
    () => {

      assert.throws(
        () => validarRegistros(
          registrosTeste.slice(0, 4)
        ),
        /Esperados exatamente cinco registros/
      );
    }
  );

  // ======================================
  // TESTE 4
  // ======================================

  await executarTeste(
    "Região duplicada",
    () => {

      const dados = copiarRegistros();

      dados[1].regiao = dados[0].regiao;

      assert.throws(
        () => validarRegistros(dados),
        /Região duplicada/
      );
    }
  );

  // ======================================
  // TESTE 5
  // ======================================

  await executarTeste(
    "Região desconhecida",
    () => {

      const dados = copiarRegistros();

      dados[0].regiao = "Inexistente";

      assert.throws(
        () => validarRegistros(dados),
        /Região não autorizada/
      );
    }
  );

  // ======================================
  // TESTE 6
  // ======================================

  await executarTeste(
    "Meta inválida",
    () => {

      const dados = copiarRegistros();

      dados[0].meta = 0;

      assert.throws(
        () => validarRegistros(dados),
        /Meta inválida/
      );
    }
  );

  // ======================================
  // TESTE 7
  // ======================================

  await executarTeste(
    "Realizado negativo",
    () => {

      const dados = copiarRegistros();

      dados[0].realizado = -1;

      assert.throws(
        () => validarRegistros(dados),
        /Realizado inválido/
      );
    }
  );

  // ======================================
  // TESTE 8
  // ======================================

  await executarTeste(
    "Valor numérico em formato texto",
    () => {

      const dados = copiarRegistros();

      dados[0].meta = String(dados[0].meta);

      assert.throws(
        () => validarRegistros(dados),
        /Meta inválida/
      );
    }
  );

  // ======================================
  // TESTE 9
  // ======================================

  await executarTeste(
    "Meta superada",
    () => {

      const dados = copiarRegistros();

      dados[0].meta = 100;
      dados[0].realizado = 120;

      const resultado =
        validarRegistros(dados);

      const regiao = resultado.find(
        r => r.regiao === "Centro-Oeste"
      );

      assert.equal(regiao.realizado, 120);
      assert.equal(regiao.meta, 100);
    }
  );

  // ======================================
  // TESTE 10
  // ======================================

  await executarTeste(
    "Consolidação dos indicadores",
    () => {

      const resultado =
        consolidarRegistros(registrosTeste);

      assert.equal(resultado.totalRegioes, 5);
      assert.equal(resultado.metaTotal, 604);
      assert.equal(resultado.realizadoTotal, 40);
      assert.equal(resultado.atingimento, 6.62);
      assert.equal(resultado.gap, 564);

      console.log(resultado);
    }
  );

  // ======================================
  // TESTE 11
  // ======================================

  await executarTeste(
    "Transformação dos dados do Metabase",
    () => {

      const resultado =
        transformarDadosMetabase(
          gerarRespostaMetabaseSimulada()
        );

      assert.deepEqual(
        resultado,
        validarRegistros(registrosTeste)
      );
    }
  );

  // ======================================
  // TESTE 12
  // ======================================

  await executarTeste(
    "Bloqueio de pergunta não autorizada",
    () => {

      const resposta =
        gerarRespostaMetabaseSimulada();

      resposta.perguntaId = 41;

      assert.throws(
        () => transformarDadosMetabase(
          resposta
        ),
        /Pergunta do Metabase não autorizada/
      );
    }
  );

  // ======================================
  // TESTE 13
  // ======================================

  await executarTeste(
    "Bloqueio de estrutura inesperada",
    () => {

      const resposta =
        gerarRespostaMetabaseSimulada();

      resposta.colunas[1].nome =
        "coluna_invalida";

      assert.throws(
        () => transformarDadosMetabase(
          resposta
        ),
        /Colunas inesperadas/
      );
    }
  );

  // ======================================
  // TESTE 14
  // ======================================

  await executarTeste(
    "Extração real do Metabase",
    async () => {

      extracaoReal =
        await extrairDadosMetabase();

      assert.equal(
        extracaoReal.sucesso,
        true
      );

      assert.equal(
        extracaoReal.registros.length,
        5
      );

      assert.equal(
        extracaoReal.perguntaId,
        40
      );

      assert.equal(
        extracaoReal.fonte,
        "Metabase"
      );

      console.table(
        extracaoReal.registros
      );

      console.log(
        extracaoReal.indicadores
      );

      console.log(
        "Fonte identificada: " +
        extracaoReal.fonte
      );
    }
  );

  // ======================================
  // TESTE 15
  // ======================================

  let ambienteSeguro = false;

  await executarTeste(
    "Status real e segurança da escrita",
    async () => {

      const status =
        await consultarStatusSincronizacao();

      assert.equal(
        status.sucesso,
        true,
        JSON.stringify(status)
      );

      assert.equal(
        status.versao,
        "1.1",
        "A API de sincronização precisa estar na versão 1.1."
      );

      assert.equal(
        status.escritaHabilitada,
        false,
        "A escrita precisa estar desabilitada."
      );

      snapshotOriginal =
        await obterSnapshotPrincipal();

      ambienteSeguro = true;

      console.log(
        JSON.stringify(status, null, 2)
      );
    }
  );

  // Interromper se o ambiente estiver inseguro.

  if (!ambienteSeguro) {

    throw new Error(
      "Ambiente inseguro ou versão incompatível. " +
      "Testes externos interrompidos."
    );
  }

  // ======================================
  // TESTE 16
  // ======================================

  await executarTeste(
    "Simulação real com dados do Metabase",
    async () => {

      const resposta =
        await simularSincronizacao();

      assert.equal(
        resposta.sucesso,
        true,
        JSON.stringify(resposta)
      );

      assert.equal(
        resposta.status,
        "SIMULADO"
      );

      assert.equal(
        resposta.fonte,
        "Metabase"
      );

      assert.equal(
        resposta.registrosExtraidos,
        5
      );

      assert.equal(
        resposta.registrosAtualizados,
        0
      );

      assert.equal(
        resposta.historicoRegistrado,
        true
      );

      assert.equal(
        resposta.metaTotal,
        resposta.extracao.metaTotal
      );

      assert.equal(
        resposta.realizadoTotal,
        resposta.extracao.realizadoTotal
      );

      console.log(
        formatarRelatorioSincronizacao(
          resposta
        )
      );

      await verificarBasePreservada();
    }
  );

  // ======================================
  // TESTE 17
  // ======================================

  await executarTeste(
    "Simulação externa com cinco alterações",
    async () => {

      const simulados =
        snapshotOriginal.map(r => ({
          ...r,
          realizado: r.realizado + 5
        }));

      const resposta =
        await requisitarSincronizacao(
          "simular",
          {
            fonte: "Simulacao",

            registros: simulados,

            dataExtracao:
              new Date().toISOString()
          }
        );

      assert.equal(
        resposta.sucesso,
        true,
        JSON.stringify(resposta)
      );

      assert.equal(
        resposta.status,
        "SIMULADO"
      );

      assert.equal(
        resposta.fonte,
        "Simulacao"
      );

      assert.equal(
        resposta.alteracoes.length,
        5
      );

      assert.equal(
        resposta.registrosAtualizados,
        0
      );

      assert.equal(
        resposta.historicoRegistrado,
        true
      );

      assert.ok(
        resposta.alteracoes.every(
          r => r.diferencaRealizado === 5
        )
      );

      idUltimaSimulacao =
        resposta.idSincronizacao;

      console.log(
        formatarRelatorioSincronizacao(
          resposta
        )
      );

      console.table(
        resposta.alteracoes
      );

      await verificarBasePreservada();
    }
  );

  // ======================================
  // TESTE 18
  // ======================================

  await executarTeste(
    "Bloqueio de execução e origem no Node.js",
    async () => {

      // Bloquear execução de dados simulados.

      await assert.rejects(
        () => requisitarSincronizacao(
          "executar",
          {
            fonte: "Simulacao",
            registros: registrosTeste,
            dataExtracao:
              new Date().toISOString()
          }
        ),
        /dados simulados proibida/
      );

      console.log(
        "Execução de dados simulados: BLOQUEADA"
      );

      // Bloquear fonte ausente.

      await assert.rejects(
        () => requisitarSincronizacao(
          "simular",
          {
            registros: registrosTeste,
            dataExtracao:
              new Date().toISOString()
          }
        ),
        /Fonte de dados inválida/
      );

      console.log(
        "Fonte ausente: BLOQUEADA"
      );

      // Bloquear fonte desconhecida.

      await assert.rejects(
        () => requisitarSincronizacao(
          "simular",
          {
            fonte: "Desconhecida",
            registros: registrosTeste,
            dataExtracao:
              new Date().toISOString()
          }
        ),
        /Fonte de dados inválida/
      );

      console.log(
        "Fonte desconhecida: BLOQUEADA"
      );

      // Bloquear execução sem confirmação.

      await assert.rejects(
        () => executarSincronizacao(),
        /Confirmação explícita obrigatória/
      );

      console.log(
        "Execução sem confirmação: BLOQUEADA"
      );

      // Confirmar novamente o bloqueio no Apps Script.
      // Não chamar a função de escrita neste teste.

      const status =
        await consultarStatusSincronizacao();

      assert.equal(
        status.sucesso,
        true
      );

      assert.equal(
        status.escritaHabilitada,
        false
      );

      console.log(
        "Escrita no Apps Script: BLOQUEADA"
      );

      await verificarBasePreservada();

      console.log(
        "Todas as proteções foram validadas."
      );
    }
  );

  // ======================================
  // TESTE 19
  // ======================================

  await executarTeste(
    "Consulta real de histórico e origem",
    async () => {

      const resposta =
        await consultarHistoricoSincronizacao(5);

      assert.equal(
        resposta.sucesso,
        true,
        JSON.stringify(resposta)
      );

      assert.equal(
        resposta.versao,
        "1.1"
      );

      assert.ok(
        Array.isArray(resposta.historico)
      );

      assert.ok(
        resposta.historico.length > 0 &&
        resposta.historico.length <= 5
      );

      assert.ok(
        idUltimaSimulacao,
        "ID da simulação não disponível."
      );

      const registro =
        resposta.historico.find(
          r =>
            r.id_sincronizacao ===
            idUltimaSimulacao
        );

      assert.ok(
        registro,
        "Simulação não localizada no histórico."
      );

      assert.equal(
        registro.fonte,
        "Simulacao"
      );

      assert.equal(
        registro.status,
        "SIMULADO"
      );

      assert.equal(
        registro.registros_atualizados,
        0
      );

      console.table(
        resposta.historico.map(r => ({
          id: r.id_sincronizacao,

          fonte: r.fonte,

          status: r.status,

          modo: r.modo,

          extraidos: r.registros_extraidos,

          atualizados: r.registros_atualizados,

          meta: r.meta_total,

          realizado: r.realizado_total
        }))
      );
    }
  );

  // ======================================
  // TESTE 20
  // ======================================

  await executarTeste(
    "Preservação da base principal",
    async () => {

      await verificarBasePreservada();

      console.log(
        "Metas e realizados da base principal preservados."
      );

      console.table(
        snapshotOriginal
      );
    }
  );
}

// ========================================
// RESULTADO FINAL
// ========================================

main()
  .catch(erro => {

    console.error(
      "\nERRO CRÍTICO: " + erro.message
    );

    process.exitCode = 1;
  })
  .finally(() => {

    const total =
      aprovados + reprovados;

    const taxa = total > 0
      ? (aprovados / total * 100).toFixed(2)
      : "0.00";

    console.log("\n================================");

    console.log("RESULTADO FINAL DOS TESTES");

    console.log("================================");

    console.log(
      "Total planejado: 20"
    );

    console.log(
      "Total executado: " + total
    );

    console.log(
      "Aprovados: " + aprovados
    );

    console.log(
      "Reprovados: " + reprovados
    );

    console.log(
      "Não executados: " + (20 - total)
    );

    console.log(
      "Taxa de aprovação: " + taxa + "%"
    );

    console.log(
      "Duração: " +
      (Date.now() - inicio) +
      " ms"
    );

    if (
      reprovados > 0 ||
      total !== 20
    ) {
      process.exitCode = 1;
    }

    console.log(
      "\nTESTES FINALIZADOS!"
    );
  });