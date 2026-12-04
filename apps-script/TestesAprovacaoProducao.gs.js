// ========================================
// TESTES DE APROVAÇÃO DE PRODUÇÃO
// VERSÃO 1.0
// ========================================

function testarConfiguracaoHmac() {

  Logger.log(
    "===== CONFIGURAÇÃO HMAC ====="
  );

  const propriedades =
    PropertiesService.getScriptProperties();

  let aprovados = 0;

  function afirmar(condicao, mensagem) {

    if (!condicao) {

      throw new Error(
        "REPROVADO: " + mensagem
      );
    }

    aprovados++;

    Logger.log(
      "APROVADO: " + mensagem
    );
  }

  // 1. Ambiente correto.

  afirmar(

    propriedades.getProperty("AMBIENTE") ===
      "PRODUCAO",

    "Ambiente PRODUCAO confirmado."
  );

  // 2. Escrita bloqueada.

  afirmar(

    propriedades.getProperty(
      "SINCRONIZACAO_ESCRITA_HABILITADA"
    ) === "false",

    "Escrita de produção bloqueada."
  );

  // 3. Planilha autorizada.

  const planilha =
    obterPlanilhaProducaoSegura();

  afirmar(

    planilha.getId() ===
      propriedades.getProperty(
        "PLANILHA_PRODUCAO_ID"
      ),

    "Planilha de produção autorizada."
  );

  // 4. Obter segredo.

  const segredo =
    obterSegredoHmacSincronizacao();

  afirmar(

    typeof segredo === "string" &&
      segredo.length > 0,

    "Segredo HMAC configurado."
  );

  // 5. Tamanho.

  afirmar(

    segredo.length === 64,

    "Tamanho da chave confirmado."
  );

  // 6. Formato.

  afirmar(

    /^[a-f0-9]{64}$/.test(segredo),

    "Formato hexadecimal válido."
  );

  // 7. Independência da chave principal.

  const chavePrincipal =
    propriedades.getProperty(
      "APPS_SCRIPT_API_KEY"
    );

  afirmar(

    Boolean(chavePrincipal) &&
      segredo !== chavePrincipal,

    "Segredo diferente da chave principal."
  );

  // 8. Independência da chave de sincronização.

  const chaveSincronizacao =
    propriedades.getProperty(
      "SINCRONIZACAO_API_KEY"
    );

  afirmar(

    Boolean(chaveSincronizacao) &&
      segredo !== chaveSincronizacao,

    "Segredo diferente da chave de sincronização."
  );

  // 9. Geração de assinatura.

  const mensagem =
    "ARCO-TESTE-CONFIGURACAO-HMAC";

  const assinatura =
    gerarHmacSincronizacao(
      mensagem,
      segredo
    );

  afirmar(

    /^[a-f0-9]{64}$/.test(assinatura),

    "Assinatura HMAC gerada corretamente."
  );

  // 10. Determinismo da assinatura.

  afirmar(

    compararAssinaturasSincronizacao(

      assinatura,

      gerarHmacSincronizacao(
        mensagem,
        segredo
      )
    ),

    "Assinatura determinística confirmada."
  );

  // 11. Alteração da mensagem.

  afirmar(

    !compararAssinaturasSincronizacao(

      assinatura,

      gerarHmacSincronizacao(
        mensagem + "-alterada",
        segredo
      )
    ),

    "Alteração da mensagem identificada."
  );

  // 12. Escrita continua bloqueada.

  afirmar(

    propriedades.getProperty(
      "SINCRONIZACAO_ESCRITA_HABILITADA"
    ) === "false",

    "Bloqueio de escrita preservado."
  );

  Logger.log("==============================");

  Logger.log(
    "RESULTADO: " + aprovados + "/12"
  );

  Logger.log(
    "CONFIGURAÇÃO HMAC VALIDADA!"
  );

  Logger.log(
    "NENHUMA CREDENCIAL EXIBIDA!"
  );

  Logger.log(
    "NENHUMA PLANILHA ALTERADA!"
  );

  Logger.log(
    "NENHUMA PROPRIEDADE ALTERADA PELO TESTE!"
  );
}