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
  await page.goto(origin + '/admin/login');
  await showMfa(page, await fixture('administrador'), true);
  await verify(page, (await enroll(page)).secret);
  const menu = button(page, 'Abrir menu');
  const go = async (label, title) => {
    const begin = performance.now();
    await menu.tap();
    const link = page.getByRole('navigation', { name: 'Menu administrativo' }).getByRole('link', { name: label, exact: true });
    await link.tap();
    await page.getByRole('heading', { name: title, exact: true }).waitFor();
    await page.locator('.adm-ops-filters').waitFor();
    assert.equal(await menu.getAttribute('aria-expanded'), 'false');
    assert.ok(await page.evaluate(() => matchMedia('(pointer: coarse)').matches && document.documentElement.scrollWidth <= 390));
    return begin;
  };
  const run = (number, label, start) => console.log('OK ' + number + ' ' + label + ' · ' + Math.round(performance.now() - start) + ' ms');
  const reception = await go('Recepção', 'Reception Pro');
  await button(page.getByRole('group', { name: 'Etapas da recepção' }), 'Concluídos').tap();
  assert.equal(await button(page.getByRole('group', { name: 'Etapas da recepção' }), 'Concluídos').getAttribute('aria-pressed'), 'true');
  await snapshot(page, '01-recepcao-toque', safeAdminMask(page));
  run('41', 'Recepção com troca de coluna por toque', reception);

  const requests = await go('Solicitações', 'Central de Solicitações');
  await page.getByLabel('Protocolo', { exact: true }).fill('TST' + 'A'.repeat(24));
  await button(page, 'Buscar').tap();
  await page.getByText('Nenhuma solicitação neste filtro', { exact: true }).waitFor();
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
