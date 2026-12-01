# Projeto: Site da Dra. Larissa Andrade — Odontologia

> Documento mestre para construir o site no **Claude Code**.
> Contém: contexto, arquitetura, design system, cada seção em detalhe, funcionalidades, SEO, LGPD, regras do CFO, prompts prontos por fase e checklist de entrega.

---

## 0. Como usar este documento no Claude Code

1. Crie uma pasta vazia, ex.: `site-dra-larissa`, e abra o terminal nela.
2. Rode `claude` para iniciar o Claude Code.
3. Instale o plugin de design (dentro do Claude Code digite `/plugin`, procure **frontend-design** no marketplace oficial e instale). Ele melhora muito a qualidade visual.
4. Copie a **Seção 1 (CLAUDE.md)** para um arquivo `CLAUDE.md` na raiz da pasta. O Claude Code lê esse arquivo automaticamente em toda sessão.
5. Copie este documento inteiro para `docs/PROJETO.md`.
6. Execute os **prompts da Seção 12, um por vez, na ordem**. Só avance para a próxima fase quando a anterior estiver aprovada por você no navegador (`npm run dev`).
7. Use `/clear` entre fases grandes para economizar contexto. O `CLAUDE.md` mantém tudo que importa.

Dica: antes de cada fase, peça `Use o modo de planejamento (plan mode) e me mostre o plano antes de codar.` (atalho: Shift+Tab duas vezes).

---

## 1. CLAUDE.md (copie para a raiz do projeto)

```markdown
# Site Dra. Larissa Andrade — Odontologia

## Contexto
Site institucional + agendamento online para a cirurgiã-dentista Dra. Larissa Correia Andrade Zapotoczny
(nome de exibição: "Dra. Larissa Andrade" — confirmar), em Ferraz de Vasconcelos – SP.
Objetivo nº 1: transformar visitantes do Instagram/Google em avaliações agendadas pelo WhatsApp.
Público: adultos 25–55 anos da região do Alto Tietê, maioria acessando pelo celular, vindos do Instagram e do Google Maps.

## Leia sempre
- docs/PROJETO.md — especificação completa (design, seções, regras).
- src/content/clinica.ts — ÚNICA fonte de dados da clínica (nome, CRO, endereço, telefones, horários, tratamentos). Nunca escreva esses dados soltos em componentes.

## Stack
Next.js 15 (App Router) + TypeScript estrito + Tailwind CSS v4 + Motion (framer-motion) + GSAP ScrollTrigger + Lenis
+ React Three Fiber/Drei (apenas no hero 3D) + Zod + React Hook Form + Supabase (agendamentos) + Resend (e-mail) + Vercel.

## Regras de código
- Mobile-first. Testar em 360px, 390px, 768px, 1280px, 1920px.
- Server Components por padrão; "use client" só onde houver interação.
- Componentes em src/components/<secao>/; um componente por arquivo; nomes em inglês, textos em português.
- Imagens sempre via next/image, AVIF/WebP, com width/height e alt descritivo em português.
- Nenhum texto com "lorem ipsum". Conteúdo de exemplo deve ser realista e marcado no clinica.ts com // EXEMPLO.
- Respeitar prefers-reduced-motion em TODA animação.
- Acessibilidade: WCAG 2.2 AA, foco visível, alvos de toque ≥ 44px, contraste ≥ 4.5:1.
- Lighthouse mobile alvo: Performance ≥ 90, Acessibilidade 100, Boas práticas 100, SEO 100.
- Rode `npm run lint && npm run build` antes de dizer que uma fase terminou.

## Regras de conteúdo (CFO / ética)
- NUNCA inventar depoimentos, avaliações, números de pacientes, prêmios ou resultados.
- Não divulgar preços promocionais, "promoção", "o melhor", "garantido", "sem dor", nem promessas de resultado.
- CRO e nome do responsável técnico visíveis no rodapé e na página Sobre.
- Fotos de antes/depois só com autorização escrita do paciente e conforme normas vigentes do CFO — o componente existe, mas fica desligado por flag até a doutora confirmar.

## Comandos
npm run dev | npm run build | npm run lint | npm run test
```

---

## 2. Visão do produto

### O que o site precisa fazer (em ordem de prioridade)
1. **Gerar agendamentos**: botão de agendar visível o tempo todo; fluxo de agendamento em menos de 30 segundos.
2. **Passar confiança**: rosto da doutora, CRO, consultório real, explicação clara de cada tratamento.
3. **Encantar**: uma experiência visual que as pessoas comentem e compartilhem ("você viu o site da dentista?").
4. **Ser encontrado**: aparecer no Google para "dentista em Ferraz de Vasconcelos", "clareamento dental Ferraz", etc.

### Métricas de sucesso
- Cliques no WhatsApp / agendamentos concluídos por semana.
- Taxa de conversão visita → agendamento (meta inicial: 3–5%).
- Posição no Google Maps para "dentista Ferraz de Vasconcelos".

---

## 3. Conceito criativo: "A luz do sorriso"

**Ideia central:** o site se comporta como a **luz do refletor do consultório** e a **escala de cores do clareamento**.
Ao rolar a página, a "luz" percorre o conteúdo e os tons evoluem de A3 (amarelado) para BL1 (branco brilhante). É a jornada do paciente contada visualmente: do sorriso que incomoda até o sorriso que dá orgulho.

### Os 3 momentos "uau" (onde gastar o orçamento de animação)
1. **Hero 3D**: um dente em porcelana 3D (React Three Fiber), brilhante, girando devagar, com a luz do refletor passando por ele. Ao arrastar a escala de cores (A3 → BL1) o material do dente muda de tom em tempo real. No celular: versão leve (vídeo/imagem sequencial) se o aparelho for fraco.
2. **Simulador de clareamento**: o visitante envia uma selfie (processada **só no navegador**, nunca enviada a servidor) e vê uma prévia ilustrativa do clareamento aplicando um filtro na área dos dentes (detecção com MediaPipe Face Mesh — região da boca). Aviso claro: "simulação ilustrativa; o resultado real depende da avaliação".
3. **Linha do tempo do tratamento com scroll**: ao rolar, cada etapa da primeira consulta "acende" em sequência (GSAP ScrollTrigger pinado), com microilustrações.

Todo o resto: calmo, limpo, muito espaço em branco. Uma animação forte em cada momento-chave, nada de animação em todo card.

---

## 4. Design system

### 4.1 Paleta
| Token | Claro | Escuro | Uso |
|---|---|---|---|
| `--porcelana` | `#FFFFFF` | `#0F0B0D` | fundo principal |
| `--esmalte` | `#FBF7EE` | `#17120F` | faixas alternadas (tom marfim do esmalte) |
| `--gengiva` | `#F6DCE1` | `#2E141B` | faixas de destaque, hero, agendamento |
| `--vinho` | `#9E2741` | `#FF8EA3` | cor de ação (botões, links, foco) |
| `--tinta` | `#24131A` | `#F7EEF0` | texto principal |
| `--suave` | `#6D5860` | `#C9B4BB` | texto secundário |
| `--linha` | `#ECD9DD` | `#3D252C` | bordas e divisórias |
| `--whatsapp` | `#1FA855` | `#1FA855` | só no botão do WhatsApp |

Escala de clareamento (usada no hero e no simulador):
`A3 #E3C992 · A2 #ECD7AA · A1 #F2E4C4 · B1 #F7EFDB · BL2 #FBF7EE · BL1 #FFFFFF`

Evitar: azul-hospital genérico, gradientes roxos, verde-menta clichê de odontologia.

### 4.2 Tipografia
- **Títulos:** Sora (600/700), letter-spacing −0.02em, line-height 1.05.
- **Texto:** Figtree (400/500/600), 17px no desktop, 16px no celular, line-height 1.6.
- Escala: 56 / 40 / 24 / 17 / 14 px (usar `clamp()` para fluidez).
- Proibido: palavra destacada com cor diferente no título, CAIXA ALTA em rótulos, "01/02/03" decorativo.

### 4.3 Formas e profundidade
- Raio: 28px em blocos grandes, 14px em inputs, pílula (999px) em botões.
- Formato assinatura: **arco de dente** (topo arredondado 200px, base 28px) usado na foto da doutora e em molduras de imagem.
- Sombras suaves e quentes: `0 20px 60px -20px rgb(158 39 65 / 0.25)`.

### 4.4 Movimento
- Biblioteca: Motion para interações; GSAP ScrollTrigger para sequências de scroll; Lenis para rolagem suave.
- Durações: 200ms (micro), 450ms (entradas), 800ms (sequências). Easing: `cubic-bezier(.2,.8,.2,1)`.
- `prefers-reduced-motion`: desliga Lenis, 3D fica estático, sequências viram estados finais.

### 4.5 Componentes base (criar em `src/components/ui/`)
Button (main, ghost, whatsapp), Chip/Toggle, Input, Select, Textarea, Accordion, Dialog, Toast, Tabs, Badge, Container, Section, Arch (moldura de dente), ShadeScale.

---

## 5. Arquitetura de páginas (sitemap)

```
/                         Home (one-page rica, com âncoras)
/tratamentos              Lista de tratamentos com filtro
/tratamentos/[slug]       Página de cada tratamento (SEO local forte)
/sobre                    A doutora, formação, consultório
/agendar                  Fluxo de agendamento completo
/simulador                Simulador de clareamento com selfie
/blog                     Artigos (MDX) — dúvidas reais de pacientes
/blog/[slug]
/contato                  Mapa, endereço, horários, rotas
/politica-de-privacidade  LGPD
/termos-de-uso
/404                      Página de erro com personalidade (dente "perdido")
```

---

## 6. Home — seção por seção

### 6.1 Barra superior (sticky)
- Logo (monograma "LA" dentro de um dente estilizado em SVG) + "Dra. Larissa Andrade".
- Links: Tratamentos, Simulador, Sobre, Blog, Contato.
- Botão "Agendar avaliação" (vinho). No celular: menu em gaveta (Dialog) com os links + botão grande.
- Fica translúcida com blur ao rolar; some ao rolar para baixo e volta ao rolar para cima.

### 6.2 Hero (o momento mais importante)
Layout desktop:
```
┌─────────────────────────────────────────────────────────────┐
│ Título grande (2–3 linhas)              │                    │
│ Subtítulo (1 frase)                     │   DENTE 3D         │
│ [Agendar avaliação] [Simular clareamento]│   girando          │
│ ★ CRO-SP xxxxx · Ferraz de Vasconcelos  │                    │
├─────────────────────────────────────────────────────────────┤
│  A3   A2   A1   B1   BL2   BL1   ← escala arrastável         │
└─────────────────────────────────────────────────────────────┘
```
- Título: "Seu sorriso mais claro e saudável, com quem explica cada passo".
- Subtítulo: "Odontologia estética e preventiva em Ferraz de Vasconcelos, com atendimento sem pressa."
- Dente 3D: modelo `.glb` de dente incisivo/molar estilizado (gerar em Blender ou obter modelo com licença livre CC0; otimizar com `gltf-transform` < 300KB). Material `MeshPhysicalMaterial` com clearcoat, transmission leve e cor ligada à escala.
- Escala: 6 abas no formato de "palheta" da escala Vita; arrastar ou tocar muda a cor do dente com transição suave. Na carga, anima sozinha de A3 até BL1 uma única vez.
- Fallback: se WebGL não estiver disponível ou o aparelho for fraco (`navigator.hardwareConcurrency <= 4` + tela pequena), usar SVG/imagem otimizada.

### 6.3 Faixa de confiança
Linha discreta com fatos verificáveis (somente reais): "CRO-SP xxxxx", "Atende adultos e crianças", "Agendamento pelo WhatsApp", "Estacionamento próximo" (se for verdade). Sem números inventados.

### 6.4 Tratamentos em destaque
- Grade assimétrica (bento) com 6 tratamentos; o principal (clareamento ou lentes) ocupa o bloco maior.
- Cada card: ícone desenhado à mão em SVG (linha fina vinho), nome, 1 frase, "Saiba mais".
- Hover/toque: a ilustração se anima levemente (só a ilustração, não o card inteiro).
- Link para `/tratamentos/[slug]`.

### 6.5 Simulador (chamada)
- Bloco grande em fundo `--gengiva`: à esquerda texto "Veja uma prévia do seu sorriso mais claro", à direita mockup de celular mostrando o simulador.
- Botão "Experimentar agora" → `/simulador`.

### 6.6 Primeira consulta (sequência pinada no scroll)
4 etapas reais (aqui o número faz sentido porque é uma sequência):
1. Conversa — o que incomoda e o que você deseja.
2. Exame completo — dentes, gengiva, mordida, fotos.
3. Plano de tratamento — opções, prazos e valores por escrito.
4. Você decide — sem pressão, tire dúvidas pelo WhatsApp.
No desktop a seção fica fixa enquanto as etapas acendem uma a uma; no celular vira lista vertical com linha que "preenche" conforme rola.

### 6.7 Sobre a doutora (prévia)
- Foto profissional na moldura em arco de dente.
- Nome completo, CRO, formação (faculdade, ano), especializações, cursos — **somente dados reais fornecidos por ela**.
- Parágrafo curto em primeira pessoa (escrito com ela).
- Botão "Conhecer a doutora" → `/sobre`.

### 6.8 O consultório
- Galeria em carrossel nativo (scroll-snap) com fotos reais: recepção, cadeira, equipamentos, esterilização.
- Legenda útil em cada foto (ex.: "Autoclave: todo instrumental esterilizado a cada paciente").

### 6.9 Avaliações do Google (reais)
- Exibir avaliações reais do Perfil da Empresa no Google via Google Places API (rota de servidor com cache de 24h) **ou** widget oficial.
- Se ainda não houver avaliações: esconder a seção automaticamente e mostrar botão "Avalie nosso atendimento no Google" após consultas.

### 6.10 Instagram
- Últimos 6 posts via Instagram Graph API (conta profissional) com cache; fallback: botão "Siga @usuario".

### 6.11 Dúvidas frequentes
Accordion acessível + JSON-LD `FAQPage`. Perguntas iniciais:
- A avaliação tem custo?
- Atende convênio? Quais formas de pagamento?
- Clareamento deixa os dentes sensíveis?
- Quanto tempo dura um clareamento?
- Lentes de contato dental desgastam o dente?
- Com que idade levar a criança ao dentista?
- Atende urgência (dor de dente)?
(respostas revisadas pela doutora)

### 6.12 Agendamento (bloco na home)
Versão compacta do fluxo da Seção 7 + mapa + horários.

### 6.13 Rodapé
Logo, endereço, telefone, WhatsApp, horários, Instagram, links legais, "Responsável técnica: Dra. Larissa ... — CRO-SP xxxxx", "Site por Zapotech".

### 6.14 Elementos flutuantes
- Botão WhatsApp fixo (canto inferior direito), com balão "Posso te ajudar?" que aparece uma vez após 20s (fechável, lembra a escolha em localStorage).
- No celular: barra inferior fixa com 2 botões: "Agendar" e "WhatsApp" (aparece após rolar o hero).

---

## 7. Agendamento online (funcionalidade principal)

### 7.1 Fluxo do paciente (wizard de 4 passos, com barra de progresso)
1. **Motivo**: chips — Avaliação geral, Clareamento, Lentes, Limpeza, Dor/urgência, Criança, Outro.
2. **Dia e horário**: calendário horizontal dos próximos 21 dias (sem domingos e feriados), horários disponíveis reais vindos do banco. Horários já ocupados aparecem desabilitados.
3. **Seus dados**: nome, WhatsApp (máscara (11) 9xxxx-xxxx), e-mail opcional, "primeira vez?" (sim/não), observação opcional, checkbox de consentimento LGPD.
4. **Confirmação**: resumo + dois botões: "Confirmar pelo WhatsApp" (abre wa.me com mensagem pronta) e "Adicionar à agenda" (gera .ics).

Se o motivo for "Dor/urgência": mostrar aviso imediato "Para dor forte, chame direto no WhatsApp" com botão.

### 7.2 Back-end (Supabase)
Tabelas:
```sql
create table horarios_config (
  id serial primary key,
  dia_semana int not null,         -- 0=dom ... 6=sáb
  inicio time not null,
  fim time not null,
  duracao_min int not null default 50,
  ativo boolean default true
);

create table bloqueios (           -- férias, feriados, compromissos
  id serial primary key,
  inicio timestamptz not null,
  fim timestamptz not null,
  motivo text
);

create table agendamentos (
  id uuid primary key default gen_random_uuid(),
  criado_em timestamptz default now(),
  nome text not null,
  whatsapp text not null,
  email text,
  motivo text not null,
  primeira_vez boolean,
  observacao text,
  inicio timestamptz not null,
  status text not null default 'pendente', -- pendente | confirmado | cancelado | faltou | concluido
  consentimento_lgpd boolean not null,
  origem text                      -- utm_source / instagram / google
);
create unique index agendamento_unico on agendamentos (inicio) where status in ('pendente','confirmado');
```
- RLS ativado: público só pode **inserir** via Server Action; leitura só para a doutora autenticada.
- Server Action valida com Zod, checa conflito, grava, envia e-mail para a doutora (Resend) e retorna link do WhatsApp.
- Proteção anti-spam: Cloudflare Turnstile + rate limit por IP.

### 7.3 Painel da doutora (`/painel`, protegido)
- Login por link mágico (Supabase Auth), somente o e-mail dela.
- Agenda do dia/semana, lista de pendentes, botões Confirmar / Cancelar / Remarcar / Faltou.
- Botão "Enviar confirmação no WhatsApp" (abre wa.me com mensagem pronta para o paciente).
- Configurar horários de atendimento e bloqueios (férias/feriados).
- Exportar CSV.
- Pensado para celular (ela vai usar no intervalo entre pacientes).

---

## 8. Simulador de clareamento (`/simulador`)
- Upload de foto ou câmera (input file com `capture="user"`).
- Processamento 100% no navegador: MediaPipe Face Landmarker → máscara da região interna dos lábios → ajuste de luminância/saturação nos pixels de dente (reduz amarelo, aumenta brilho) proporcional ao tom escolhido na escala.
- Comparador antes/depois com divisor arrastável.
- Aviso fixo: "Simulação ilustrativa. Sua foto não sai do seu celular. O resultado real depende de avaliação clínica."
- Botão final: "Quero avaliar meu caso" → agendamento com motivo "Clareamento" pré-selecionado.
- Não salvar, não enviar, não registrar a imagem em lugar nenhum.

---

## 9. Páginas de tratamento (`/tratamentos/[slug]`)
Conteúdo em MDX (`src/content/tratamentos/*.mdx`), com frontmatter:
```yaml
titulo: Clareamento dental
slug: clareamento-dental
resumo: ...
categoria: Estética
duracao: 2 a 3 sessões
indicado_para: [...]
etapas: [...]
cuidados_depois: [...]
faq: [{pergunta, resposta}]
seo_titulo: Clareamento dental em Ferraz de Vasconcelos | Dra. Larissa Andrade
seo_descricao: ...
```
Estrutura da página: hero com ilustração própria → o que é → para quem é indicado → como funciona (etapas) → cuidados depois → dúvidas (FAQ + JSON-LD) → CTA de agendamento com motivo pré-preenchido → tratamentos relacionados.

Tratamentos iniciais (ajustar com a doutora): Clareamento dental, Lentes de contato dental, Facetas em resina, Restaurações estéticas, Limpeza e prevenção, Tratamento de canal, Implantes, Alinhadores ortodônticos, Odontopediatria, Extração de siso, Prótese, Bruxismo/placa.

---

## 10. SEO local e marketing

- **Metadados** por página (title ≤ 60, description ≤ 155), Open Graph com imagem gerada dinamicamente (`opengraph-image.tsx`) no visual do site.
- **JSON-LD**: `Dentist` (nome, endereço, geo, horários, telefone, sameAs Instagram), `MedicalProcedure` nas páginas de tratamento, `FAQPage`, `BreadcrumbList`, `Person` para a doutora.
- `sitemap.ts`, `robots.ts`, URLs canônicas, `lang="pt-BR"`.
- Palavras-chave: "dentista em Ferraz de Vasconcelos", "clareamento dental Ferraz de Vasconcelos", "dentista Alto Tietê", "lentes de contato dental Ferraz", "dentista infantil Ferraz".
- **Google Perfil da Empresa**: criar/verificar, mesmas informações do site (NAP idêntico), link para /agendar.
- **Analytics**: Google Analytics 4 ou Vercel Analytics + eventos: `clique_whatsapp`, `inicio_agendamento`, `agendamento_concluido`, `uso_simulador`. Carregar só após consentimento.
- **UTM**: links do Instagram com `?utm_source=instagram` — gravar origem no agendamento.
- **Meta Pixel** (opcional, para anúncios), também só após consentimento.

---

## 11. LGPD, ética e segurança

- Banner de cookies com aceitar/recusar/configurar; scripts de analytics bloqueados até aceitar.
- Política de privacidade clara: quais dados, por quê, por quanto tempo (ex.: agendamentos apagados/anonimizados após 12 meses), contato da controladora.
- Checkbox de consentimento no agendamento (não pré-marcado).
- Dados de saúde: o formulário **não** pede histórico médico — isso fica para a consulta.
- Headers de segurança (CSP, HSTS, X-Frame-Options) em `next.config`.
- Variáveis secretas só em `.env.local` / Vercel, nunca no repositório.
- Conteúdo conforme Código de Ética Odontológica e resoluções do CFO sobre publicidade — **a doutora deve revisar todos os textos antes de publicar**.

---

## 12. Prompts por fase (cole no Claude Code, um de cada vez)

### Fase 1 — Setup
```
Leia CLAUDE.md e docs/PROJETO.md por completo.
Crie o projeto Next.js 15 com TypeScript, Tailwind v4, ESLint e Prettier nesta pasta.
Instale: motion, gsap, lenis, @react-three/fiber, @react-three/drei, three, zod, react-hook-form, @hookform/resolvers, clsx.
Configure fontes Sora e Figtree via next/font, os tokens de cor da seção 4.1 (claro e escuro) e a estrutura de pastas.
Crie src/content/clinica.ts com todos os dados da clínica (marque os de exemplo com // EXEMPLO).
Ao final rode lint e build e me mostre a árvore de pastas.
```

### Fase 2 — Design system
```
Implemente os componentes base da seção 4.5 em src/components/ui com variantes, estados de foco, disabled e loading.
Crie a rota /dev/ui mostrando todos os componentes em claro e escuro para eu revisar.
Use o skill frontend-design. Siga rigorosamente as proibições da seção 4.2 e 4.4.
```

### Fase 3 — Layout global
```
Implemente a barra superior (6.1), o rodapé (6.13), o botão flutuante e a barra inferior mobile (6.14),
o Lenis com respeito a prefers-reduced-motion e a página 404 temática.
```

### Fase 4 — Hero 3D
```
Implemente o hero da seção 6.2 com React Three Fiber: dente em MeshPhysicalMaterial (clearcoat, leve transmission),
luz de refletor animada, escala de cores arrastável ligada à cor do material e animação inicial A3→BL1 uma única vez.
Carregue o 3D com dynamic import sem SSR, com fallback em SVG para WebGL indisponível, aparelhos fracos e reduced-motion.
Enquanto não houver modelo .glb, gere o dente proceduralmente (LatheGeometry/forma customizada) com aparência convincente.
Garanta LCP < 2.5s no celular: o texto do hero deve renderizar antes do 3D.
```

### Fase 5 — Seções da home
```
Implemente as seções 6.3 a 6.12 da home, na ordem. A seção 6.6 deve usar GSAP ScrollTrigger pinado no desktop
e lista com linha de progresso no celular. Avaliações e Instagram devem esconder-se se não houver dados.
Todo texto vem de src/content. Mostre-me a home em 390px e 1280px ao final (use screenshots se puder).
```

### Fase 6 — Tratamentos
```
Implemente /tratamentos (lista com filtro por categoria) e /tratamentos/[slug] com MDX conforme a seção 9,
incluindo JSON-LD MedicalProcedure e FAQPage, metadados e CTA com motivo pré-preenchido no agendamento.
Crie os 12 arquivos MDX com conteúdo correto, claro, sem promessas de resultado, marcado para revisão da doutora.
```

### Fase 7 — Agendamento + Supabase
```
Implemente o fluxo de agendamento da seção 7.1 e o back-end da 7.2: migrations SQL do Supabase, RLS,
Server Action com Zod, verificação de conflito de horário, Turnstile, e-mail via Resend, geração de .ics e link wa.me.
Crie .env.example com todas as variáveis. Escreva testes para a lógica de horários disponíveis (feriados, bloqueios, sábado meio período).
```

### Fase 8 — Painel da doutora
```
Implemente /painel conforme a seção 7.3, mobile-first, com login por link mágico restrito ao e-mail em ADMIN_EMAIL.
```

### Fase 9 — Simulador
```
Implemente /simulador conforme a seção 8 com MediaPipe Face Landmarker rodando 100% no navegador.
Nenhuma imagem pode sair do dispositivo. Inclua comparador antes/depois arrastável e os avisos obrigatórios.
```

### Fase 10 — Sobre, Contato, Blog, páginas legais
```
Implemente /sobre, /contato (mapa do Google embutido, rotas, horários), /blog com MDX (3 artigos iniciais sobre
dúvidas comuns), /politica-de-privacidade e /termos-de-uso, e o banner de cookies da seção 11.
```

### Fase 11 — SEO, performance e acessibilidade
```
Aplique tudo da seção 10 (metadados, OG dinâmico, JSON-LD, sitemap, robots, eventos de analytics após consentimento).
Rode Lighthouse mobile em /, /tratamentos/clareamento-dental e /agendar e corrija até bater as metas do CLAUDE.md.
Faça uma auditoria de acessibilidade (navegação só por teclado, leitor de tela, contraste) e corrija.
```

### Fase 12 — Revisão final e deploy
```
Faça uma revisão crítica do site inteiro como um diretor de arte exigente: liste 10 melhorias visuais e aplique as melhores.
Depois prepare o deploy na Vercel: variáveis de ambiente, domínio, headers de segurança, e me dê o passo a passo
para conectar o domínio .com.br do Registro.br.
```

---

## 13. O que pedir para a Larissa (checklist de conteúdo)

- [ ] Nome profissional de exibição (ex.: "Dra. Larissa Andrade" ou "Dra. Larissa Zapotoczny")
- [ ] Número do CRO-SP e especialidades registradas
- [ ] Formação (faculdade, ano), pós, cursos relevantes
- [ ] Foto profissional (fundo neutro, jaleco) — 3 a 5 variações
- [ ] Fotos do consultório: recepção, cadeira, equipamentos, esterilização, fachada
- [ ] Endereço completo, ponto de referência, estacionamento
- [ ] WhatsApp, telefone fixo, e-mail, Instagram
- [ ] Horários de atendimento e duração média da consulta
- [ ] Lista real de tratamentos que ela faz
- [ ] Convênios aceitos e formas de pagamento
- [ ] Política da avaliação (gratuita? valor abatido?)
- [ ] Texto curto "quem sou eu" (ou uma conversa de 10 min para escrevermos juntos)
- [ ] Logo (se existir) — se não, criamos o monograma "LA"
- [ ] Domínio desejado (ex.: draLarissaandrade.com.br) — verificar no registro.br
- [ ] Autorização por escrito de pacientes, caso queira usar antes/depois futuramente

---

## 14. Custos estimados de operação (aprox., confirmar preços atuais)
- Domínio .com.br: ~R$ 40/ano (Registro.br)
- Vercel: plano gratuito atende no início
- Supabase: plano gratuito atende no início
- Resend: plano gratuito (até alguns milhares de e-mails/mês)
- Google Places API: cota gratuita mensal costuma cobrir com cache de 24h

---

## 15. Critérios de aceite (o site só está pronto quando)
- [ ] Agendamento ponta a ponta funcionando: paciente agenda → doutora recebe e-mail → aparece no painel → horário fica indisponível.
- [ ] Hero 3D fluido em celular intermediário (Android de ~R$ 1.000) e com fallback testado.
- [ ] Simulador funciona offline após carregar e nunca envia a foto.
- [ ] Lighthouse mobile nas metas em todas as páginas principais.
- [ ] Navegável 100% pelo teclado; leitor de tela lê tudo na ordem certa.
- [ ] Sem nenhum dado de exemplo restante (buscar "// EXEMPLO" no código).
- [ ] Textos revisados e aprovados pela doutora.
- [ ] Perfil da Empresa no Google apontando para o site.
- [ ] Teste real: 3 pessoas da família agendam pelo celular sem ajuda.
