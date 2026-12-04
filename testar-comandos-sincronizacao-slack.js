const assert = require("node:assert/strict");

const {
  identificarModalidade,
  identificarComandoRelatorio,
  identificarComandoSincronizacao,
  identificarComandoAlertas,
  formatarStatusSincronizacao,
  formatarHistoricoSincronizacao
} = require("./server");

assert.deepEqual(
  identificarModalidade("resumo"),
  { modo: "indicadores", consulta: "resumo" }
);

assert.deepEqual(
  identificarModalidade("metabase resumo"),
  { modo: "metabase_indicadores", consulta: "resumo" }
);

assert.deepEqual(
  identificarComandoRelatorio("gerencial"),
  { acao: "gerencial" }
);

assert.deepEqual(
  identificarComandoRelatorio("executivo"),
  { acao: "executivo" }
);

assert.deepEqual(
  identificarComandoRelatorio("enviar"),
  { acao: "enviar" }
);

assert.equal(
  identificarComandoRelatorio("executar").acao,
  "invalido"
);

assert.deepEqual(
  identificarComandoSincronizacao("status"),
  { acao: "status" }
);

assert.deepEqual(
  identificarComandoSincronizacao("simular"),
  { acao: "simular" }
);

assert.deepEqual(
  identificarComandoSincronizacao("histórico"),
  { acao: "historico", limite: 10 }
);

assert.deepEqual(
  identificarComandoAlertas("status"),
  { acao: "status" }
);

assert.deepEqual(
  identificarComandoAlertas("verificar"),
  { acao: "verificar" }
);

assert.deepEqual(
  identificarComandoAlertas("enviar"),
  { acao: "enviar" }
);

assert.deepEqual(
  identificarComandoAlertas("histórico"),
  { acao: "historico", limite: 10 }
);

assert.deepEqual(
  identificarComandoAlertas("historico 50"),
  { acao: "historico", limite: 50 }
);

assert.deepEqual(
  identificarComandoSincronizacao("historico 50"),
  { acao: "historico", limite: 50 }
);

for (const comando of [
  "historico 0",
  "historico 51",
  "historico ontem",
  "simular agora",
  "executar"
]) {
  assert.equal(
    identificarComandoSincronizacao(comando).acao,
    "invalido",
    `Comando deveria ser rejeitado: ${comando}`
  );
}

for (const comando of [
  "historico 0",
  "historico 51",
  "historico ontem",
  "enviar agora"
]) {
  assert.equal(
    identificarComandoAlertas(comando).acao,
    "invalido",
    `Comando de alerta deveria ser rejeitado: ${comando}`
  );
}

assert.match(
  formatarStatusSincronizacao({
    versao: "1.3",
    escritaHabilitada: false,
    seguranca: {
      versaoProtocolo: "ARCO-SYNC-V1.3",
      hmacConfigurado: true,
      aprovacaoObrigatoria: true,
      nonceObrigatorio: true
    },
    validacaoCliente: {
      classificacao: "STATUS_VALIDADO"
    },
    ultimaExecucao: null
  }),
  /Escrita de produção: BLOQUEADA/
);

assert.match(
  formatarHistoricoSincronizacao([
    {
      id_sincronizacao: "id-demo",
      status: "SIMULADO",
      modo: "simular",
      data_inicio: "2026-12-03T17:00:00.000Z",
      registros_extraidos: 5,
      registros_atualizados: 0
    }
  ]),
  /SIMULADO \(simular\).*extraídos: 5 \| atualizados: 0/
);

assert.match(
  formatarHistoricoSincronizacao([]),
  /Nenhum registro encontrado/
);

console.log("Comandos Slack de sincronização: testes aprovados.");
