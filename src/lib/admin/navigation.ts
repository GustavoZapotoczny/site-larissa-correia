import type { Permission } from './permissions';

export type AdminModule = {
  path: string;
  name: string;
  icon: string;
  permission?: Permission;
  anyPermission?: readonly Permission[];
  homologationOnly?: boolean;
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
      { path: 'portal-paciente', name: 'Portal do Paciente', icon: 'heart', anyPermission: ['portal.identity','portal.requests','portal.publish'] },
      { path: 'portal-homologacao', name: 'Portal do Paciente · ensaio', icon: 'heart', homologationOnly: true },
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
      { path: 'laboratorio', name: 'Laboratório', icon: 'diamond', permission: 'lab.read' },
    ],
  },
  {
    label: 'Estoque e compras',
    items: [
      { path: 'estoque', name: 'Central de estoque', icon: 'photo', permission: 'inventory.read' },
      { path: 'estoque/compras', name: 'Compras', icon: 'plan', permission: 'inventory.read',
        anyPermission: ['inventory.purchase','inventory.receive','inventory.payable'] },
      { path: 'estoque/movimentacoes', name: 'Movimentações', icon: 'sliders', permission: 'inventory.read' },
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
    label: 'Cadastros',
    items: [
      { path: 'financeiro/cadastros', name: 'Cadastros financeiros', icon: 'plan', permission: 'finance.manage' },
    ],
  },
  {
    label: 'Inteligência',
    items: [
      { path: 'crm', name: 'CRM', icon: 'chat', permission: 'crm.read' },
      { path: 'indicadores', name: 'Indicadores', icon: 'photo', permission: 'bi.read' },
      { path: 'intelligence', name: 'ICON Intelligence', icon: 'sparkle', permission: 'intelligence.read' },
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
