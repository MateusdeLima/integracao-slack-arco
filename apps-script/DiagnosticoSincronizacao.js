
function diagnosticarCabecalhosSincronizacao() {

  const planilha =
    SpreadsheetApp.getActiveSpreadsheet();

  const aba =
    planilha.getSheetByName("Dados_Renovacoes");

  if (!aba) {
    throw new Error("Aba não encontrada.");
  }

  const originais = aba
    .getRange(1, 1, 1, 3)
    .getValues()[0];

  const normalizados = originais.map(
    valor => normalizarRegiaoPerformance(valor)
  );

  const esperados = [
    "regiao",
    "meta",
    "realizado"
  ];

  Logger.log("===== DIAGNÓSTICO DOS CABEÇALHOS =====");

  Logger.log(
    "Cabeçalhos originais: " +
    JSON.stringify(originais)
  );

  Logger.log(
    "Cabeçalhos normalizados: " +
    JSON.stringify(normalizados)
  );

  Logger.log(
    "Cabeçalhos esperados: " +
    JSON.stringify(esperados)
  );

  originais.forEach((valor, indice) => {

    const aprovado =
      normalizados[indice] === esperados[indice];

    Logger.log(
      JSON.stringify({
        coluna: ["A", "B", "C"][indice],
        original: valor,
        normalizado: normalizados[indice],
        esperado: esperados[indice],
        aprovado: aprovado
      })
    );

  });

  Logger.log(
    "Total de linhas: " + aba.getLastRow()
  );

  Logger.log(
    "Total de colunas: " + aba.getLastColumn()
  );

  Logger.log("===== FIM DO DIAGNÓSTICO =====");
}
