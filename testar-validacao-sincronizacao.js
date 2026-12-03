const assert = require("node:assert/strict");

const {
  validarSegurancaResposta
} = require("./validacao-sincronizacao");

const inicio = Date.now();

let aprovados = 0;

// Impedir qualquer requisição externa.
global.fetch = async () => {
  throw new Error("Requisição externa proibida.");
};

const idSincronizacao =
  "11111111-1111-4111-8111-111111111111";

const idAprovacao =
  "22222222-2222-4222-8222-222222222222";

const status = {
  sucesso: true,
  versao: "1.3",
  escritaHabilitada: false,
  seguranca: {
    versaoProtocolo: "ARCO-SYNC-V1.3",
    hmacConfigurado: true,
    aprovacaoObrigatoria: true,
    nonceObrigatorio: true,
    validadeAprovacaoMs: 900000
  }
};

const simulacao = {
  sucesso: true,
  versao: "1.3",
  modo: "simular",
  status: "SIMULADO",
  fonte: "Metabase",
  idSincronizacao,
  autenticada: true,
  nonceConsumido: true,
  historicoRegistrado: true,
  aprovacaoConsumida: false,
  idAprovacaoConsumida: null,
  registrosAtualizados: 0,
  codigoErro: null,
  bloqueioEmergencial: null,
  aprovacao: {
    idAprovacao,
    idSincronizacao,
    expiraEm: new Date(
      Date.now() + 900000
    ).toISOString()
  }
};

const simulacaoFicticia = {
  ...simulacao,
  fonte: "Simulacao",
  autenticada: false,
  nonceConsumido: false,
  aprovacao: null
};

const execucao = {
  ...simulacao,
  modo: "executar",
  status: "SUCESSO",
  registrosAtualizados: 5,
  aprovacao: null,
  aprovacaoConsumida: true,
  idAprovacaoConsumida: idAprovacao
};

const payloadSimulacao = {
  fonte: "Metabase"
};

const payloadFicticio = {
  fonte: "Simulacao"
};

const payloadExecucao = {
  fonte: "Metabase",
  idAprovacao
};

const testes = [];

function adicionar(nome, funcao) {
  testes.push({ nome, funcao });
}

function validar(acao, dados, payload) {
  const resultado = validarSegurancaResposta(
    acao,
    dados,
    payload
  );

  assert.equal(resultado.valida, true);

  return resultado;
}

function rejeitar(acao, dados, payload) {
  assert.throws(
    () => validarSegurancaResposta(
      acao,
      dados,
      payload
    ),
    erro =>
      erro.codigoErro ===
      "RESPOSTA_SEGURANCA_INCONSISTENTE"
  );
}

// ========================================
// STATUS DO SERVIDOR
// ========================================

adicionar("Status válido com escrita bloqueada", () => {
  validar("status", status);
});

adicionar("Status válido com escrita habilitada", () => {
  validar("status", {
    ...status,
    escritaHabilitada: true
  });
});

adicionar("Versão incompatível rejeitada", () => {
  rejeitar("status", {
    ...status,
    versao: "1.2"
  });
});

adicionar("Estado de escrita inválido rejeitado", () => {
  rejeitar("status", {
    ...status,
    escritaHabilitada: "false"
  });
});

adicionar("Segurança ausente rejeitada", () => {
  rejeitar("status", {
    ...status,
    seguranca: null
  });
});

const camposStatus = [
  ["versaoProtocolo", "ARCO-SYNC-V1.2"],
  ["hmacConfigurado", false],
  ["aprovacaoObrigatoria", false],
  ["nonceObrigatorio", false],
  ["validadeAprovacaoMs", 60000]
];

for (const [campo, valor] of camposStatus) {
  adicionar(`Status incompatível: ${campo}`, () => {
    rejeitar("status", {
      ...status,
      seguranca: {
        ...status.seguranca,
        [campo]: valor
      }
    });
  });
}

// ========================================
// SIMULAÇÃO METABASE
// ========================================

adicionar("Simulação Metabase válida", () => {
  const resultado = validar(
    "simular",
    simulacao,
    payloadSimulacao
  );

  assert.equal(
    resultado.classificacao,
    "SIMULACAO_VALIDADA"
  );
});

const camposSimulacao = [
  ["autenticada", false],
  ["nonceConsumido", false],
  ["historicoRegistrado", false],
  ["aprovacao", null],
  ["aprovacaoConsumida", true],
  ["idAprovacaoConsumida", idAprovacao],
  ["registrosAtualizados", 5],
  ["codigoErro", "ERRO"],
  ["bloqueioEmergencial", true],
  ["fonte", "Simulacao"],
  ["modo", "executar"],
  ["status", "SUCESSO"]
];

for (const [campo, valor] of camposSimulacao) {
  adicionar(`Simulação incompatível: ${campo}`, () => {
    rejeitar(
      "simular",
      {
        ...simulacao,
        [campo]: valor
      },
      payloadSimulacao
    );
  });
}

adicionar("Identificador de aprovação inválido", () => {
  rejeitar(
    "simular",
    {
      ...simulacao,
      aprovacao: {
        ...simulacao.aprovacao,
        idAprovacao: "invalido"
      }
    },
    payloadSimulacao
  );
});

adicionar("Vínculo de aprovação divergente", () => {
  rejeitar(
    "simular",
    {
      ...simulacao,
      aprovacao: {
        ...simulacao.aprovacao,
        idSincronizacao: idAprovacao
      }
    },
    payloadSimulacao
  );
});

// ========================================
// SIMULAÇÃO FICTÍCIA
// ========================================

adicionar("Simulação fictícia válida", () => {
  validar(
    "simular",
    simulacaoFicticia,
    payloadFicticio
  );
});

adicionar("Aprovação fictícia rejeitada", () => {
  rejeitar(
    "simular",
    {
      ...simulacaoFicticia,
      aprovacao: simulacao.aprovacao
    },
    payloadFicticio
  );
});

adicionar("Autenticação fictícia indevida rejeitada", () => {
  rejeitar(
    "simular",
    {
      ...simulacaoFicticia,
      autenticada: true
    },
    payloadFicticio
  );
});

adicionar("Nonce fictício indevido rejeitado", () => {
  rejeitar(
    "simular",
    {
      ...simulacaoFicticia,
      nonceConsumido: true
    },
    payloadFicticio
  );
});

// ========================================
// EXECUÇÃO EFETIVA
// ========================================

adicionar("Execução normal válida", () => {
  const resultado = validar(
    "executar",
    execucao,
    payloadExecucao
  );

  assert.equal(
    resultado.classificacao,
    "EXECUCAO_VALIDADA"
  );

  assert.equal(
    resultado.requerVerificacaoManual,
    false
  );
});

adicionar("Execução sem alterações válida", () => {
  validar(
    "executar",
    {
      ...execucao,
      status: "SEM_ALTERACOES",
      registrosAtualizados: 0
    },
    payloadExecucao
  );
});

const camposExecucao = [
  ["autenticada", false],
  ["nonceConsumido", false],
  ["aprovacaoConsumida", false],
  ["idAprovacaoConsumida", idSincronizacao],
  ["aprovacao", simulacao.aprovacao],
  ["fonte", "Simulacao"],
  ["modo", "simular"],
  ["status", "SIMULADO"],
  ["codigoErro", "ERRO"],
  ["bloqueioEmergencial", true]
];

for (const [campo, valor] of camposExecucao) {
  adicionar(`Execução incompatível: ${campo}`, () => {
    rejeitar(
      "executar",
      {
        ...execucao,
        [campo]: valor
      },
      payloadExecucao
    );
  });
}

adicionar("Aprovação enviada inválida rejeitada", () => {
  rejeitar(
    "executar",
    execucao,
    {
      ...payloadExecucao,
      idAprovacao: "invalido"
    }
  );
});

// ========================================
// FALHAS DE AUDITORIA
// ========================================

for (const bloqueio of [true, false]) {
  adicionar(
    `Falha de auditoria com bloqueio ${bloqueio}`,
    () => {
      const resultado = validar(
        "executar",
        {
          ...execucao,
          historicoRegistrado: false,
          codigoErro: "FALHA_AUDITORIA",
          bloqueioEmergencial: bloqueio
        },
        payloadExecucao
      );

      assert.equal(
        resultado.classificacao,
        "EXECUCAO_COM_FALHA_AUDITORIA"
      );

      assert.equal(
        resultado.requerVerificacaoManual,
        true
      );

      assert.equal(
        resultado.bloqueioEmergencial,
        bloqueio
      );
    }
  );
}

adicionar("Auditoria ausente sem código de erro", () => {
  rejeitar(
    "executar",
    {
      ...execucao,
      historicoRegistrado: false
    },
    payloadExecucao
  );
});

adicionar("Bloqueio emergencial indefinido rejeitado", () => {
  rejeitar(
    "executar",
    {
      ...execucao,
      historicoRegistrado: false,
      codigoErro: "FALHA_AUDITORIA",
      bloqueioEmergencial: null
    },
    payloadExecucao
  );
});

// ========================================
// HISTÓRICO E RESPOSTAS DE ERRO
// ========================================

adicionar("Histórico válido", () => {
  validar("historico", {
    sucesso: true,
    versao: "1.3",
    historico: []
  });
});

adicionar("Histórico inválido rejeitado", () => {
  rejeitar("historico", {
    sucesso: true,
    versao: "1.3",
    historico: null
  });
});

adicionar("Falha de execução exige conferência", () => {
  const resultado = validarSegurancaResposta(
    "executar",
    {
      sucesso: false,
      codigoErro: "ROLLBACK_NAO_CONFIRMADO"
    },
    payloadExecucao
  );

  assert.equal(resultado.valida, false);

  assert.equal(
    resultado.requerVerificacaoManual,
    true
  );
});

adicionar("Falha de simulação não gera autorização", () => {
  const resultado = validarSegurancaResposta(
    "simular",
    {
      sucesso: false,
      codigoErro: "ASSINATURA_INVALIDA"
    },
    payloadSimulacao
  );

  assert.equal(resultado.valida, false);
});

adicionar("Resposta nula rejeitada", () => {
  rejeitar("status", null);
});

adicionar("Resposta sem sucesso booleano rejeitada", () => {
  rejeitar("status", {
    ...status,
    sucesso: "true"
  });
});

adicionar("Ação desconhecida rejeitada", () => {
  rejeitar("desconhecida", status);
});

// ========================================
// EXECUTAR BATERIA
// ========================================

console.log(
  "===== VALIDAÇÃO DE SEGURANÇA V1.0 ====="
);

for (const teste of testes) {
  try {
    teste.funcao();

    aprovados++;

    console.log(`APROVADO: ${teste.nome}`);

  } catch (erro) {
    console.error(`REPROVADO: ${teste.nome}`);
    console.error(erro.message);
  }
}

console.log("==============================");

console.log(
  `RESULTADO: ${aprovados}/${testes.length}`
);

console.log(
  `DURAÇÃO: ${Date.now() - inicio} ms`
);

if (aprovados !== testes.length) {
  console.error("BATERIA NÃO APROVADA!");

  process.exitCode = 1;

} else {
  console.log("VALIDAÇÕES DE SEGURANÇA APROVADAS!");
  console.log("NENHUMA REQUISIÇÃO EXTERNA REALIZADA!");
  console.log("NENHUMA SINCRONIZAÇÃO EXECUTADA!");
  console.log("NENHUMA CREDENCIAL UTILIZADA!");
}