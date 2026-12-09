# Arquitetura do ICON Management

O ICON Management usa o mesmo App Router do site público. O grupo `src/app/admin/(protected)` fornece shell próprio e validação por página. `src/app/api/admin` contém o contrato administrativo local. Componentes e estilos administrativos ficam em `src/components/admin` e `src/app/admin/admin.css`. A área reutiliza as fontes Figtree e Cormorant, o componente de ícones e as rotinas de calendário da V12.

```mermaid
flowchart LR
  Browser[Navegador] --> Admin[Next.js /admin e /api/admin]
  Admin --> Auth[Supabase Auth local]
  Admin --> RPC[RPCs autenticadas em booking_api]
  RPC --> DB[booking e auth.sessions]
  Admin --> Preview[Adaptador de agenda fictícia por perfil]
  Public[Site público] --> PublicAPI[API de agenda V12]
  PublicAPI --> DB
```

O login e MFA escrevem cookies privados no servidor. Cada requisição protegida verifica a identidade no Auth e lê o perfil no banco com o JWT do usuário. Páginas e APIs revalidam a permissão necessária. O navegador não recebe o SDK de autenticação nem credenciais privilegiadas.

A migration `20261203000100_admin_foundation.sql` amplia os valores autorizados em `booking.admin_users.permissions` e o contrato privado de `booking.audit_logs`. Cria três RPCs autenticadas e mantém os tipos TypeScript gerados pelo Supabase CLI. As três migrations da V12 e o schema exposto localmente permanecem como base.

A Agenda Pro usa os dados fictícios persistidos no Supabase local. A Visão executiva combina indicadores de agenda reais do ambiente de teste com dados financeiros ilustrativos. Os demais módulos ficam em páginas de planejamento autorizadas. [Arquitetura da Agenda Pro](ADMIN-AGENDA-ARCHITECTURE.md)

Não houve atualização de dependência de aplicação. Axe-core foi usado externamente ao pacote do projeto durante a validação.

## Refinamento V13.3.1

A migration 20261203000200_admin_clinical_planning amplia exclusivamente a leitura das páginas planejadas. O contrato de autorização continua derivado da identidade autenticada, sessão ativa, AAL2, vínculo, teto do papel e concessão persistida. O Agenda Pro continua a ler exemplos. A grade e o contador usam o mesmo conjunto de datas, profissional e busca. Os indicadores de hoje usam São Paulo e o profissional selecionado. Solicitações pendentes usam a janela fictícia inteira para o mesmo escopo. Busca e navegação temporal afetam a grade. Fila, indicadores, documentos e finanças continuam sem operações clínicas ou financeiras persistentes.
