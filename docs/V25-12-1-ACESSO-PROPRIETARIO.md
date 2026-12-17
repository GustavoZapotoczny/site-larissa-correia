# V25.12.1 — Acesso do proprietário à homologação

Base `030f33c331c8d00475a50274dfd87d561ba84ebf`. O proprietário confirmou a migration 40 instalada e 11 de 12 itens aprovados, sem pedidos de ajuste. Falta confirmar pesquisa, seleção e preenchimento automático no Preview.

## Executar no Supabase de homologação

1. Confirme no painel do Supabase que o projeto é **icon-private-homologacao** e que o ID do projeto é **`iqthqceiwjhxgdhbbroi`**. Use o **SQL Editor** desse projeto.
2. Abra o [SQL transacional](../supabase/operations/v25-12-1-owner-assurance.sql). Cole o arquivo completo no editor e substitua `PREENCHA_EMAIL_DO_PROPRIETARIO` pelo e-mail da sua conta proprietária. Deixe `modo` como `ativar` e execute o arquivo inteiro.
3. Confira `operacao = ativar`, `migrations = 40`, `agendamento_publico_bloqueado = true`, `curadoria_atual = true` e `simulacao_arquivada = false`. O resultado também registra se já havia curadoria e lista as permissões cadastrais anteriores. Se a execução recusar o ambiente ou a identidade, confira o projeto e a conta no painel.

O SQL cruza o e-mail confirmado com o UUID da concessão única, o perfil proprietário ativo sem vínculo profissional e a clínica de teste fechada. Confere a migration 40, o emissor previsto pelas RPCs, RLS, ACLs e o bloqueio do Portal real. O ID do projeto deve ser conferido no painel porque um clone do banco pode conter os mesmos marcadores.

A concessão de homologação existente cobre os módulos administrativos, clínicos e financeiros autorizados no Preview. O SQL acrescenta somente a curadoria do ICON Pharma e uma apresentação na biblioteca pessoal. A conta mantém o perfil administrativo com o escopo de simulação já existente. Nenhum cadastro profissional, CRO, método de MFA, perfil de outro usuário ou aprovação de catálogo é alterado. As conferências e aprovações de catálogo continuam explícitas e sujeitas às regras da migration 40.

## Homologar com a própria conta

1. Entre no **Preview privado** com sua conta e conclua o MFA. Abra **Documentos Clínicos → Medicamentos e modelos → Catálogo → Central de revisão**. Para testar a importação, use um arquivo sintético e fique na prévia. Reserve a curadoria de registros reais para homologação profissional autorizada.
2. Abra uma **prescrição de teste** a partir de um atendimento fictício e digite **Simulax 25121** no campo **Medicamento**. Selecione a opção **ICON Simulax 25121**. Confira a DCB `Componente simulado 25121`, a concentração, a forma e a via simuladas, a unidade fictícia, quantidade `2`, duração `1 dia`, posologia e instruções fictícias. O teste pode ser concluído no rascunho.
3. Registre o 12º item como aprovado somente após conferir o preenchimento no Preview. Use apenas pacientes, atendimentos e dados profissionais fictícios. Receitas eletrônicas, controle especial, Portal real, agendamento público e produção continuam bloqueados.

## Reverter

Execute o mesmo SQL com o mesmo e-mail e `modo` alterado para `reverter`. Confira `operacao = reverter`, `migrations = 40`, `agendamento_publico_bloqueado = true` e `simulacao_arquivada = true`. `curadoria_atual` volta ao estado anterior se a concessão foi criada por este SQL. Uma curadoria preexistente permanece sob gestão do responsável que a concedeu. O SQL arquiva a última versão da apresentação e preserva versões anteriores, permissões dos demais usuários e registros gerados durante o ensaio. A trilha fica em `booking.pharma_owner_assurance_log`, com acesso administrativo no banco, data, ação, UUID da conta, da clínica e da apresentação, curadoria prévia e permissões cadastrais.

## Validação

- PostgreSQL descartável, com as 40 migrations. Ativação e reversão com e sem curadoria anterior, recusa fora do modo de teste ou com agendamento aberto, migration ausente, identidade divergente, rollback induzido e repetição. AAL1, emissor divergente, outro usuário e acesso direto à auditoria recusados. Permissões, catálogo e histórico preservados. Portal e agendamento público fechados.
- Chromium local com componentes da aplicação e respostas simuladas da API. Central de revisão, pesquisa por texto, seleção por teclado e preenchimento dos campos aprovados para a apresentação fictícia. Os 10 testes de segurança do Preview também passaram.
- A autorização e a persistência foram exercitadas em PostgreSQL. A confirmação humana no Preview permanece pendente. O Supabase remoto não foi acessado nesta entrega.
