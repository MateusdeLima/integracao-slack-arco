require("dotenv").config();

const assert = require("node:assert/strict");

const {
  CONFIG_SINCRONIZACAO,
  validarConfiguracao,
  validarRegistros,
  consolidarRegistros,
  validarUuid,
  gerarNonce,
  validarTimestamp,
  validarDataExtracao,
  construirMensagemSincronizacao,
  gerarHmac,
  compararAssinaturas,
  assinarSolicitacao,
  validarAprovacaoServidor,
  validarRespostaSincronizacao,
  requisitarSincronizacao,
  executarSincronizacao
} = require("./sincronizacao");

// ========================================
// DADOS FICTÍCIOS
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

const agora = Date.now();

const solicitacao = {
  modo: "simular",
  fonte: "Metabase",
  registros,
  dataExtracao: new Date(agora).toISOString(),
  timestamp: agora,
  nonce: gerarNonce(),
  idAprovacao: ""
};

const idSincronizacao = gerarNonce();

const aprovacao = {
  idAprovacao: gerarNonce(),
  idSincronizacao,
  expiraEm: new Date(
    agora + 10 * 60 * 1000
  ).toISOString()
};

// ========================================
// EXECUTAR TESTES
// ========================================

async function executarTestes() {
  console.log(
    "\n===== CLIENTE NODE.JS V1.3 =====\n"
  );

  let aprovados = 0;
  let reprovados = 0;
  let chamadasExternas = 0;

  const inicio = Date.now();

  const fetchOriginal = global.fetch;

  // Impedir chamadas externas por fetch
  // durante esta bateria.

  global.fetch = async () => {
    chamadasExternas++;

    throw new Error(
      "Comunicação externa proibida neste teste."
    );
  };

  async function testar(nome, funcao) {
    try {
      await funcao();

      aprovados++;

      console.log("APROVADO: " + nome);

    } catch (erro) {
      reprovados++;

      console.error(
        "REPROVADO: " + nome
      );

      console.error(erro.message);
    }
  }

  try {
    await testar(
      "Versão do cliente V1.3.",
      () => {
        assert.equal(
          CONFIG_SINCRONIZACAO.versao,
          "1.3"
        );
      }
    );

    await testar(
      "Versão esperada do motor V1.3.",
      () => {
        assert.equal(
          CONFIG_SINCRONIZACAO.versaoMotor,
          "1.3"
        );
      }
    );

    await testar(
      "Protocolo de assinatura compatível.",
      () => {
        assert.equal(
          CONFIG_SINCRONIZACAO.protocolo,
          "ARCO-SYNC-V1.3"
        );
      }
    );

    await testar(
      "Configuração local válida.",
      () => {
        assert.equal(
          validarConfiguracao(),
          true
        );
      }
    );

    await testar(
      "Cinco regiões validadas.",
      () => {
        assert.equal(
          validarRegistros(registros).length,
          5
        );
      }
    );

    await testar(
      "Indicadores originais preservados.",
      () => {
        assert.deepEqual(
          consolidarRegistros(registros),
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

    await testar(
      "Nonce no formato UUID.",
      () => {
        assert.equal(
          validarUuid(gerarNonce()),
          true
        );
      }
    );

    await testar(
      "Nonces distintos em 100 gerações.",
      () => {
        const nonces = Array.from(
          { length: 100 },
          () => gerarNonce()
        );

        assert.equal(
          new Set(nonces).size,
          100
        );
      }
    );

    await testar(
      "UUID inválido rejeitado.",
      () => {
        assert.equal(
          validarUuid("invalido"),
          false
        );
      }
    );

    await testar(
      "Timestamp atual aceito.",
      () => {
        assert.equal(
          validarTimestamp(agora, agora),
          true
        );
      }
    );

    await testar(
      "Timestamp expirado rejeitado.",
      () => {
        assert.throws(
          () => validarTimestamp(
            agora - 301000,
            agora
          ),
          /expirada/
        );
      }
    );

    await testar(
      "Timestamp futuro rejeitado.",
      () => {
        assert.throws(
          () => validarTimestamp(
            agora + 31000,
            agora
          ),
          /futuro/
        );
      }
    );

    await testar(
      "Timestamp textual rejeitado.",
      () => {
        assert.throws(
          () => validarTimestamp(
            String(agora),
            agora
          ),
          /inválido/
        );
      }
    );

    await testar(
      "Data de extração atual aceita.",
      () => {
        assert.equal(
          validarDataExtracao(
            solicitacao.dataExtracao,
            agora
          ),
          solicitacao.dataExtracao
        );
      }
    );

    await testar(
      "Extração expirada rejeitada.",
      () => {
        assert.throws(
          () => validarDataExtracao(
            new Date(
              agora - 901000
            ).toISOString(),
            agora
          ),
          /validade/
        );
      }
    );

    await testar(
      "Extração futura rejeitada.",
      () => {
        assert.throws(
          () => validarDataExtracao(
            new Date(
              agora + 31000
            ).toISOString(),
            agora
          ),
          /validade/
        );
      }
    );

    await testar(
      "HMAC-SHA256 validado com vetor conhecido.",
      () => {
        assert.equal(
          gerarHmac(
            "The quick brown fox jumps over the lazy dog",
            "key"
          ),

          "f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8"
        );
      }
    );

    await testar(
      "Ordem canônica das propriedades.",
      () => {
        const mensagem = JSON.parse(
          construirMensagemSincronizacao(
            solicitacao
          )
        );

        assert.deepEqual(
          Object.keys(mensagem),
          [
            "protocolo",
            "modo",
            "fonte",
            "registros",
            "dataExtracao",
            "timestamp",
            "nonce",
            "idAprovacao"
          ]
        );
      }
    );

    await testar(
      "Ordenação determinística dos registros.",
      () => {
        const original =
          construirMensagemSincronizacao(
            solicitacao
          );

        const invertida =
          construirMensagemSincronizacao({
            ...solicitacao,
            registros: [...registros].reverse()
          });

        assert.equal(
          original,
          invertida
        );
      }
    );

    await testar(
      "Assinatura determinística.",
      () => {
        const a =
          assinarSolicitacao(solicitacao);

        const b =
          assinarSolicitacao(solicitacao);

        assert.equal(a, b);

        assert.match(
          a,
          /^[a-f0-9]{64}$/
        );
      }
    );

    await testar(
      "Alteração dos dados detectada.",
      () => {
        const modificados = registros.map(
          (r, i) => ({
            ...r,
            realizado:
              r.realizado + (i === 0 ? 1 : 0)
          })
        );

        assert.notEqual(
          assinarSolicitacao(solicitacao),

          assinarSolicitacao({
            ...solicitacao,
            registros: modificados
          })
        );
      }
    );

    await testar(
      "Alteração do nonce detectada.",
      () => {
        assert.notEqual(
          assinarSolicitacao(solicitacao),

          assinarSolicitacao({
            ...solicitacao,
            nonce: gerarNonce()
          })
        );
      }
    );

    await testar(
      "Assinaturas iguais reconhecidas.",
      () => {
        const assinatura =
          assinarSolicitacao(solicitacao);

        assert.equal(
          compararAssinaturas(
            assinatura,
            assinatura
          ),
          true
        );
      }
    );

    await testar(
      "Assinaturas diferentes rejeitadas.",
      () => {
        assert.equal(
          compararAssinaturas(
            "a".repeat(64),
            "b".repeat(64)
          ),
          false
        );
      }
    );

    await testar(
      "Formato de assinatura inválido rejeitado.",
      () => {
        assert.equal(
          compararAssinaturas(
            "invalida",
            "invalida"
          ),
          false
        );
      }
    );

    await testar(
      "Fonte fictícia não pode ser assinada.",
      () => {
        assert.throws(
          () => assinarSolicitacao({
            ...solicitacao,
            fonte: "Simulacao"
          }),
          /Fonte/
        );
      }
    );

    await testar(
      "Execução sem aprovação rejeitada.",
      () => {
        assert.throws(
          () => assinarSolicitacao({
            ...solicitacao,
            modo: "executar"
          }),
          /Aprovação/
        );
      }
    );

    await testar(
      "Execução com aprovação pode ser assinada.",
      () => {
        const assinatura =
          assinarSolicitacao({
            ...solicitacao,
            modo: "executar",
            idAprovacao: aprovacao.idAprovacao
          });

        assert.match(
          assinatura,
          /^[a-f0-9]{64}$/
        );
      }
    );

    await testar(
      "Aprovação válida reconhecida.",
      () => {
        const resultado =
          validarAprovacaoServidor(
            aprovacao,
            idSincronizacao,
            agora
          );

        assert.equal(
          resultado.idAprovacao,
          aprovacao.idAprovacao
        );
      }
    );

    await testar(
      "Aprovação expirada rejeitada.",
      () => {
        assert.throws(
          () => validarAprovacaoServidor(
            {
              ...aprovacao,
              expiraEm: new Date(
                agora - 1000
              ).toISOString()
            },
            idSincronizacao,
            agora
          ),
          /expirada/
        );
      }
    );

    await testar(
      "Aprovação de outra sincronização rejeitada.",
      () => {
        assert.throws(
          () => validarAprovacaoServidor(
            aprovacao,
            gerarNonce(),
            agora
          ),
          /outra sincronização/
        );
      }
    );

    await testar(
      "Motor remoto V1.2 rejeitado.",
      () => {
        assert.throws(
          () => validarRespostaSincronizacao(
            "status",
            {
              sucesso: true,
              versao: "1.2",
              escritaHabilitada: false
            }
          ),
          /incompatível/
        );
      }
    );

    await testar(
      "Status remoto V1.3 aceito.",
      () => {
        const resposta = {
          sucesso: true,
          versao: "1.3",
          escritaHabilitada: false
        };

        assert.deepEqual(
          validarRespostaSincronizacao(
            "status",
            resposta
          ),
          resposta
        );
      }
    );

    await testar(
      "Execução direta bloqueada.",
      async () => {
        await assert.rejects(
          requisitarSincronizacao("executar"),
          /Execução direta proibida/
        );
      }
    );

    await testar(
      "Execução sem confirmação bloqueada.",
      async () => {
        await assert.rejects(
          executarSincronizacao(),
          /Confirmação/
        );
      }
    );

    await testar(
      "Execução sem aprovação local bloqueada.",
      async () => {
        await assert.rejects(
          executarSincronizacao({
            confirmar: true
          }),
          /Simulação aprovada/
        );
      }
    );

    await testar(
      "Nenhuma chamada externa por fetch.",
      () => {
        assert.equal(
          chamadasExternas,
          0
        );
      }
    );

  } finally {
    global.fetch = fetchOriginal;
  }

  const total = aprovados + reprovados;

  console.log(
    "\n=============================="
  );

  console.log(
    "RESULTADO: " + aprovados + "/" + total
  );

  console.log(
    "REPROVADOS: " + reprovados
  );

  console.log(
    "CHAMADAS EXTERNAS: " + chamadasExternas
  );

  console.log(
    "DURAÇÃO: " +
    (Date.now() - inicio) +
    " ms"
  );

  if (reprovados === 0) {
    console.log(
      "CLIENTE NODE.JS V1.3 VALIDADO LOCALMENTE!"
    );

    console.log(
      "NENHUMA SINCRONIZAÇÃO EXECUTADA!"
    );

    console.log(
      "NENHUMA PLANILHA ALTERADA PELOS TESTES!"
    );

    console.log(
      "NENHUMA CREDENCIAL EXIBIDA!"
    );

  } else {
    process.exitCode = 1;
  }
}

executarTestes().catch(erro => {
  console.error(
    "FALHA NA BATERIA DE TESTES:",
    erro.message
  );

  process.exitCode = 1;
});