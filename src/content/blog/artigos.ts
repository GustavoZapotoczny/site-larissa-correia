import type { Artigo, ImagemEditorial } from './types';

const rascunho = {
  revisao: 'pendente',
  publicacao: 'rascunho',
  dataPublicacao: null,
  dataAtualizacao: null,
} as const;

const imagem = (arquivo: string, alt: string): ImagemEditorial => ({
  src: '/images/' + arquivo + '.webp',
  alt,
  legenda: 'Imagem editorial ilustrativa.',
});

export const artigos: readonly Artigo[] = [
  {
    ...rascunho,
    slug: 'como-funciona-o-clareamento-dental',
    titulo: 'Como funciona o clareamento dental?',
    resumo: 'Entenda como o clareamento age sobre a cor dos dentes, quais técnicas podem ser indicadas e o que vale conversar antes de começar.',
    categoria: 'estetica',
    imagem: imagem('icon-clareamento', 'Representação editorial de um sorriso com dentes em tonalidade natural'),
    tratamentos: ['clareamento-dental', 'limpeza-e-prevencao'],
    seo: { descricao: 'Saiba como os agentes clareadores agem nos dentes, por que a avaliação é importante e como conversar sobre sensibilidade e restaurações.' },
    secoes: [
      { id: 'como-age', titulo: 'O que acontece com a cor do dente?', paragrafos: [
        'A cor dos dentes naturais varia de pessoa para pessoa e pode mudar ao longo do tempo. Café, chá, tabaco e outros hábitos podem deixar manchas na superfície. Também há alterações ligadas à estrutura do dente, ao envelhecimento ou a traumas. Entender de onde vem a alteração ajuda a escolher a conduta.',
        'O clareamento profissional usa agentes à base de peróxidos. Eles reagem com moléculas que contribuem para a cor do dente, o que pode torná-las menos visíveis. Uma limpeza profissional pode ajudar em manchas superficiais. Ela serve a um propósito diferente e pode preceder o clareamento na avaliação.',
      ] },
      { id: 'opcoes', titulo: 'No consultório ou com moldeiras?', paragrafos: [
        'O clareamento no consultório envolve a aplicação do produto com proteção dos tecidos da boca. Na técnica supervisionada fora do consultório, a equipe orienta o uso de moldeiras individualizadas e pode acompanhar a resposta ao longo do tratamento.',
        'A escolha leva em conta o estado dos dentes e da gengiva, a rotina e o histórico de sensibilidade. A resposta varia, e a equipe pode ajustar o plano de acordo com a tolerância e o resultado observado.',
      ] },
      { id: 'antes-de-comecar', titulo: 'O que conversar antes de começar', paragrafos: [
        'O gel age sobre dentes naturais. Resinas, coroas e facetas não clareiam da mesma forma. Quando existe uma restauração visível, converse sobre a diferença de cor e a possibilidade de planejar os procedimentos em etapas.',
        'Sensibilidade e irritação gengival podem ocorrer. Se houver dor persistente ou irritação, procure orientação para que a equipe avalie a situação e indique o próximo passo.',
      ], lista: ['Informe episódios de sensibilidade anteriores.', 'Mostre restaurações, próteses ou dentes com cor diferente dos demais.', 'Pergunte como será o acompanhamento após o procedimento.'] },
    ],
    perguntas: [
      { pergunta: 'Vou conseguir escolher a cor final?', resposta: 'A equipe pode usar uma escala para conversar sobre tonalidades. A resposta do dente depende de fatores individuais. A escala ajuda na comunicação durante a avaliação.' },
      { pergunta: 'O clareamento tem efeito permanente?', resposta: 'A cor pode mudar novamente com o tempo. Hábitos e características dos dentes influenciam a duração do efeito.' },
    ],
    referencias: [
      { entidade: 'American Dental Association · MouthHealthy', titulo: 'Whitening', url: 'https://www.mouthhealthy.org/all-topics-a-z/whitening' },
      { entidade: 'NHS', titulo: 'Teeth whitening', url: 'https://www.nhs.uk/conditions/teeth-whitening/' },
    ],
  },
  {
    ...rascunho,
    slug: 'por-que-a-limpeza-profissional-e-importante',
    titulo: 'Por que a limpeza profissional é importante?',
    resumo: 'Veja por que a limpeza profissional complementa os cuidados em casa e como a avaliação ajuda a definir a frequência das consultas.',
    categoria: 'prevencao',
    imagem: imagem('icon-prevencao', 'Modelo dentário e instrumentos odontológicos em uma composição ilustrativa'),
    tratamentos: ['limpeza-e-prevencao'],
    secoes: [
      { id: 'placa-e-tartaro', titulo: 'Placa e tártaro têm papéis diferentes', paragrafos: [
        'A placa bacteriana é uma película que se forma sobre os dentes. A escovação e a limpeza entre os dentes ajudam a removê-la no dia a dia. Quando parte da placa endurece, forma-se o tártaro, também chamado de cálculo dentário. A remoção do tártaro exige instrumentação profissional.',
        'O acúmulo de placa e tártaro junto à gengiva pode favorecer inflamação. Sangramento frequente, gengiva inchada ou mau hálito persistente merecem avaliação. Esses sinais podem ter causas diferentes e, sozinhos, não definem o diagnóstico.',
      ] },
      { id: 'o-que-e-avaliado', titulo: 'O que a equipe avalia durante a consulta', paragrafos: [
        'A consulta é uma oportunidade para examinar dentes e gengiva, localizar áreas onde a higiene está mais difícil e orientar ajustes. A avaliação ajuda a distinguir uma limpeza de manutenção da necessidade de tratamento periodontal, por exemplo.',
        'Quando indicada, a remoção de depósitos pode ser feita com instrumentos manuais ou ultrassom. O polimento pode complementar a limpeza em situações selecionadas. A técnica é escolhida de acordo com os achados do exame.',
      ] },
      { id: 'frequencia-e-rotina', titulo: 'Qual é o melhor intervalo entre as limpezas?', paragrafos: [
        'O intervalo é individual. O histórico de problemas de gengiva e de cárie, a presença de aparelhos ou próteses e a facilidade de higiene podem influenciar o acompanhamento.',
        'Entre as visitas, mantenha os cuidados indicados para o seu caso. A equipe pode demonstrar como alcançar áreas mais difíceis e orientar a escolha de fio dental ou escovas interdentais quando apropriado.',
      ] },
    ],
    perguntas: [
      { pergunta: 'Limpeza profissional clareia os dentes?', resposta: 'Ela pode remover depósitos e manchas superficiais. O clareamento age sobre a cor do dente natural e exige uma avaliação própria.' },
      { pergunta: 'Se minha gengiva sangra, devo procurar avaliação?', resposta: 'Sangramento frequente ou persistente merece atenção. A consulta ajuda a esclarecer a causa e a orientar a higiene.' },
    ],
    referencias: [
      { entidade: 'National Institute of Dental and Craniofacial Research', titulo: 'Gum (Periodontal) Disease', url: 'https://www.nidcr.nih.gov/health-info/gum-disease' },
    ],
  },
  {
    ...rascunho,
    slug: 'lentes-dentais-e-facetas-quais-sao-as-diferencas',
    titulo: 'Lentes dentais e facetas: quais são as diferenças?',
    resumo: 'Entenda como espessura, material, preparo e manutenção entram na escolha entre as opções de restauração da frente dos dentes.',
    categoria: 'estetica',
    imagem: imagem('icon-lentes', 'Duas lâminas cerâmicas odontológicas apoiadas sobre travertino'),
    tratamentos: ['lentes-de-contato-dental', 'facetas-em-resina'],
    secoes: [
      { id: 'termos', titulo: 'O que os nomes querem dizer', paragrafos: [
        'Facetas são restaurações que recobrem a face visível de um dente. Na comunicação cotidiana, “lente dental” costuma indicar uma faceta cerâmica mais fina. O nome usado para a técnica não determina, por si só, a quantidade de preparo necessária nem a indicação para uma pessoa.',
        'A espessura é uma parte do planejamento. A posição do dente, a cor de base, a quantidade de esmalte e a mordida também influenciam a escolha. Vale pedir que a equipe descreva o procedimento em termos concretos, dente por dente.',
      ] },
      { id: 'materiais', titulo: 'Cerâmica e resina na prática', paragrafos: [
        'Facetas cerâmicas costumam ser fabricadas a partir de um molde ou escaneamento e depois fixadas aos dentes. A resina composta pode ser aplicada e esculpida diretamente, conforme a situação. Os materiais têm características diferentes de acabamento e manutenção.',
        'Uma faceta de resina pode admitir reparos localizados em situações selecionadas. Já a cerâmica costuma manter melhor a cor, mas também pode fraturar ou se soltar. Os dois tipos exigem cuidados de higiene e acompanhamento.',
      ] },
      { id: 'planejamento', titulo: 'O que observar no planejamento', paragrafos: [
        'Se houver cárie, inflamação de gengiva ou sinais de desgaste, a equipe avalia essas condições antes de propor um procedimento estético. A depender da finalidade, clareamento, ortodontia ou restaurações mais localizadas podem entrar na conversa.',
        'Quando há remoção de esmalte, a alteração é irreversível. Pergunte quanto tecido será removido, quais alternativas existem, como pode ser feita a manutenção e o que ocorre em caso de reparo ou substituição.',
      ] },
    ],
    perguntas: [
      { pergunta: 'Lentes são sempre feitas sem desgaste?', resposta: 'O preparo depende dos dentes e das mudanças planejadas. A indicação de preservar esmalte e os limites de cada técnica precisam ser discutidos na avaliação.' },
      { pergunta: 'É possível clarear facetas depois?', resposta: 'O clareamento age sobre os dentes naturais. A cor da cerâmica e da resina não responde ao gel da mesma forma.' },
    ],
    referencias: [
      { entidade: 'American Dental Association · MouthHealthy', titulo: 'Veneers', url: 'https://www.mouthhealthy.org/all-topics-a-z/veneers' },
    ],
  },
  {
    ...rascunho,
    slug: 'como-funcionam-os-alinhadores-transparentes',
    titulo: 'Como funcionam os alinhadores transparentes?',
    resumo: 'Saiba como as placas movimentam dentes em etapas e por que o acompanhamento e a contenção fazem parte do tratamento.',
    categoria: 'ortodontia',
    imagem: imagem('icon-alinhador', 'Dois alinhadores ortodônticos transparentes sobre pedra clara'),
    tratamentos: ['ortodontia-e-alinhadores'],
    secoes: [
      { id: 'movimentos', titulo: 'Movimentos planejados em etapas', paragrafos: [
        'Alinhadores são placas removíveis feitas para encaixar sobre os dentes. Cada placa da sequência aplica forças para produzir movimentos planejados. O diagnóstico vem antes da sequência de placas e considera a saúde bucal, a posição dos dentes, a mordida e os objetivos da pessoa.',
        'Escaneamentos ou moldes ajudam a registrar a forma inicial da arcada. Ao longo do tratamento, a equipe verifica se os dentes acompanham o planejamento e decide se são necessários ajustes na sequência.',
      ] },
      { id: 'rotina-com-as-placas', titulo: 'A rotina durante o tratamento', paragrafos: [
        'A regularidade de uso interfere no andamento. O tempo diário, o intervalo de troca e os momentos em que as placas devem ser removidas são orientados para o caso. A possibilidade de retirá-las facilita a higiene, mas também exige organização.',
        'Alguns movimentos usam pequenos pontos de resina, chamados de attachments, ou outros recursos como elásticos. São decisões do planejamento e podem variar mesmo entre pessoas com objetivos parecidos.',
      ] },
      { id: 'indicacao-e-contencao', titulo: 'Indicação e contenção', paragrafos: [
        'Alinhadores podem ser uma opção para diferentes casos, mas a adequação depende dos movimentos necessários e das condições dos dentes e gengiva. A equipe pode explicar quando o aparelho fixo ou outra abordagem oferece vantagens.',
        'Após o movimento, os dentes ainda podem mudar de posição. A contenção ajuda a manter o resultado e faz parte do plano. Converse com a equipe sobre qual contenção utilizar e como será o acompanhamento.',
      ] },
    ],
    perguntas: [
      { pergunta: 'As placas valem para todo tipo de mordida?', resposta: 'A indicação depende dos movimentos necessários e da saúde bucal. Um exame individual ajuda a comparar as abordagens.' },
      { pergunta: 'É possível saber a duração só pelo número de placas?', resposta: 'O número inicial de placas é parte da estimativa. O tempo total pode mudar com a resposta dos dentes, a regularidade de uso e eventuais ajustes.' },
    ],
    referencias: [
      { entidade: 'American Association of Orthodontists', titulo: 'Clear Aligners', url: 'https://aaoinfo.org/treatments/clear-aligners/' },
      { entidade: 'NHS', titulo: 'Orthodontics', url: 'https://www.nhs.uk/conditions/orthodontics/' },
    ],
  },
  {
    ...rascunho,
    slug: 'o-que-voce-precisa-saber-sobre-implantes-dentarios',
    titulo: 'O que você precisa saber sobre implantes dentários',
    resumo: 'Conheça a função do implante, do componente de conexão e da prótese. Veja o que costuma ser avaliado no planejamento.',
    categoria: 'reabilitacao',
    imagem: imagem('icon-implante', 'Modelo ilustrativo de implante com rosca metálica e coroa cerâmica'),
    tratamentos: ['implantes-dentarios', 'proteses-dentarias'],
    secoes: [
      { id: 'partes-do-implante', titulo: 'Implante, conexão e prótese', paragrafos: [
        'Um implante é inserido no osso para servir de apoio a uma prótese, como uma coroa. Em muitos sistemas há um componente de conexão entre o implante e a prótese visível. Pensar nas partes ajuda a entender por que a cirurgia e a etapa protética precisam ser planejadas em conjunto.',
        'O exame da boca e, quando indicados, exames de imagem ajudam a avaliar a gengiva, o volume de osso, a posição de estruturas vizinhas e o espaço disponível para a prótese.',
      ] },
      { id: 'etapas-e-tempo', titulo: 'Por que o prazo varia', paragrafos: [
        'O planejamento leva em conta a saúde geral, o estado da região e a necessidade de outros procedimentos. Em determinados casos, pode ser necessário enxerto. Em outros, a equipe pode propor uma alternativa, como uma prótese apoiada em dentes ou uma prótese removível.',
        'Após a instalação do implante, pode haver um período de cicatrização e integração com o osso antes da prótese definitiva. Protocolos que usam uma prótese provisória mais cedo dependem de critérios específicos. Pergunte quais etapas se aplicam ao seu caso.',
      ] },
      { id: 'manutencao', titulo: 'Como pensar na manutenção', paragrafos: [
        'A higiene e o acompanhamento ajudam a proteger os tecidos ao redor do implante e a verificar os componentes da prótese. O tabagismo e algumas condições de saúde podem influenciar a cicatrização e os riscos. Conte à equipe sobre medicamentos e condições em acompanhamento.',
        'Dor persistente, sinais de inflamação ou sensação de mobilidade merecem contato com a equipe que acompanha seu caso.',
      ] },
    ],
    perguntas: [
      { pergunta: 'Todo dente perdido deve ser substituído por um implante?', resposta: 'A indicação é individual e inclui comparar opções de reabilitação, riscos, manutenção e preferências.' },
      { pergunta: 'Implante pode precisar de manutenção?', resposta: 'Sim. Os tecidos ao redor e a prótese precisam ser acompanhados. O tipo de higiene e o intervalo de retorno variam de acordo com o caso.' },
    ],
    referencias: [
      { entidade: 'U.S. Food and Drug Administration', titulo: 'Dental Implants: What You Should Know', url: 'https://www.fda.gov/medical-devices/dental-devices/dental-implants-what-you-should-know' },
      { entidade: 'American Dental Association · MouthHealthy', titulo: 'Implants', url: 'https://www.mouthhealthy.org/all-topics-a-z/implants' },
    ],
  },
  {
    ...rascunho,
    slug: 'bruxismo-sinais-causas-e-cuidados',
    titulo: 'Bruxismo: sinais, causas e cuidados',
    resumo: 'Saiba como o apertamento e o ranger de dentes podem se manifestar e qual é o papel da avaliação e da placa de proteção.',
    categoria: 'saude-bucal',
    imagem: imagem('icon-bruxismo', 'Placa oclusal transparente em uma composição sobre pedra clara'),
    tratamentos: ['bruxismo-e-placa-de-protecao'],
    secoes: [
      { id: 'sinais', titulo: 'O que é bruxismo e como percebê-lo?', paragrafos: [
        'Bruxismo é uma atividade dos músculos da mandíbula que pode envolver apertar ou ranger os dentes. Pode acontecer durante o sono ou quando a pessoa está acordada. Algumas pessoas percebem cansaço na mandíbula. Outras só notam a atividade quando alguém relata barulho à noite.',
        'Desgaste, sensibilidade, desconforto muscular e dor de cabeça também podem surgir em outras condições. A avaliação ajuda a interpretar os sinais em conjunto, levando em conta quando começaram e como afetam a rotina.',
      ] },
      { id: 'fatores', titulo: 'Que fatores podem estar envolvidos?', paragrafos: [
        'O bruxismo pode estar associado a fatores diferentes. Na investigação, a equipe pode perguntar sobre sono, rotina, tensão, substâncias como cafeína e álcool, e medicamentos em uso. Um fator associado em determinada pessoa não explica necessariamente outros casos.',
        'Se houver ronco intenso, pausas na respiração observadas por outra pessoa ou sonolência importante, vale relatar esses sinais à equipe para discutir se é necessária uma avaliação do sono.',
      ] },
      { id: 'cuidados', titulo: 'Cuidados e o papel da placa', paragrafos: [
        'A conduta depende da frequência da atividade, dos sinais de desgaste e da presença de dor. Conversar sobre hábitos durante o dia ou investigar questões relacionadas ao sono pode fazer parte do cuidado.',
        'Quando indicada, uma placa ajustada ajuda a proteger os dentes e as restaurações. A equipe orienta o uso e avalia adaptação e desgaste nas consultas de retorno. O uso da placa por si só não garante que a atividade muscular deixe de acontecer.',
      ] },
    ],
    perguntas: [
      { pergunta: 'Desgaste nos dentes é suficiente para confirmar bruxismo?', resposta: 'O desgaste pode ter causas diversas e pode ter se acumulado no passado. A avaliação considera também histórico, sintomas e exame.' },
      { pergunta: 'A placa pode ser indicada sem examinar a mordida?', resposta: 'A avaliação ajuda a determinar se a placa é apropriada, qual tipo utilizar e como acompanhar o ajuste.' },
    ],
    referencias: [
      { entidade: 'National Institute of Dental and Craniofacial Research', titulo: 'Bruxism', url: 'https://www.nidcr.nih.gov/health-info/bruxism' },
    ],
  },
];
