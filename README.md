# ICON Smile Clinic

Site institucional em português em Next.js 15, com catálogo, simulador de clareamento e páginas de Sobre e Contato.

## Rodar localmente

1. Instale Node.js 20.9 ou superior.
2. No terminal, dentro desta pasta, rode `npm install`.
3. Rode `npm run dev` e abra http://localhost:3000.

## Antes de publicar

Preencha os campos vazios de `src/content/clinica.ts` somente com dados confirmados. Valide a identificação legal, a profissão e as inscrições no CRO aplicáveis antes de publicar. Confirme os tratamentos oferecidos e revise os textos com a responsável técnica.

Em `/contato`, cada canal só recebe um link quando o respectivo dado é preenchido. Para ativar o mapa e o botão Como chegar, informe o endereço e preencha as URLs correspondentes em `clinica.mapa`.

Para exibir a galeria em `/sobre`, adicione somente fotografias reais aprovadas a `clinica.fotosAprovadas`, com o caminho da imagem, dimensões originais, texto alternativo e legenda.

## Home V3

- O hero usa a arte estática do molar em dois arquivos responsivos. No desktop, o tom inicial apresenta a imagem original sem filtro. A escala interativa ajusta a tonalidade.
- As artes dos tratamentos ficam em `public/images/`, em WebP de 420 × 420 px. São ilustrações, sem relação com resultados clínicos de pacientes.
- O andamento das quatro etapas da consulta acompanha a rolagem e passa para uma linha vertical no celular. Com movimento reduzido, a linha é estática.

### Ativos para acabamento final

| Ativo | Especificação | Destino proposto |
| --- | --- | --- |
| Molar esculpido para refinar a anatomia e os reflexos da cena | GLB com malha otimizada, material PBR com clearcoat e até 300 KB | `public/models/molar.glb` |
| Marca oficial | SVG vetorial com viewBox, sem fontes externas | `public/images/icon-smile-clinic.svg` |

A arte do molar, o logotipo e as artes dos quatro tratamentos já estão disponíveis na Home.

## V12 — Agendamento e Supabase local

O fluxo de testes usa PostgreSQL local com dados fictícios. Produção mantém os canais de contato da clínica. Consulte a [configuração local](docs/SUPABASE-SETUP.md) e o [relatório da V12](docs/V12-RELATORIO.md).

## V13.3 — ICON Management Foundation

A área administrativa roda em ambiente local com Supabase Auth, segundo fator TOTP e permissões verificadas no banco. Consulte a [configuração administrativa local](docs/ADMIN-LOCAL-SETUP.md) e o [relatório da V13.3](docs/V13-3-RELATORIO.md).
