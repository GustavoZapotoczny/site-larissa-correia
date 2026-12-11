import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { chromium } from 'playwright';
import { localSupabase, makeAccount } from './admin-local-fixtures.mjs';

const origin = process.env.ADMIN_TEST_URL ?? 'http://127.0.0.1:3520';
const production = process.env.ADMIN_PRODUCTION_URL ?? 'http://127.0.0.1:3521';
assert.ok([origin, production].every((address) => new URL(address).hostname === '127.0.0.1'));
const auth = localSupabase();
const out = process.env.ADMIN_SCREENSHOTS_DIR ?? await mkdtemp(join(tmpdir(), 'icon-admin-test-'));
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const accounts = [];
const sensitive = [];
const observed = [];
const allowedErrors = new Set([400, 401, 403, 404, 409, 422, 429, 503]);
const selectedCapture = process.env.ADMIN_CAPTURE_ONLY;
const snapshot = (page, name, mask = []) => process.env.ADMIN_SKIP_CAPTURES === '1'
  || (selectedCapture && selectedCapture !== name) ? Promise.resolve() : page.screenshot({
  path: out + '/' + name + '.png', fullPage: true, animations: 'disabled', caret: 'initial', mask, maskColor: '#e8ddcc',
});

function redact(value) {
  let text = String(value);
  for (const word of sensitive) if (word) text = text.replaceAll(word, '[oculto]');
  return text
    .replace(/\/admin\/login\?email=[^"\s]+/g, '/admin/login?[credenciais ocultas]')
    .replace(/(cookie:\s*)[^\r\n]*/gi, '$1[oculto]')
    .replace(/icon_admin_(?:access|refresh)=[^;\s]+/g, '[cookie oculto]')
    .replace(/eyJ[a-zA-Z0-9._-]{20,}/g, '[token oculto]');
}

function watch(page) {
  page.on('pageerror', (error) => observed.push(redact(error.message)));
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    const match = /status of (\d+)/.exec(message.text());
    const url = message.location().url;
    if (match && allowedErrors.has(Number(match[1])) && url.includes('/api/admin/')) return;
    if (match?.[1] === '404' && [production + '/admin', production + '/admin/login'].includes(url)) return;
    observed.push(redact(message.text() + ' · ' + url));
  });
}

function otp(secret, shift = 0) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let accumulator = 0;
  let bits = 0;
  const bytes = [];
  for (const letter of secret.replace(/=+$/, '').toUpperCase()) {
    const digit = alphabet.indexOf(letter);
    if (digit < 0) throw new Error('A autenticação retornou uma chave de configuração inesperada.');
    accumulator = (accumulator << 5) | digit;
    bits += 5;
    if (bits >= 8) { bits -= 8; bytes.push((accumulator >> bits) & 255); }
  }
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000) + shift));
  const digest = createHmac('sha1', Buffer.from(bytes)).update(counter).digest();
  const offset = digest.at(-1) & 15;
  return String((digest.readUInt32BE(offset) & 0x7fffffff) % 1000000).padStart(6, '0');
}

async function currentOtp(secret) {
  const remaining = 30000 - (Date.now() % 30000);
  if (remaining < 3600) await wait(remaining + 200);
  return otp(secret);
}

async function fixture(profile) {
  const user = await makeAccount(auth, profile);
  accounts.push(user);
  sensitive.push(user.email, user.password);
  return user;
}

function stateCookie(cookies) {
  const token = cookies.find((item) => item.name === 'icon_admin_access');
  assert.ok(token?.httpOnly && token.sameSite === 'Lax', 'Cookie privado da sessão ausente ou incorreto.');
  const decoded = JSON.parse(Buffer.from(token.value.split('.')[1], 'base64url').toString('utf8'));
  sensitive.push(token.value);
  return { token, decoded };
}

const title = (page, value) => page.getByRole('heading', { name: value, exact: true });
function loginApi(page, user, extra = {}) {
  return page.request.post(origin + '/api/admin/session/login', {
    headers: { Origin: origin, ...extra }, data: { email: user.email, password: user.password },
  });
}
function rpc(name, token, args = {}) {
  return fetch(auth.url + '/rest/v1/rpc/' + name, {
    method: 'POST', headers: { apikey: auth.publishable, Authorization: 'Bearer ' + token,
      'Content-Profile': 'booking_api', 'Content-Type': 'application/json' }, body: JSON.stringify(args),
  });
}

async function state(page, status, path = '/context') {
  const response = await page.request.get(origin + '/api/admin' + path);
  assert.equal(response.status(), status);
  assert.match(response.headers()['cache-control'] ?? '', /no-store/);
  return response;
}

async function showMfa(page, user, throughForm = false) {
  if (throughForm) {
    await page.getByLabel('E-mail', { exact: true }).fill(user.email);
    await page.getByLabel('Senha', { exact: true }).fill(user.password);
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();
    await page.waitForURL(origin + '/admin/mfa');
  } else {
    assert.equal((await loginApi(page, user)).status(), 200);
    await page.goto(origin + '/admin/mfa');
  }
  await title(page, 'Verificação em duas etapas').waitFor();
}

async function enroll(page, takeScreenshot = false) {
  const setup = page.waitForResponse((response) => response.url().endsWith('/api/admin/session/enroll'));
  await page.getByRole('button', { name: /Configurar autenticador|Reiniciar configuração/ }).click();
  const response = await setup;
  assert.equal(response.status(), 200);
  assert.match(response.headers()['cache-control'], /no-store/);
  const value = await response.json();
  sensitive.push(value.secret, value.qr, value.factor);
  assert.ok(typeof value.secret === 'string' && value.secret.length >= 16, 'Segredo TOTP ausente na resposta privada.');
  const image = page.getByRole('img', { name: 'QR Code de configuração do autenticador' });
  await image.waitFor();
  assert.ok(await image.evaluate((img) => img.complete && img.naturalWidth > 0), 'QR Code protegido não abriu.');
  if (takeScreenshot) await snapshot(page, '03-mfa-oculto', [page.locator('[data-mfa-secret]')]);
  return value;
}

async function verify(page, secret, expected = 'Visão executiva') {
  await page.getByLabel('Código de autenticação').fill(await currentOtp(secret));
  await page.getByRole('button', { name: 'Verificar código' }).click();
  await title(page, expected).waitFor();
}

async function refreshCapture(page, name) {
  await page.evaluate(() => document.fonts.ready);
  await snapshot(page, name);
}

async function checkPlans(page, permitted, capture = false) {
  for (const [path,name] of [['prontuarios','Prontuários'],['documentos-clinicos','Documentos Clínicos'],['orcamentos','Orçamentos']]) {
    const link=page.locator('#admin-sidebar').getByRole('link',{name,exact:true});
    assert.equal(await link.count(),0);
    await page.goto(origin+'/admin/'+path);
    await title(page,'Acesso negado').waitFor();
  }
  const laboratory=page.locator('#admin-sidebar').getByRole('link',{name:'Laboratório',exact:true});
  assert.equal(await laboratory.count(),Number(permitted));
  await page.goto(origin+'/admin/laboratorio');
  await title(page,permitted ? 'Laboratório' : 'Acesso negado').waitFor();
  if (permitted) {
    await page.getByRole('heading',{name:'Disponível em uma próxima etapa'}).waitFor();
    if (capture) await refreshCapture(page,'14-laboratorio');
  }
}

async function checkMonthTotal(month) {
  await month.waitFor();
  const values = await month.evaluate((grid) => {
    const count = Array.from(grid.querySelectorAll('button small')).reduce((sum, item) => sum + Number.parseInt(item.innerText, 10), 0);
    const indicated = grid.closest('.adm-agenda')?.querySelector('.adm-calendar-label [role=status]')?.textContent;
    return { count, indicated };
  });
  assert.equal(values.indicated, values.count + ' ' + (values.count === 1 ? 'evento' : 'eventos') + ' na grade mensal');
}

async function logoutRequest(page) {
  const response = await page.request.post(origin + '/api/admin/session/logout', { headers: { Origin: origin }, data: {} });
  assert.equal(response.status(), 200);
  assert.match(response.headers()['cache-control'], /no-store/);
  assert.ok(!(await page.context().cookies()).some(({ name }) => name === 'icon_admin_access' || name === 'icon_admin_refresh'));
  return response.json();
}

async function verifyLogoutFaults(page, cookies) {
  const fixture = process.env.ADMIN_TEST_AUTH_FAULTS;
  if (!fixture) return;
  assert.equal(new URL(fixture).origin, 'http://127.0.0.1:3543');
  for (const mode of ['sdk-error', 'network', 'unavailable']) {
    const control = await fetch(fixture + '/__test/' + mode, { method: 'POST' });
    assert.equal(control.status, 204);
    const result = await logoutRequest(page);
    assert.deepEqual(result, { estado: 'local', destino: '/admin/login?sessao=local' });
    await page.goto(origin + result.destino);
    await page.getByRole('alert').filter({ hasText: 'não confirmou a revogação' }).waitFor();
    await state(page, 401);
    await page.context().addCookies(cookies);
    await state(page, 200);
    console.log('OK logout ' + mode + ': sessão local limpa, revogação não confirmada e token da fixture ainda válido no Auth');
  }
}

async function axe(page, scope, label) {
  if (!process.env.AXE_SCRIPT) return;
  await page.addScriptTag({ path: process.env.AXE_SCRIPT });
  const violations = await page.evaluate(async (selector) => {
    const result = await window.axe.run(selector, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    });
    return result.violations.map(({ id, nodes }) => ({ id, targets: nodes.map((node) => node.target) }));
  }, scope);
  assert.deepEqual(violations, [], label);
  console.log('OK axe-core: ' + label);
}

export { otp, sensitive, origin, production, auth, out, browser, accounts, observed, snapshot, redact, watch, fixture, stateCookie,
  title, loginApi, rpc, state, showMfa, enroll, verify, refreshCapture, checkPlans, checkMonthTotal, logoutRequest, verifyLogoutFaults, axe };
