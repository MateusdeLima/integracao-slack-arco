const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const {
  adaptarDadosMetabase
} = require("./metabase-analise");

const {
  gerarRelatorioPerformance,
  publicarRelatorioAppsScript
} = require("./relatorios");

const respostaRegional = adaptarDadosMetabase({
  sucesso: true,
  perguntaId: 40,
  nome: "Metas vs Realizado - Renovações por Região",
  link: "https://metabase.example.invalid/question/40",
  tempoExecucaoMs: 15,
  colunas: [
    { nome: "regiao", exibicao: "Regiao" },
    { nome: "sum", exibicao: "Soma de Meta" },
    { nome: "sum_2", exibicao: "Soma de Realizado" }
  ],
  registros: [
    { regiao: "Centro-Oeste", sum: 132, sum_2: 10 },
    { regiao: "Nordeste", sum: 138, sum_2: 6 },
    { regiao: "Norte", sum: 118, sum_2: 7 },
    { regiao: "Sudeste", sum: 110, sum_2: 8 },
    { regiao: "Sul", sum: 106, sum_2: 9 }
  ]
});

const indicadoresFicticios = {
  contratos_renovados: {
    sucesso: true,
    nome: "KPI - Total de Contratos Renovados",
    link: "https://metabase.example.invalid/question/41",
    registros: [{ count: 40 }]
  },
  receita_renovada: {
    sucesso: true,
    nome: "KPI - Receita Anual Renovada",
    link: "https://metabase.example.invalid/question/42",
    registros: [{ sum: 4190189 }]
  },
  taxa_renovacao: {
    sucesso: true,
    nome: "KPI - Taxa de Renovação",
    link: "https://metabase.example.invalid/question/43",
    registros: [{ taxa_renovacao_pct: 75.47 }]
  },
  conversao_comercial: {
    sucesso: true,
    nome: "KPI - Conversão Comercial",
    link: "https://metabase.example.invalid/question/44",
    registros: [{ conversao_comercial_pct: 65.48 }]
  },
  participacao_professores: {
    sucesso: true,
    nome: "Participação dos Professores por Região (%)",
    link: "https://metabase.example.invalid/question/45",
    registros: [
      {
        regiao: "Sul",
        professores_convidados: 1784,
        professores_concluintes: 927,
        taxa_participacao_pct: 51.96
      }
    ]
  }
};

function criarAbas(maxColunasGerencial = 5) {
  function criarAba(nome, maxColunas) {
    return {
      nome,
      maxColunas,
      maxLinhas: 100,
      valores: [],
      limpezas: 0,
      getName() {
        return nome;
      },
      getMaxColumns() {
        return maxColunas;
      },
      getMaxRows() {
        return this.maxLinhas;
      },
      clearContents() {
        this.limpezas++;
        this.valores = [];
      },
      getRange(linha, coluna, numeroLinhas, numeroColunas) {
        const aba = this;
        const range = {
          setValues(valores) {
            aba.valores = valores;
            return range;
          },
          setValue(valor) {
            aba.valorA1 = valor;
            return range;
          },
          setFontWeight() {
            return range;
          },
          setWrap() {
            return range;
          },
          setVerticalAlignment() {
            return range;
          }
        };
        return range;
      },
      setFrozenRows() {},
      autoResizeColumns() {},
      setColumnWidth() {},
      setRowHeight() {}
    };
  }

  const abas = {
    Relatorio_Gerencial: criarAba(
      "Relatorio_Gerencial",
      maxColunasGerencial
    ),
    Resumo_Executivo: criarAba(
      "Resumo_Executivo",
      1
    ),
    Dados_Renovacoes: criarAba(
      "Dados_Renovacoes",
      5
    ),
    Outra_Aba: criarAba("Outra_Aba", 5)
  };

  return {
    abas,
    planilha: {
      getSheetByName(nome) {
        return abas[nome] || null;
      }
    }
  };
}

async function executarTestes() {
  const relatorio = await gerarRelatorioPerformance({
    consultarRegional: async () => respostaRegional,
    executarConsultaCatalogo: async chave => {
      assert.ok(indicadoresFicticios[chave]);
      return indicadoresFicticios[chave];
    },
    geradoEm: new Date("2026-12-04T12:00:00.000Z")
  });

  assert.equal(relatorio.dadosRegionais.metaTotal, 604);
  assert.equal(relatorio.dadosRegionais.realizadoTotal, 40);
  assert.equal(relatorio.dadosRegionais.atingimento, 6.62);
  assert.equal(relatorio.dadosRegionais.gap, 564);
  assert.equal(relatorio.ranking.length, 5);
  assert.equal(relatorio.regioesCriticas.length, 5);
  assert.equal(relatorio.indicadoresMetabase.length, 5);
  assert.match(relatorio.textoGerencial, /4190189|4\.190\.189/);
  assert.match(relatorio.textoExecutivo, /Gap 564/);
  assert.match(relatorio.textoExecutivo, /America\/Sao_Paulo/);
  assert.doesNotMatch(
    relatorio.textoExecutivo,
    /tendência de crescimento|queda comprovada/i
  );

  let payloadAppsScript;
  const respostaPublicacao =
    await publicarRelatorioAppsScript(
      "distribuir",
      relatorio,
      {
        ambiente: {
          APPS_SCRIPT_URL:
            "https://script.google.com/macros/s/demo/exec",
          APPS_SCRIPT_API_KEY: "api-key-mock"
        },
        fetch: async (url, opcoes) => {
          assert.equal(
            url,
            "https://script.google.com/macros/s/demo/exec"
          );
          payloadAppsScript = JSON.parse(opcoes.body);
          return {
            ok: true,
            json: async () => ({
              sucesso: true,
              atualizado: true,
              envios: {
                slack: { sucesso: true },
                email: { sucesso: true }
              }
            })
          };
        }
      }
    );

  assert.equal(payloadAppsScript.comando, "/relatorio");
  assert.equal(payloadAppsScript.acao, "distribuir");
  assert.equal(payloadAppsScript.apiKey, "api-key-mock");
  assert.equal(respostaPublicacao.atualizado, true);

  const mock = criarAbas();
  const gatilhos = [];
  const propriedades = new Map();
  const requisicoesSlack = [];
  const emails = [];

  const contexto = vm.createContext({
    SpreadsheetApp: {
      getActiveSpreadsheet: () => mock.planilha
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: chave =>
          chave === "SLACK_WEBHOOK_URL"
            ? "https://hooks.slack.invalid/demo"
            : propriedades.get(chave) || null,
        setProperty: (chave, valor) => {
          propriedades.set(chave, valor);
        }
      })
    },
    ScriptApp: {
      getProjectTriggers: () => gatilhos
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
    Utilities: {
      formatDate(data, fuso, formato) {
        assert.equal(fuso, "America/Sao_Paulo");
        return formato === "u" ? "5" : "2026-12-04";
      }
    },
    Session: {
      getEffectiveUser: () => ({
        getEmail: () => "destinatario-autorizado@example.invalid"
      })
    },
    MailApp: {
      sendEmail: mensagem => emails.push(mensagem)
    },
    UrlFetchApp: {
      fetch: (url, opcoes) => {
        requisicoesSlack.push({ url, opcoes });
        return {
          getResponseCode: () => 200,
          getContentText: () => "ok"
        };
      }
    },
    Logger: {
      log() {}
    }
  });

  const codigoExistente = fs.readFileSync(
    path.join(__dirname, "apps-script", "Código.js"),
    "utf8"
  );
  const codigoRelatorios = fs.readFileSync(
    path.join(
      __dirname,
      "apps-script",
      "RelatoriosAutomatizados.js"
    ),
    "utf8"
  );

  vm.runInContext(codigoExistente, contexto);
  vm.runInContext(codigoRelatorios, contexto);

  const atualizado = contexto.processarComandoRelatorio({
    acao: "atualizar",
    relatorio
  });

  assert.equal(atualizado.sucesso, true);
  assert.equal(mock.abas.Relatorio_Gerencial.limpezas, 1);
  assert.equal(mock.abas.Resumo_Executivo.limpezas, 1);
  assert.equal(mock.abas.Dados_Renovacoes.limpezas, 0);
  assert.equal(mock.abas.Outra_Aba.limpezas, 0);
  assert.ok(
    mock.abas.Relatorio_Gerencial.valores
      .some(linha => linha[0] === "RANKING REGIONAL — ATINGIMENTO")
  );
  assert.match(mock.abas.Resumo_Executivo.valorA1, /Gap 564/);

  const distribuido = contexto.processarComandoRelatorio({
    acao: "distribuir",
    relatorio
  });

  assert.equal(distribuido.sucesso, true);
  assert.equal(distribuido.envios.slack.sucesso, true);
  assert.equal(distribuido.envios.email.sucesso, true);
  assert.equal(requisicoesSlack.length, 1);
  assert.match(
    JSON.parse(requisicoesSlack[0].opcoes.payload).text,
    /RELATÓRIO GERENCIAL/
  );
  assert.equal(emails.length, 1);
  assert.equal(
    emails[0].to,
    "destinatario-autorizado@example.invalid"
  );

  const gatilhosValidos =
    contexto.processarComandoRelatorio({
      acao: "verificar_agendamento"
    });
  assert.equal(gatilhosValidos.agendamentoSeguro, true);

  gatilhos.push({
    getHandlerFunction: () => "executarMonitoramentoDiario"
  });
  const gatilhosDuplicados =
    contexto.processarComandoRelatorio({
      acao: "verificar_agendamento"
    });
  assert.equal(gatilhosDuplicados.agendamentoSeguro, false);

  gatilhos.length = 0;
  const agendado = contexto.processarComandoRelatorio({
    acao: "distribuir_agendado",
    relatorio
  });
  assert.equal(agendado.sucesso, true);

  const enviosAntesDaDuplicidade = emails.length;
  const duplicado = contexto.processarComandoRelatorio({
    acao: "distribuir_agendado",
    relatorio
  });
  assert.equal(duplicado.sucesso, false);
  assert.equal(emails.length, enviosAntesDaDuplicidade);

  const estruturaInsuficiente = criarAbas(4);
  const contextoEstrutura = vm.createContext({
    SpreadsheetApp: {
      getActiveSpreadsheet: () => estruturaInsuficiente.planilha
    },
    Logger: { log() {} },
    ScriptApp: { getProjectTriggers: () => [] }
  });
  vm.runInContext(codigoRelatorios, contextoEstrutura);

  const rejeitado = contextoEstrutura.processarComandoRelatorio({
    acao: "atualizar",
    relatorio
  });
  assert.equal(rejeitado.sucesso, false);
  assert.equal(
    estruturaInsuficiente.abas.Relatorio_Gerencial.limpezas,
    0
  );

  console.log("Relatórios automatizados: testes essenciais aprovados.");
}

executarTestes().catch(erro => {
  console.error(erro.message);
  process.exitCode = 1;
});
