# V25.4 · Odontograma

A interface apresenta as dentições permanente (32 posições FDI), decídua (20) e mista (as duas dentições identificadas separadamente por arcada). A visão mista é uma folha de seleção. A erupção, a coexistência e a ausência de dentes dependem do exame e do registro profissional. As silhuetas vetoriais próprias diferenciam incisivos centrais e laterais, caninos, pré-molares e molares. Usam variações de lado, arcada, posição e dentição. A representação é esquemática e aguarda aceite anatômico.

O dente selecionado abre um mapa ampliado. O painel permite selecionar por clique, toque ou Enter/Espaço, com os mesmos valores do formulário acessível. Incisal é oferecida nos anteriores e oclusal nos posteriores. Ausência, implante e indicação de extração continuam restritas ao dente inteiro. O profissional seleciona a condição e o estado. A interface não deduz diagnóstico do desenho.

A arcada mostra o estado e o símbolo do último registro do dente. O mapa mostra o último evento aplicável de cada superfície. O histórico mantém observados, planejados e realizados, autor, data e evolução de origem. É possível filtrar por superfície e enxergar registros de dente inteiro. O registro permanece vinculado a rascunho autorizado. Finalização, adendo, plano e orçamento conservam as regras e os dados anteriores.

| Cenário | Evidência | Resultado |
| --- | --- | --- |
| FDI, anterior/posterior, condições de dente inteiro | Contratos V15 preservados e regressão SQL com prontuário e odontograma | Aprovado tecnicamente |
| Permanente, decídua e mista | Roteiro Chromium e comparação de 32 + 20 controles na visão mista | Aprovado tecnicamente |
| Seleção no desenho por teclado e equivalência com seleção no formulário | Roteiro Chromium com tecla Espaço, persistência e atualização após recarga | Aprovado tecnicamente |
| Histórico por superfície e estado | Chromium com Oclusal e Mesial. SQL cobre integridade, vínculo e imutabilidade | Aprovado tecnicamente |
| Interação de toque física, precisão anatômica e documentação odontológica | Roteiro do dentista com arcadas, superfícies, dentes coexistentes e exceções | Não executado |

A geometria é de autoria do projeto e não usa anatomia de terceiros. A classificação anatômica e as convenções de representação dependem da [homologação odontológica](V25-ACEITE-CLINICO.md).
