import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';

const base = process.env.BOOKING_TEST_URL ?? 'http://127.0.0.1:3512';
const production = process.env.BOOKING_PRODUCTION_URL ?? 'http://127.0.0.1:3513';
for (const address of [base, production]) assert.equal(new URL(address).hostname, '127.0.0.1');

const api = '/api/agendamento';
const fake = { nome: 'Pessoa Fictícia HTTP', telefone: '(10) 00000-0000', email: '', ciente: true };
const get = (route, init) => fetch(base + api + route, init);

async function decode(response, status) {
  assert.equal(response.status, status);
  assert.match(response.headers.get('cache-control'), /no-store/);
  const body = await response.json();
  assert.doesNotMatch(JSON.stringify(body), /Fictícia HTTP|00000-0000|postgres|service_role|sb_secret_|stack/i);
  return body;
}

async function error(response, status, code) {
  assert.equal((await decode(await response, status)).erro, code);
}

function post(payload, opts = {}) {
  const { origin = base, key = randomUUID(), type = 'application/json', suffix = '' } = opts;
  const body = typeof payload === 'string' ? payload : JSON.stringify(payload);
  return get('/solicitacoes' + suffix, {
    method: 'POST', headers: { 'Content-Type': type, Origin: origin, 'Idempotency-Key': key }, body,
  });
}

const service = 'avaliacao-geral';
const calendar = await decode(await get('/servicos'), 200);
assert.deepEqual(calendar.motivos.map(({ id }) => id), ['avaliacao-geral', 'clareamento-dental', 'outros-cuidados']);
const headers = { 'X-Booking-Service': service };
const month = calendar.hoje.slice(0, 7);
const calendarDays = await decode(await get('/disponibilidade?mes=' + month, { headers }), 200);
assert.ok(calendarDays.every(({ data }) => data.startsWith(month)));
const day = calendarDays.findLast(({ disponivel }) => disponivel).data;
const getSlots = () => get('/disponibilidade?data=' + day, { headers });
const slots = await decode(await getSlots(), 200);
assert.ok(slots.length > 0 && slots.every(({ id, vagasRestantes }) => id.endsWith('Z') && vagasRestantes === 1));
assert.ok(slots.every((slot) => !('profissionalId' in slot) && !('status' in slot)));
const slot = { motivoId: service, data: day, horarioId: slots[0].id, avisoVersao: calendar.avisoVersao, contato: fake };
const time = performance.now();
const firstKey = randomUUID();
const committed = await decode(await post(slot, { key: firstKey }), 200);
console.log(`OK registro HTTP real em ${Math.round(performance.now() - time)} ms (Next desenvolvimento + PostgreSQL local)`);
assert.match(committed.protocolo, /^TST-[A-F0-9]{32}$/);
assert.equal(committed.estado, 'solicitado');
assert.deepEqual(await decode(await post(slot, { key: firstKey }), 200), committed);
await error(post({ ...slot, contato: { ...fake, nome: 'Contato Diferente' } }, { key: firstKey }), 409, 'idempotencia_conflito');
await error(post(slot), 409, 'horario_indisponivel');
assert.ok((await decode(await getSlots(), 200)).every(({ id }) => id !== slots[0].id));
console.log('OK resposta de idempotência, conflito, indisponibilidade pós-gravação e minimização HTTP');

await error(get('/servicos?paciente=ignorar'), 400, 'requisicao_invalida');
await error(get('/disponibilidade?data=2026-02-30', { headers }), 400, 'data_invalida');
await error(get('/disponibilidade?mes=' + month + '&data=' + day, { headers }), 400, 'requisicao_invalida');
await error(get('/disponibilidade?data=' + day, { headers: { 'X-Booking-Service': 'atendimento-inativo' } }), 409, 'servico_indisponivel');
await error(post({ ...slot, status: 'confirmado' }), 400, 'requisicao_invalida');
await error(post({ ...slot, duracaoMinutos: 5 }), 400, 'requisicao_invalida');
await error(post({ ...slot, profissionalId: randomUUID() }), 400, 'requisicao_invalida');
await error(post({ ...slot, horarioId: day + 'T23:45:00Z' }), 409, 'horario_indisponivel');
await error(post({ ...slot, contato: { ...fake, telefone: 'a10000000000' } }), 422, 'contato_invalido');
await error(post(slot, { origin: 'http://outsider.invalid' }), 403, 'origem_invalida');
await error(post(slot, { key: 'previsivel' }), 400, 'requisicao_invalida');
await error(post(slot, { type: 'text/plain' }), 415, 'formato_invalido');
await error(post('{entrada inválida'), 400, 'requisicao_invalida');
await error(post(' '.repeat(4097)), 413, 'requisicao_grande');
await error(get('/solicitacoes', {
  method: 'POST', duplex: 'half',
  headers: { 'Content-Type': 'application/json', Origin: base, 'Idempotency-Key': randomUUID() },
  body: new ReadableStream({
    start(controller) { controller.enqueue(new Uint8Array(4097)); controller.close(); },
  }),
}), 413, 'requisicao_grande');
console.log('OK parâmetros malformados, adulteração de status/duração/profissional, origem, tipo e limite de corpo incluso streaming');

const measures = [];
for (let sample = 0; sample < 12; sample += 1) {
  const start = performance.now();
  await decode(await getSlots(), 200);
  measures.push(performance.now() - start);
}
measures.sort((left, right) => left - right);
console.log(`Disponibilidade local aquecida (12 requisições) p50 ${Math.round(measures[5])} ms · p95 ${Math.round(measures[11])} ms`);

if (process.env.SUPABASE_STATUS_ENV) {
  process.loadEnvFile(process.env.SUPABASE_STATUS_ENV);
  const { API_URL, PUBLISHABLE_KEY, ANON_KEY, SECRET_KEY, JWT_SECRET } = process.env;
  assert.equal(new URL(API_URL).hostname, '127.0.0.1');
  assert.ok(PUBLISHABLE_KEY && ANON_KEY && SECRET_KEY && JWT_SECRET);
  const b64 = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const signed = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({
    sub: randomUUID(), role: 'authenticated', aud: 'authenticated', iss: 'supabase-demo',
    exp: Math.floor(Date.now() / 1000) + 300,
  });
  const jwt = signed + '.' + createHmac('sha256', JWT_SECRET).update(signed).digest('base64url');
  for (const role of [
    { apikey: PUBLISHABLE_KEY },
    { apikey: ANON_KEY, Authorization: 'Bearer ' + jwt },
  ]) {
    for (const table of ['patients', 'appointments', 'audit_logs', 'admin_users']) {
      const response = await fetch(API_URL + '/rest/v1/' + table, { headers: { ...role, 'Accept-Profile': 'booking' } });
      assert.equal(response.ok, false);
    }
    for (const rpc of ['catalog', 'request_appointment', 'change_status']) {
      const response = await fetch(API_URL + '/rest/v1/rpc/' + rpc, {
        method: 'POST', headers: { ...role, 'Content-Profile': 'booking_api', 'Content-Type': 'application/json' }, body: '{}',
      });
      assert.equal(response.ok, false);
    }
  }
  const server = await fetch(API_URL + '/rest/v1/rpc/catalog', {
    method: 'POST',
    headers: { apikey: SECRET_KEY, 'Content-Profile': 'booking_api', 'Content-Type': 'application/json' },
    body: '{}',
  });
  assert.equal(server.status, 200);
  const admin = await fetch(API_URL + '/rest/v1/rpc/change_status', {
    method: 'POST',
    headers: { apikey: SECRET_KEY, 'Content-Profile': 'booking_api', 'Content-Type': 'application/json' },
    body: '{}',
  });
  assert.equal(admin.ok, false);
  console.log('OK gateway Supabase com chave publicável, JWT authenticated de teste e chave secreta local');
}

for (const route of ['/servicos', '/disponibilidade']) {
  await error(fetch(production + api + route), 503, 'agenda_fechada');
}
await error(fetch(production + api + '/solicitacoes', { method: 'POST' }), 503, 'agenda_fechada');
console.log('OK endpoints bloqueados na build de produção mesmo com flags de teste/demonstração definidas');

if (process.env.BOOKING_TEST_RATE === '1') {
  let limited;
  for (let attempt = 0; attempt < 62; attempt += 1) {
    const response = await post('{');
    if (response.status === 429) {
      limited = response;
      break;
    }
    assert.equal(response.status, 400);
  }
  assert.ok(limited, 'O bucket real não atingiu o limite esperado.');
  assert.equal(limited.headers.get('retry-after'), '60');
  await error(limited, 429, 'limite_requisicoes');
  console.log('OK HTTP 429 e Retry-After a partir da contagem persistida para submissões.');
}
