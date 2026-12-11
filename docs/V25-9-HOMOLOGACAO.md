# V25.9 · Homologação privada com Larissa

## Acesso

Use somente dados fictícios. O responsável prepara a instalação `private` em máquina de homologação autorizada e adiciona acessos individuais para proprietário e dentista. A bancada local estava acessível no próprio host e respondia na porta 3674. O acesso compartilhado depende de um destino com grupo privado de usuários, credenciais individuais e um canal aprovado para distribuí-las.

No host autorizado, com Node, npm e Docker disponíveis, use a branch `feature/v25-total-assurance` e o snapshot publicado do checkpoint a testar. Em uma instalação nova:

```sh
npm ci
ICON_CLINIC_ROUND=v259 node scripts/provision-clinic-local.mjs private
```

Use o diretório privado devolvido pelo script como `DIRETORIO_PRIVADO`. Para retomar uma preparação, reutilize o diretório e o volume correspondentes. Se os serviços estiverem parados, inicie o Supabase com o `--workdir` daquele diretório e `--network-id icon-v2592-homologacao`. Confirme as portas em loopback e a saúde do Auth em `127.0.0.1:54461/auth/v1/health` antes de iniciar o site:

```sh
node --env-file="$DIRETORIO_PRIVADO/app.env" --disable-warning=MODULE_TYPELESS_PACKAGE_JSON \
  --conditions=react-server scripts/dev-integrated.mjs --port 3674
```

1. No próprio host ou por um túnel SSH individual aprovado que vincule a porta local 3674 à porta 3674 do host, abra `http://127.0.0.1:3674/`. Preserve o endereço ao abrir `/admin/login` no mesmo navegador. O operador fornece o host e o acesso pelo canal privado da instalação.
2. O proprietário usa a conta fictícia em `conta.json` e Larissa usa a conta fictícia em `dentista.json`. Distribua cada credencial por canal privado e configure MFA separadamente no primeiro acesso. Use dois perfis de navegador para alternar entre os papéis durante o ensaio.
3. Confira `Ambiente de testes` no agendamento, o menu previsto para o papel e o vínculo ao `Recurso fictício A` na sessão clínica. Antes de liberar acesso em aparelho físico, confirme que o dispositivo usa acesso privado aprovado e que o hostname visto pelo navegador é compatível com a origem exata. Se o dispositivo não puder usar o acesso por loopback, registre-o como bloqueado até homologar um acesso HTTPS privado.

## Um dia fictício de atendimento

Prepare uma consulta de avaliação geral para o Recurso fictício A em dia útil e execute o atendimento na data registrada. O agendamento público exige antecedência de 120 minutos na fixture. Se a revisão ocorrer fora da janela, confira o envio público separadamente e agende na Agenda Pro um atendimento fictício do dia para percorrer os passos clínicos. Use nomes inventados, e-mail `@example.invalid` e telefone de fixture.

| Momento | Ações | O que conferir |
| --- | --- | --- |
| Abertura | Proprietário abre Pacientes, cadastra um paciente fictício para a jornada e anota o saldo inicial da conta selecionada no Caixa. No Website, abre o agendamento, escolhe avaliação geral e registra uma solicitação fictícia. | Procure contato equivalente antes de cadastrar. Anote protocolo e horário. |
| Confirmação e chegada | Em Solicitações, localize o protocolo, confirme pela Agenda Pro e confira o vínculo ao paciente. Faça o check-in pela Reception Pro. | Uma consulta, paciente correto e estado de chegada. Se a solicitação criou outro pré-cadastro, use a revisão de vínculo do fluxo existente. |
| Consulta | Larissa entra com MFA, abre o atendimento atribuído, inicia a consulta e salva anamnese e evolução. Registra achado fictício no dente 16, superfície O. | Horário e autoria corretos. O 16 e a superfície persistem após recarga. Uma consulta de outro profissional fica fora do escopo. |
| Plano e orçamento | Use um procedimento fictício no catálogo. Larissa cria plano no prontuário, confirma a importação do achado e prepara orçamento de R$ 500,00. O proprietário registra o aceite fictício dos itens escolhidos. | Paciente, plano, versão, valor e itens coincidem na proposta. Documentos Clínicos e Portal seguem indisponíveis. |
| Saída | Larissa finaliza evolução e atendimento. O proprietário registra a saída na Reception Pro. | Término e saída têm eventos separados. A evolução finalizada abre com o mesmo conteúdo após recarga. |
| Financeiro | O proprietário converte o orçamento aceito em conta a receber, dá baixa de R$ 200,00 e mantém R$ 300,00 em aberto. Lança e paga uma despesa fictícia de R$ 80,00 na mesma conta. | Origem da receita, parcelas, valor pago e saldo em aberto. Em caso de resposta perdida, consulte a confirmação antes de repetir. |
| Conferência diária | Filtre o Caixa pelo dia e conta, compare com a anotação inicial e confira a auditoria. Saia das duas sessões. | Variação líquida de R$ 120,00 para os dois lançamentos, sem taxas no cenário proposto. A conferência diária do Caixa fica no roteiro privado. O fechamento contábil da Controladoria fica fora do fluxo. |

## Dispositivos e aceite

Antes do ensaio, anote os modelos e versões efetivamente usados por Larissa. Para cada dispositivo aplicável, execute e registre o cenário correspondente:

| Dispositivo | Cenário mínimo |
| --- | --- |
| Estação de trabalho | Jornada completa, MFA, navegação por teclado, zoom de 200%, foco em diálogos e comparação do Caixa. |
| Celular com navegador habitual | Agendamento, login e MFA, recepção, retorno após alternar para o autenticador, campos visíveis com teclado virtual e saída da sessão. |
| Tablet, se usado | Prontuário, dentes e superfícies por toque, Agenda com alternativa ao arraste, proposta em PDF fictício e mudança de orientação. |
| Tecnologia assistiva usada pela profissional | Repita acesso, formulário e diálogo com a tecnologia do aparelho e registre o anúncio do erro e a posição do foco. |

Use uma linha por avaliação com data, snapshot, papel, modelo, sistema, navegador, cenário, resultado, evidência sanitizada e decisão do avaliador. Registre comportamentos que impeçam o uso ou dependam de contingência. O Chromium emulado a 390 e 768 px abriu Home, login e agendamento sem rolagem horizontal da página. Aparelhos físicos, leitores de tela e aceite humano permanecem pendentes.

[Jornada técnica V25](V25-JORNADA-INTEGRADA.md) · [Ficha humana e de segurança](V25-HOMOLOGACAO-HUMANA.md) · [Aceite clínico](V25-ACEITE-CLINICO.md) · [Aceite contábil](V25-ACEITE-CONTABIL.md) · [Infraestrutura](V25-9-INFRAESTRUTURA.md)
