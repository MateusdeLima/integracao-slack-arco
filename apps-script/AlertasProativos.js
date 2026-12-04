const CONFIG_ALERTAS_PROATIVOS = Object.freeze({
  aba: "Alertas_Performance",
  fusoHorario: "America/Sao_Paulo",
  limiteHistorico: 50,
  handlersExistentes: Object.freeze([
    "executarMonitoramentoDiario",
    "gerarAlertasPerformance",
    "gerarResumoExecutivo",
    "gerarRelatorioGerencial",
    "enviarRelatorioPerformance",
    "enviarAlertasPerformanceSlack"
  ]),
  colunas: Object.freeze([
    "Data do registro",
    "Chave do alerta",
    "Classificação",
    "Indicador",
    "Região",
    "Valor atual",
    "Limite configurado",
    "Unidade",
    "Data da consulta",
    "Fonte",
    "Link Metabase",
    "Mensagem",
    "Estado",
    "Situação",
    "Slack",
    "E-mail",
    "Última tentativa",
    "Falha Slack",
    "Falha e-mail"
  ])
});

function exigirAlertaProativo(condicao, mensagem) {
  if (!condicao) {
    throw new Error(mensagem);
  }
}

function validarTextoAlertaProativo(valor, nome) {
  exigirAlertaProativo(
    typeof valor === "string" && valor.trim(),
    nome + " inválido."
  );
}

function validarNumeroAlertaProativo(valor, nome, minimo) {
  exigirAlertaProativo(
    typeof valor === "number" &&
    Number.isFinite(valor) &&
    valor >= minimo,
    nome + " inválido."
  );
}

function validarCargaAlertasProativos(dados) {
  exigirAlertaProativo(
    dados &&
    typeof dados === "object" &&
    !Array.isArray(dados),
    "Dados de alertas ausentes."
  );
  exigirAlertaProativo(
    typeof dados.dataVerificacao === "string" &&
    Number.isFinite(Date.parse(dados.dataVerificacao)),
    "Data da verificação inválida."
  );
  exigirAlertaProativo(
    typeof dados.dataDados === "string" &&
    Number.isFinite(Date.parse(dados.dataDados)),
    "Data de referência dos dados inválida."
  );
  validarTextoAlertaProativo(dados.fonte, "Fonte");
  validarTextoAlertaProativo(
    dados.textoNotificacao,
    "Mensagem de notificação"
  );
  validarNumeroAlertaProativo(
    dados.limiteCriticidade,
    "Limite de criticidade",
    0
  );
  validarNumeroAlertaProativo(
    dados.metaTotal,
    "Meta consolidada",
    1
  );
  validarNumeroAlertaProativo(
    dados.realizadoTotal,
    "Realizado consolidado",
    0
  );
  validarNumeroAlertaProativo(
    dados.atingimento,
    "Atingimento consolidado",
    0
  );
  exigirAlertaProativo(
    typeof dados.gap === "number" &&
    Number.isFinite(dados.gap) &&
    Math.abs(dados.gap - (dados.metaTotal - dados.realizadoTotal)) < 0.02,
    "Gap consolidado inconsistente."
  );
  exigirAlertaProativo(
    Array.isArray(dados.alertas) &&
    Array.isArray(dados.prioridades) &&
    Array.isArray(dados.recomendacoes) &&
    Number.isFinite(dados.concentracao) &&
    dados.concentracao >= 0 &&
    dados.concentracao <= 100,
    "Resumo de alertas inválido."
  );

  const chaves = new Set();
  for (const alerta of dados.alertas) {
    exigirAlertaProativo(
      alerta && typeof alerta === "object",
      "Registro de alerta inválido."
    );
    validarTextoAlertaProativo(alerta.chave, "Chave do alerta");
    validarTextoAlertaProativo(
      alerta.classificacao,
      "Classificação"
    );
    exigirAlertaProativo(
      ["CRÍTICO", "MUITO CRÍTICO"].includes(
        alerta.classificacao
      ),
      "Classificação de alerta não suportada."
    );
    validarTextoAlertaProativo(alerta.indicador, "Indicador");
    validarTextoAlertaProativo(alerta.unidade, "Unidade");
    validarTextoAlertaProativo(alerta.fonte, "Fonte do alerta");
    validarTextoAlertaProativo(alerta.mensagem, "Mensagem do alerta");
    validarNumeroAlertaProativo(
      alerta.valorAtual,
      "Valor atual",
      0
    );
    validarNumeroAlertaProativo(
      alerta.limiteConfigurado,
      "Limite configurado",
      0
    );
    exigirAlertaProativo(
      !chaves.has(alerta.chave),
      "Chave de alerta duplicada."
    );
    chaves.add(alerta.chave);
    if (alerta.regiao) {
      validarTextoAlertaProativo(alerta.regiao, "Região");
    }
    if (alerta.dashboardUrl !== null && alerta.dashboardUrl !== undefined) {
      validarTextoAlertaProativo(
        alerta.dashboardUrl,
        "Link Metabase"
      );
    }
  }

  for (const prioridade of dados.prioridades) {
    exigirAlertaProativo(
      prioridade &&
      typeof prioridade.regiao === "string" &&
      prioridade.regiao.trim() &&
      Number.isFinite(prioridade.pendente) &&
      prioridade.pendente >= 0,
      "Prioridade regional inválida."
    );
  }
  exigirAlertaProativo(
    dados.recomendacoes.every(item =>
      typeof item === "string" && item.trim()
    ),
    "Recomendação inválida."
  );
}

function obterPlanilhaAlertasProativos() {
  const planilha = SpreadsheetApp.getActiveSpreadsheet();
  exigirAlertaProativo(
    planilha,
    "Planilha ativa não encontrada."
  );
  const aba = planilha.getSheetByName(
    CONFIG_ALERTAS_PROATIVOS.aba
  );
  exigirAlertaProativo(
    aba,
    "A aba Alertas_Performance não existe."
  );
  return aba;
}

function carregarColunasAlertasProativos(aba, criar) {
  const ultimaColuna = aba.getLastColumn();
  exigirAlertaProativo(
    ultimaColuna > 0,
    "A aba Alertas_Performance não possui cabeçalho; estrutura preservada."
  );

  const cabecalho = aba
    .getRange(1, 1, 1, ultimaColuna)
    .getValues()[0]
    .map(valor => String(valor || "").trim());
  exigirAlertaProativo(
    cabecalho.some(Boolean),
    "O cabeçalho de Alertas_Performance está vazio; estrutura preservada."
  );

  const indices = {};
  cabecalho.forEach((nome, indice) => {
    if (nome && !indices[nome]) {
      indices[nome] = indice + 1;
    }
  });

  const faltantes = CONFIG_ALERTAS_PROATIVOS.colunas
    .filter(nome => !indices[nome]);
  if (faltantes.length && criar) {
    const colunaInicial = ultimaColuna + 1;
    const maxColunas = aba.getMaxColumns();
    const colunasNecessarias =
      colunaInicial + faltantes.length - 1;
    if (colunasNecessarias > maxColunas) {
      aba.insertColumnsAfter(
        maxColunas,
        colunasNecessarias - maxColunas
      );
    }

    faltantes.forEach((nome, indice) => {
      const coluna = colunaInicial + indice;
      aba.getRange(1, coluna).setValue(nome);
      indices[nome] = coluna;
    });
  }

  return {
    indices,
    ultimaColuna: criar
      ? Math.max(
          ultimaColuna,
          ...CONFIG_ALERTAS_PROATIVOS.colunas.map(
            nome => indices[nome] || 0
          )
        )
      : ultimaColuna,
    completo: faltantes.length === 0
  };
}

function lerRegistrosAlertasProativos(aba, estrutura) {
  const ultimaLinha = aba.getLastRow();
  if (ultimaLinha < 2 || !estrutura.completo) {
    return [];
  }

  const valores = aba
    .getRange(
      2,
      1,
      ultimaLinha - 1,
      estrutura.ultimaColuna
    )
    .getValues();
  return valores
    .map((linha, indice) => ({
      linha: indice + 2,
      valores: linha,
      chave: linha[estrutura.indices["Chave do alerta"] - 1],
      classificacao:
        linha[estrutura.indices["Classificação"] - 1],
      estado: linha[estrutura.indices.Estado - 1],
      situacao: linha[estrutura.indices["Situação"] - 1],
      slack: linha[estrutura.indices.Slack - 1],
      email: linha[estrutura.indices["E-mail"] - 1]
    }))
    .filter(registro =>
      typeof registro.chave === "string" &&
      registro.chave.trim()
    );
}

function mapearUltimoAlertaProativo(registros) {
  const ultimos = new Map();
  registros.forEach(registro => {
    const anterior = ultimos.get(registro.chave);
    if (!anterior || registro.linha > anterior.linha) {
      ultimos.set(registro.chave, registro);
    }
  });
  return ultimos;
}

function definirValorAlertaProativo(
  aba,
  estrutura,
  linha,
  coluna,
  valor
) {
  aba.getRange(linha, estrutura.indices[coluna]).setValue(valor);
}

function definirEstadoGeralAlertaProativo(
  aba,
  estrutura,
  registro
) {
  const slack = registro.slack;
  const email = registro.email;
  let estado = "PENDENTE";

  if (slack === "ENVIADO" && email === "ENVIADO") {
    estado = "ENVIADO";
  } else if (
    slack === "INCERTO" ||
    email === "INCERTO" ||
    slack === "ENVIANDO" ||
    email === "ENVIANDO"
  ) {
    estado = "INCERTO";
  } else if (
    slack === "FALHA" ||
    email === "FALHA"
  ) {
    estado =
      slack === "ENVIADO" || email === "ENVIADO"
        ? "PARCIAL"
        : "FALHA";
  } else if (
    slack === "ENVIADO" ||
    email === "ENVIADO"
  ) {
    estado = "PARCIAL";
  }

  registro.estado = estado;
  definirValorAlertaProativo(
    aba,
    estrutura,
    registro.linha,
    "Estado",
    estado
  );
}

function inserirAlertaProativo(aba, estrutura, dados, alerta) {
  const linha = Math.max(2, aba.getLastRow() + 1);
  const valores = Array(estrutura.ultimaColuna).fill("");
  const definir = (nome, valor) => {
    valores[estrutura.indices[nome] - 1] = valor;
  };

  definir("Data do registro", new Date().toISOString());
  definir("Chave do alerta", alerta.chave);
  definir("Classificação", alerta.classificacao);
  definir("Indicador", alerta.indicador);
  definir("Região", alerta.regiao || "");
  definir("Valor atual", alerta.valorAtual);
  definir("Limite configurado", alerta.limiteConfigurado);
  definir("Unidade", alerta.unidade);
  definir("Data da consulta", dados.dataDados);
  definir("Fonte", dados.fonte);
  definir("Link Metabase", alerta.dashboardUrl || "");
  definir("Mensagem", alerta.mensagem);
  definir("Estado", "PENDENTE");
  definir("Situação", "ATIVO");
  definir("Slack", "PENDENTE");
  definir("E-mail", "PENDENTE");
  definir("Última tentativa", "");
  definir("Falha Slack", "");
  definir("Falha e-mail", "");

  aba.getRange(
    linha,
    1,
    1,
    estrutura.ultimaColuna
  ).setValues([valores]);

  return {
    linha,
    valores,
    chave: alerta.chave,
    classificacao: alerta.classificacao,
    estado: "PENDENTE",
    slack: "PENDENTE",
    email: "PENDENTE"
  };
}

function registrarAlertasProativos(aba, estrutura, dados) {
  const registros =
    lerRegistrosAlertasProativos(aba, estrutura);
  const ultimos = mapearUltimoAlertaProativo(registros);
  const chavesAtuais = new Set(
    dados.alertas.map(alerta => alerta.chave)
  );
  ultimos.forEach(registro => {
    if (
      registro.situacao === "ATIVO" &&
      !chavesAtuais.has(registro.chave)
    ) {
      registro.situacao = "RESOLVIDO";
      definirValorAlertaProativo(
        aba,
        estrutura,
        registro.linha,
        "Situação",
        "RESOLVIDO"
      );
    }
  });
  let novos = 0;
  const atuais = new Map();

  dados.alertas.forEach(alerta => {
    let registro = ultimos.get(alerta.chave);
    const mesmaClassificacao =
      registro &&
      registro.classificacao === alerta.classificacao &&
      registro.situacao === "ATIVO";

    if (!mesmaClassificacao) {
      if (
        registro &&
        registro.situacao === "ATIVO"
      ) {
        registro.situacao = "SUPERADO";
        definirValorAlertaProativo(
          aba,
          estrutura,
          registro.linha,
          "Situação",
          "SUPERADO"
        );
      }

      registro =
        inserirAlertaProativo(aba, estrutura, dados, alerta);
      ultimos.set(alerta.chave, registro);
      novos++;
    }

    atuais.set(alerta.chave, registro);
  });

  return { atuais, novos };
}

function verificarGatilhosAlertasProativos() {
  const handlers = CONFIG_ALERTAS_PROATIVOS.handlersExistentes;
  const existentes = ScriptApp.getProjectTriggers()
    .map(gatilho => gatilho.getHandlerFunction())
    .filter(handler => handlers.includes(handler));
  Logger.log(
    existentes.length
      ? "Gatilhos legados encontrados: " + existentes.join(", ")
      : "Nenhum gatilho legado de monitoramento ou relatório encontrado."
  );
  return {
    seguro: existentes.length === 0,
    handlers: existentes
  };
}

function resumirStatusAlertasProativos(dados) {
  validarCargaAlertasProativos(dados);
  const aba = obterPlanilhaAlertasProativos();
  const estrutura = carregarColunasAlertasProativos(aba, false);
  const registros =
    lerRegistrosAlertasProativos(aba, estrutura);
  const ultimos = mapearUltimoAlertaProativo(registros);

  const pendentes = dados.alertas.filter(alerta => {
    const registro = ultimos.get(alerta.chave);
    return (
      !registro ||
      registro.classificacao !== alerta.classificacao ||
      registro.situacao !== "ATIVO" ||
      registro.estado !== "ENVIADO"
    );
  });

  return {
    sucesso: true,
    totalAtivos: dados.alertas.length,
    totalCriticos: dados.alertas.filter(
      alerta => alerta.classificacao === "CRÍTICO"
    ).length,
    totalMuitoCriticos: dados.alertas.filter(
      alerta => alerta.classificacao === "MUITO CRÍTICO"
    ).length,
    pendentesDistribuicao: pendentes.length,
    alertas: dados.alertas.map(alerta => ({
      chave: alerta.chave,
      classificacao: alerta.classificacao,
      indicador: alerta.indicador,
      regiao: alerta.regiao || "",
      valorAtual: alerta.valorAtual,
      limiteConfigurado: alerta.limiteConfigurado
    })),
    prioridades: dados.prioridades,
    concentracao: dados.concentracao,
    dataVerificacao: dados.dataVerificacao,
    fonte: dados.fonte
  };
}

function formatarFalhaAlertaProativo(erro, canal) {
  const mensagem = erro && String(erro.message || erro);
  const respostaSlack = canal === "Slack"
    ? mensagem.match(
        /^Erro ao enviar mensagem ao Slack: (\d{3})$/
      )
    : null;
  if (respostaSlack) {
    const codigo = Number(respostaSlack[1]);
    if (codigo >= 400 && codigo < 500) {
      return "FALHA";
    }
  }
  return "INCERTO";
}

function enviarCanalAlertasProativos(
  aba,
  estrutura,
  registros,
  dados,
  canal,
  modo
) {
  const coluna = canal === "Slack" ? "Slack" : "E-mail";
  const colunaFalha =
    canal === "Slack" ? "Falha Slack" : "Falha e-mail";
  const elegivel = registros.filter(registro =>
    registro[coluna === "Slack" ? "slack" : "email"] === "PENDENTE" ||
    (
      modo === "enviar" &&
      registro[coluna === "Slack" ? "slack" : "email"] === "FALHA"
    )
  );

  if (elegivel.length === 0) {
    const estadosNaoResolvidos = registros
      .map(registro =>
        registro[coluna === "Slack" ? "slack" : "email"]
      )
      .filter(estado =>
        ["FALHA", "INCERTO", "ENVIANDO"].includes(estado)
      );
    return estadosNaoResolvidos.length
      ? {
          sucesso: false,
          ignorado: true,
          estado: estadosNaoResolvidos[0],
          erro: "Entrega anterior requer revisão."
        }
      : { sucesso: true, ignorado: true };
  }

  const alertasAtuais = new Map(
    dados.alertas.map(alerta => [alerta.chave, alerta])
  );
  const mensagens = Array.from(new Set(
    elegivel
      .map(registro => {
        const atual = alertasAtuais.get(registro.chave);
        const alertaAtual =
          atual &&
          atual.classificacao === registro.classificacao
            ? atual.mensagem
            : null;
        return String(
          alertaAtual ||
          registro.valores[
            estrutura.indices.Mensagem - 1
          ] ||
          ""
        ).trim();
      })
      .filter(Boolean)
  ));
  if (mensagens.length === 0) {
    return {
      sucesso: false,
      ignorado: true,
      erro: "Mensagem do alerta indisponível."
    };
  }
  const textoNotificacao = mensagens.join("\n\n");

  const tentativa = new Date().toISOString();
  elegivel.forEach(registro => {
    registro[coluna === "Slack" ? "slack" : "email"] = "ENVIANDO";
    definirValorAlertaProativo(
      aba,
      estrutura,
      registro.linha,
      coluna,
      "ENVIANDO"
    );
    definirValorAlertaProativo(
      aba,
      estrutura,
      registro.linha,
      "Última tentativa",
      tentativa
    );
    definirValorAlertaProativo(
      aba,
      estrutura,
      registro.linha,
      colunaFalha,
      ""
    );
    definirEstadoGeralAlertaProativo(
      aba,
      estrutura,
      registro
    );
  });

  try {
    if (canal === "Slack") {
      enviarAlertasPerformanceSlack(
        textoNotificacao
      );
    } else {
      enviarRelatorioPerformance(
        textoNotificacao,
        "Alertas proativos de performance"
      );
    }

    elegivel.forEach(registro => {
      registro[coluna === "Slack" ? "slack" : "email"] =
        "ENVIADO";
      definirValorAlertaProativo(
        aba,
        estrutura,
        registro.linha,
        coluna,
        "ENVIADO"
      );
      definirValorAlertaProativo(
        aba,
        estrutura,
        registro.linha,
        colunaFalha,
        ""
      );
      definirEstadoGeralAlertaProativo(
        aba,
        estrutura,
        registro
      );
    });
    return { sucesso: true, ignorado: false };
  } catch (erro) {
    const estadoFalha =
      formatarFalhaAlertaProativo(erro, canal);
    elegivel.forEach(registro => {
      registro[coluna === "Slack" ? "slack" : "email"] =
        estadoFalha;
      definirValorAlertaProativo(
        aba,
        estrutura,
        registro.linha,
        coluna,
        estadoFalha
      );
      definirValorAlertaProativo(
        aba,
        estrutura,
        registro.linha,
        colunaFalha,
        estadoFalha === "FALHA"
          ? "Entrega rejeitada."
          : "Resultado da entrega não confirmado."
      );
      definirEstadoGeralAlertaProativo(
        aba,
        estrutura,
        registro
      );
    });
    Logger.log(
      "Falha ou resultado incerto na distribuição de alertas por " +
      canal + "."
    );
    return {
      sucesso: false,
      estado: estadoFalha,
      erro: estadoFalha === "FALHA"
        ? "Entrega rejeitada."
        : "Resultado da entrega não confirmado."
    };
  }
}

function processarHistoricoAlertasProativos(limite) {
  const maximo = Number.isSafeInteger(limite)
    ? limite
    : 10;
  exigirAlertaProativo(
    maximo >= 1 &&
    maximo <= CONFIG_ALERTAS_PROATIVOS.limiteHistorico,
    "Limite do histórico inválido."
  );

  const aba = obterPlanilhaAlertasProativos();
  const estrutura = carregarColunasAlertasProativos(aba, false);
  const registros =
    lerRegistrosAlertasProativos(aba, estrutura);
  const historico = registros
    .slice(-maximo)
    .reverse()
    .map(registro => ({
      registradoEm:
        registro.valores[
          estrutura.indices["Data do registro"] - 1
        ],
      chave: registro.chave,
      classificacao: registro.classificacao,
      indicador:
        registro.valores[
          estrutura.indices.Indicador - 1
        ],
      regiao:
        registro.valores[
          estrutura.indices["Região"] - 1
        ],
      valorAtual:
        registro.valores[
          estrutura.indices["Valor atual"] - 1
        ],
      limite:
        registro.valores[
          estrutura.indices["Limite configurado"] - 1
        ],
      estado: registro.estado,
      situacao: registro.situacao,
      slack: registro.slack,
      email: registro.email,
      falhaSlack:
        registro.valores[
          estrutura.indices["Falha Slack"] - 1
        ],
      falhaEmail:
        registro.valores[
          estrutura.indices["Falha e-mail"] - 1
        ]
    }));

  return {
    sucesso: true,
    historico
  };
}

function processarComandoAlertas(dados) {
  let lock = null;
  let lockAdquirido = false;

  try {
    exigirAlertaProativo(
      dados &&
      typeof dados === "object" &&
      !Array.isArray(dados),
      "Solicitação de alertas inválida."
    );

    if (dados.acao === "verificar_agendamento") {
      const verificacao =
        verificarGatilhosAlertasProativos();
      return {
        sucesso: true,
        agendamentoSeguro: verificacao.seguro,
        handlersExistentes: verificacao.handlers
      };
    }
    if (dados.acao === "historico") {
      return processarHistoricoAlertasProativos(
        dados.limite
      );
    }

    validarCargaAlertasProativos(dados);
    exigirAlertaProativo(
      ["status", "verificar", "enviar", "monitorar"]
        .includes(dados.acao),
      "Ação de alertas inválida."
    );

    if (dados.acao === "status") {
      return resumirStatusAlertasProativos(dados);
    }

    lock = LockService.getScriptLock();
    lockAdquirido = lock.tryLock(5000);
    exigirAlertaProativo(
      lockAdquirido,
      "Outra verificação de alertas está em andamento."
    );

    const aba = obterPlanilhaAlertasProativos();
    const estrutura = carregarColunasAlertasProativos(
      aba,
      true
    );
    const registro =
      registrarAlertasProativos(aba, estrutura, dados);
    const registrosAtuais = Array.from(
      registro.atuais.values()
    );

    if (dados.acao === "verificar") {
      return {
        sucesso: true,
        verificado: true,
        notificacoesEnviadas: false,
        totalAtivos: dados.alertas.length,
        novosRegistros: registro.novos,
        pendentesDistribuicao: registrosAtuais.filter(
          item =>
            item.slack !== "ENVIADO" ||
            item.email !== "ENVIADO"
        ).length,
        alertas: dados.alertas
      };
    }

    const slack = enviarCanalAlertasProativos(
      aba,
      estrutura,
      registrosAtuais,
      dados,
      "Slack",
      dados.acao
    );
    const email = enviarCanalAlertasProativos(
      aba,
      estrutura,
      registrosAtuais,
      dados,
      "E-mail",
      dados.acao
    );

    return {
      sucesso: slack.sucesso && email.sucesso,
      verificado: true,
      notificacoesTentadas:
        !slack.ignorado || !email.ignorado,
      totalAtivos: dados.alertas.length,
      novosRegistros: registro.novos,
      envios: { slack, email },
      alertas: dados.alertas
    };
  } catch (erro) {
    Logger.log(
      "Falha ao processar alertas proativos: " +
      String(erro && erro.message || erro)
    );
    return {
      sucesso: false,
      erro: String(erro && erro.message || "Falha ao processar alertas.")
    };
  } finally {
    if (lockAdquirido && lock && lock.hasLock()) {
      lock.releaseLock();
    }
  }
}
