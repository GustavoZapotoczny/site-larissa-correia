# Segurança administrativa

A ativação exige Next.js em desenvolvimento, `APP_ENV=test`, a flag administrativa explícita, uma origem do site e uma API Supabase de loopback. O servidor também valida o host do pedido. A configuração incorreta fecha a área. A base exige o marcador fictício da V12.

As operações de login, matrícula, verificação e saída usam POST de mesma origem, com comparação de `Origin` e rejeição de contextos cross-site. O corpo esperado é JSON com limite de 4 KiB nos formulários. Páginas e APIs administrativas usam `private, no-store`, bloqueio de frames e `no-referrer`. O ambiente local deve manter o listener em loopback.

Três RPCs novas em `booking_api` têm `search_path` vazio e permissões de execução limitadas a `authenticated`. O contexto verifica `auth.uid()`, `auth.sessions`, AAL e o perfil ativo. As tabelas seguem em `booking`, com RLS e sem leitura/alteração direta pelos papéis de API. As operações administrativas transacionais da V12 continuam internas.

O registro de entrada AAL2 é persistido em `booking.audit_logs` com hora, autor, operação, correlação e resultado. Um digest privado da sessão impede registros repetidos da mesma entrada. A tela mostra um recorte dos últimos 40 registros permitidos. O painel não oferece alteração ou remoção de logs. Auditoria de alterações de permissões e eventos de segurança de uma operação futura ainda depende de contrato e política aprovados.

A implantação real precisa de HTTPS, estratégia adicional contra abuso e rate limiting em borda, rotação de chaves, política de sessão e revogação sob indisponibilidade, revisão de logs, recuperação de MFA validada e revisão jurídica. As decisões de retenção e privacidade da V12 continuam abertas. [Pendências de LGPD](LGPD-PENDENCIAS.md)

## Limites de implantação e retenção

Na V13.3.1, a proteção de dados depende da sessão no Auth e da autorização por requisição. A rota de logout declara quando o encerramento ocorreu somente no navegador. Revogação de dispositivo perdido, recuperação de MFA real, retenção, purga, isolamento de rede, backups e restauração permanecem critérios de produção. Não foi atribuído prazo para dados reais. O PostgreSQL e o gateway do daemon local publicam 54322 e 54321 em todas as interfaces do daemon; as aplicações e os testes se conectaram por loopback. A configuração da CLI 3.5.0 usada aqui não define um endereço de bind por serviço. Preservar a instância existente evita parar e recriar contêineres da base fictícia em uso. Antes de qualquer uso operacional, aplicar bind loopback ou firewall/rede privada e verificar o alcance a partir de outra máquina autorizada.

## Agenda Pro V13.4

Consulte [as verificações de sessão, escopo e minimização](ADMIN-AGENDA-SECURITY.md) para as operações persistidas. O bloqueio de produção permanece em vigor.


## Atualização V13.5

A V13.5 mantém AAL2 e vínculo do recurso. Jornada e lista têm RLS e acesso direto revogado. As RPCs autenticadas conferem perfil e escopo antes de acessar estruturas privadas. O recibo armazena hash do comando, resultado e escopo. Detalhes das regras transacionais em [encaixes](ADMIN-WAITING-LIST-MATCHING.md).
