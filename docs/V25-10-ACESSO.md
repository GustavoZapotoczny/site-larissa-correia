# V25.10 · Checklist externo único

## Homologação fictícia no Preview privado

1. Confirme no projeto Supabase de homologação a revisão da migration Private Edition, o histórico com 30 registros, a exposição apenas de `booking_api` dentre os schemas da aplicação, o cadastro público/anônimo desligado e o TOTP ativo. Execute a [auditoria somente leitura](../scripts/v25/remote-audit.sql) e compartilhe somente os estados e contagens. O identificador da migration pode mudar na importação. Quando o SQL estiver reformatado no catálogo, use a conferência dos MD5 dos arquivos feita na importação. Revise manualmente a equivalência das restrições que a consulta marcar como pendentes.
2. Na Vercel, confirme o Preview Git da branch `feature/v25-total-assurance`, o commit esperado, proteção **All Deployments / Vercel Authentication** e acesso individual de proprietário e profissional. Confira o alias exato, a URL única, as 14 variáveis restritas ao Preview da branch, o novo vínculo profissional, a chave rotacionada e o destino do Auth. Use os valores cadastrados e o roteiro previamente aprovado. [Configuração F](V25-9-HOMOLOGACAO-REMOTA.md)
3. Mantenha o envio de agendamento desligado no banco e deixe `BOOKING_TEST_ENABLED=false` no Preview para a jornada interna. Com o pré-voo aprovado, habilite `ICON_REMOTE_PREVIEW_ENABLED` **apenas na homologação** e faça redeploy do commit auditado. A aplicação exige o alias de branch e o Supabase fictício designado.
4. Em dois perfis, acesse a barreira Vercel com identidade individual. Cada operador configura ou usa seu TOTP no painel. Confirme AAL1 recusado, AAL2 autorizado, `Secure`, `HttpOnly`, `SameSite=Lax`, escopo da dentista, bloqueio do Financeiro para a dentista e bloqueio dos módulos excluídos. Reexecute o SQL para conferir os dois TOTP e registre o aceite fictício nos aparelhos efetivos. [Roteiro](V25-9-HOMOLOGACAO.md)
5. Em caso de falha, feche o acesso no nível da Vercel, desligue a flag no Preview e faça redeploy. Desative versões antigas que manteriam o ambiente aberto. Se houver suspeita de exposição, revogue sessões e chaves afetadas. Registre só evidências sanitizadas.

O proprietário informou a proteção, a compilação do Preview, dez verificações externas aprovadas, a flag desligada, a rotação e os controles do Supabase. O reteste remoto nesta sessão recebeu 403 do proxy ao abrir o túnel HTTPS do Supabase. A auditoria e o acesso dos dois operadores no destino precisam de evidência própria.

## Site público e operação definitiva, após autorização

6. Aprovar conteúdo e contatos, confirmar domínio, HTTPS, plano comercial e proteção distinta do site e do painel. Criar o projeto público só com configuração institucional. Testar rotas privadas fechadas e o envio de agendamento desativado.
7. Confirmar que o Supabase definitivo está isolado e vazio, com migrations revisadas, cofre, perfis, MFA, backup, restore e monitoramento aceitos. Concluir os testes do modo real, a revisão de LGPD e os aceites clínico e financeiro. Registrar o GO/NO-GO antes de alterar o ambiente de produção.
8. Planejar a janela, snapshot e rollback, responsável de plantão e contingência. Validar o endereço de cada destino e os alertas. Salvar somente evidências sanitizadas. [Plano de publicação](V25-10-PUBLICACAO.md) · [Matriz e manual](V25-10-OPERACAO.md)
