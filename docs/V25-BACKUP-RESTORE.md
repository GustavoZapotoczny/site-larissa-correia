# V25.5 · Backup e restauração por clínica

Recuperação lógica de uma clínica fictícia. O dump da instalação B foi restaurado em C, com banco, rede, credenciais e processo de aplicação próprios. Os volumes históricos e o banco de origem foram preservados. O ponto recuperado tinha 27 migrations. A clínica restaurada recebeu a 28ª depois das verificações de recuperação. A chave experimental ficou em diretório privado distinto do pacote na mesma máquina, com arquivos em modo 0600. A separação física da chave e a guarda externa ainda exigem homologação.

## Procedimento reproduzível no ambiente descartável

1. Provisione B e C com `ICON_CLINIC_ROUND=v255 node scripts/provision-clinic-local.mjs b` e a opção `c` em uma segunda execução. Confirme portas, volumes, UUIDs e as 27 migrations antes de continuar. O script rejeita volumes já usados pelo provisionamento.
2. Interrompa as escritas de teste na origem durante a comparação. Prepare o diretório privado de backup em modo 0700 e o arquivo da chave em modo 0600, fora do diretório do pacote. Gere chave com entropia de 256 bits. Conserve o arquivo de configuração da clínica e as credenciais em custódia separada.
3. Execute `bash scripts/v25/recovery.sh backup "$clinic_b" "$bundle" "$key"`. O dump lógico customizado usa o snapshot consistente do PostgreSQL. O fluxo grava somente ciphertext AES-256, com manifesto de UUID, horário e SHA-256.
4. Compare a impressão de origem e de destino usando `psql -XqAt -v ON_ERROR_STOP=1` com [recovery-fingerprint.sql](../scripts/v25/recovery-fingerprint.sql). Calcule a impressão da origem no ponto de backup, antes de qualquer escrita deliberada posterior.
5. Execute `bash scripts/v25/recovery.sh restore "$clinic_c" "$bundle" "$key"`. O script autentica o conteúdo antes de criar o banco, restaura com `--single-transaction --exit-on-error` e confere a identidade lógica. Compare a impressão no destino `icon_v255_restore` antes de ativá-lo. Valide também a bancada original de C.
6. Com a impressão conferida, execute `bash scripts/v25/recovery.sh activate "$clinic_c" "$bundle" "$key"`. A ativação é restrita à C, revoga sessões, refresh e fatores recuperados e renomeia o banco inicial para `icon_v255_c_initial`, preservando-o. Use o UUID lógico recuperado na aplicação de C, com os endpoints e as chaves novos de C. Em falha durante troca, mantenha rotas fechadas e confira os nomes em `pg_database` antes de retomar.
7. Execute [recovery-verification.mjs](../scripts/v25/recovery-verification.mjs) com os diretórios privados de B e C e a aplicação de C em `3643`. Verifique perda de resposta, reenvio idempotente, isolamento, nova identidade de assinatura, AAL2, rotação de senha, novo fator e acesso autorizado antes de liberar tráfego.
8. Em uma nova tentativa com artefato interrompido, compare o digest antes do restore. Quarentene arquivos incompletos. Se `pg_restore` falhar, conserve logs privados e o destino de quarentena, e reinicie com nova instalação descartável.

## Cobertura observada

- 105 linhas de impressão coincidiram. Incluem registros de negócio, autoria, dados Auth e identidades, migrations, políticas RLS, ACLs em ordem canônica, funções, chaves estrangeiras, auditoria, consentimentos e totais financeiros/estoque. A ordem textual de ACLs mudou sem alteração da concessão efetiva.
- Sessões e fatores foram comparados antes da revogação. O token e o refresh da origem foram recusados em C. AAL1 não abriu o painel. O mesmo usuário lógico precisou rotacionar a senha e enrolar MFA novo. O ensaio usou conta fictícia conhecida, sem validar identidade de operadores reais.
- O backup contém hashes de senha e material de Auth protegidos pelo ciphertext. O roteiro conserva as chaves ES256, segredos de gateway, credenciais de rede e configurações fora do dump. Ele não substitui o provisionamento e a custódia do ambiente.
- Storage permaneceu desligado. Antes de oferecer arquivos privados, exercite versionamento de objetos, criptografia, políticas, integridade por manifesto e recuperação sincronizada com os metadados. O backup de objetos ainda não está homologado.
