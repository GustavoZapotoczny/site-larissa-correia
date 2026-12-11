export const privateEditionGrants = {
  owner: [
    'admin.access', 'admin.audit', 'agenda.read', 'agenda.create', 'agenda.confirm', 'agenda.cancel',
    'agenda.status', 'agenda.reschedule', 'agenda.blocks', 'agenda.unblock', 'reception.read', 'reception.arrive',
    'reception.start', 'reception.finish', 'reception.leave', 'reception.absence', 'reception.correct',
    'requests.read', 'patients.read', 'patients.write', 'patients.link', 'patients.history', 'procedures.write',
    'budgets.read', 'budgets.write', 'budgets.decide', 'budgets.cancel', 'finance.read', 'finance.receivables',
    'finance.create', 'finance.receive', 'finance.pay', 'finance.adjust', 'finance.reverse', 'finance.cancel', 'finance.manage',
  ],
  dentist: [
    'admin.access', 'agenda.read', 'reception.read', 'reception.start', 'reception.finish', 'patients.read',
    'clinical.read', 'clinical.create', 'clinical.draft.edit', 'clinical.finalize', 'clinical.addendum',
    'plans.read', 'plans.write', 'budgets.read', 'budgets.write',
  ],
};
