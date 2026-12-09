# Segundo fator TOTP

O Supabase local habilita matrícula e confirmação TOTP. Quem tem um vínculo administrativo válido entra com senha e recebe uma sessão AAL1. A aplicação redireciona para `/admin/mfa`; agenda, visão geral, configurações, auditoria e APIs protegidas exigem AAL2.

1. Se a conta ainda não tiver um fator TOTP verificado, pressione **Configurar autenticador**.
2. Escaneie o QR protegido com o aplicativo autenticador, ou abra a chave manual. A imagem e a chave estão disponíveis na sessão privada de configuração e ficam em memória no navegador.
3. Digite os seis dígitos do código atual. O Supabase cria um desafio de confirmação para o fator da conta autenticada.
4. Após a verificação, o servidor confirma AAL2 no PostgreSQL e gera o registro de acesso. A interface segue para a visão executiva.

Um código incorreto ou já vencido pede outro código. Uma matrícula iniciada e abandonada pode ser reiniciada na tela. Apenas matrículas TOTP não verificadas criadas com o nome do aplicativo são substituídas nesse procedimento. Uma conta com TOTP já verificado segue para o código existente. As capturas mascaram o QR e a chave. A ferramenta de testes guarda os segredos TOTP apenas em memória.

## Recuperação de acesso

Não há recuperação self-service nesta entrega. Em caso de perda do fator na base fictícia, um operador local autorizado pode criar nova conta de teste e remover a anterior pelo procedimento documentado. Em produção, recuperação exigirá verificação de identidade fora do painel, política aprovada, controles de revogação, rastreabilidade e revisão de segurança. Nunca envie a chave TOTP, um print do QR ou códigos em mensagens de suporte.

- [TOTP no Supabase](https://supabase.com/docs/guides/auth/auth-mfa/totp)

## Recuperação local na V13.3.1

A conta fictícia perdida pode ser substituída por provisionamento local autorizado e retirada da conta anterior. Um ambiente inacessível ou uma resposta de logout local exige confirmar a situação da sessão antes de testar um novo fator. Não copie QR, chave, credencial ou cookie para registros de suporte. Recuperação de contas reais, revogação assistida de outras sessões e política de identidade devem ser aprovadas e testadas antes de produção.
