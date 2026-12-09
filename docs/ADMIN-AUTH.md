# Autenticação administrativa

A área local usa e-mail e senha do Supabase Auth. A resposta de falha de login é genérica para senha inválida, perfil inativo e usuário sem vínculo. O cadastro público continua desligado. Depois da validação de senha, o banco autoriza somente a matrícula ou verificação do segundo fator. Destinos são escolhidos pelo servidor em uma lista interna.

| Etapa | Contrato |
| --- | --- |
| Login | POST `/api/admin/session/login`. Zod valida JSON de tamanho limitado. O Supabase Auth verifica a senha e aplica seus limites de tentativas. |
| AAL1 | Cookies de acesso e renovação são privados. A janela de uso normal no navegador é de até 15 minutos. A página de MFA recebe somente o contexto necessário. |
| AAL2 | O Auth emite o par de tokens após a verificação. O banco revalida sessão, nível e perfil. A conclusão persiste o evento de acesso antes de entregar os novos cookies. |
| Sessão válida | O servidor chama `auth.getUser(jwt)` e passa a identidade ao PostgREST autenticado. A RPC verifica a presença da sessão no Auth e o vínculo ativo. |
| Expiração | A aplicação pede login novamente. A janela normal do navegador é de até uma hora e também respeita a duração do token recebido. |
| Logout | POST de mesma origem. O servidor pede revogação da sessão corrente ao Auth e expira os dois cookies. Se o Auth estiver indisponível, o navegador encerra sua cópia local e uma interrupção pode impedir a revogação no servidor. |

Cookies usam HttpOnly, SameSite=Lax, escopo no host e Secure em HTTPS. O ambiente local aceita HTTP em loopback. O caminho é `/` para cobrir as páginas `/admin` e as rotas `/api/admin`. O SDK server-only usa uma chave publicável e o JWT de quem está autenticado. A chave secreta entra apenas na ferramenta de provisionamento local do Auth e na infraestrutura V12 já existente.

- [Sessões no Supabase](https://supabase.com/docs/guides/auth/sessions)
- [Limites do Supabase Auth](https://supabase.com/docs/guides/auth/rate-limits)
- [Autenticação por senha](https://supabase.com/docs/guides/auth/passwords)

## Resultado de logout na V13.3.1

O POST de logout remove os cookies sempre que alcança o servidor e retorna um desfecho explícito. Revogada indica confirmação do SDK. Encerrada indica ausência de sessão local ou confirmação de que a sessão já não existe ou foi encerrada. Local informa que a revogação remota não pôde ser confirmada. O navegador usa replace para sair da área protegida. Se o navegador restaurar uma página privada pelo histórico em memória, o shell a oculta e revalida por recarga. Os eventos de saída têm apenas a ação e o desfecho em logs de servidor.
