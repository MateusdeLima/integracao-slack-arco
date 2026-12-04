// ========================================
// TESTES DAS PROTEÇÕES DO SERVIDOR V1.3
// VERSÃO 1.0
// AMBIENTE DE PRODUÇÃO - SOMENTE LEITURA
// ========================================

function testarProtecoesServidorV13() {

  Logger.log(
    "===== PROTEÇÕES DO SERVIDOR V1.3 ====="
  );

  const inicio = Date.now();

  let aprovados = 0;
  let reprovados = 0;

  const config =
    CONFIG_APROVACAO_SINCRONIZACAO;

  const propriedades =
    PropertiesService.getScriptProperties();

  const lock = LockService.getScriptLock();

  // ======================================
  // FUNÇÕES AUXILIARES
  // ======================================

  function afirmar(condicao, mensagem) {

    if (!condicao) {
      throw new Error(mensagem);
    }
  }

  function testar(nome, funcao) {

    try {

      funcao();

      aprovados++;

      Logger.log("APROVADO: " + nome);

    } catch (erro) {

      reprovados++;

      Logger.log("REPROVADO: " + nome);

      // Não registrar detalhes que possam
      // conter informações sensíveis.

      Logger.log(
        "Código: " +
        (erro.codigoErro || "FALHA_VALIDACAO")
      );
    }
  }

  function rejeitar(funcao, codigoEsperado) {

    let erroCapturado = null;

    try {

      funcao();

    } catch (erro) {

      erroCapturado = erro;
    }

    afirmar(
      erroCapturado !== null,
      "A operação deveria ser rejeitada."
    );

    if (codigoEsperado) {

      afirmar(
        erroCapturado.codigoErro ===
          codigoEsperado,

        "Código de erro diferente do esperado."
      );
    }
  }

  function copiar(valor) {

    return JSON.parse(
      JSON.stringify(valor)
    );
  }

  function hashPropriedades() {

    const valores =
      propriedades.getProperties();

    const ordenados = Object.keys(valores)
      .sort()
      .map(chave => [
        chave,
        valores[chave]
      ]);

    return gerarHashSincronizacao(
      ordenados
    );
  }

  function hashAbas(planilha) {

    const nomes = [
      "Dados_Renovacoes",
      "Staging_Metabase",
      "Historico_Sincronizacao",
      "Backup_Renovacoes"
    ];

    const resultado = {};

    nomes.forEach(nome => {

      const aba =
        planilha.getSheetByName(nome);

      afirmar(
        aba !== null,
        "Aba obrigatória ausente."
      );

      const intervalo =
        aba.getDataRange();

      resultado[nome] =
        gerarHashSincronizacao({

          valores:
            intervalo.getValues(),

          formulas:
            intervalo.getFormulas(),

          formatos:
            intervalo.getNumberFormats()
        });
    });

    return resultado;
  }

  // ======================================
  // PRÉ-CONDIÇÕES OBRIGATÓRIAS
  // ======================================

  if (!lock.tryLock(10000)) {

    throw new Error(
      "Não foi possível obter o lock. " +
      "Execute novamente quando não houver " +
      "outra sincronização em andamento."
    );
  }

  try {

    const planilha =
      obterPlanilhaProducaoSegura();

    const propriedadeEscrita =
      "SINCRONIZACAO_ESCRITA_HABILITADA";

    afirmar(

      propriedades.getProperty(
        propriedadeEscrita
      ) === "false",

      "TESTE CANCELADO: escrita deve " +
      "permanecer bloqueada."
    );

    afirmar(

      CONFIG_SINCRONIZACAO.versao === "1.3",

      "Versão incompatível do motor."
    );

    const propriedadesAntes =
      hashPropriedades();

    const abasAntes =
      hashAbas(planilha);

    // ====================================
    // DADOS FICTÍCIOS PARA OS TESTES
    // ====================================

    const registros = [

      {
        regiao: "Sul",
        meta: 106,
        realizado: 9
      },

      {
        regiao: "Centro-Oeste",
        meta: 132,
        realizado: 10
      },

      {
        regiao: "Sudeste",
        meta: 110,
        realizado: 8
      },

      {
        regiao: "Norte",
        meta: 118,
        realizado: 7
      },

      {
        regiao: "Nordeste",
        meta: 138,
        realizado: 6
      }
    ];

    const snapshot =
      planilha
        .getSheetByName("Dados_Renovacoes")
        .getRange("A2:D6")
        .getValues();

    // O segredo real permanece somente
    // na memória desta execução.

    function assinar(solicitacao) {

      return {

        ...solicitacao,

        assinatura:
          gerarHmacSincronizacao(

            construirMensagemSincronizacao(
              solicitacao
            ),

            obterSegredoHmacSincronizacao()
          )
      };
    }

    function criarSolicitacao(alteracoes = {}) {

      const agora = Date.now();

      return assinar({

        modo: "simular",

        fonte: "Metabase",

        registros: copiar(registros),

        dataExtracao:
          new Date(agora).toISOString(),

        timestamp: agora,

        nonce: Utilities.getUuid(),

        idAprovacao: "",

        ...alteracoes
      });
    }

    // ====================================
    // 1. CONFIGURAÇÃO DO SERVIDOR
    // ====================================

    testar(
      "Protocolo ARCO-SYNC-V1.3 confirmado.",
      () => {

        afirmar(

          config.protocolo ===
            "ARCO-SYNC-V1.3",

          "Protocolo incompatível."
        );
      }
    );

    // ====================================
    // 2. SEGREDO CONFIGURADO
    // ====================================

    testar(
      "Segredo HMAC configurado corretamente.",
      () => {

        afirmar(

          /^[a-f0-9]{64}$/.test(
            obterSegredoHmacSincronizacao()
          ),

          "Configuração inválida."
        );
      }
    );

    // ====================================
    // 3. ASSINATURA VÁLIDA
    // ====================================

    testar(
      "Solicitação autenticada aceita.",
      () => {

        afirmar(

          validarAssinaturaSincronizacao(
            criarSolicitacao()
          ) === true,

          "Assinatura válida rejeitada."
        );
      }
    );

    // ====================================
    // 4. ASSINATURA AUSENTE
    // ====================================

    testar(
      "Assinatura ausente rejeitada.",
      () => {

        const solicitacao =
          criarSolicitacao();

        delete solicitacao.assinatura;

        rejeitar(

          () => validarAssinaturaSincronizacao(
            solicitacao
          ),

          "ASSINATURA_AUSENTE"
        );
      }
    );

    // ====================================
    // 5. ASSINATURA ADULTERADA
    // ====================================

    testar(
      "Assinatura adulterada rejeitada.",
      () => {

        const solicitacao =
          criarSolicitacao();

        const assinatura =
          solicitacao.assinatura;

        solicitacao.assinatura =

          (assinatura[0] === "a" ? "b" : "a") +

          assinatura.slice(1);

        rejeitar(

          () => validarAssinaturaSincronizacao(
            solicitacao
          ),

          "ASSINATURA_INVALIDA"
        );
      }
    );

    // ====================================
    // 6. SEGREDO INCORRETO
    // ====================================

    testar(
      "Assinatura com segredo incorreto rejeitada.",
      () => {

        const solicitacao =
          criarSolicitacao();

        const segredoReal =
          obterSegredoHmacSincronizacao();

        const segredoIncorreto =

          (segredoReal[0] === "a" ? "b" : "a") +

          segredoReal.slice(1);

        solicitacao.assinatura =
          gerarHmacSincronizacao(

            construirMensagemSincronizacao(
              solicitacao
            ),

            segredoIncorreto
          );

        rejeitar(

          () => validarAssinaturaSincronizacao(
            solicitacao
          ),

          "ASSINATURA_INVALIDA"
        );
      }
    );

    // ====================================
    // 7. DADOS ADULTERADOS
    // ====================================

    testar(
      "Alteração dos registros detectada.",
      () => {

        const solicitacao =
          criarSolicitacao();

        solicitacao.registros[0].realizado++;

        rejeitar(

          () => validarAssinaturaSincronizacao(
            solicitacao
          ),

          "ASSINATURA_INVALIDA"
        );
      }
    );

    // ====================================
    // 8. REORDENAÇÃO DOS REGISTROS
    // ====================================

    testar(
      "Reordenação dos registros aceita.",
      () => {

        const solicitacao =
          criarSolicitacao();

        solicitacao.registros.reverse();

        afirmar(

          validarAssinaturaSincronizacao(
            solicitacao
          ) === true,

          "Ordenação canônica incompatível."
        );
      }
    );

    // ====================================
    // 9. NONCE ADULTERADO
    // ====================================

    testar(
      "Alteração do nonce detectada.",
      () => {

        const solicitacao =
          criarSolicitacao();

        solicitacao.nonce =
          Utilities.getUuid();

        rejeitar(

          () => validarAssinaturaSincronizacao(
            solicitacao
          ),

          "ASSINATURA_INVALIDA"
        );
      }
    );

    // ====================================
    // 10. NONCE INVÁLIDO
    // ====================================

    testar(
      "Nonce inválido rejeitado.",
      () => {

        const solicitacao =
          criarSolicitacao();

        solicitacao.nonce = "invalido";

        rejeitar(

          () => validarAssinaturaSincronizacao(
            solicitacao
          ),

          "NONCE_INVALIDO"
        );
      }
    );

    // ====================================
    // 11. REQUISIÇÃO EXPIRADA
    // ====================================

    testar(
      "Timestamp expirado rejeitado.",
      () => {

        const solicitacao =
          criarSolicitacao({

            timestamp:
              Date.now() -
              config.validadeRequisicaoMs -
              10000
          });

        rejeitar(

          () => validarAssinaturaSincronizacao(
            solicitacao
          ),

          "REQUISICAO_EXPIRADA"
        );
      }
    );

    // ====================================
    // 12. TIMESTAMP FUTURO
    // ====================================

    testar(
      "Timestamp futuro rejeitado.",
      () => {

        const solicitacao =
          criarSolicitacao({

            timestamp:
              Date.now() +
              config.toleranciaFuturoMs +
              60000
          });

        rejeitar(

          () => validarAssinaturaSincronizacao(
            solicitacao
          ),

          "TIMESTAMP_FUTURO"
        );
      }
    );

    // ====================================
    // 13. TIMESTAMP TEXTUAL
    // ====================================

    testar(
      "Timestamp textual rejeitado.",
      () => {

        const solicitacao =
          criarSolicitacao({

            timestamp: String(Date.now())
          });

        rejeitar(

          () => validarAssinaturaSincronizacao(
            solicitacao
          ),

          "TIMESTAMP_INVALIDO"
        );
      }
    );

    // ====================================
    // 14. EXTRAÇÃO EXPIRADA
    // ====================================

    testar(
      "Extração expirada rejeitada.",
      () => {

        const solicitacao =
          criarSolicitacao({

            dataExtracao:
              new Date(

                Date.now() -
                config.validadeExtracaoMs -
                10000

              ).toISOString()
          });

        rejeitar(

          () => validarAssinaturaSincronizacao(
            solicitacao
          ),

          "EXTRACAO_FORA_DA_VALIDADE"
        );
      }
    );

    // ====================================
    // 15. EXTRAÇÃO FUTURA
    // ====================================

    testar(
      "Extração futura rejeitada.",
      () => {

        const solicitacao =
          criarSolicitacao({

            dataExtracao:
              new Date(

                Date.now() +
                config.toleranciaFuturoMs +
                60000

              ).toISOString()
          });

        rejeitar(

          () => validarAssinaturaSincronizacao(
            solicitacao
          ),

          "EXTRACAO_FORA_DA_VALIDADE"
        );
      }
    );

    // ====================================
    // 16. DATA INVÁLIDA
    // ====================================

    testar(
      "Data de extração inválida rejeitada.",
      () => {

        const solicitacao =
          criarSolicitacao({

            dataExtracao: "data-invalida"
          });

        rejeitar(

          () => validarAssinaturaSincronizacao(
            solicitacao
          ),

          "DATA_EXTRACAO_INVALIDA"
        );
      }
    );

    // ====================================
    // 17. FONTE NÃO AUTORIZADA
    // ====================================

    testar(
      "Fonte fictícia não pode ser autenticada.",
      () => {

        const solicitacao =
          criarSolicitacao();

        solicitacao.fonte = "Simulacao";

        rejeitar(

          () => validarAssinaturaSincronizacao(
            solicitacao
          )
        );
      }
    );

    // ====================================
    // 18. EXECUÇÃO SEM APROVAÇÃO
    // ====================================

    testar(
      "Execução sem aprovação rejeitada.",
      () => {

        const solicitacao =
          criarSolicitacao();

        solicitacao.modo = "executar";

        rejeitar(

          () => validarAssinaturaSincronizacao(
            solicitacao
          ),

          "APROVACAO_AUSENTE"
        );
      }
    );

    // ====================================
    // 19. APROVAÇÃO EM SIMULAÇÃO
    // ====================================

    testar(
      "Simulação com aprovação rejeitada.",
      () => {

        const solicitacao =
          criarSolicitacao();

        solicitacao.idAprovacao =
          Utilities.getUuid();

        rejeitar(

          () => validarAssinaturaSincronizacao(
            solicitacao
          )
        );
      }
    );

    // ====================================
    // 20. ASSINATURA DE EXECUÇÃO
    // ====================================

    testar(
      "Assinatura de execução válida reconhecida.",
      () => {

        const solicitacao =
          criarSolicitacao({

            modo: "executar",

            idAprovacao:
              Utilities.getUuid()
          });

        afirmar(

          validarAssinaturaSincronizacao(
            solicitacao
          ) === true,

          "Assinatura de execução inválida."
        );
      }
    );

    // ====================================
    // 21. APROVAÇÃO ADULTERADA
    // ====================================

    testar(
      "Alteração do ID de aprovação detectada.",
      () => {

        const solicitacao =
          criarSolicitacao({

            modo: "executar",

            idAprovacao:
              Utilities.getUuid()
          });

        solicitacao.idAprovacao =
          Utilities.getUuid();

        rejeitar(

          () => validarAssinaturaSincronizacao(
            solicitacao
          ),

          "ASSINATURA_INVALIDA"
        );
      }
    );

    // ====================================
    // 22. LOCK REAL
    // ====================================

    testar(
      "Script Lock real reconhecido.",
      () => {

        exigirLockAprovacao(lock);

        afirmar(
          lock.hasLock(),
          "Lock não confirmado."
        );
      }
    );

    // ====================================
    // 23. NONCE SEM LOCK
    // ====================================

    testar(
      "Consumo de nonce sem lock bloqueado.",
      () => {

        rejeitar(

          () => consumirNonceSincronizacao(

            criarSolicitacao(),

            null
          )
        );
      }
    );

    // ====================================
    // 24. EMISSÃO SEM LOCK
    // ====================================

    testar(
      "Emissão de aprovação sem lock bloqueada.",
      () => {

        rejeitar(

          () => emitirAprovacaoSincronizacao(

            criarSolicitacao(),

            snapshot,

            Utilities.getUuid(),

            null
          )
        );
      }
    );

    // ====================================
    // 25. CONSUMO SEM LOCK
    // ====================================

    testar(
      "Consumo de aprovação sem lock bloqueado.",
      () => {

        rejeitar(

          () => consumirAprovacaoSincronizacao(

            criarSolicitacao({

              modo: "executar",

              idAprovacao:
                Utilities.getUuid()
            }),

            snapshot,

            null
          )
        );
      }
    );

    // ====================================
    // 26. LIMPEZA SEM LOCK
    // ====================================

    testar(
      "Limpeza de registros sem lock bloqueada.",
      () => {

        rejeitar(

          () => limparRegistrosAprovacao(
            null
          )
        );
      }
    );

    // ====================================
    // 27. ESCRITA BLOQUEADA
    // ====================================

    testar(
      "Proteção de escrita ativa.",
      () => {

        afirmar(

          propriedades.getProperty(
            propriedadeEscrita
          ) === "false",

          "Escrita habilitada indevidamente."
        );

        rejeitar(

          () => validarEscritaAmbienteProducao()
        );
      }
    );

    // ====================================
    // 28. CONSUMO COM ESCRITA BLOQUEADA
    // ====================================

    testar(
      "Consumo de aprovação bloqueado em produção.",
      () => {

        afirmar(

          propriedades.getProperty(
            propriedadeEscrita
          ) === "false",

          "Condição de segurança inválida."
        );

        rejeitar(

          () => consumirAprovacaoSincronizacao(

            criarSolicitacao({

              modo: "executar",

              idAprovacao:
                Utilities.getUuid()
            }),

            snapshot,

            lock
          )
        );
      }
    );

    // ====================================
    // 29. VALIDAÇÃO SEM CONSUMO DE NONCE
    // ====================================

    testar(
      "Validação de assinatura não consome nonce.",
      () => {

        const solicitacao =
          criarSolicitacao();

        const chave =
          config.prefixoNonce +
          solicitacao.nonce;

        afirmar(

          propriedades.getProperty(chave) === null,

          "Nonce já existente."
        );

        validarAssinaturaSincronizacao(
          solicitacao
        );

        validarAssinaturaSincronizacao(
          solicitacao
        );

        afirmar(

          propriedades.getProperty(chave) === null,

          "Nonce consumido durante validação."
        );
      }
    );

    // ====================================
    // 30. INTEGRIDADE DOS REGISTROS
    // ====================================

    testar(
      "Hash detecta divergência dos dados aprovados.",
      () => {

        const originais =
          normalizarRegistrosAprovacao(
            registros
          );

        const alterados =
          copiar(registros);

        alterados[0].realizado++;

        afirmar(

          gerarHashSincronizacao(originais) !==

          gerarHashSincronizacao(

            normalizarRegistrosAprovacao(
              alterados
            )
          ),

          "Divergência não identificada."
        );
      }
    );

    // ====================================
    // 31. INTEGRIDADE DO SNAPSHOT
    // ====================================

    testar(
      "Hash detecta alteração no snapshot.",
      () => {

        const alterado =
          copiar(snapshot);

        alterado[0][2]++;

        afirmar(

          gerarHashSincronizacao(snapshot) !==

          gerarHashSincronizacao(alterado),

          "Alteração da base não identificada."
        );
      }
    );

    // ====================================
    // 32. ALTERAÇÃO DE TIPO
    // ====================================

    testar(
      "Hash diferencia percentual textual e numérico.",
      () => {

        afirmar(

          gerarHashSincronizacao(["8.49"]) !==

          gerarHashSincronizacao([8.49]),

          "Alteração de tipo não identificada."
        );
      }
    );

    // ====================================
    // 33 A 36. INTEGRIDADE DAS QUATRO ABAS
    // ====================================

    const abasDepois =
      hashAbas(planilha);

    Object.keys(abasAntes).forEach(nome => {

      testar(

        "Aba " + nome + " preservada.",

        () => {

          afirmar(

            abasAntes[nome] ===
              abasDepois[nome],

            "Alteração na aba identificada."
          );
        }
      );
    });

    // ====================================
    // 37. PROPRIEDADES PRESERVADAS
    // ====================================

    testar(
      "Todas as propriedades preservadas.",
      () => {

        afirmar(

          propriedadesAntes ===
            hashPropriedades(),

          "Alteração nas propriedades."
        );
      }
    );

    // ====================================
    // 38. ESCRITA CONTINUA BLOQUEADA
    // ====================================

    testar(
      "Escrita permanece bloqueada.",
      () => {

        afirmar(

          propriedades.getProperty(
            propriedadeEscrita
          ) === "false",

          "Estado de escrita inválido."
        );
      }
    );

    // ====================================
    // RESULTADO FINAL
    // ====================================

    Logger.log(
      "=============================="
    );

    Logger.log(

      "RESULTADO: " +

      aprovados + "/" +

      (aprovados + reprovados)
    );

    Logger.log(
      "REPROVADOS: " + reprovados
    );

    Logger.log(

      "DURAÇÃO: " +

      (Date.now() - inicio) +

      " ms"
    );

    if (
      reprovados === 0 &&
      aprovados === 38
    ) {

      Logger.log(
        "PROTEÇÕES DO SERVIDOR VALIDADAS EM LEITURA!"
      );

      Logger.log(
        "NENHUMA SINCRONIZAÇÃO EXECUTADA!"
      );

      Logger.log(
        "NENHUMA APROVAÇÃO PERSISTIDA!"
      );

      Logger.log(
        "NENHUM NONCE CONSUMIDO!"
      );

      Logger.log(
        "NENHUMA PLANILHA ALTERADA!"
      );

      Logger.log(
        "NENHUMA PROPRIEDADE ALTERADA!"
      );

      Logger.log(
        "NENHUMA CREDENCIAL EXIBIDA!"
      );

      Logger.log(
        "ESCRITA DE PRODUÇÃO BLOQUEADA!"
      );

    } else {

      throw new Error(
        "Bateria de testes não aprovada."
      );
    }

  } finally {

    lock.releaseLock();
  }
}