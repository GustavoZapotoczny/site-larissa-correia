# V23 — Auditoria de segurança e privacidade do Portal do Paciente

Escopo local e fictício. Portal, painel de publicação e triagem, Auth, RLS, funções privilegiadas, PDFs e integrações com Agenda, Clínica, Financeiro e consentimentos do CRM.

## Matriz

| Controle | Verificação | Evidência |
| --- | --- | --- |
| Identidade e papéis | Duas contas fictícias, cadastro V14 aprovado, perfis administrativos distintos e rejeição de conta administrativa como candidata. | SQL V23 e Chromium. |
| AAL2 e sessão | AAL1 só abre verificação. AAL2 sem convite ativado permanece sem dados. Expiração, bloqueio, revogação individual e global. | SQL V23 e Chromium. |
| Convites | Código armazenado como hash, uso único, vencimento, retirada, rejeição entre contas e claim simultâneo. | SQL V23 e Chromium. |
| Enumeração e abuso | Respostas públicas equivalentes para falha de login e recuperação, limites de login, tentativa de convite e envio de solicitações. | SQL V23 e HTTP. |
| Isolamento por objeto | Solicitações, horários, publicações, financeiro e PDF usam o paciente derivado da sessão. Referências cruzadas e ausentes usam respostas equivalentes. | SQL V23 e HTTP/Chromium. |
| Banco e RPC | RLS, privilégios diretos revogados, funções auxiliares privadas, sessão persistida, autorizações específicas e metadados do usuário fora da decisão. | SQL V23, revisão de código e Supabase Advisors. |
| Agenda | Pedido fica pendente. Aprovação por perfil sem concessão é recusada. Criação, remarcação e cancelamento passam pelo comando transacional da Agenda Pro. | SQL V23 e Chromium. |
| Publicação e documentos | Projeção explícita de campos, distinção entre cadastro, profissional e financeiro, PDF sob demanda, cancelamento, retirada e substituição. | SQL V23 e HTTP/Chromium. |
| Injeção, origem e cache | Esquemas estritos, consultas parametrizadas, React com texto escapado, origens exatas, POST, cookies HttpOnly e privados, sem parâmetros nas operações do portal. | Revisão de código e HTTP/Chromium. |
| Consentimento e retenção | Consentimento afirmativo por canal, revogação e bloqueio na própria fonte do CRM. Solicitações não removem registros. | SQL V23, regressão V21 e Chromium. |
| Auditoria e logs | Eventos mínimos sem senha, código, tokens ou corpo. URLs livres de identificadores e logs HTTP das rotas privadas do portal suprimidos no servidor de desenvolvimento. | Revisão de código e inspeção dos logs locais. |
| Bloqueio de produção | Build de produção recusa páginas e APIs mesmo com flags fictícias presentes. | Chromium. |

## Achados corrigidos antes da entrega

| Severidade | Achado e impacto | Correção e evidência |
| --- | --- | --- |
| Alta | Uma regra inicial de substituição podia voltar a considerar um documento anterior elegível se o sucessor fosse cancelado. | A elegibilidade verifica emissão de sucessor, inclusive se ele for cancelado depois. O SQL confirma que o download original continua bloqueado. |
| Alta | Antes de o JavaScript carregar, a submissão nativa padrão de formulário poderia colocar campos sensíveis no endereço. | Formulários privados declaram POST, e controles de autenticação aguardam hidratação. Chromium verifica o método dos formulários de entrada e convite. |
| Média | Uma resposta vazia de candidatos podia distinguir paciente existente sem fonte autorizada de cadastro inexistente para um publicador financeiro. | A consulta exige registro financeiro ou orçamento acessível quando o perfil carece de leitura de pacientes. O SQL compara as duas respostas sem fonte. |
| Média | O linter detectou nome de etapa ambíguo na publicação clínica. A operação podia falhar antes de publicar. | Renomeado o parâmetro interno, seguido de recompilação, SQL de publicação e novo lint do schema exposto. |
| Baixa | O manifesto completo apresenta sete avisos transitivos ou de ferramenta de lint. | A auditoria das dependências de execução encontrou zero avisos. A atualização do conjunto de lint fica para revisão de dependências de desenvolvimento. |

## Escopo executado e pendências

- Revisão dirigida do código novo, dois conjuntos independentes de verificações automatizadas, Advisors de segurança local e linter do schema exposto. Security Review dedicado por conector e revisão humana externa indisponíveis nesta execução.
- Ensaios intermediários: sintaxe SQL e ambiguidade de parâmetro corrigidas. A regressão clínica inicialmente colidiu com uma reserva de fixture e passou ao escolher horário livre. As falhas de hidratação e rótulo do fluxo Chromium foram tratadas e o ensaio completo passou.
- Supabase Advisors local: zero achados no perfil de segurança consultado. Lint do schema exposto: zero erros. npm: zero achados em dependências de execução, sete avisos baixos no grafo de desenvolvimento.
- Limites de infraestrutura: entrega de mensagens, recuperação remota, certificados HTTPS em produção, representação de dependentes, armazenamento privado de uploads, isolamento entre clínicas, escala, dispositivos físicos e exercício de recuperação. Permanecem como requisitos de lançamento ou da V25, conforme o roadmap.
- A auditoria tem escopo técnico local e fictício. A homologação humana e a revisão jurídica da V25 seguem pendentes.
