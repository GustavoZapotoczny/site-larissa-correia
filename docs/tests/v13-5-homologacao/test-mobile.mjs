import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

const root = process.env.ICON_REPO ?? process.cwd();
const script = (name) => import(pathToFileURL(root + '/scripts/' + name + '.mjs').href);
const { accounts, auth, browser, fixture, enroll, observed, origin, redact, showMfa, snapshot, verify, watch } =
  await script('admin-browser-fixtures');
const { removeAccount } = await script('admin-local-fixtures');
const { exactButton: button, safeAdminMask } = await script('agenda-browser-actions');

try {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2,
    locale: 'pt-BR', reducedMotion: 'reduce',
  });
  const page = await ctx.newPage();
  watch(page);
  const input = await ctx.newCDPSession(page);
  const applyTouch = () => input.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  await page.goto(origin + '/admin/login');
  await showMfa(page, await fixture('administrador'), true);
  await verify(page, (await enroll(page)).secret);
  await page.locator('.adm-topbar button[aria-haspopup=dialog]:enabled').waitFor();
  const menu = button(page, 'Abrir menu');
  await applyTouch();
  const go = async (label, title) => {
    const begin = performance.now();
    await menu.tap();
    const link = page.getByRole('navigation', { name: 'Menu administrativo' }).getByRole('link', { name: label, exact: true });
    await link.tap();
    await page.getByRole('heading', { name: title, exact: true }).waitFor();
    await page.locator('.adm-ops-filters').waitFor();
    assert.equal(await menu.getAttribute('aria-expanded'), 'false');

    const layout = () => page.evaluate(() => ({
      coarse: matchMedia('(pointer: coarse)').matches, width: document.documentElement.clientWidth,
      scroll: document.documentElement.scrollWidth, inner: window.innerWidth,
      overflow: Array.from(document.querySelectorAll('body *')).filter((node) => node.getBoundingClientRect().right > 391)
        .slice(0, 18).map((node) => [node.tagName, typeof node.className === 'string' ? node.className : '', Math.round(node.getBoundingClientRect().right)]),
    }));
    const initial = await layout();
    console.log('Layout navegação ' + label + ': ' + JSON.stringify(initial));
    await applyTouch();
    await page.waitForFunction(() => document.documentElement.scrollWidth <= 390 && matchMedia('(pointer: coarse)').matches, undefined, { timeout: 5000 });
    const loaded = await layout();
    assert.ok(loaded.coarse && loaded.scroll <= 390, JSON.stringify(loaded));
    console.log('Layout carregado ' + label + ': ' + JSON.stringify(loaded));

    return begin;
  };
  const run = (number, label, start) => console.log('OK ' + number + ' ' + label + ' · ' + Math.round(performance.now() - start) + ' ms');
  const reception = await go('Recepção', 'Reception Pro');
  await button(page.getByRole('group', { name: 'Etapas da recepção' }), 'Concluídos').tap();
  assert.equal(await button(page.getByRole('group', { name: 'Etapas da recepção' }), 'Concluídos').getAttribute('aria-pressed'), 'true');
  await snapshot(page, '01-recepcao-toque', safeAdminMask(page));
  run('41', 'Recepção com troca de coluna por toque', reception);

  const requests = await go('Solicitações', 'Central de Solicitações');
  await page.getByLabel('Protocolo', { exact: true }).fill('TST-' + '0'.repeat(32));
  await button(page, 'Buscar').tap();
  await page.getByText('Nenhuma solicitação encontrada', { exact: true }).waitFor();
  await snapshot(page, '02-solicitacoes-toque', [...safeAdminMask(page), page.getByLabel('Protocolo', { exact: true })]);
  run('41', 'Central com busca por toque e estado vazio', requests);

  const waiting = await go('Lista de espera', 'Smart Waiting List');
  await button(page, 'Adicionar à lista de espera').tap();
  const drawer = page.getByRole('dialog');
  await drawer.getByLabel('Nome do contato fictício').waitFor();
  await snapshot(page, '03-lista-toque', [...safeAdminMask(page), page.locator('input[type=tel]')]);
  await button(drawer, 'Fechar painel').tap();
  await drawer.waitFor({ state: 'hidden' });
  run('41', 'Lista com abertura e fechamento do formulário por toque', waiting);
  assert.deepEqual(observed, []);
} catch (error) {
  console.error(redact(error?.stack ?? error));
  process.exitCode = 1;
} finally {
  await browser.close();
  for (const account of accounts.reverse()) await removeAccount(auth, account);
}
