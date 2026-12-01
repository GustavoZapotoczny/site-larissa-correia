export const categorias = [
  ['estetica', 'Estética'],
  ['prevencao', 'Prevenção'],
  ['reabilitacao', 'Reabilitação'],
  ['ortodontia', 'Ortodontia'],
  ['clinica-geral', 'Clínica geral'],
] as const;

export type Categoria = typeof categorias[number][0];
type Pergunta = readonly [pergunta: string, resposta: string];

export type Tratamento = {
  slug: string;
  nome: string;
  rotuloHome?: string;
  categoria: Categoria;
  imagem: string;
  alt: string;
  resumo: string;
  explicacao: string;
  indicado: string;
  funcionamento: string;
  etapas: readonly [string, string, string];
  cuidados: string;
  faq: readonly [Pergunta, Pergunta];
};

export const notaRevisao = 'Conteúdo informativo sujeito à revisão da Dra. Larissa Andrade. Confirme a disponibilidade do procedimento com a clínica.';
export const tratamentos: readonly Tratamento[] = [
  {
    slug: 'clareamento-dental', nome: 'Clareamento dental', categoria: 'estetica',
    imagem: 'icon-clareamento', alt: 'Ilustração fotográfica de um sorriso com dentes naturais',
    resumo: 'Entenda as opções de clareamento dental, os cuidados e o papel da avaliação individual.',
    explicacao: 'O clareamento utiliza agentes clareadores para alterar a tonalidade dos dentes naturais. A resposta varia conforme a origem das manchas e as características de cada dente.',
    indicado: 'Pode ser considerado por quem deseja mudar o tom dos dentes naturais. Sensibilidade, cáries, gengiva, restaurações e o tipo de alteração de cor precisam ser avaliados antes.',
    funcionamento: 'A dentista avalia se uma técnica em consultório, uma técnica supervisionada com moldeiras ou outra abordagem faz sentido para o caso.',
    etapas: ['Avaliação da saúde bucal e da tonalidade inicial.', 'Escolha da técnica e orientação de uso ou aplicação.', 'Reavaliação da cor e de possíveis desconfortos.'],
    cuidados: 'Siga o tempo e a frequência orientados e comunique sensibilidade persistente. Evite misturar produtos clareadores por conta própria.',
    faq: [['Pode causar sensibilidade?', 'Pode haver sensibilidade temporária. A avaliação orienta a escolha da técnica e o manejo do desconforto.'], ['Coroas ou restaurações clareiam?', 'O clareador atua nos dentes naturais. Coroas e restaurações podem precisar de avaliação separada se houver diferença de cor.']],
  },
  {
    slug: 'implantes-dentarios', nome: 'Implantes dentários', categoria: 'reabilitacao',
    imagem: 'icon-implante', alt: 'Modelo ilustrativo de coroa dentária sobre implante de titânio',
    resumo: 'Conheça o papel dos implantes na reposição dentária e as etapas do planejamento.',
    explicacao: 'O implante é um suporte instalado no osso para receber uma prótese. Ele pode participar da reposição de um dente ou da sustentação de próteses maiores.',
    indicado: 'Pode ser avaliado em casos de perda dentária. Saúde geral, gengiva, volume ósseo e capacidade de higienização influenciam a indicação.',
    funcionamento: 'O planejamento relaciona a posição da futura prótese à anatomia e aos exames. Instalação, cicatrização e entrega protética podem ocorrer em momentos distintos.',
    etapas: ['Consulta, exames e planejamento protético.', 'Instalação do implante e acompanhamento da cicatrização.', 'Confecção, ajuste e manutenção da prótese.'],
    cuidados: 'Siga as orientações de higiene e recuperação elaboradas para seu caso. As consultas de manutenção ajudam a acompanhar a gengiva e a prótese.',
    faq: [['É sempre necessário enxerto?', 'Depende do volume de osso e do plano protético. A necessidade é avaliada com exame clínico e, quando indicado, exames de imagem.'], ['Qual é o prazo do tratamento?', 'O prazo depende das etapas, da cicatrização e do desenho da prótese. A estimativa é individual.']],
  },
  {
    slug: 'ortodontia-e-alinhadores', nome: 'Ortodontia e alinhadores', rotuloHome: 'Ortodontia (aparelhos)', categoria: 'ortodontia',
    imagem: 'icon-alinhador', alt: 'Dois alinhadores ortodônticos transparentes sobre pedra clara',
    resumo: 'Saiba como aparelhos e alinhadores podem integrar o planejamento do alinhamento e da mordida.',
    explicacao: 'A ortodontia estuda a posição dos dentes e sua relação com a mordida. O planejamento pode incluir aparelhos fixos ou alinhadores removíveis.',
    indicado: 'Pode ser avaliada quando há dentes apinhados, espaços ou alterações da mordida. A técnica depende dos movimentos necessários e da saúde bucal.',
    funcionamento: 'Com base no exame e na documentação, são planejados movimentos graduais. O acompanhamento permite avaliar a resposta e ajustar o plano.',
    etapas: ['Avaliação da mordida e documentação quando indicada.', 'Instalação do aparelho ou entrega da sequência de alinhadores.', 'Acompanhamento, finalização e planejamento da contenção.'],
    cuidados: 'Cuide da higiene em torno do aparelho ou dos alinhadores. Siga o tempo de uso orientado e compareça às revisões e ao acompanhamento da contenção.',
    faq: [['Todo caso pode usar alinhadores?', 'A escolha depende da complexidade, dos movimentos desejados e da rotina de uso. Outras técnicas podem ser indicadas.'], ['O que é contenção?', 'É a fase após a movimentação ativa, com acompanhamento e dispositivos destinados a ajudar a manter a posição dos dentes.']],
  },
  {
    slug: 'lentes-de-contato-dental', nome: 'Lentes de contato dental', categoria: 'estetica',
    imagem: 'icon-lentes', alt: 'Duas lâminas cerâmicas ilustrativas para dentes anteriores',
    resumo: 'Conheça as lâminas cerâmicas para dentes anteriores e o que deve ser avaliado antes da indicação.',
    explicacao: 'Lentes dentais são lâminas cerâmicas aderidas à face visível de dentes selecionados. Podem integrar um plano para alterar forma, proporção ou aparência.',
    indicado: 'Podem ser consideradas em situações específicas. Quantidade de esmalte, saúde gengival, mordida e hábitos como apertamento precisam ser avaliados.',
    funcionamento: 'O desenho é planejado com registros da boca. Quando indicadas, as peças são confeccionadas individualmente e cimentadas após prova e avaliação.',
    etapas: ['Avaliação, registros e discussão de alternativas.', 'Planejamento da forma e preparo quando necessário.', 'Prova, cimentação e revisão.'],
    cuidados: 'Mantenha a higiene, acompanhe a gengiva e comunique alterações ou desconforto. Evite hábitos que sobrecarreguem os dentes.',
    faq: [['Sempre há desgaste?', 'O preparo varia com a posição, a forma e o espaço disponível. O planejamento esclarece se será necessário remover estrutura dental.'], ['Lentes mudam a indicação de clareamento?', 'A cor da cerâmica é definida no planejamento. Se houver interesse em clarear dentes naturais, a sequência deve ser discutida antes.']],
  },
  {
    slug: 'facetas-em-resina', nome: 'Facetas em resina', categoria: 'estetica',
    imagem: 'icon-facetas-resina', alt: 'Modelo de dentes anteriores e instrumento de escultura em resina',
    resumo: 'Entenda como a resina composta pode participar de um plano estético individual.',
    explicacao: 'Facetas em resina usam material composto na face visível de dentes selecionados para modificar seu contorno ou aparência.',
    indicado: 'Podem ser consideradas para ajustes de forma e pequenas alterações de aparência. Mordida, esmalte, gengiva e alternativas entram na avaliação.',
    funcionamento: 'A resina é selecionada, aplicada em camadas, esculpida e endurecida com luz antes do ajuste e polimento.',
    etapas: ['Avaliação e definição de forma e cor.', 'Aplicação e escultura da resina quando indicada.', 'Ajuste da mordida, polimento e revisão.'],
    cuidados: 'Mantenha a higiene e acompanhe o polimento e a integridade da resina nas revisões. Evite usar os dentes para abrir objetos.',
    faq: [['A resina pode manchar?', 'A superfície pode apresentar mudanças de cor e brilho com o tempo. A avaliação ajuda a decidir entre polimento, reparo ou outra medida.'], ['Qual a diferença para a cerâmica?', 'Materiais, técnica de aplicação e manutenção são diferentes. A escolha depende do caso e das prioridades discutidas.']],
  },
  {
    slug: 'restauracoes-esteticas', nome: 'Restaurações estéticas', categoria: 'clinica-geral',
    imagem: 'icon-restauracoes', alt: 'Modelo de molar com área de restauração na superfície de mastigação',
    resumo: 'Saiba como restaurações podem recompor forma e função com atenção à aparência do dente.',
    explicacao: 'Uma restauração recompõe parte de um dente que perdeu estrutura por cárie, desgaste, fratura ou falha de uma restauração anterior.',
    indicado: 'Pode ser avaliada quando há perda de estrutura ou uma restauração com problema. O tamanho e a profundidade influenciam o material e a técnica.',
    funcionamento: 'O dente é avaliado, preparado quando indicado e restaurado para restabelecer contorno e contato com os dentes vizinhos.',
    etapas: ['Exame do dente e escolha da abordagem.', 'Preparação, isolamento e colocação do material.', 'Ajuste da mordida, acabamento e revisão.'],
    cuidados: 'Informe se perceber alteração na mordida ou sensibilidade persistente. Higiene e revisões ajudam a acompanhar o dente restaurado.',
    faq: [['Uma restauração antiga precisa sempre ser trocada?', 'A avaliação identifica se há indicação de acompanhamento, reparo ou substituição.'], ['A cor pode ser semelhante à do dente?', 'A seleção de cor e material faz parte do planejamento, conforme a região e as condições do dente.']],
  },
  {
    slug: 'limpeza-e-prevencao', nome: 'Limpeza e prevenção', categoria: 'prevencao',
    imagem: 'icon-prevencao', alt: 'Espelho odontológico e instrumentos de prevenção com modelo dental',
    resumo: 'Conheça o papel da limpeza profissional e das orientações de higiene na prevenção.',
    explicacao: 'O acompanhamento preventivo reúne exame, orientações de higiene e remoção profissional de depósitos quando indicada.',
    indicado: 'É relevante em diferentes fases da vida. A frequência depende da saúde da gengiva, do risco de cárie e da capacidade de higienização.',
    funcionamento: 'A avaliação identifica áreas que precisam de atenção. A remoção de biofilme e cálculo é feita com instrumentos adequados ao caso.',
    etapas: ['Exame dos dentes, gengiva e rotina de higiene.', 'Remoção profissional de depósitos conforme avaliação.', 'Orientação de higiene e intervalo de acompanhamento.'],
    cuidados: 'Use as técnicas de escovação e higiene interdental orientadas para sua rotina. Sangramento frequente ou persistente merece reavaliação.',
    faq: [['Limpeza é o mesmo que clareamento?', 'A limpeza pode remover depósitos e manchas superficiais. O clareamento atua na tonalidade do dente natural.'], ['Qual intervalo entre consultas?', 'O intervalo é definido de acordo com o risco e os achados do exame.']],
  },
  {
    slug: 'tratamento-de-canal', nome: 'Tratamento de canal', categoria: 'clinica-geral',
    imagem: 'icon-canal', alt: 'Modelo didático de seção de um dente e instrumentos endodônticos',
    resumo: 'Entenda por que a parte interna do dente pode precisar de tratamento e acompanhamento.',
    explicacao: 'O tratamento de canal cuida do espaço interno do dente quando a polpa está comprometida. O objetivo é limpar e selar os canais conforme o diagnóstico.',
    indicado: 'Pode ser avaliado em casos de inflamação ou infecção pulpar, trauma ou cárie profunda. Sintomas isolados não definem a necessidade.',
    funcionamento: 'Após diagnóstico, os canais são acessados, preparados e preenchidos. O fechamento adequado do dente faz parte do planejamento.',
    etapas: ['Diagnóstico, exame e imagens quando indicadas.', 'Acesso, limpeza e selamento dos canais.', 'Restauração definitiva e acompanhamento.'],
    cuidados: 'Compareça para a restauração definitiva e siga as orientações para o período entre sessões. Dor intensa ou inchaço requer orientação odontológica.',
    faq: [['Todo dente que dói precisa de canal?', 'Não. A dor tem diversas causas e a indicação depende do diagnóstico.'], ['O dente precisa de coroa depois?', 'A decisão depende da quantidade de estrutura remanescente e da localização do dente.']],
  },
  {
    slug: 'odontopediatria', nome: 'Odontopediatria', categoria: 'prevencao',
    imagem: 'icon-odontopediatria', alt: 'Modelo de dentes infantis e escova infantil em fundo claro',
    resumo: 'Entenda como são planejados os cuidados odontológicos e preventivos na infância.',
    explicacao: 'O cuidado odontológico na infância acompanha a erupção dos dentes, os hábitos de higiene e o desenvolvimento da boca.',
    indicado: 'Pode ser buscado na primeira infância ou quando aparecem dúvidas sobre alimentação, higiene, dentes de leite ou alterações na boca.',
    funcionamento: 'A consulta considera idade e adaptação da criança. O responsável participa das orientações e do planejamento de cuidados.',
    etapas: ['Acolhimento da criança e conversa com os responsáveis.', 'Exame conforme a adaptação e avaliação dos riscos.', 'Plano de prevenção e acompanhamento individual.'],
    cuidados: 'Acompanhe a escovação de acordo com a idade e siga a orientação individual sobre higiene e alimentação. Trauma ou dor pede avaliação.',
    faq: [['Dentes de leite precisam de cuidados?', 'Sim. Eles participam da mastigação e do desenvolvimento da boca. Alterações devem ser avaliadas mesmo antes da troca.'], ['É possível começar apenas com uma consulta preventiva?', 'Uma avaliação preventiva é uma forma de orientar a família e conhecer a rotina da criança. Confirme a disponibilidade com a clínica.']],
  },
  {
    slug: 'extracao-de-siso', nome: 'Extração de siso', categoria: 'clinica-geral',
    imagem: 'icon-siso', alt: 'Modelo anatômico de terceiro molar ao lado de molde da arcada',
    resumo: 'Veja como a posição dos sisos e a saúde bucal orientam a decisão de acompanhar ou remover.',
    explicacao: 'A extração de siso é a remoção do terceiro molar quando há indicação clínica. O planejamento considera a posição e a relação com estruturas vizinhas.',
    indicado: 'Pode ser considerada em situações como inflamações recorrentes ou alterações no próprio dente ou nos dentes vizinhos. Alguns sisos podem ser acompanhados.',
    funcionamento: 'O exame e as imagens indicadas orientam o plano e a discussão de riscos, recuperação e alternativas.',
    etapas: ['Exame e análise das imagens disponíveis.', 'Discussão da indicação e remoção quando indicada.', 'Orientações pós-operatórias e revisão.'],
    cuidados: 'Respeite as orientações dadas para alimentação, higiene e atividades. Procure orientação se houver sangramento persistente, febre ou piora importante.',
    faq: [['Todo siso precisa ser retirado?', 'Não. A decisão depende do exame, da posição do dente e dos riscos de remoção ou acompanhamento.'], ['Quantos dias leva a recuperação?', 'O período de recuperação varia com o procedimento e a resposta individual. As orientações são personalizadas.']],
  },
  {
    slug: 'proteses-dentarias', nome: 'Próteses dentárias', categoria: 'reabilitacao',
    imagem: 'icon-proteses', alt: 'Ponte dentária cerâmica e modelo da arcada em travertino',
    resumo: 'Conheça as possibilidades de reposição protética e os cuidados de adaptação e manutenção.',
    explicacao: 'Próteses dentárias repõem dentes ou parte de sua estrutura. Podem ser fixas ou removíveis conforme o suporte e o planejamento.',
    indicado: 'Podem ser avaliadas quando há perdas dentárias, grande perda de estrutura ou necessidade de rever uma prótese existente.',
    funcionamento: 'O planejamento relaciona a saúde da boca e o suporte disponível às demandas de mastigação, adaptação e higiene.',
    etapas: ['Avaliação dos dentes, gengiva e suportes.', 'Registros, provas e confecção conforme o tipo.', 'Entrega, ajustes e manutenção.'],
    cuidados: 'Siga a técnica de higienização orientada para seu tipo de prótese. Informe pontos de pressão, instabilidade ou alterações de mastigação.',
    faq: [['Qual a diferença entre fixa e removível?', 'A fixa permanece presa aos suportes. A removível pode ser retirada pelo paciente conforme a orientação de uso e higiene.'], ['É comum precisar de ajuste?', 'A adaptação pode exigir ajustes. Consultas de acompanhamento ajudam a avaliar conforto e funcionamento.']],
  },
  {
    slug: 'bruxismo-e-placa-de-protecao', nome: 'Bruxismo e placa de proteção', categoria: 'prevencao',
    imagem: 'icon-bruxismo', alt: 'Placa oclusal transparente sobre pedra clara',
    resumo: 'Saiba como o apertamento e o ranger dos dentes podem ser avaliados e acompanhados.',
    explicacao: 'Bruxismo envolve atividade dos músculos da mastigação, como apertamento ou ranger dos dentes. A abordagem depende dos sinais, do contexto e dos sintomas.',
    indicado: 'Uma avaliação pode ser considerada diante de desgaste, quebras frequentes ou suspeita de apertamento. Dor e desconforto também podem ter outras causas.',
    funcionamento: 'Quando indicada, uma placa ajustada pode ajudar a proteger dentes ou restaurações. O cuidado pode envolver orientações e outras abordagens conforme o diagnóstico.',
    etapas: ['Avaliação dos sintomas, hábitos e sinais na boca.', 'Registros e confecção da placa quando indicada.', 'Ajuste, instruções e revisão.'],
    cuidados: 'Higienize e guarde a placa conforme a orientação recebida. Leve-a às revisões e informe mudanças no encaixe ou desconforto.',
    faq: [['A placa cura o bruxismo?', 'A placa pode ter função de proteção. A abordagem para a atividade muscular ou a dor depende da avaliação e do contexto.'], ['Posso usar uma placa de tamanho único?', 'O encaixe e a mordida precisam ser avaliados. Uma placa inadequada pode causar desconforto ou não cumprir a função pretendida.']],
  },
];
