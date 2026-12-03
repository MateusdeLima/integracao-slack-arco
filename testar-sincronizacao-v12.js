const assert = require("node:assert/strict");

const s = require("./sincronizacao");

// ========================================
// DADOS DE REFERÊNCIA
// ========================================

const registros = [
  {
    regiao: "Sul",
    meta: 106,
    realizado: 9
  },
  {
    regiao: "Centro-Oeste",
    meta: 132,
    realizado: 10
  },
  {
    regiao: "Sudeste",
    meta: 110,
    realizado: 8
  },
  {
    regiao: "Norte",
    meta: 118,
    realizado: 7
  },
  {
    regiao: "Nordeste",
    meta: 138,
    realizado: 6
  }
];

const payload = {
  fonte: "Metabase",
  registros
};

// ========================================
// RELATÓRIO FICTÍCIO PARA TESTES LOCAIS
// ========================================

const relatorio = {

  sucesso: true,

  versao: "1.2",

  modo: "simular",

  fonte: "Metabase",

  idSincronizacao: "teste-local",

  registrosExtraidos: 5,

  registrosAtualizados: 0,

  metaTotal: 604,

  realizadoTotal: 40,

  historicoRegistrado: true,

  status: "SIMULADO",

  alteracoes: registros.map(r => ({

    regiao: r.regiao,

    metaAnterior: r.meta,

    metaNova: r.meta,

    realizadoAnterior: r.realizado,

    realizadoNovo: r.realizado,

    percentualAlterado: true,

    alterado: true
  }))
};

// ========================================
// EXECUTAR TESTES
// ========================================

async function main() {

  let n = 0;

  async function teste(nome, fn) {

    await fn();

    n++;

    console.log(
      "APROVADO: " + nome
    );
  }

  console.log(
    "===== TESTES DE SINCRONIZAÇÃO V1.2 ====="
  );

  // ======================================
  // 1. VERSIONAMENTO
  // ======================================

  await teste(
    "Versão local e remota esperada",
    () => {

      assert.equal(
        s.CONFIG_SINCRONIZACAO.versao,
        "1.2"
      );

      assert.equal(
        s.CONFIG_SINCRONIZACAO.versaoMotor,
        "1.2"
      );
    }
  );

  // ======================================
  // 2. CONSOLIDAÇÃO
  // ======================================

  await teste(
    "Totais locais",
    () => {

      assert.deepEqual(
        s.consolidarRegistros(registros),
        {
          totalRegioes: 5,
          metaTotal: 604,
          realizadoTotal: 40,
          atingimento: 6.62,
          gap: 564
        }
      );
    }
  );

  // ======================================
  // 3. VERSÃO INCOMPATÍVEL
  // ======================================

  await teste(
    "Versão antiga rejeitada",
    () => {

      assert.throws(
        () => s.validarRespostaSincronizacao(
          "status",
          {
            sucesso: true,
            versao: "1.1",
            escritaHabilitada: false
          }
        ),
        /Versão remota/
      );
    }
  );

  // ======================================
  // 4. STATUS MALFORMADO
  // ======================================

  await teste(
    "Status malformado rejeitado",
    () => {

      assert.throws(
        () => s.validarRespostaSincronizacao(
          "status",
          {
            sucesso: true,
            versao: "1.2",
            escritaHabilitada: "false"
          }
        ),
        /Status inválido/
      );
    }
  );

  // ======================================
  // 5. HISTÓRICO MALFORMADO
  // ======================================

  await teste(
    "Histórico malformado rejeitado",
    () => {

      assert.throws(
        () => s.validarRespostaSincronizacao(
          "historico",
          {
            sucesso: true,
            versao: "1.2",
            historico: null
          }
        ),
        /Histórico inválido/
      );
    }
  );

  // ======================================
  // 6. RELATÓRIO VÁLIDO
  // ======================================

  await teste(
    "Relatório simulado válido",
    () => {

      assert.equal(
        s.validarRespostaSincronizacao(
          "simular",
          relatorio,
          payload
        ),
        relatorio
      );
    }
  );

  // ======================================
  // 7. TOTAL DIVERGENTE
  // ======================================

  await teste(
    "Total divergente rejeitado",
    () => {

      assert.throws(
        () => s.validarRespostaSincronizacao(
          "simular",
          {
            ...relatorio,
            realizadoTotal: 41
          },
          payload
        ),
        /Relatório incompatível/
      );
    }
  );

  // ======================================
  // 8. ALTERAÇÃO DUPLICADA
  // ======================================

  await teste(
    "Alteração duplicada rejeitada",
    () => {

      assert.throws(
        () => s.validarRespostaSincronizacao(
          "simular",
          {
            ...relatorio,

            alteracoes: [
              relatorio.alteracoes[0],
              relatorio.alteracoes[0]
            ]
          },
          payload
        ),
        /Alteração inválida/
      );
    }
  );

  // ======================================
  // 9. CORREÇÃO DE PERCENTUAL
  // ======================================

  await teste(
    "Percentual sinalizado no relatório",
    () => {

      assert.match(
        s.formatarRelatorioSincronizacao(
          relatorio
        ),
        /Percentual: correção necessária/
      );
    }
  );

  // ======================================
  // 10. EXECUÇÃO DIRETA
  // ======================================

  await teste(
    "Execução direta bloqueada",
    () => {

      return assert.rejects(
        s.requisitarSincronizacao(
          "executar",
          payload
        ),
        /Execução direta proibida/
      );
    }
  );

  // ======================================
  // 11. CONFIRMAÇÃO AUSENTE
  // ======================================

  await teste(
    "Execução sem confirmação bloqueada",
    () => {

      return assert.rejects(
        s.executarSincronizacao(),
        /Confirmação explícita/
      );
    }
  );

  // ======================================
  // 12. APROVAÇÃO AUSENTE
  // ======================================

  await teste(
    "Execução sem aprovação bloqueada",
    () => {

      return assert.rejects(
        s.executarSincronizacao({
          confirmar: true
        }),
        /Simulação aprovada/
      );
    }
  );

  // ======================================
  // 13. APROVAÇÃO FABRICADA
  // ======================================

  await teste(
    "Aprovação fabricada bloqueada",
    () => {

      return assert.rejects(
        s.executarSincronizacao({
          confirmar: true,
          simulacaoAprovada: relatorio
        }),
        /Simulação aprovada/
      );
    }
  );

  // ======================================
  // MODO EXCLUSIVAMENTE LOCAL
  // ======================================

  if (process.argv.includes("--local")) {

    console.log(
      `RESULTADO LOCAL: ${n}/13`
    );

    return;
  }

  // ======================================
  // 14. STATUS REMOTO
  // ======================================

  await teste(
    "Status remoto e escrita bloqueada",
    async () => {

      const r =
        await s.consultarStatusSincronizacao();

      assert.equal(
        r.sucesso,
        true
      );

      assert.equal(
        r.escritaHabilitada,
        false
      );
    }
  );

  // ======================================
  // 15. HISTÓRICO REMOTO
  // ======================================

  await teste(
    "Histórico remoto",
    async () => {

      const r =
        await s.consultarHistoricoSincronizacao(
          10
        );

      assert.equal(
        r.sucesso,
        true
      );

      assert.ok(
        Array.isArray(r.historico)
      );
    }
  );

  // ======================================
  // 16. EXTRAÇÃO REAL DO METABASE
  // ======================================

  await teste(
    "Extração real da pergunta 40",
    async () => {

      const r =
        await s.extrairDadosMetabase();

      assert.equal(
        r.perguntaId,
        40
      );

      assert.deepEqual(
        r.registros,
        s.validarRegistros(registros)
      );
    }
  );

  // ======================================
  // RESULTADO FINAL
  // ======================================

  console.log(
    "\n===== RESULTADO FINAL ====="
  );

  console.log(
    `RESULTADO: ${n}/16`
  );

  console.log(
    "TESTES CONCLUÍDOS SEM SIMULAÇÃO OU ESCRITA!"
  );
}

main().catch(e => {

  console.error(
    "TESTE INTERROMPIDO:",
    e.message
  );

  process.exitCode = 1;
});