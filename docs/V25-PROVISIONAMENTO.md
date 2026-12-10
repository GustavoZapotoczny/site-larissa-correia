# V25.2 — Provisionamento local de clínicas fictícias

## Pré-requisitos

Use o mesmo checkout da V25.2, Node 24, o Supabase CLI 3.5.0 instalado pelo projeto, Chromium para a demonstração e um Docker local compatível com redes bridge. A rotina seleciona o socket local `/var/run/docker.sock` e cria somente projetos de homologação com nomes e portas fixos. Mantenha os arquivos privados fora do repositório.

## Criar A e B

```sh
npm ci
node scripts/provision-clinic-local.mjs a
node scripts/provision-clinic-local.mjs b
```

O script verifica se o nome já possui volume, cria uma rede exclusiva com publicação somente em `127.0.0.1`, copia a configuração e aplica as migrations e o seed na instância de teste. Ele configura a identificação persistida da clínica, desativa o reaproveitamento de chaves JWT padrão, gera uma chave ES256 própria e verifica no status as chaves de gateway. Cada clínica recebe senha PostgreSQL do operador, chaves de gateway, segredo de agendamento e conta administrativa fictícia próprios. Os usuários de serviço internos do stack local são discutidos no modelo de perímetro. [Script](../scripts/provision-clinic-local.mjs) · [Modelo de isolamento](V25-ISOLAMENTO.md)

- A usa `http://127.0.0.1:3611`, gateway `54821` e banco `54822`.
- B usa `http://localhost:3612`, gateway `54921` e banco `54922`. A diferença de hostname separa cookies no mesmo navegador. As portas delimitam os processos locais. Cookies compatíveis com HTTPS devem ser homologados na implantação de destino.
- O diretório privado impresso inclui `app.env`, `status.env`, `conta.json`, configuração e chave de assinatura. O processo mantém os arquivos com acesso restrito. Em caso de interrupção durante o primeiro provisionamento, investigue o diagnóstico privado antes de usar `--resume` com o diretório original e sem contas provisionadas.

## Iniciar o código comum com configuração própria

Abra dois diretórios independentes do mesmo checkout, com as mesmas dependências versionadas e pastas `.next` independentes. Em cada terminal, use o arquivo da clínica correspondente e sua porta. O Next vincula em `127.0.0.1` mesmo quando o hostname autorizado é `localhost`.

```sh
node --env-file=/tmp/diretorio-privado-a/app.env --disable-warning=MODULE_TYPELESS_PACKAGE_JSON \
  --conditions=react-server scripts/dev-integrated.mjs --port 3611
```

Repita com o diretório de B e a porta `3612`. `ICON_CLINIC_ID` fixa o UUID persistido e a inicialização confere o catálogo, a identidade do banco e a chave publicável antes de abrir o servidor. Em instalações de uma clínica com o script legado, a verificação adicional depende da configuração explícita do UUID. A base integrada histórica mantém seu procedimento original.

## Primeiro acesso e aceitação

1. Use `conta.json` daquela clínica apenas no hostname correspondente. Configure MFA no primeiro acesso e verifique AAL1 negado e AAL2 autorizado. A conta inicial usa o papel proprietário e concessões explícitas da fixture administrativa.
2. Atribua concessões por operação e escopo conforme a matriz. Crie Recepção, Financeiro e Dentista com identidades próprias. Confirme que contas sem concessão ficam fora do painel. Crie identidade e vínculo do Portal no banco da própria clínica. [Matriz de papéis](V25-SECURITY.md#matriz-de-papéis)
3. Verifique os 25 identificadores de migration no banco descartável, Auth ativo, Storage desativado, porta de banco em loopback, uma identidade de clínica e ausência de pacientes e operadores da outra instância antes das fixtures. Execute a auditoria de ACL no banco com um cliente local administrativo.
4. Personalize o nome persistido separadamente. Marca pública, identidade legal, domínio, remetentes, avisos e assets são insumos versionados por cliente para a implantação futura. As duas cópias de demonstração mantêm a identidade visual do projeto.
5. Execute `node scripts/test-clinic-isolation.mjs <diretório A> <diretório B>` com ambas as aplicações locais ativas. O teste popula apenas as duas bases autorizadas e mantém contas de fixture privadas. [Matriz e resultados](V25-ISOLAMENTO.md)

## Encerrar a rodada

Encerre os dois processos Next e use `supabase stop --workdir <diretório> --network-id <rede> --project-id <projeto>` para a instância local especificada. O comando preserva o volume de homologação. O histórico integrado usa outro identificador. Nunca copie o status, a conta, a chave ES256 ou o volume para repositórios, pastas compartilhadas ou material de auditoria. O procedimento comercial de backup, restauração e portabilidade segue na V25.5.
