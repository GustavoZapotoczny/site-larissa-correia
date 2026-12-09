export interface ClinicPhoto {
  src: string;
  alt: string;
  legenda: string;
  largura: number;
  altura: number;
}

/** Campos vazios aguardam confirmação antes da publicação. */
export const clinica = {
  marca: 'ICON Smile Clinic',
  cidade: 'Ferraz de Vasconcelos',
  endereco: '',
  horarios: '',
  whatsapp: '', // Apenas dígitos, incluindo DDI e DDD
  telefone: '', // Incluir DDD
  email: '',
  instagram: '', // URL do perfil aprovado
  mapa: { incorporar: '', comoChegar: '' },
  fotosAprovadas: [] as readonly ClinicPhoto[],
  registro: {
    nomeLegal: '',
    cro: '',
    profissao: 'Cirurgiã-dentista',
    responsavel: { nome: 'Dra. Larissa Correia Andrade Zapotoczny', cro: '' },
  },
};
