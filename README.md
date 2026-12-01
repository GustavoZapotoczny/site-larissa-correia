# Site Dra. Larissa Andrade

Home responsiva em português em Next.js 15, com escala de tons interativa, seleção do motivo de contato e integração por link com o WhatsApp quando o número é configurado.

## Rodar localmente

1. Instale Node.js 20.9 ou superior.
2. No terminal, dentro desta pasta, rode `npm install`.
3. Rode `npm run dev` e abra http://localhost:3000.

## Antes de publicar

Edite `src/content/clinica.ts` e substitua todos os campos marcados como EXEMPLO / a informar: CRO, WhatsApp, endereço, telefone, e-mail, Instagram, horários e tratamentos realmente oferecidos. Revise textos com a profissional responsável.

## Próximas etapas

A Home está disponível. As próximas fases incluem backend Supabase e RLS, disponibilidade real de agenda, painel autenticado, Resend, Turnstile, simulador real com processamento local MediaPipe, páginas internas, blog, consentimento de cookies/analytics, auditoria de acessibilidade e SEO completo. Não inserir credenciais no repositório; use `.env.local`.

## Home V3

- O hero usa a arte estática do molar em dois arquivos responsivos. No desktop, o tom inicial apresenta a imagem original sem filtro. A escala interativa ajusta a tonalidade.
- As artes dos tratamentos ficam em `public/images/`, em WebP de 420 × 420 px. São ilustrações, sem relação com resultados clínicos de pacientes.
- O andamento das quatro etapas da consulta acompanha a rolagem e passa para uma linha vertical no celular. Com movimento reduzido, a linha é estática.

### Ativos para acabamento final

| Ativo | Especificação | Destino proposto |
| --- | --- | --- |
| Molar esculpido para refinar a anatomia e os reflexos da cena | GLB com malha otimizada, material PBR com clearcoat e até 300 KB | `public/models/molar.glb` |
| Retrato profissional aprovado pela doutora | WebP ou AVIF, 1200 × 1500 px, retrato vertical | `public/images/dra-larissa.webp` |
| Marca oficial, caso exista | SVG vetorial com viewBox, sem fontes externas | `public/images/monograma-la.svg` |

O retrato depende do envio pela profissional. A arte do molar, o monograma tipográfico e as artes dos quatro tratamentos já estão disponíveis na Home.
