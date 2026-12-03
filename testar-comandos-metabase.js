
const assert = require("node:assert/strict");

const {

  executarIndicador

} = require("./comandos-metabase");

// ========================================
// CENÁRIOS DE TESTE
// ========================================

const casos = [

  [
    "contratos",
    "contratos_renovados",
    {
      count: 40
    },
    "40"
  ],

  [
    "receita",
    "receita_renovada",
    {
      sum: 4190189
    },
    "4.190.189,00"
  ],

  [
    "renovacao",
    "taxa_renovacao",
    {
      taxa_renovacao_pct: 75.47
    },
    "75,47%"
  ],

  [
    "conversao",
    "conversao_comercial",
    {
      conversao_comercial_pct: 65.48
    },
    "65,48%"
  ],

  [
    "professores",
    "participacao_professores",
    {
      regiao: "Sul",
      professores_convidados: 1784,
      professores_concluintes: 927,
      taxa_participacao_pct: 51.96
    },
    "51,96%"
  ]

];

// ========================================
// EXECUTAR TESTES
// ========================================

async function main() {

  // ======================================
  // TESTES SIMULADOS
  // ======================================

  for (
    const [
      comando,
      chave,
      registro,
      esperado
    ] of casos
  ) {

    const api = {

      executarConsultaCatalogo: async consulta => {

        assert.equal(
          consulta,
          chave
        );

        return {

          sucesso: true,

          registros: [
            registro
          ],

          nome: chave,

          link:
            "http://127.0.0.1:3000/question/40"

        };
      }

    };

    const resultado =
      await executarIndicador(
        comando,
        api
      );

    assert.ok(
      resultado.includes(esperado)
    );

    console.log(
      "APROVADO (simulado):",
      comando
    );
  }

  // ======================================
  // TESTE DE COMANDO NÃO AUTORIZADO
  // ======================================

  await assert.rejects(

    () => executarIndicador(
      "invalido",
      {}
    )

  );

  // ======================================
  // TESTE DE DADO INVÁLIDO
  // ======================================

  await assert.rejects(

    () => executarIndicador(

      "receita",

      {

        executarConsultaCatalogo: async () => ({

          sucesso: true,

          registros: [

            {
              sum: null
            }

          ]

        })

      }

    )

  );

  console.log(
    "APROVADO: comando inválido e dado inválido"
  );

  // ======================================
  // TESTES COM METABASE REAL
  // ======================================

  if (process.argv.includes("--real")) {

    for (const [comando] of casos) {

      console.log(

        "\n" +

        await executarIndicador(comando)

      );
    }
  }

  console.log("TESTES FINALIZADOS");
}

// ========================================
// INICIAR TESTES
// ========================================

main().catch(erro => {

  console.error(erro.message);

  process.exitCode = 1;

});
