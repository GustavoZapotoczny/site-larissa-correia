# V25 · Manual do proprietário

## Homologação local reproduzível

Use um checkout limpo da versão que será avaliada, em uma máquina de homologação com Node compatível, npm, Docker, Chromium ou a engine em teste e acesso ao repositório. No Windows, use o ambiente Linux homologado para os scripts. Em macOS, use uma máquina Linux de homologação se a CLI ou o socket Docker local não corresponder ao procedimento.

1. Confira o commit com `git rev-parse HEAD` e as migrations versionadas. Instale as dependências com `npm ci`.
2. Em uma instalação nova, provisione a clínica A com `ICON_CLINIC_ROUND=v258 node scripts/provision-clinic-local.mjs a`. O comando devolve o diretório privado da clínica. Para retomar uma instalação existente, recupere o diretório gerado na criação e confirme a identidade. A proteção do script impede sobrescrever um volume com o mesmo identificador.
3. No terminal local, exporte as variáveis do `app.env` do diretório privado com `set -a`, `. /caminho-privado/app.env` e `set +a`. Execute `npm run dev:integrated -- --port 3661`. O script confirma que a aplicação usa a instalação fictícia esperada.
4. No navegador da máquina de homologação, abra `http://127.0.0.1:3661/`, `/admin/login` ou `/portal/entrar`. O usuário de teste criado pelo provisionamento está em `conta.json` no diretório privado. Cadastre o segundo fator fictício e controle o aparelho autenticador fora das capturas. Para o perfil Paciente, use um paciente fictício cadastrado e emita o convite pelo fluxo do Portal.
5. Para outros papéis, crie contas fictícias com as concessões previstas no roteiro. Use sessões e perfis de navegador próprios. O ensaio de isolamento requer uma segunda instalação descartável B com `ICON_CLINIC_ROUND=v258 node scripts/provision-clinic-local.mjs b`.
6. Registre aparelho, navegador, tema, resultado e evidência por caso. Envie o aceite preenchido ao responsável da clínica. [Fichas de homologação](V25-HOMOLOGACAO-HUMANA.md)

O servidor testado está em loopback. A avaliação em aparelho físico depende de acesso privado homologado para o aparelho e de aprovação do responsável. A publicação, autenticação, cookies e privacidade desse acesso fazem parte do aceite do ambiente de destino.

## Operação da homologação

- **Agenda e Recepção.** Registre solicitações fictícias, confirme, atenda, remaneje e valide a auditoria. Use o painel de remarcação quando estiver com teclado.
- **Prontuário e documentos.** Use uma conta de dentista vinculada à consulta. Compare evolução, odontograma, plano de tratamento e visualização do PDF. Solicite parecer habilitado para anatomia, assinatura e requisitos profissionais.
- **Financeiro.** Reconcile o resultado fictício com o cálculo independente. Reserve lançamentos reais, medidas de cobrança e decisões contábeis para o ambiente autorizado.
- **Copilot.** Consulte indicadores autorizados e horários de avaliação geral. Confira a fonte, data, período e recorte. Respostas podem ser inconclusivas quando a fonte está vazia. O adaptador é local.
- **Segurança e continuidade.** O proprietário aprova os papéis e a decisão de lançamento. Incidentes, acesso, retirada de consentimento, portabilidade e recuperação exigem registro e responsáveis identificados.

A entrega técnica permanece em homologação. A autorização para produção ou oferta comercial depende dos bloqueadores na matriz final.
