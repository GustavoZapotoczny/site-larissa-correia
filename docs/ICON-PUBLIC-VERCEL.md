# ICON Smile Clinic · publicação institucional

Branch `release/icon-public`, baseada em `be65840`. Destino preparado para um projeto Vercel independente chamado `icon-public`. O site ainda aguarda aprovação para lançamento.

## Conteúdo e isolamento

- A exportação estática reutiliza a marca, a Home, as imagens WebP, as fontes, as animações, a clínica, o catálogo, os 12 tratamentos, o blog, o simulador e o estudo do molar 3D.
- A compilação usa uma lista explícita de fontes públicas e produz apenas arquivos em `out/`. Painel, Portal e APIs privadas ou de agendamento ficam fora do artefato. O simulador usa os modelos estáticos locais e processa fotos no dispositivo.
- `/agendamento` orienta para a página de contato. Telefone, WhatsApp, e-mail, Instagram, endereço e horários estão vazios no cadastro atual. O site informa que os canais aguardam confirmação. Os contatos entram somente quando os dados oficiais forem informados e revisados.
- O blog preserva o fluxo editorial e exporta apenas artigos aprovados e publicados. Atualmente, a listagem fica disponível sem artigos publicados. As páginas de tratamento mantêm `noindex` até a revisão clínica já prevista. Agendamento e estudo 3D também ficam fora do sitemap.
- O projeto `icon-private` e sua proteção **All Deployments** pertencem ao ambiente privado. A branch do painel e as migrations ficam intactas. A compilação institucional usa apenas configuração pública.

## Preparação na Vercel Pro

1. Na equipe Pro correta, crie o projeto vazio com `npx vercel project add icon-public --scope EQUIPE_PRO`. A CLI pode solicitar que você entre na conta. A criação do projeto é separada de qualquer deployment.
2. Em uma cópia exclusiva da branch institucional, vincule o diretório com `npx vercel link --project icon-public --scope EQUIPE_PRO`. Confira o nome da equipe e do projeto antes de continuar. Use Node.js 24.x, Framework **Other**, instalação `npm ci`, compilação `npm run build -- --release` e diretório de saída `out`. Os padrões de build estão no `vercel.json`.
3. Mantenha os previews do projeto novo protegidos. A configuração do repositório desativa o deploy automático por Git para esta branch. O primeiro deploy deve ser manual e ocorrer somente após aprovação expressa.

## Depois da aprovação do proprietário

1. No **icon-public**, confira domínio, conteúdo e dados oficiais. Defina apenas `NEXT_PUBLIC_SITE_URL` com a origem HTTPS aprovada (sem caminho) e `ICON_PUBLIC_APPROVED=true` no ambiente **Production**. A compilação de release requer essa aprovação.
2. Confira novamente `icon-public` no vínculo local. Execute `npx vercel deploy --prod --scope EQUIPE_PRO` a partir da branch institucional vinculada e confirme o domínio com HTTPS. Use a proteção de previews do projeto público, com acesso aberto somente para o domínio institucional aprovado.
3. No domínio final, confira Home, tratamentos, contato e simulador. Verifique HTTP 404 para `/admin`, `/portal` e `/api/agendamento/solicitacoes`. Confira `/robots.txt`, `/sitemap.xml` e canônicas no domínio aprovado. Para reverter o site, use o histórico de deployments do **icon-public**.

## Validação local e pendências

- `npm run build` produz o candidato com `noindex`. `npm start` serve o artefato apenas em `http://127.0.0.1:3000`. A compilação em modo de release sem aprovação é recusada. A compilação de teste com uma origem HTTPS fictícia confirmou sitemap e canônicas.
- Lint, TypeScript e build passaram. As sondas locais cobriram 20 páginas, 26 rotas indisponíveis, três POSTs recusados e 14 ativos estáticos.
- `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/chromium npm run test:public` verificou cinco larguras entre 360 e 1920 px, navegação móvel e seleção, ampliação e exportação de foto local. O teste de navegador usa o candidato no servidor local.
- O proxy do ambiente recusou a conexão com a API da Vercel com HTTP 403. O projeto externo ainda precisa ser criado na equipe Pro. O candidato segue local, sem deployment.
