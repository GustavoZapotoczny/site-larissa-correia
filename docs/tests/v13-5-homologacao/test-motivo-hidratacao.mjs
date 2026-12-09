import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
const root = process.env.ICON_REPO ?? process.cwd();
const { origin, browser, redact } = await import(pathToFileURL(root + '/scripts/admin-browser-fixtures.mjs').href);
try {
  const page = await browser.newPage();
  const release = Promise.withResolvers();
  const early = Promise.withResolvers();
  await page.route('**/_next/static/**/*.js*', async (route) => {
    early.resolve();
    await release.promise;
    await route.continue().catch(() => {});
  });
  await page.goto(origin + '/contato', { waitUntil: 'commit' });
  await early.promise;
  const reason = page.getByLabel('Motivo do atendimento');
  const link = page.getByRole('link', { name: 'Escolher data e horário', exact: true });
  await reason.waitFor();
  if (await reason.isEnabled()) {
    await reason.selectOption({ label: 'Outro' });
    const href = await link.getAttribute('href');
    assert.equal(await reason.locator('option:checked').textContent(), 'Outro');
    console.log('ANTES DA HIDRATAÇÃO: seletor aceitava Outro, href ' + href);
    if (!href.includes('outros-cuidados')) process.exitCode = 1;
  } else {
    console.log('ANTES DA HIDRATAÇÃO: seletor aguarda a inicialização do aplicativo.');
  }
  release.resolve();
  await page.waitForLoadState('domcontentloaded');
  await reason.selectOption({ label: 'Outro' });
  await page.waitForFunction(() => document.querySelector('a[href*="outros-cuidados"]'), undefined, { timeout: 12000 });
  assert.match(await link.getAttribute('href'), /outros-cuidados/);
  console.log('DEPOIS DA HIDRATAÇÃO: seletor e link preservam Outros cuidados.');
} catch (error) {
  console.error(redact(error?.stack ?? error));
  process.exitCode = 1;
} finally {
  await browser.close();
}
