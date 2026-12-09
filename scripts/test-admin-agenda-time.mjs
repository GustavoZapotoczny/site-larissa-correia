import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

const source = new URL('../src/', import.meta.url).href;
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.startsWith(source)) {
      if (specifier.startsWith('@/')) return next(new URL(specifier.slice(2) + '.ts', source).href, context);
      if (specifier.startsWith('.') && !specifier.endsWith('.ts')) return next(specifier + '.ts', context);
    }
    return next(specifier, context);
  },
});
const { hojePaulista, somarDias, somarMeses } = await import('../src/lib/agendamento/calendar.ts');
const { eventOnDay, mondayOf, timeInSaoPaulo } = await import('../src/lib/admin/agenda.ts');
hooks.deregister();

test('datas locais preservam a transição antes e depois da meia-noite em São Paulo', () => {
  const before = '2027-01-01T02:59:59Z';
  const after = '2027-01-01T03:00:00Z';
  assert.equal(hojePaulista(new Date(before)), '2026-12-31');
  assert.equal(hojePaulista(new Date(after)), '2027-01-01');
  assert.equal(timeInSaoPaulo(before), '23:59');
  assert.equal(timeInSaoPaulo(after), '00:00');
  assert.equal(somarDias('2026-12-31', 1), '2027-01-01');
  assert.equal(somarMeses('2026-12', 1), '2027-01');
  assert.equal(mondayOf('2027-01-01'), '2026-12-28');
});

test('grade divide corretamente um bloqueio que cruza o ano em São Paulo', () => {
  const source = {
    startsAt: '2027-01-01T02:30:00Z', endsAt: '2027-01-01T03:30:00Z',
    reservedStart: '2027-01-01T02:30:00Z', reservedEnd: '2027-01-01T03:30:00Z',
  };
  const last = eventOnDay(source, '2026-12-31');
  const first = eventOnDay(source, '2027-01-01');
  assert.deepEqual([last.start, last.end, first.start, first.end], [1410, 1440, 0, 30]);
  assert.equal(eventOnDay(source, '2027-01-02'), null);
});
