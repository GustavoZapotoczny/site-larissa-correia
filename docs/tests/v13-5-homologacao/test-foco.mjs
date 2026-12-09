import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const root = process.env.ICON_REPO ?? process.cwd();
const script = (name) => import(pathToFileURL(root + '/scripts/' + name + '.mjs').href);
const { accounts, auth, browser, fixture, enroll, origin, redact, showMfa, verify } = await script('admin-browser-fixtures');
const { removeAccount } = await script('admin-local-fixtures');
const endpoint = '/api/admin/agenda?';
const isRead = (request) => request.method() === 'GET' && request.url().includes(endpoint);
const modes = ['sintético', 'nativo', 'sintético', 'nativo', 'sintético', 'nativo'];
const marks = [];

try {
  const owner = await browser.newContext({ viewport: { width: 1440, height: 960 } });
  const writer = await owner.newPage();
  await writer.goto(origin + '/admin/login');
  await showMfa(writer, await fixture('administrador'), true);
  await verify(writer, (await enroll(writer)).secret);
  for (const [index, mode] of modes.entries()) {
    const page = await owner.newPage();
    const rows = [];
    const since = performance.now();
    const stamp = (label) => rows.push(Math.round(performance.now() - since) + 'ms ' + label);
    page.on('request', (request) => { if (isRead(request)) stamp('GET emissão'); });
    page.on('response', (response) => { if (isRead(response.request())) stamp('GET status ' + response.status()); });
    page.on('requestfailed', (request) => { if (isRead(request)) stamp('GET cancelado'); });
    await page.exposeFunction('focoDiagnostico', (kind) => stamp(kind));
    await page.addInitScript(() => {
      window.addEventListener('focus', (event) => void window.focoDiagnostico(event.isTrusted ? 'foco nativo' : 'foco emulado'));
      document.addEventListener('visibilitychange', () => void window.focoDiagnostico('visibilidade ' + document.visibilityState));
    });
    const stalled = Promise.withResolvers();
    const release = Promise.withResolvers();
    let first = true;
    const route = async (interception) => {
      if (!first) return interception.continue();
      first = false;
      stamp('primeiro GET retido antes do servidor');
      stalled.resolve();
      await release.promise;
      await interception.abort().catch(() => {});
    };
    try {
      await page.route('**' + endpoint + '*', route);
      await page.goto(origin + '/admin/agenda');
      await page.getByRole('heading', { name: 'Agenda Pro' }).waitFor();
      await Promise.race([stalled.promise, delay(9500).then(() => assert.fail('Sem leitura pendente'))]);
      await writer.bringToFront();
      await delay(650);
      const start = performance.now();
      const resumed = page.waitForResponse((response) => isRead(response.request()) && response.status() === 200, { timeout: 6500 });
      stamp('alternância solicitada');
      if (mode === 'nativo') {
        await page.bringToFront();
      } else {
        await page.bringToFront();
        await page.evaluate(() => window.dispatchEvent(new Event('focus')));
      }
      await resumed;
      const elapsed = Math.round(performance.now() - start);
      marks.push(elapsed);
      console.log('OK retorno de foco ' + (index + 1) + '/' + modes.length + ' ' + mode + ' · ' + elapsed + ' ms. ' + rows.join(' → '));
    } catch (error) {
      console.error('FALHA ' + mode + ' ' + rows.join(' → ') + ' · ' + redact(error.message));
      process.exitCode = 1;
    } finally {
      release.resolve();
      await page.unroute('**' + endpoint + '*', route);
      await page.close();
    }
  }
  console.log('Prazos observados (ms) · ' + marks.join(', '));
} catch (error) {
  console.error(redact(error?.stack ?? error));
  process.exitCode = 1;
} finally {
  await browser.close();
  for (const account of accounts.reverse()) await removeAccount(auth, account);
}
