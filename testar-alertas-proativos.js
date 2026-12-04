const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const {
  adaptarDadosMetabase
} = require("./metabase-analise");

const {
  gerarAlertasPerformance,
  publicarAlertasAppsScript
} = require("./alertas");

const {
  identificarComandoAlertas,
  formatarResultadoEnvioAlertas
} = require("./server");

const COLUNAS = [
  { nome: "regiao", exibicao: "Regiao" },
  { nome: "sum", exibicao: "Soma de Meta" },
  { nome: "sum_2", exibicao: "Soma de Realizado" }
];

function criarRespostaRegional(registros) {
  return adaptarDadosMetabase({
    sucesso: true,
    perguntaId: 40,
    nome: "Metas vs Realizado - Renovações por Região",
    link: "https://metabase.example.invalid/question/40",
    tempoExecucaoMs: 12,
    data: "2026-12-04T12:00:00.000Z",
    colunas: COLUNAS,
    registros
  });
}

function criarPlanilhaMock() {
  const valores = Array.from(
    { length: 100 },
    () => Array(30).fill("")
  );
  valores[0].splice(0, 5,
    "Região",
    "Meta",
    "Realizado",
    "Atingimento",
    "Status"
  );
  valores[1].splice(0, 5, "Sul", 100, 79, 0.79, "Atenção");

  const aba = {
    getLastRow() {
      for (let indice = valores.length - 1; indice >= 0; indice--) {
        if (valores[indice].some(item => item !== "")) {
          return indice + 1;
        }
      }
      return 0;
    },
    getLastColumn() {
      let ultima = 0;
      valores.forEach(linha => {
        for (let indice = linha.length - 1; indice >= 0; indice--) {
          if (linha[indice] !== "") {
            ultima = Math.max(ultima, indice + 1);
            break;
          }
        }
      });
      return ultima;
    },
    getMaxColumns() {
      return valores[0].length;
    },
    getMaxRows() {
      return valores.length;
    },
    insertColumnsAfter(indice, quantidade) {
      valores.forEach(linha =>
        linha.splice(indice, 0, ...Array(quantidade).fill(""))
      );
    },
    getRange(linha, coluna, numeroLinhas = 1, numeroColunas = 1) {
      const range = {
        getValues() {
          return Array.from(
            { length: numeroLinhas },
            (_, deslocamentoLinha) =>
              Array.from(
                { length: numeroColunas },
                (_, deslocamentoColuna) =>
                  valores[linha - 1 + deslocamentoLinha]
                    [coluna - 1 + deslocamentoColuna]
              )
          );
        },
        getValue() {
          return valores[linha - 1][coluna - 1];
        },
        setValues(novosValores) {
          novosValores.forEach((registro, indiceLinha) => {
            registro.forEach((valor, indiceColuna) => {
              valores[linha - 1 + indiceLinha]
                [coluna - 1 + indiceColuna] = valor;
            });
          });
          return range;
        },
        setValue(valor) {
          valores[linha - 1][coluna - 1] = valor;
          return range;
        },
        clearContent() {
          for (
            let indiceLinha = 0;
            indiceLinha < numeroLinhas;
            indiceLinha++
          ) {
            for (
              let indiceColuna = 0;
              indiceColuna < numeroColunas;
              indiceColuna++
            ) {
              valores[linha - 1 + indiceLinha]
                [coluna - 1 + indiceColuna] = "";
            }
          }
          return range;
        }
      };
      return range;
    },
    getValores() {
      return valores;
    }
  };

  const dados = {};
  const resumo = {
    getRange() {
      return {
        getValue: () => ""
      };
    }
  };
  return {
    aba,
    planilha: {
      getSheetByName(nome) {
        if (nome === "Alertas_Performance") return aba;
        if (nome === "Dados_Renovacoes") return dados;
        if (nome === "Resumo_Executivo") return resumo;
        return null;
      }
    }
  };
}

async function executarTestes() {
  const critico = criarRespostaRegional([
    { regiao: "Centro-Oeste", sum: 132, sum_2: 10 },
    { regiao: "Nordeste", sum: 138, sum_2: 6 },
    { regiao: "Norte", sum: 118, sum_2: 7 },
    { regiao: "Sudeste", sum: 110, sum_2: 8 },
    { regiao: "Sul", sum: 106, sum_2: 9 }
  ]);
  const conjuntoCritico = await gerarAlertasPerformance({
    consultarPerformance: async () => critico,
    agora: new Date("2026-12-04T12:10:00.000Z")
  });

  assert.equal(conjuntoCritico.alertas.length, 6);
  assert.equal(
    conjuntoCritico.alertas[0].classificacao,
    "MUITO CRÍTICO"
  );
  assert.equal(conjuntoCritico.alertas[0].limiteConfigurado, 50);
  assert.deepEqual(
    conjuntoCritico.prioridades.map(item => item.regiao),
    ["Nordeste", "Centro-Oeste"]
  );
  assert.equal(conjuntoCritico.concentracao, 45.04);
  assert.match(conjuntoCritico.textoNotificacao, /Limite configurado: <50%/);
  assert.match(conjuntoCritico.textoNotificacao, /Concentração das prioridades/);
  assert.match(conjuntoCritico.textoNotificacao, /PostgreSQL via Metabase/);
  assert.match(conjuntoCritico.textoNotificacao, /Abrir no Metabase/);

  const saudavel = criarRespostaRegional([
    { regiao: "Centro-Oeste", sum: 100, sum_2: 80 },
    { regiao: "Nordeste", sum: 100, sum_2: 80 },
    { regiao: "Norte", sum: 100, sum_2: 80 },
    { regiao: "Sudeste", sum: 100, sum_2: 80 },
    { regiao: "Sul", sum: 100, sum_2: 80 }
  ]);
  const conjuntoSaudavel = await gerarAlertasPerformance({
    consultarPerformance: async () => saudavel
  });
  assert.equal(conjuntoSaudavel.alertas.length, 0);

  await assert.rejects(
    gerarAlertasPerformance({
      consultarPerformance: async () => ({
        ...critico,
        sucesso: false
      })
    }),
    /indisponível ou inválida/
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
    identificarComandoAlertas("histórico 50"),
    { acao: "historico", limite: 50 }
  );
  assert.deepEqual(
    identificarComandoAlertas("historico"),
    { acao: "historico", limite: 10 }
  );
  for (const comando of [
    "historico 0",
    "historico 51",
    "historico ontem",
    "enviar agora"
  ]) {
    assert.equal(
      identificarComandoAlertas(comando).acao,
      "invalido"
    );
  }
  assert.match(
    formatarResultadoEnvioAlertas({
      sucesso: false,
      totalAtivos: 1,
      envios: {
        slack: { sucesso: true },
        email: { sucesso: false, erro: "Entrega rejeitada." }
      }
    }),
    /falha ou entrega não confirmada/
  );

  let payloadAppsScript;
  await publicarAlertasAppsScript(
    "verificar",
    conjuntoCritico,
    {
      ambiente: {
        APPS_SCRIPT_URL: "https://script.example.invalid/exec",
        APPS_SCRIPT_API_KEY: "api-key-mock"
      },
      fetch: async (url, opcoes) => {
        assert.equal(url, "https://script.example.invalid/exec");
        payloadAppsScript = JSON.parse(opcoes.body);
        return {
          ok: true,
          json: async () => ({ sucesso: true })
        };
      }
    }
  );
  assert.equal(payloadAppsScript.comando, "/alertas");
  assert.equal(payloadAppsScript.acao, "verificar");
  assert.equal(payloadAppsScript.alertas.length, 6);

  const mock = criarPlanilhaMock();
  const requisicoesSlack = [];
  const emails = [];
  const gatilhos = [];
  let statusHttpSlack = 200;
  let falharEmail = false;
  const contexto = vm.createContext({
    SpreadsheetApp: {
      getActiveSpreadsheet: () => mock.planilha
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: chave => {
          if (chave === "SLACK_WEBHOOK_URL") {
            return "https://hooks.slack.invalid/configurado";
          }
          if (chave === "APPS_SCRIPT_API_KEY") {
            return "api-key-mock";
          }
          return null;
        }
      })
    },
    LockService: {
      getScriptLock: () => {
        let adquirido = false;
        return {
          tryLock() {
            adquirido = true;
            return true;
          },
          hasLock() {
            return adquirido;
          },
          releaseLock() {
            adquirido = false;
          }
        };
      }
    },
    ScriptApp: {
      getProjectTriggers: () => gatilhos
    },
    UrlFetchApp: {
      fetch: (url, opcoes) => {
        requisicoesSlack.push({ url, opcoes });
        return {
          getResponseCode: () => statusHttpSlack
        };
      }
    },
    MailApp: {
      sendEmail: email => {
        if (falharEmail) {
          throw new Error("Falha simulada de e-mail.");
        }
        emails.push(email);
      }
    },
    Session: {
      getEffectiveUser: () => ({
        getEmail: () => "destinatario-autorizado@example.invalid"
      })
    },
    Logger: { log() {} }
  });

  const codigoExistente = fs.readFileSync(
    path.join(__dirname, "apps-script", "Código.js"),
    "utf8"
  );
  const codigoAlertas = fs.readFileSync(
    path.join(__dirname, "apps-script", "AlertasProativos.js"),
    "utf8"
  );
  const codigoApi = fs.readFileSync(
    path.join(__dirname, "apps-script", "API_Performance.js"),
    "utf8"
  );
  vm.runInContext(codigoExistente, contexto);
  vm.runInContext(codigoAlertas, contexto);
  assert.equal(
    contexto.formatarFalhaAlertaProativo(
      new Error("Erro ao enviar mensagem ao Slack: 503"),
      "Slack"
    ),
    "INCERTO"
  );

  const carga = { ...conjuntoCritico, acao: "verificar" };
  const verificado =
    contexto.processarComandoAlertas(carga);
  assert.equal(verificado.sucesso, true);
  assert.equal(verificado.novosRegistros, 6);
  assert.equal(requisicoesSlack.length, 0);
  assert.equal(emails.length, 0);

  const valoresAntesDeRepetir =
    mock.aba.getValores().map(linha => [...linha]);
  const verificadoNovamente =
    contexto.processarComandoAlertas(carga);
  assert.equal(verificadoNovamente.novosRegistros, 0);
  assert.deepEqual(
    mock.aba.getValores().slice(0, 2),
    valoresAntesDeRepetir.slice(0, 2)
  );

  const enviado = contexto.processarComandoAlertas({
    ...conjuntoCritico,
    acao: "enviar"
  });
  assert.equal(enviado.sucesso, true);
  assert.equal(requisicoesSlack.length, 1);
  assert.equal(emails.length, 1);
  assert.equal(emails[0].to, "destinatario-autorizado@example.invalid");
  assert.match(emails[0].subject, /Alertas proativos/);

  const reenvioDuplicado =
    contexto.processarComandoAlertas({
      ...conjuntoCritico,
      acao: "enviar"
    });
  assert.equal(reenvioDuplicado.sucesso, true);
  assert.equal(reenvioDuplicado.envios.slack.ignorado, true);
  assert.equal(reenvioDuplicado.envios.email.ignorado, true);
  assert.equal(requisicoesSlack.length, 1);
  assert.equal(emails.length, 1);

  contexto.gerarAlertasPerformance();
  assert.equal(
    mock.aba.getValores()[0][5],
    "Data do registro",
    "A rotina legada não deve apagar os metadados novos."
  );
  contexto.executarMonitoramentoDiario();
  assert.equal(requisicoesSlack.length, 1);
  assert.equal(emails.length, 1);

  const conjuntoModerado = await gerarAlertasPerformance({
    consultarPerformance: async () =>
      criarRespostaRegional([
        { regiao: "Centro-Oeste", sum: 132, sum_2: 10 },
        { regiao: "Nordeste", sum: 138, sum_2: 6 },
        { regiao: "Norte", sum: 118, sum_2: 7 },
        { regiao: "Sudeste", sum: 110, sum_2: 8 },
        { regiao: "Sul", sum: 106, sum_2: 60 }
      ])
  });
  const novosCriticos =
    contexto.processarComandoAlertas({
      ...conjuntoModerado,
      acao: "verificar"
    });
  assert.equal(novosCriticos.novosRegistros, 1);

  statusHttpSlack = 400;
  falharEmail = true;
  const falha = contexto.processarComandoAlertas({
    ...conjuntoModerado,
    acao: "enviar"
  });
  assert.equal(falha.sucesso, false);
  const mensagemNova =
    JSON.parse(requisicoesSlack[1].opcoes.payload).text;
  assert.match(mensagemNova, /CRÍTICO — Atingimento regional/);
  assert.doesNotMatch(mensagemNova, /Atingimento consolidado/);

  statusHttpSlack = 200;
  const reenvioExplicito =
    contexto.processarComandoAlertas({
      ...conjuntoModerado,
      acao: "enviar"
    });
  assert.equal(reenvioExplicito.envios.slack.sucesso, true);
  assert.equal(reenvioExplicito.envios.email.ignorado, true);
  assert.equal(reenvioExplicito.envios.email.sucesso, false);
  assert.equal(reenvioExplicito.sucesso, false);
  assert.equal(requisicoesSlack.length, 3);
  assert.equal(emails.length, 1);

  const historico =
    contexto.processarComandoAlertas({
      acao: "historico",
      limite: 50
    });
  assert.equal(historico.sucesso, true);
  assert.equal(historico.historico.length, 7);
  assert.equal(
    historico.historico[0].slack,
    "ENVIADO"
  );
  assert.equal(
    historico.historico[0].situacao,
    "ATIVO"
  );
  assert.equal(
    historico.historico[0].email,
    "INCERTO"
  );
  assert.equal(
    mock.aba.getValores()[0][0],
    "Região",
    "O cabeçalho legado deve ser preservado."
  );
  assert.equal(
    mock.aba.getValores()[1][0],
    "Sul",
    "Os registros legados devem ser preservados."
  );

  contexto.ContentService = {
    MimeType: { JSON: "JSON" },
    createTextOutput(texto) {
      return {
        setMimeType() {
          return this;
        },
        getContent() {
          return texto;
        }
      };
    }
  };
  contexto.obterPlanilhaProducaoSegura = () => true;
  vm.runInContext(codigoApi, contexto);
  const respostaApi = contexto.doPost({
    postData: {
      contents: JSON.stringify({
        ...conjuntoModerado,
        apiKey: "api-key-mock",
        comando: "/alertas",
        acao: "status"
      })
    }
  });
  const dadosApi = JSON.parse(respostaApi.getContent());
  assert.equal(dadosApi.sucesso, true);
  assert.equal(dadosApi.totalAtivos, 6);

  assert.equal(
    contexto.processarComandoAlertas({
      acao: "verificar_agendamento"
    }).agendamentoSeguro,
    true
  );
  gatilhos.push({
    getHandlerFunction: () => "executarMonitoramentoDiario"
  });
  assert.equal(
    contexto.processarComandoAlertas({
      acao: "verificar_agendamento"
    }).agendamentoSeguro,
    false
  );

  const monitoramentoSaudavel =
    contexto.processarComandoAlertas({
      ...conjuntoSaudavel,
      acao: "monitorar"
    });
  assert.equal(monitoramentoSaudavel.sucesso, true);
  assert.equal(monitoramentoSaudavel.totalAtivos, 0);
  assert.equal(requisicoesSlack.length, 3);

  const alertaRecorrente =
    contexto.processarComandoAlertas({
      ...conjuntoCritico,
      acao: "monitorar"
    });
  assert.equal(alertaRecorrente.sucesso, false);
  assert.equal(alertaRecorrente.novosRegistros, 6);
  assert.equal(requisicoesSlack.length, 4);

  console.log("Alertas proativos: testes essenciais aprovados.");
}

executarTestes().catch(erro => {
  console.error(erro);
  process.exitCode = 1;
});
