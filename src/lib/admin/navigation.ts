import type { Permission } from './permissions';

export type AdminModule = {
  path: string;
  name: string;
  icon: string;
  permission?: Permission;
  anyPermission?: readonly Permission[];
  plan?: { phase: string; description: string; categories?: readonly string[] };
};

export const adminNavigation: { label: string; items: AdminModule[] }[] = [
  {
    label: 'Principal',
    items: [
      { path: '', name: 'Visão geral', icon: 'photo' },
      { path: 'agenda', name: 'Agenda', icon: 'calendar', permission: 'agenda.read' },
      { path: 'recepcao', name: 'Recepção', icon: 'clock', permission: 'reception.read' },
      { path: 'solicitacoes', name: 'Solicitações', icon: 'plan', permission: 'requests.read' },
      { path: 'lista-de-espera', name: 'Lista de espera', icon: 'menu', permission: 'waiting.read' },
      { path: 'pacientes', name: 'Pacientes', icon: 'heart', permission: 'patients.read' },
    ],
  },
  {
    label: 'Clínica',
    items: [
      { path: 'prontuarios', name: 'Prontuários', icon: 'tooth', permission: 'clinical.read' },
      { path: 'documentos-clinicos', name: 'Documentos Clínicos', icon: 'plan', anyPermission: ['documents.clinical','documents.attendance'] },
      { path: 'planos-de-tratamento', name: 'Planos de tratamento', icon: 'tooth', permission: 'plans.read' },
      { path: 'orcamentos', name: 'Orçamentos', icon: 'plan', permission: 'budgets.read' },
      { path: 'procedimentos', name: 'Catálogo de procedimentos', icon: 'plan', permission: 'procedures.write' },
      { path: 'laboratorio', name: 'Laboratório', icon: 'diamond', permission: 'admin.plan.support',
        plan: { phase: 'V20', description: 'A área organizará guias e etapas dos trabalhos de laboratório.' } },
      { path: 'estoque', name: 'Estoque', icon: 'photo', permission: 'admin.plan.support',
        plan: { phase: 'V19', description: 'A área acompanhará insumos e fornecedores.' } },
    ],
  },
  {
    label: 'Financeiro',
    items: [
      { path: 'financeiro/contas-a-pagar', name: 'Contas a pagar', icon: 'arrow', permission: 'finance.read' },
      { path: 'financeiro/contas-a-receber', name: 'Contas a receber', icon: 'arrow', anyPermission: ['finance.read','finance.receivables'] },
      { path: 'financeiro/cartoes', name: 'Baixa de cartão', icon: 'photo', permission: 'finance.read' },
      { path: 'financeiro/fluxo-de-caixa', name: 'Fluxo de caixa', icon: 'sliders', permission: 'finance.read' },
      { path: 'controladoria', name: 'Controladoria', icon: 'plan', permission: 'controller.read' },
      { path: 'financeiro/dre', name: 'DRE gerencial', icon: 'plan', permission: 'controller.read' },
      { path: 'controladoria/conciliacao', name: 'Conciliação bancária', icon: 'sliders', permission: 'controller.read' },
    ],
  },
  {
    label: 'Inteligência',
    items: [
      { path: 'crm', name: 'CRM', icon: 'chat', permission: 'admin.plan.intelligence',
        plan: { phase: 'V21', description: 'A área apoiará o relacionamento com pacientes mediante finalidades autorizadas.' } },
      { path: 'indicadores', name: 'Indicadores', icon: 'photo', permission: 'admin.plan.intelligence',
        plan: { phase: 'V22', description: 'A área reunirá indicadores agregados com origem identificada.' } },
      { path: 'intelligence', name: 'ICON Intelligence', icon: 'sparkle', permission: 'admin.plan.intelligence',
        plan: { phase: 'V24', description: 'A área reunirá futuras análises e automações com controles de acesso.' } },
    ],
  },
  {
    label: 'Sistema',
    items: [
      { path: 'configuracoes', name: 'Configurações', icon: 'sliders', permission: 'admin.settings' },
      { path: 'auditoria', name: 'Auditoria', icon: 'info', permission: 'admin.audit' },
    ],
  },
];

export const adminHref = (path = '') => '/admin' + (path ? '/' + path : '');
