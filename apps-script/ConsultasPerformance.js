
// ========================================
// CONFIGURAÇÕES DE NEGÓCIO
// ========================================

const LIMITE_CRITICIDADE = 80;

// ========================================
// FUNÇÕES AUXILIARES
// ========================================

function arredondarPerformance(valor) {
  return Number(valor.toFixed(2));
}

function formatarPercentualPerformance(valor) {
  if (valor === null) {
    return "N/A";
  }

  return valor.toFixed(2).replace(".", ",") + "%";
}

function normalizarRegiaoPerformance(texto) {
  return String(texto)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

// ========================================
// CARREGAR DADOS DA PLANILHA
// ========================================

function validarLinhasConsultasPerformance(linhas) {
  if (!Array.isArray(linhas) || linhas.some(linha =>
    !Array.isArray(linha) || linha.length !== 4)) {
    throw new Error("Estrutura de registros inválida.");
  }
  const validados = validarRegistrosSincronizacao(
    linhas.map(linha => ({
      regiao: linha[0], meta: linha[1], realizado: linha[2]
    }))
  );
  const porRegiao = new Map(validados.map(r => [
    normalizarRegiaoPerformance(r.regiao), r
  ]));
  // Preservar a ordem original da planilha e a criticidade sem arredondamento.
  return linhas.map(linha => {
    const r = porRegiao.get(normalizarRegiaoPerformance(linha[0]));
    return { ...r, critica: (r.realizado / r.meta) * 100 < LIMITE_CRITICIDADE };
  });
}

function carregarRegistrosPerformance() {
  const aba = obterAbaSincronizacao(
    CONFIG_SINCRONIZACAO.abaPrincipal,
    CONFIG_SINCRONIZACAO.cabecalhos.principal
  );
  const intervalo = obterAreaPrincipalSincronizacao(aba);
  return validarLinhasConsultasPerformance(intervalo.getValues());
}

// ========================================
// CONSOLIDAR INDICADORES
// ========================================

function consolidarIndicadoresPerformance(registros) {

  const metaTotal = registros.reduce(
    (total, r) => total + r.meta, 0
  );

  const realizadoTotal = registros.reduce(
    (total, r) => total + r.realizado, 0
  );

  const pendenciasRegionais = registros.reduce(
    (total, r) => total + r.pendente, 0
  );

  const excedentesRegionais = registros.reduce(
    (total, r) => total + r.excedente, 0
  );

  const atingimento = metaTotal > 0
    ? (realizadoTotal / metaTotal) * 100
    : null;

  const regioes = registros.map(r => ({
    ...r,

    participacaoGap:
      pendenciasRegionais > 0
        ? arredondarPerformance(
            (r.pendente / pendenciasRegionais) * 100
          )
        : 0
  }));

  const rankingAtingimento = [...regioes].sort(
    (a, b) =>
      (b.realizado / b.meta) -
      (a.realizado / a.meta)
  );

  const rankingGap = [...regioes].sort(
    (a, b) => b.pendente - a.pendente
  );

  const rankingRealizado = [...regioes].sort(
    (a, b) => b.realizado - a.realizado
  );

  const regioesCriticas = regioes.filter(
    r => r.critica
  );

  return {

    metaTotal: metaTotal,

    realizadoTotal: realizadoTotal,

    atingimento:
      atingimento === null
        ? null
        : arredondarPerformance(atingimento),

    gap: metaTotal - realizadoTotal,

    pendenciasRegionais: pendenciasRegionais,

    excedentesRegionais: excedentesRegionais,

    totalRegioes: regioes.length,

    totalRegioesCriticas: regioesCriticas.length,

    limiteCriticidade: LIMITE_CRITICIDADE,

    melhorRegiao:
      rankingAtingimento[0] || null,

    menorAtingimento:
      rankingAtingimento[
        rankingAtingimento.length - 1
      ] || null,

    maiorGap:
      rankingGap[0]?.pendente > 0
        ? rankingGap[0]
        : null,

    maiorRealizado:
      rankingRealizado[0] || null,

    regioes: regioes,

    rankingAtingimento: rankingAtingimento,

    rankingGap: rankingGap,

    regioesCriticas: regioesCriticas
  };
}

// ========================================
// CONSULTAR DADOS ESTRUTURADOS
// ========================================

function consultarDadosPerformance(comando) {

  const texto = String(
    comando || "resumo"
  ).trim();

  const consulta =
    normalizarRegiaoPerformance(texto);

  const registros =
    carregarRegistrosPerformance();

  if (registros.length === 0) {
    return {
      sucesso: false,
      erro: "Nenhum dado de performance disponível."
    };
  }

  const consolidado =
    consolidarIndicadoresPerformance(registros);

  // ========================================
  // CONSULTA GERAL
  // ========================================

  if (consulta === "resumo") {

    return {
      sucesso: true,
      tipo: "resumo",
      dados: consolidado
    };
  }

  // ========================================
  // CONSULTA REGIONAL
  // ========================================

  if (consulta.startsWith("regiao ")) {

    const nomeRegiao = texto.substring(7).trim();

    const regiao = consolidado.regioes.find(
      r =>
        normalizarRegiaoPerformance(r.regiao) ===
        normalizarRegiaoPerformance(nomeRegiao)
    );

    if (!regiao) {
      return {
        sucesso: false,
        erro: "Região não encontrada: " + nomeRegiao
      };
    }

    return {
      sucesso: true,
      tipo: "regiao",
      dados: {
        ...regiao,
        limiteCriticidade: LIMITE_CRITICIDADE
      }
    };
  }

  // ========================================
  // CONSULTA DE REGIÕES CRÍTICAS
  // ========================================

  if (consulta === "criticos") {

    return {
      sucesso: true,
      tipo: "criticos",

      dados: {
        limiteCriticidade: LIMITE_CRITICIDADE,

        totalRegioes:
          consolidado.totalRegioes,

        totalRegioesCriticas:
          consolidado.totalRegioesCriticas,

        regioes:
          consolidado.regioesCriticas
      }
    };
  }

  return {
    sucesso: false,
    erro: "Comando não reconhecido."
  };
}

// ========================================
// FORMATAR RESULTADO PARA O SLACK
// ========================================

function formatarResultadoPerformance(consulta) {

  if (!consulta.sucesso) {
    return "❌ " + consulta.erro;
  }

  const dados = consulta.dados;

  // ========================================
  // FORMATAR RESUMO
  // ========================================

  if (consulta.tipo === "resumo") {

    return [
      "📊 *RESUMO DE PERFORMANCE — ARCO EDUCAÇÃO*",
      "",
      `🎯 Meta total: ${dados.metaTotal}`,
      `✅ Realizado: ${dados.realizadoTotal}`,
      `📈 Atingimento: ${formatarPercentualPerformance(dados.atingimento)}`,
      `📉 Diferença para a meta: ${dados.gap}`,
      "",
      `📍 Regiões monitoradas: ${dados.totalRegioes}`
    ].join("\n");
  }

  // ========================================
  // FORMATAR REGIÃO
  // ========================================

  if (consulta.tipo === "regiao") {

    return [
      `📍 *PERFORMANCE — ${dados.regiao.toUpperCase()}*`,
      "",
      `🎯 Meta: ${dados.meta}`,
      `✅ Realizado: ${dados.realizado}`,
      `📈 Atingimento: ${formatarPercentualPerformance(dados.atingimento)}`,
      `📉 Diferença para a meta: ${dados.gap}`
    ].join("\n");
  }

  // ========================================
  // FORMATAR REGIÕES CRÍTICAS
  // ========================================

  if (consulta.tipo === "criticos") {

    if (dados.totalRegioesCriticas === 0) {
      return "✅ Nenhuma região crítica encontrada.";
    }

    const mensagens = [
      "🚨 *REGIÕES CRÍTICAS — ARCO EDUCAÇÃO*",
      ""
    ];

    dados.regioes.forEach(r => {

      mensagens.push(
        `📍 *${r.regiao}*`,
        `🎯 Meta: ${r.meta}`,
        `✅ Realizado: ${r.realizado}`,
        `📈 Atingimento: ${formatarPercentualPerformance(r.atingimento)}`,
        ""
      );

    });

    mensagens.push(
      `⚠️ Total de regiões críticas: ${dados.totalRegioesCriticas}`
    );

    return mensagens.join("\n");
  }

  return "⚠️ Consulta não reconhecida.";
}

// ========================================
// PRESERVAR FUNÇÃO ORIGINAL
// ========================================

function consultarIndicadoresPerformance(comando) {

  const consulta =
    consultarDadosPerformance(comando);

  return formatarResultadoPerformance(consulta);
}

// ========================================
// TESTAR CONSULTAS FORMATADAS
// ========================================

function testarConsultasPerformance() {

  Logger.log("===== TESTE: RESUMO =====");

  Logger.log(
    consultarIndicadoresPerformance("resumo")
  );

  Logger.log("===== TESTE: REGIÃO SUL =====");

  Logger.log(
    consultarIndicadoresPerformance("regiao Sul")
  );

  Logger.log("===== TESTE: REGIÕES CRÍTICAS =====");

  Logger.log(
    consultarIndicadoresPerformance("criticos")
  );
}

// ========================================
// TESTAR DADOS ESTRUTURADOS
// ========================================

function testarDadosEstruturados() {

  const consultas = [
    "resumo",
    "regiao Sul",
    "criticos",
    "regiao Inexistente",
    "comando-invalido"
  ];

  consultas.forEach(comando => {

    Logger.log("==============================");
    Logger.log("CONSULTA: " + comando);

    const resultado =
      consultarDadosPerformance(comando);

    Logger.log(
      JSON.stringify(resultado, null, 2)
    );

  });
}
