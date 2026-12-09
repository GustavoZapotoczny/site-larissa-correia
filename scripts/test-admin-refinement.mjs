import assert from 'node:assert/strict';
import test from 'node:test';
import { agendaIndicators } from '../src/lib/admin/agenda-metrics.ts';
import { revokeAdminSession } from '../src/lib/admin/logout.ts';

test('indicadores excluem bloqueios, cancelamentos e faltas e mantêm solicitações da janela', () => {
  const today = '2026-12-03';
  const yesterday = '2026-12-02';
  const row = (status, date = today, professionalId = 'A') => ({ status, date, professionalId });
  const events = [
    ...['solicitado', 'confirmado', 'recepcao', 'atendimento', 'concluido', 'bloqueado', 'cancelado', 'faltou'].map((status) => row(status)),
    row('solicitado', yesterday), row('recepcao', yesterday), row('atendimento', yesterday),
    row('confirmado', today, 'B'), row('solicitado', yesterday, 'B'),
  ];
  assert.deepEqual(agendaIndicators(events, today), { consultations: 6, pending: 3, reception: 1, inProgress: 1 });
  assert.deepEqual(agendaIndicators(events.filter(({ professionalId }) => professionalId === 'A'), today),
    { consultations: 5, pending: 2, reception: 1, inProgress: 1 });
  assert.deepEqual(agendaIndicators(events.filter(({ professionalId }) => professionalId === 'B'), today),
    { consultations: 1, pending: 1, reception: 0, inProgress: 0 });
  assert.deepEqual(agendaIndicators([], today), { consultations: 0, pending: 0, reception: 0, inProgress: 0 });
});

test('logout só confirma revogação com confirmação de Auth', async () => {
  const tokens = { access_token: 'fixture', refresh_token: 'fixture' };
  const result = (code) => async () => ({ error: code === null ? null : { code } });
  assert.equal(await revokeAdminSession(tokens, result(null)), 'revogada');
  assert.equal(await revokeAdminSession(tokens, result('session_not_found')), 'encerrada');
  assert.equal(await revokeAdminSession(tokens, result('session_expired')), 'encerrada');
  assert.equal(await revokeAdminSession(tokens, result('bad_jwt')), 'local');
  assert.equal(await revokeAdminSession(tokens, result('unexpected_failure')), 'local');
  assert.equal(await revokeAdminSession(tokens, async () => { throw new TypeError('rede'); }), 'local');
  const unused = async () => assert.fail('Não chama o Auth sem token de acesso');
  assert.equal(await revokeAdminSession({ access_token: '', refresh_token: '' }, unused), 'encerrada');
  assert.equal(await revokeAdminSession({ access_token: '', refresh_token: 'fixture' }, unused), 'local');
});
