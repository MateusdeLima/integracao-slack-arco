require("dotenv").config();

const assert = require("node:assert/strict");

const {
  consultarStatusSincronizacao,
  consultarHistoricoSincronizacao,
  simularSincronizacao,
  formatarRelatorioSincronizacao
} = require("./sincronizacao");

// ========================================
// CONFIGURAÇÃO
// ========================================

const CONFIG = Object.freeze({

  versaoMotor: "1.2",

  perguntaId: 40,

  metaEsperada: 604,

  realizadoEsperado: 40,

  atingimentoEsperado: 6.62,

  gapEsperado: 564,

  totalRegioes: 5,

  correcoesEsperadas: 5,

  timeoutMs: 60000
});

const REFERENCIA = Object.freeze({

  "Sul": {
    meta: 106,
    realizado: 9
  },

  "Centro-Oeste": {
    meta: 132,
    realizado: 10
  },

  "Sudeste": {
    meta: 110,
    realizado: 8
  },

  "Norte": {
    meta: 118,
    realizado: 7
  },

  "Nordeste": {
    meta: 138,
    realizado: 6
  }
});

// ========================================
// CONTROLE DOS TESTES
// ========================================

let aprovados = 0;

const inicio = Date.now();

async function testar(nome, funcao) {

  await funcao();

  aprovados++;

  console.log(
    "APROVADO: " + nome
  );
}

// ========================================
// CONSULTAR BASE PRINCIPAL
// ========================================

async function consultarResumoPerformance() {

  const resposta = await fetch(

    process.env.APPS_SCRIPT_URL,

    {
      method: "POST",

      headers: {
        "Content-Type": "application/json"
      },

      body: JSON.stringify({

        apiKey:
          process.env.APPS_SCRIPT_API_KEY,

        comando: "/performance",

        consulta: "resumo"
      }),

      redirect: "follow",

      signal: AbortSignal.timeout(
        CONFIG.timeoutMs
      )
    }
  );

  assert.equal(
    resposta.ok,
    true,
    "Falha HTTP na consulta de performance."
  );

  const dados = await resposta.json();

  assert.equal(
    dados.sucesso,
    true,
    "Consulta de performance rejeitada."
  );

  assert.equal(
    dados.versao,
    "2.0"
  );

  assert.equal(
    dados.tipo,
    "resumo"
  );

  assert.ok(
    dados.dados
  );

  return dados.dados;
}

// ========================================
// VALIDAR INDICADORES DE REFERÊNCIA
// ========================================

function validarIndicadores(dados) {

  assert.equal(
    dados.metaTotal,
    CONFIG.metaEsperada
  );

  assert.equal(
    dados.realizadoTotal,
    CONFIG.realizadoEsperado
  );

  assert.equal(
    dados.atingimento,
    CONFIG.atingimentoEsperado
  );

  assert.equal(
    dados.gap,
    CONFIG.gapEsperado
  );

  assert.equal(
    dados.totalRegioes,
    CONFIG.totalRegioes
  );
}

// ========================================
// EXECUTAR DRY RUN
// ========================================

async function executarTestes() {

  console.log(
    "===== DRY RUN DE PRODUÇÃO V1.2 ====="
  );

  console.log(
    "MODO: SIMULAÇÃO CONTROLADA"
  );

  console.log(
    "FONTE ESPERADA: METABASE"
  );

  let statusAntes;

  let resumoAntes;

  let historicoAntes;

  let simulacao;

  let historicoDepois;

  // ======================================
  // 1. STATUS INICIAL
  // ======================================

  await testar(
    "Status remoto disponível",
    async () => {

      statusAntes =
        await consultarStatusSincronizacao();

      assert.equal(
        statusAntes.sucesso,
        true
      );
    }
  );

  // ======================================
  // 2. VERSÃO DO MOTOR
  // ======================================

  await testar(
    "Motor de produção V1.2 confirmado",
    () => {

      assert.equal(
        statusAntes.versao,
        CONFIG.versaoMotor
      );
    }
  );

  // ======================================
  // 3. BLOQUEIO INICIAL
  // ======================================

  await testar(
    "Escrita inicialmente bloqueada",
    () => {

      assert.equal(
        statusAntes.escritaHabilitada,
        false
      );
    }
  );

  // ======================================
  // 4. CONSULTAR BASE PRINCIPAL
  // ======================================

  await testar(
    "Base principal consultada",
    async () => {

      resumoAntes =
        await consultarResumoPerformance();

      assert.ok(resumoAntes);
    }
  );

  // ======================================
  // 5. INDICADORES INICIAIS
  // ======================================

  await testar(
    "Indicadores originais confirmados",
    () => {

      validarIndicadores(
        resumoAntes
      );
    }
  );

  // ======================================
  // 6. HISTÓRICO INICIAL
  // ======================================

  await testar(
    "Histórico inicial consultado",
    async () => {

      historicoAntes =
        await consultarHistoricoSincronizacao(
          10
        );

      assert.equal(
        historicoAntes.sucesso,
        true
      );

      assert.ok(
        Array.isArray(
          historicoAntes.historico
        )
      );
    }
  );

  // ======================================
  // 7. EXECUTAR SIMULAÇÃO REAL
  // ======================================

  await testar(
    "Simulação real concluída",
    async () => {

      simulacao =
        await simularSincronizacao();

      assert.equal(
        simulacao.sucesso,
        true,
        simulacao.mensagem ||
          simulacao.erro ||
          "Simulação rejeitada."
      );
    }
  );

  // ======================================
  // 8. FONTE E PERGUNTA
  // ======================================

  await testar(
    "Fonte Metabase e pergunta 40 confirmadas",
    () => {

      assert.equal(
        simulacao.fonte,
        "Metabase"
      );

      assert.equal(
        simulacao.perguntaId,
        CONFIG.perguntaId
      );
    }
  );

  // ======================================
  // 9. MODO DE EXECUÇÃO
  // ======================================

  await testar(
    "Modo de simulação confirmado",
    () => {

      assert.equal(
        simulacao.modo,
        "simular"
      );

      assert.equal(
        simulacao.status,
        "SIMULADO"
      );
    }
  );

  // ======================================
  // 10. REGISTROS EXTRAÍDOS
  // ======================================

  await testar(
    "Cinco registros reais extraídos",
    () => {

      assert.equal(
        simulacao.registrosExtraidos,
        CONFIG.totalRegioes
      );
    }
  );

  // ======================================
  // 11. NENHUMA ATUALIZAÇÃO
  // ======================================

  await testar(
    "Nenhum registro principal atualizado",
    () => {

      assert.equal(
        simulacao.registrosAtualizados,
        0
      );
    }
  );

  // ======================================
  // 12. TOTAIS DO METABASE
  // ======================================

  await testar(
    "Totais do Metabase preservados",
    () => {

      assert.equal(
        simulacao.metaTotal,
        CONFIG.metaEsperada
      );

      assert.equal(
        simulacao.realizadoTotal,
        CONFIG.realizadoEsperado
      );

      validarIndicadores(
        simulacao.extracao
      );
    }
  );

  // ======================================
  // 13. QUANTIDADE DE ALTERAÇÕES
  // ======================================

  await testar(
    "Cinco alterações identificadas",
    () => {

      assert.ok(
        Array.isArray(
          simulacao.alteracoes
        )
      );

      assert.equal(
        simulacao.alteracoes.length,
        CONFIG.correcoesEsperadas
      );
    }
  );

  // ======================================
  // 14. REGIÕES IDENTIFICADAS
  // ======================================

  await testar(
    "Todas as regiões identificadas",
    () => {

      const encontradas =
        simulacao.alteracoes.map(
          r => r.regiao
        ).sort();

      const esperadas =
        Object.keys(REFERENCIA).sort();

      assert.deepEqual(
        encontradas,
        esperadas
      );
    }
  );

  // ======================================
  // 15. METAS PRESERVADAS
  // ======================================

  await testar(
    "Nenhuma alteração de meta",
    () => {

      for (
        const r of simulacao.alteracoes
      ) {

        assert.equal(
          r.metaAnterior,
          REFERENCIA[r.regiao].meta
        );

        assert.equal(
          r.metaNova,
          r.metaAnterior
        );
      }
    }
  );

  // ======================================
  // 16. REALIZADOS PRESERVADOS
  // ======================================

  await testar(
    "Nenhuma alteração de realizado",
    () => {

      for (
        const r of simulacao.alteracoes
      ) {

        assert.equal(
          r.realizadoAnterior,
          REFERENCIA[r.regiao].realizado
        );

        assert.equal(
          r.realizadoNovo,
          r.realizadoAnterior
        );
      }
    }
  );

  // ======================================
  // 17. CORREÇÕES DE PERCENTUAL
  // ======================================

  await testar(
    "Cinco correções de percentual identificadas",
    () => {

      for (
        const r of simulacao.alteracoes
      ) {

        assert.equal(
          r.percentualAlterado,
          true
        );

        assert.equal(
          r.alterado,
          true
        );
      }
    }
  );

  // ======================================
  // 18. HISTÓRICO REGISTRADO
  // ======================================

  await testar(
    "Registro de histórico confirmado",
    () => {

      assert.equal(
        simulacao.historicoRegistrado,
        true
      );

      assert.ok(
        simulacao.idSincronizacao
      );
    }
  );

  // ======================================
  // 19. CONSULTAR HISTÓRICO FINAL
  // ======================================

  await testar(
    "Simulação localizada no histórico",
    async () => {

      historicoDepois =
        await consultarHistoricoSincronizacao(
          10
        );

      assert.equal(
        historicoDepois.sucesso,
        true
      );

      const localizado =
        historicoDepois.historico.some(
          registro =>
            Object.values(registro).includes(
              simulacao.idSincronizacao
            )
        );

      assert.equal(
        localizado,
        true,
        "Simulação não localizada no histórico."
      );
    }
  );

  // ======================================
  // 20. BASE PRINCIPAL PRESERVADA
  // ======================================

  await testar(
    "Indicadores da base principal preservados",
    async () => {

      const resumoDepois =
        await consultarResumoPerformance();

      validarIndicadores(
        resumoDepois
      );

      assert.deepEqual(
        resumoDepois,
        resumoAntes
      );
    }
  );

  // ======================================
  // 21. BLOQUEIO FINAL
  // ======================================

  await testar(
    "Escrita permanece bloqueada",
    async () => {

      const statusDepois =
        await consultarStatusSincronizacao();

      assert.equal(
        statusDepois.sucesso,
        true
      );

      assert.equal(
        statusDepois.escritaHabilitada,
        false
      );
    }
  );

  // ======================================
  // RELATÓRIO DE SINCRONIZAÇÃO
  // ======================================

  console.log(
    "\n===== RELATÓRIO DA SIMULAÇÃO ====="
  );

  console.log(
    formatarRelatorioSincronizacao(
      simulacao
    )
  );

  // ======================================
  // DETALHAMENTO DAS ALTERAÇÕES
  // ======================================

  console.log(
    "\n===== DETALHAMENTO ====="
  );

  console.table(

    simulacao.alteracoes.map(r => ({

      regiao: r.regiao,

      metaAnterior: r.metaAnterior,

      metaNova: r.metaNova,

      realizadoAnterior:
        r.realizadoAnterior,

      realizadoNovo:
        r.realizadoNovo,

      correcaoPercentual:
        r.percentualAlterado
    }))
  );

  // ======================================
  // RESULTADO FINAL
  // ======================================

  console.log(
    "\n===== RESULTADO FINAL ====="
  );

  console.log(
    "APROVADOS: " + aprovados
  );

  console.log(
    `RESULTADO: ${aprovados}/21`
  );

  console.log(
    "DURAÇÃO TOTAL: " +
    (Date.now() - inicio) +
    " ms"
  );

  console.log(
    "REGISTROS PRINCIPAIS ATUALIZADOS: " +
    simulacao.registrosAtualizados
  );

  console.log(
    "DRY RUN CONCLUÍDO COM SUCESSO!"
  );

  console.log(
    "BASE PRINCIPAL PRESERVADA!"
  );

  console.log(
    "ESCRITA PERMANECE BLOQUEADA!"
  );
}

// ========================================
// INICIAR
// ========================================

executarTestes().catch(erro => {

  console.error(
    "\n===== TESTE INTERROMPIDO ====="
  );

  console.error(
    "ERRO:",
    erro.message
  );

  console.error(
    `RESULTADO PARCIAL: ${aprovados}/21`
  );

  console.error(
    "NÃO HABILITE A ESCRITA."
  );

  process.exitCode = 1;
});