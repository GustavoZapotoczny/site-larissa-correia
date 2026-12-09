# Segurança do agendamento

## Fronteiras de acesso

A V12 opera com dados fictícios e em `next dev` com autorização explícita. Produção fecha as três rotas de API e a interface mesmo com flags incorretas. A aplicação exige uma origem local, configuração íntegra e credencial do Supabase disponível só no servidor. No banco, as RPCs exigem a marca de ambiente fictício e a agenda habilitada. Falhas de infraestrutura geram indisponibilidade sem avançar para horários da demonstração.

- O schema `booking` fica fora da API de dados e tem RLS em todas as 13 tabelas. Como a V12 não oferece leitura direta, não existem políticas permissivas. `anon`, `authenticated` e `service_role` não têm grants nas tabelas de agenda.
- `booking_api` oferece quatro RPCs. Apenas `service_role` pode usá-las. As funções de execução privilegiada usam `SECURITY DEFINER`, `search_path = ''`, referências qualificadas, validação e grants explícitos. A chave secreta do projeto em si continua privilegiada e deve ser gerida como tal.
- `admin_users` usa identidade de `auth.users`, estado ativo, lista de permissões, teto por papel e escopo por profissional. Funções internas exigem `aal2` e nenhuma delas está exposta. Provisão de papéis fica sob controle de operação autorizada. O cadastro público de contas do Supabase de teste está desligado.
- O visitante não pode buscar pacientes, protocolos, status, agendas privadas, contatos, logs ou auditorias. O recibo apresenta somente o protocolo e o estado inicial solicitados pela própria chave de tentativa.

## Controles HTTP

O servidor aceita dados validados por Zod e rejeita campos excedentes. A rota de submissão limita o corpo a 4096 bytes, inclusive em streaming. POST exige tipo JSON e origem exata. Navegação de outro site é rejeitada. A API não usa cookies. A V13 deverá definir proteção CSRF para mutações de sessão administrativa, verificação de sessão confiável, rotas privadas, MFA no dispositivo e respostas por escopo.

O limite por ambiente de teste fica no PostgreSQL e independe da quantidade de instâncias Node. Ele usa HMAC da origem configurada, sem gravar IP bruto ou confiar em `X-Forwarded-For`. Os limites são por janela fixa de um minuto, portanto uma virada de minuto pode ampliar a rajada. A proteção de produção precisa de identidade de borda confiável, estratégia por visitante e políticas de spam. CAPTCHA fica preparado por configuração e contrato futuro, sem chaves ou verificação ativa.

Os erros HTTP têm códigos fixos. SDK e credenciais estão no servidor e o navegador usa API local com credenciais omitidas. As rotas não emitem logs de corpo, cabeçalhos de motivo, contato ou chave de idempotência. A inspeção técnica verificou essas restrições no ambiente local. Antes de produção, configurar supressão de headers e corpo em proxies, analytics, APM, crash reporting, logs SQL e suporte. Usar TLS nas conexões externas, rotação de credenciais e backups protegidos após revisão.

## Evidência e escopo

Os testes SQL, de gateway e de aplicação estão em [docs/tests/v12](tests/v12/). A suíte cobriu permissões, ausência de sobreposição, rollback, validação, concorrência, configuração e bloqueio de produção. O resultado é uma verificação local da V12. Uma auditoria de produção, os controles de acesso de um painel publicado e uma revisão de incidentes continuam pendentes.
