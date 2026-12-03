const assert = require("node:assert/strict");
const crypto = require("node:crypto");

const {
  CONFIG_SINCRONIZACAO,
  construirMensagemSincronizacao,
  gerarHmac,
  compararAssinaturas
} = require("./sincronizacao");

// ========================================
// CONFIGURAÇÃO DO TESTE
// SOMENTE CREDENCIAL FICTÍCIA
// ========================================

const segredoFicticio = "a".repeat(64);

// ========================================
// REFERÊNCIAS GERADAS PELO APPS SCRIPT
// ========================================

const REFERENCIAS = Object.freeze({

  protocolo: "ARCO-SYNC-V1.3",

  hashMensagem:
    "70fdb508adcf079828b8968c3ebcf21eb68d226cfc2bbb7629be540a02705bef",

  assinaturaSimulacao:
    "523a940e7ae46be0c00e715acb5175ee5c3179c7691a587df84ff4e190d5bc3b",

  assinaturaExecucao:
    "0576b2e61c0ae50aa2f63b01fd3a2f6e9a1890c05f183081b14ba62ce54b06db"
});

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

// ========================================
// SOLICITAÇÃO DE SIMULAÇÃO
// ========================================

const solicitacaoSimulacao = {

  modo: "simular",

  fonte: "Metabase",

  registros,

  dataExtracao: "2026-12-02T12:00:00.000Z",

  timestamp: 1796212800000,

  nonce: "11111111-1111-4111-8111-111111111111",

  idAprovacao: ""
};

// ========================================
// SOLICITAÇÃO DE EXECUÇÃO
// ========================================

const solicitacaoExecucao = {

  ...solicitacaoSimulacao,

  modo: "executar",

  nonce: "22222222-2222-4222-8222-222222222222",

  idAprovacao:
    "33333333-3333-4333-8333-333333333333"
};

// ========================================
// HASH COMPATÍVEL COM APPS SCRIPT
// ========================================

function gerarHash(valor) {

  return crypto
    .createHash("sha256")
    .update(JSON.stringify(valor), "utf8")
    .digest("hex");
}

// ========================================
// EXECUTAR TESTES
// ========================================

function executarTestes() {

  console.log(
    "\n===== COMPATIBILIDADE HMAC ENTRE PLATAFORMAS =====\n"
  );

  let aprovados = 0;
  let reprovados = 0;
  let chamadasExternas = 0;

  const inicio = Date.now();

  const fetchOriginal = global.fetch;

  global.fetch = () => {

    chamadasExternas++;

    throw new Error(
      "Comunicação externa proibida."
    );
  };

  function testar(nome, funcao) {

    try {

      funcao();

      aprovados++;

      console.log(
        "APROVADO: " + nome
      );

    } catch (erro) {

      reprovados++;

      console.error(
        "REPROVADO: " + nome
      );

      console.error(erro.message);
    }
  }

  try {

    const mensagemSimulacao =
      construirMensagemSincronizacao(
        solicitacaoSimulacao
      );

    const mensagemExecucao =
      construirMensagemSincronizacao(
        solicitacaoExecucao
      );

    const hashMensagem =
      gerarHash(mensagemSimulacao);

    const assinaturaSimulacao =
      gerarHmac(
        mensagemSimulacao,
        segredoFicticio
      );

    const assinaturaExecucao =
      gerarHmac(
        mensagemExecucao,
        segredoFicticio
      );

    // 1. Protocolo.

    testar(
      "Protocolo idêntico ao Apps Script.",
      () => {

        assert.equal(
          CONFIG_SINCRONIZACAO.protocolo,
          REFERENCIAS.protocolo
        );
      }
    );

    // 2. Ordem das propriedades.

    testar(
      "Ordem canônica das propriedades preservada.",
      () => {

        assert.deepEqual(
          Object.keys(
            JSON.parse(mensagemSimulacao)
          ),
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

    // 3. Ordem das regiões.

    testar(
      "Ordenação das regiões compatível.",
      () => {

        const dados =
          JSON.parse(mensagemSimulacao);

        assert.deepEqual(
          dados.registros.map(r => r.regiao),
          [
            "Centro-Oeste",
            "Nordeste",
            "Norte",
            "Sudeste",
            "Sul"
          ]
        );
      }
    );

    // 4. Hash da mensagem.

    testar(
      "SHA-256 idêntico ao Apps Script.",
      () => {

        assert.equal(
          hashMensagem,
          REFERENCIAS.hashMensagem
        );
      }
    );

    // 5. HMAC da simulação.

    testar(
      "HMAC de simulação idêntico ao Apps Script.",
      () => {

        assert.equal(
          assinaturaSimulacao,
          REFERENCIAS.assinaturaSimulacao
        );
      }
    );

    // 6. HMAC da execução.

    testar(
      "HMAC de execução idêntico ao Apps Script.",
      () => {

        assert.equal(
          assinaturaExecucao,
          REFERENCIAS.assinaturaExecucao
        );
      }
    );

    // 7. Comparação segura.

    testar(
      "Assinatura remota de simulação reconhecida.",
      () => {

        assert.equal(
          compararAssinaturas(
            assinaturaSimulacao,
            REFERENCIAS.assinaturaSimulacao
          ),
          true
        );
      }
    );

    // 8. Comparação segura da execução.

    testar(
      "Assinatura remota de execução reconhecida.",
      () => {

        assert.equal(
          compararAssinaturas(
            assinaturaExecucao,
            REFERENCIAS.assinaturaExecucao
          ),
          true
        );
      }
    );

    // 9. Independência da ordem original.

    testar(
      "Reordenação dos registros não altera assinatura.",
      () => {

        const mensagem =
          construirMensagemSincronizacao({

            ...solicitacaoSimulacao,

            registros: [...registros].reverse()
          });

        assert.equal(
          gerarHmac(
            mensagem,
            segredoFicticio
          ),
          REFERENCIAS.assinaturaSimulacao
        );
      }
    );

    // 10. Alteração dos dados.

    testar(
      "Alteração dos dados invalida assinatura original.",
      () => {

        const modificados = registros.map(
          (r, i) => ({

            ...r,

            realizado:
              r.realizado + (i === 0 ? 1 : 0)
          })
        );

        const mensagem =
          construirMensagemSincronizacao({

            ...solicitacaoSimulacao,

            registros: modificados
          });

        assert.equal(
          compararAssinaturas(

            gerarHmac(
              mensagem,
              segredoFicticio
            ),

            REFERENCIAS.assinaturaSimulacao
          ),
          false
        );
      }
    );

    // 11. Alteração do timestamp.

    testar(
      "Alteração do timestamp invalida assinatura.",
      () => {

        const mensagem =
          construirMensagemSincronizacao({

            ...solicitacaoSimulacao,

            timestamp:
              solicitacaoSimulacao.timestamp + 1000
          });

        assert.notEqual(
          gerarHmac(
            mensagem,
            segredoFicticio
          ),
          REFERENCIAS.assinaturaSimulacao
        );
      }
    );

    // 12. Alteração do nonce.

    testar(
      "Alteração do nonce invalida assinatura.",
      () => {

        const mensagem =
          construirMensagemSincronizacao({

            ...solicitacaoSimulacao,

            nonce:
              "44444444-4444-4444-8444-444444444444"
          });

        assert.notEqual(
          gerarHmac(
            mensagem,
            segredoFicticio
          ),
          REFERENCIAS.assinaturaSimulacao
        );
      }
    );

    // 13. Alteração da aprovação.

    testar(
      "Alteração da aprovação invalida assinatura.",
      () => {

        const mensagem =
          construirMensagemSincronizacao({

            ...solicitacaoExecucao,

            idAprovacao:
              "55555555-5555-4555-8555-555555555555"
          });

        assert.notEqual(
          gerarHmac(
            mensagem,
            segredoFicticio
          ),
          REFERENCIAS.assinaturaExecucao
        );
      }
    );

    // 14. Chave diferente.

    testar(
      "Segredo diferente produz assinatura diferente.",
      () => {

        assert.notEqual(
          gerarHmac(
            mensagemSimulacao,
            "b".repeat(64)
          ),
          REFERENCIAS.assinaturaSimulacao
        );
      }
    );

    // 15. Alteração da data de extração.

    testar(
      "Alteração da data de extração invalida assinatura.",
      () => {

        const mensagem =
          construirMensagemSincronizacao({

            ...solicitacaoSimulacao,

            dataExtracao:
              "2026-12-02T12:01:00.000Z"
          });

        assert.notEqual(
          gerarHmac(
            mensagem,
            segredoFicticio
          ),
          REFERENCIAS.assinaturaSimulacao
        );
      }
    );

    // 16. Separação entre operações.

    testar(
      "Simulação e execução possuem assinaturas distintas.",
      () => {

        assert.notEqual(
          assinaturaSimulacao,
          assinaturaExecucao
        );
      }
    );

    // 17. Comunicação externa.

    testar(
      "Nenhuma chamada externa por fetch.",
      () => {

        assert.equal(
          chamadasExternas,
          0
        );
      }
    );

    console.log(
      "\n===== COMPARAÇÃO ENTRE PLATAFORMAS ====="
    );

    console.log(
      "\nSHA-256 APPS SCRIPT:",
      REFERENCIAS.hashMensagem
    );

    console.log(
      "SHA-256 NODE.JS:   ",
      hashMensagem
    );

    console.log(
      "\nHMAC SIMULAÇÃO APPS SCRIPT:",
      REFERENCIAS.assinaturaSimulacao
    );

    console.log(
      "HMAC SIMULAÇÃO NODE.JS:   ",
      assinaturaSimulacao
    );

    console.log(
      "\nHMAC EXECUÇÃO APPS SCRIPT:",
      REFERENCIAS.assinaturaExecucao
    );

    console.log(
      "HMAC EXECUÇÃO NODE.JS:   ",
      assinaturaExecucao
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

  if (reprovados === 0 && aprovados === 17) {

    console.log(
      "COMPATIBILIDADE CRIPTOGRÁFICA CONFIRMADA!"
    );

    console.log(
      "NODE.JS E APPS SCRIPT PRODUZEM ASSINATURAS IDÊNTICAS!"
    );

    console.log(
      "SOMENTE CREDENCIAL FICTÍCIA UTILIZADA!"
    );

    console.log(
      "NENHUMA SINCRONIZAÇÃO EXECUTADA!"
    );

    console.log(
      "NENHUMA PLANILHA ALTERADA!"
    );

  } else {

    process.exitCode = 1;
  }
}

try {

  executarTestes();

} catch (erro) {

  console.error(
    "FALHA NA BATERIA DE TESTES:",
    erro.message
  );

  process.exitCode = 1;
}