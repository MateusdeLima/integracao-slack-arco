
require("dotenv").config();

async function testarAPI() {
  try {
    console.log("================================");
    console.log("TESTANDO API DE PERFORMANCE");
    console.log("================================");

    const resposta = await fetch(process.env.APPS_SCRIPT_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        apiKey: process.env.APPS_SCRIPT_API_KEY,
        comando: "/performance",
        consulta: "resumo"
      })
    });

    console.log("Status HTTP:", resposta.status);

    if (!resposta.ok) {
      throw new Error(`Falha HTTP: ${resposta.status}`);
    }

    const dados = await resposta.json();

    if (!dados.sucesso) {
      throw new Error(dados.erro || "Consulta não autorizada.");
    }

    console.log("================================");
    console.log("INTEGRAÇÃO REALIZADA COM SUCESSO!");
    console.log("================================");

    console.log(dados.resultado);

  } catch (erro) {
    console.error("ERRO NA INTEGRAÇÃO:", erro.message);
  }
}

testarAPI();
