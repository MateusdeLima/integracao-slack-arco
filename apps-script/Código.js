
function gerarRelatorioGerencial() {
  const planilha = SpreadsheetApp.getActiveSpreadsheet();

  const dados = planilha.getSheetByName("Dados_Renovacoes");
  const relatorio = planilha.getSheetByName("Relatorio_Gerencial");

  const registros = dados.getDataRange().getValues();

  // Remove o cabeçalho
  registros.shift();

  let metaTotal = 0;
  let realizadoTotal = 0;

  const resultados = [];

  registros.forEach(linha => {
    const regiao = linha[0];
    const meta = Number(linha[1]);
    const realizado = Number(linha[2]);

    if (!regiao || !Number.isFinite(meta) ||
        !Number.isFinite(realizado)) return;

    const percentual = meta > 0
      ? (realizado / meta) * 100
      : 0;

    metaTotal += meta;
    realizadoTotal += realizado;

    resultados.push([
      regiao,
      meta,
      realizado,
      percentual / 100,
      percentual < 80 ? "Abaixo da meta" : "Dentro da meta"
    ]);
  });

  relatorio.clearContents();

  const cabecalho = [
    "Região",
    "Meta",
    "Realizado",
    "Atingimento",
    "Status"
  ];

  relatorio.getRange(1, 1, 1, 5)
    .setValues([cabecalho]);

  if (resultados.length > 0) {
    relatorio.getRange(2, 1, resultados.length, 5)
      .setValues(resultados);

    relatorio.getRange(2, 4, resultados.length, 1)
      .setNumberFormat("0.00%");
  }

  const linhaTotal = resultados.length + 2;

  relatorio.getRange(linhaTotal, 1, 1, 5)
    .setValues([[
      "TOTAL",
      metaTotal,
      realizadoTotal,
      metaTotal > 0 ? realizadoTotal / metaTotal : 0,
      ""
    ]]);

  relatorio.getRange(linhaTotal, 4)
    .setNumberFormat("0.00%");

  relatorio.getRange(1, 1, 1, 5)
    .setFontWeight("bold");

  relatorio.getRange(linhaTotal, 1, 1, 5)
    .setFontWeight("bold");

  relatorio.autoResizeColumns(1, 5);

  SpreadsheetApp.getUi().alert(
    "Relatório gerencial gerado com sucesso!"
  );
}



function atualizarDashboard() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const dados = ss.getSheetByName("Dados_Renovacoes");
  const dash = ss.getSheetByName("Dashboard");

  if (!dados || !dash) {
    throw new Error("Verifique as abas Dados_Renovacoes e Dashboard.");
  }

  const ultimaLinha = dados.getLastRow();

  if (ultimaLinha < 2) {
    throw new Error("Não existem dados para atualizar.");
  }

  const valores = dados.getRange(2, 1, ultimaLinha - 1, 4).getValues();

  let metaTotal = 0;
  let realizadoTotal = 0;
  const regioes = [];

  valores.forEach(linha => {
    const regiao = String(linha[0] || "").trim();
    const meta = Number(linha[1]) || 0;
    const realizado = Number(linha[2]) || 0;

    if (!regiao || regiao.toUpperCase() === "TOTAL") return;

    metaTotal += meta;
    realizadoTotal += realizado;

    regioes.push([regiao, meta, realizado]);
  });

  const atingimento = metaTotal > 0
    ? realizadoTotal / metaTotal
    : 0;

  // Limpa somente a área utilizada pelo dashboard.
  dash.getRange("A1:C20").clearContent();

  // Remove gráficos antigos para evitar duplicação.
  dash.getCharts().forEach(grafico => {
    dash.removeChart(grafico);
  });

  // Título principal.
  dash.getRange("A1")
    .setValue("DASHBOARD DE PERFORMANCE")
    .setFontSize(20)
    .setFontWeight("bold");

  // Indicadores principais.
  dash.getRange("A3:C3").setValues([[
    "META TOTAL",
    "REALIZADO",
    "ATINGIMENTO"
  ]]);

  dash.getRange("A4:C4").setValues([[
    metaTotal,
    realizadoTotal,
    atingimento
  ]]);

  dash.getRange("C4").setNumberFormat("0.00%");

  dash.getRange("A3:C3")
    .setFontWeight("bold")
    .setBackground("#17365D")
    .setFontColor("#FFFFFF");

  dash.getRange("A4:C4")
    .setFontSize(16)
    .setFontWeight("bold");

  // Tabela de resultados por região.
  dash.getRange("A7:C7").setValues([[
    "Região",
    "Meta",
    "Realizado"
  ]]);

  dash.getRange("A7:C7")
    .setFontWeight("bold")
    .setBackground("#17365D")
    .setFontColor("#FFFFFF");

  if (regioes.length > 0) {
    dash.getRange(8, 1, regioes.length, 3)
      .setValues(regioes);
  }

  // Gráfico corrigido.
  const intervaloGrafico = dash.getRange(
    7, 1, regioes.length + 1, 3
  );

  const grafico = dash.newChart()
    .setChartType(Charts.ChartType.COLUMN)
    .addRange(intervaloGrafico)
    .setNumHeaders(1)
    .setOption("title", "Metas vs Realizado por Região")
    .setOption("hAxis", {
      title: "Região"
    })
    .setOption("vAxis", {
      title: "Quantidade",
      minValue: 0
    })
    .setOption("legend", {
      position: "bottom"
    })
    .setOption("colors", [
      "#4285F4",
      "#EA4335"
    ])
    .setOption("width", 850)
    .setOption("height", 450)
    .setPosition(7, 5, 0, 0)
    .build();

  dash.insertChart(grafico);

  // Ajustes visuais.
  dash.setColumnWidth(1, 180);
  dash.setColumnWidth(2, 130);
  dash.setColumnWidth(3, 150);

  dash.getRange("A7:C" + (7 + regioes.length))
    .setHorizontalAlignment("center");

  dash.getRange("A7:A" + (7 + regioes.length))
    .setHorizontalAlignment("left");

  SpreadsheetApp.flush();

  Logger.log("Dashboard atualizado com sucesso!");
  Logger.log("Meta total: " + metaTotal);
  Logger.log("Realizado total: " + realizadoTotal);
  Logger.log("Atingimento: " + (atingimento * 100).toFixed(2) + "%");
}

function gerarAlertasPerformance() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  const dados = ss.getSheetByName("Dados_Renovacoes");

  if (!dados) {
    throw new Error("A aba Dados_Renovacoes não foi encontrada.");
  }

  // Cria a aba de alertas caso ainda não exista.
  let alertas = ss.getSheetByName("Alertas_Performance");

  if (!alertas) {
    alertas = ss.insertSheet("Alertas_Performance");
  }

  const cabecalhoExistente = alertas.getLastColumn() > 0
    ? alertas.getRange(
        1,
        1,
        1,
        alertas.getLastColumn()
      ).getValues()[0].map(valor => String(valor || "").trim())
    : [];

  if (cabecalhoExistente.includes("Chave do alerta")) {
    Logger.log(
      "A aba contém histórico persistente de alertas; " +
      "a rotina legada não irá limpá-la."
    );
    return;
  }

  // Mantém as colunas legadas e não apaga metadados adicionados à direita.
  alertas.getRange(
    1,
    1,
    alertas.getMaxRows(),
    5
  ).clearContent();

  const ultimaLinha = dados.getLastRow();

  if (ultimaLinha < 2) {
    throw new Error("Não existem dados para analisar.");
  }

  const valores = dados.getRange(
    2, 1, ultimaLinha - 1, 4
  ).getValues();

  const resultados = [];

  valores.forEach(linha => {
    const regiao = String(linha[0] || "").trim();

    if (!regiao || regiao.toUpperCase() === "TOTAL") {
      return;
    }

    const meta = Number(linha[1]) || 0;
    const realizado = Number(linha[2]) || 0;

    const atingimento = meta > 0
      ? realizado / meta
      : 0;

    let status = "";

    if (meta <= 0) {
      status = "Sem meta definida";
    } else if (atingimento < 0.50) {
      status = "Crítico";
    } else if (atingimento < 0.80) {
      status = "Atenção";
    } else if (atingimento < 1) {
      status = "Próximo da meta";
    } else {
      status = "Meta atingida";
    }

    resultados.push([
      regiao,
      meta,
      realizado,
      atingimento,
      status
    ]);
  });

  // Cabeçalhos.
  alertas.getRange("A1:E1").setValues([[
    "Região",
    "Meta",
    "Realizado",
    "Atingimento",
    "Status"
  ]]);

  // Insere os resultados.
  if (resultados.length > 0) {
    alertas.getRange(
      2, 1, resultados.length, 5
    ).setValues(resultados);

    alertas.getRange(
      2, 4, resultados.length, 1
    ).setNumberFormat("0.00%");

    // Cores automáticas por classificação.
    resultados.forEach((linha, indice) => {
      const status = linha[4];
      const celula = alertas.getRange(indice + 2, 5);

      if (status === "Crítico") {
        celula.setBackground("#F4CCCC");
      } else if (status === "Atenção") {
        celula.setBackground("#FFF2CC");
      } else if (status === "Próximo da meta") {
        celula.setBackground("#D9EAD3");
      } else if (status === "Meta atingida") {
        celula.setBackground("#B6D7A8");
      } else {
        celula.setBackground("#D9D9D9");
      }
    });
  }

  // Formatação do cabeçalho.
  alertas.getRange("A1:E1")
    .setBackground("#17365D")
    .setFontColor("#FFFFFF")
    .setFontWeight("bold");

  alertas.setFrozenRows(1);
  alertas.autoResizeColumns(1, 5);

  Logger.log("Alertas de performance gerados com sucesso!");
}

function gerarResumoExecutivo() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const aba = ss.getSheetByName("Alertas_Performance");

  if (!aba || aba.getLastRow() < 2) {
    throw new Error("Execute gerarAlertasPerformance primeiro.");
  }

  const dados = aba.getRange(
    2, 1, aba.getLastRow() - 1, 5
  ).getValues();

  const validos = dados.filter(linha =>
    linha[0] && linha[4] !== "Sem meta definida"
  );

  if (validos.length === 0) {
    throw new Error("Não existem regiões válidas para analisar.");
  }

  const metaTotal = validos.reduce(
    (soma, linha) => soma + Number(linha[1]), 0
  );

  const realizadoTotal = validos.reduce(
    (soma, linha) => soma + Number(linha[2]), 0
  );

  const taxa = metaTotal > 0
    ? realizadoTotal / metaTotal * 100
    : 0;

  const ordenados = [...validos].sort(
    (a, b) => b[3] - a[3]
  );

  const melhor = ordenados[0];
  const pior = ordenados[ordenados.length - 1];

  const criticos = validos.filter(
    linha => linha[4] === "Crítico"
  ).length;

  const resumo = [
    "RELATÓRIO EXECUTIVO DE PERFORMANCE",
    "",
    `Meta total: ${metaTotal}`,
    `Realizado total: ${realizadoTotal}`,
    `Atingimento: ${taxa.toFixed(2)}%`,
    `Diferença para a meta: ${metaTotal - realizadoTotal}`,
    "",
    `Regiões críticas: ${criticos} de ${validos.length}`,
    `Melhor desempenho: ${melhor[0]} (${(melhor[3] * 100).toFixed(2)}%)`,
    `Menor desempenho: ${pior[0]} (${(pior[3] * 100).toFixed(2)}%)`,
    "",
    "Recomendação:",
    "Investigar as causas do baixo atingimento e",
    "priorizar as regiões com menores indicadores."
  ].join("\n");

  let relatorio = ss.getSheetByName("Resumo_Executivo");

  if (!relatorio) {
    relatorio = ss.insertSheet("Resumo_Executivo");
  }

  relatorio.clear();
  relatorio.getRange("A1").setValue(resumo);
  relatorio.setColumnWidth(1, 650);
  relatorio.setRowHeight(1, 350);
  relatorio.getRange("A1")
    .setWrap(true)
    .setVerticalAlignment("top");

  Logger.log(resumo);
}

function enviarRelatorioPerformance(
  conteudoRelatorio,
  assuntoPersonalizado
) {
  let relatorio = conteudoRelatorio;

  if (relatorio === undefined) {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const aba = ss.getSheetByName("Resumo_Executivo");

    if (!aba) {
      throw new Error("A aba Resumo_Executivo não existe.");
    }

    relatorio = aba.getRange("A1").getValue();
  }

  if (!relatorio || !String(relatorio).trim()) {
    throw new Error("O relatório executivo está vazio.");
  }

  // Ambiente de testes: envia apenas para sua própria conta.
  const destinatario = Session.getEffectiveUser().getEmail();

  if (!destinatario) {
    throw new Error("Não foi possível identificar o e-mail.");
  }

  const assunto = assuntoPersonalizado ||
    "Relatório de Performance - Renovações";

  const mensagem =
    "Olá,\n\n" +
    "Segue o relatório de acompanhamento de performance.\n\n" +
    relatorio +
    "\n\nAtenciosamente,\n" +
    "Automação de Planejamento e Performance";

  MailApp.sendEmail({
    to: destinatario,
    subject: assunto,
    body: mensagem
  });

  Logger.log("Relatório enviado ao destinatário autorizado.");
}



function executarMonitoramentoDiario() {
  const inicio = new Date();

  Logger.log("===== INÍCIO DO MONITORAMENTO =====");

  try {
    // ETAPA 1 — Validar a planilha
    const planilha = SpreadsheetApp.getActiveSpreadsheet();

    if (!planilha) {
      throw new Error("Planilha não encontrada.");
    }

    const abaDados = planilha.getSheetByName(
      "Dados_Renovacoes"
    );

    const abaAlertas = planilha.getSheetByName(
      "Alertas_Performance"
    );

    if (!abaDados || !abaAlertas) {
      throw new Error(
        "Uma ou mais abas obrigatórias não foram encontradas."
      );
    }

    const cabecalhoAlertas = abaAlertas.getLastColumn() > 0
      ? abaAlertas.getRange(
          1,
          1,
          1,
          abaAlertas.getLastColumn()
        ).getValues()[0].map(valor => String(valor || "").trim())
      : [];
    if (cabecalhoAlertas.includes("Chave do alerta")) {
      Logger.log(
        "Monitoramento legado suspenso; o fluxo proativo " +
        "controla a distribuição."
      );
      return;
    }

    Logger.log("Planilha validada com sucesso.");

    // ETAPA 2 — Validar os dados
    if (abaDados.getLastRow() < 2) {
      throw new Error(
        "A aba Dados_Renovacoes não possui registros."
      );
    }

    if (abaAlertas.getLastRow() < 2) {
      throw new Error(
        "A aba Alertas_Performance está vazia."
      );
    }

    Logger.log("Dados disponíveis para monitoramento.");

    // ETAPA 3 — Enviar alertas para o Slack
    try {
      enviarAlertasPerformanceSlack();
      Logger.log("ETAPA SLACK: concluída.");
    } catch (erroSlack) {
      Logger.log(
        "ERRO NO SLACK: " + erroSlack.message
      );
    }

    // ETAPA 4 — Enviar relatório por e-mail
    try {
      enviarRelatorioPerformance();

      Logger.log(
        "ETAPA E-MAIL: relatório enviado com sucesso."
      );

    } catch (erroEmail) {
      Logger.log(
        "ERRO NO ENVIO DO E-MAIL: " + erroEmail.message
      );

      throw erroEmail;
    }


    // ETAPA 5 — Registrar conclusão
    const duracao = (
      new Date().getTime() - inicio.getTime()
    ) / 1000;

    Logger.log(
      "Monitoramento concluído em " +
      duracao.toFixed(2) +
      " segundos."
    );

  } catch (erro) {
    Logger.log(
      "ERRO NO MONITORAMENTO: " + erro.message
    );

    throw erro;
  }
}



function enviarMensagemSlackConfigurada_(mensagem, webhookUrl) {
  const url = webhookUrl ||
    PropertiesService
      .getScriptProperties()
      .getProperty("SLACK_WEBHOOK_URL");

  if (!url) {
    throw new Error("Webhook do Slack não configurado.");
  }

  const resposta = UrlFetchApp.fetch(url, {
    method: "post",
    contentType: "application/json",
    payload: JSON.stringify({ text: mensagem }),
    muteHttpExceptions: true
  });

  if (resposta.getResponseCode() !== 200) {
    throw new Error(
      "Erro ao enviar mensagem ao Slack: " +
      resposta.getResponseCode()
    );
  }
}

function enviarAlertasPerformanceSlack(mensagemRelatorio) {
  if (
    typeof mensagemRelatorio === "string" &&
    mensagemRelatorio.trim()
  ) {
    enviarMensagemSlackConfigurada_(
      mensagemRelatorio
    );
    Logger.log("Relatório enviado ao canal Slack configurado.");
    return;
  }

  const planilha = SpreadsheetApp.getActiveSpreadsheet();

  if (!planilha) {
    throw new Error("Planilha não encontrada.");
  }

  const aba = planilha.getSheetByName("Alertas_Performance");

  if (!aba) {
    throw new Error("Aba Alertas_Performance não encontrada.");
  }

  const webhookUrl = PropertiesService
    .getScriptProperties()
    .getProperty("SLACK_WEBHOOK_URL");

  if (!webhookUrl) {
    throw new Error("Webhook do Slack não configurado.");
  }

  const dados = aba.getDataRange().getValues();
  const cabecalho = dados[0].map(valor =>
    String(valor).trim()
  );

  const indiceRegiao = cabecalho.indexOf("Região");
  const indiceMeta = cabecalho.indexOf("Meta");
  const indiceRealizado = cabecalho.indexOf("Realizado");
  const indiceAtingimento = cabecalho.indexOf("Atingimento");
  const indiceStatus = cabecalho.indexOf("Status");

  const indices = [
    indiceRegiao,
    indiceMeta,
    indiceRealizado,
    indiceAtingimento,
    indiceStatus
  ];

  if (indices.some(indice => indice === -1)) {
    throw new Error(
      "Colunas obrigatórias não encontradas na aba de alertas."
    );
  }

  let mensagem =
    "🚨 *ALERTA DE PERFORMANCE — ARCO EDUCAÇÃO*\n\n";

  let quantidadeCritica = 0;

  for (let i = 1; i < dados.length; i++) {
    const linha = dados[i];

    const status = String(
      linha[indiceStatus]
    ).trim();

    if (status.toLowerCase() !== "crítico") {
      continue;
    }

    const regiao = linha[indiceRegiao];
    const meta = linha[indiceMeta];
    const realizado = linha[indiceRealizado];
    const atingimento = Number(
      linha[indiceAtingimento]
    );

    mensagem += `📍 *${regiao}*\n`;
    mensagem += `Meta: ${meta}\n`;
    mensagem += `Realizado: ${realizado}\n`;
    mensagem +=
      `Atingimento: ${(atingimento * 100).toFixed(2)}%\n`;
    mensagem += `Status: 🔴 ${status}\n\n`;

    quantidadeCritica++;
  }

  if (quantidadeCritica === 0) {
    Logger.log("Nenhuma região crítica encontrada.");
    return;
  }

  mensagem +=
    `⚠️ *Total de regiões críticas: ${quantidadeCritica}*\n`;

  mensagem +=
    "📊 Recomendação: investigar os desvios e priorizar ações corretivas.";

  enviarMensagemSlackConfigurada_(
    mensagem,
    webhookUrl
  );

  Logger.log("Alertas enviados ao Slack com sucesso!");
}
