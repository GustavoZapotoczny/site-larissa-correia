import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
const root = process.env.ICON_REPO ?? process.cwd();
const script = (name) => import(pathToFileURL(root + '/scripts/' + name + '.mjs').href);
const { accounts, auth, axe, browser, fixture, enroll, origin, redact, showMfa, snapshot, verify } = await script('admin-browser-fixtures');
const { removeAccount } = await script('admin-local-fixtures');
const { agendaRead, safeAdminMask } = await script('agenda-browser-actions');

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1024 }, locale: 'pt-BR', reducedMotion: 'reduce' });
  await page.goto(origin + '/admin/login');
  await showMfa(page, await fixture('administrador'), true);
  await verify(page, (await enroll(page)).secret);
  const { today } = await agendaRead(page);
  await page.goto(origin + '/admin/agenda?data=' + today);
  await page.getByRole('heading', { name: 'Agenda Pro' }).waitFor();
  await page.locator('.adm-cal-event[data-slot-beside-event=true]').first().waitFor();
  for (const step of ['15', '30', '60']) {
    await page.getByLabel('Intervalo da grade').selectOption(step);
    const slots = page.locator('.adm-cal-cell[data-slot-beside-event=true] button');
    const total = await slots.count();
    if (total) {
      const first = slots.first();
      await first.scrollIntoViewIfNeeded();
      const hit = await first.evaluate((node) => {
        const {x, y, width, height} = node.getBoundingClientRect();
        const topElement = document.elementFromPoint(x + width / 2, y + height / 2);
        return { width, height, clickable: node.contains(topElement) };
      });
      assert.ok(hit.width >= 24 && hit.height >= 24 && hit.clickable, JSON.stringify(hit));
      console.log('OK passo ' + step + ' · alvo descoberto ' + hit.width + ' × ' + hit.height + ' px');
      if (step === '30') {
        await snapshot(page, '01-area-do-horario-livre', safeAdminMask(page));
        await first.click();
        await page.getByRole('dialog').getByRole('heading', { name: 'Nova consulta', exact: true }).waitFor();
        await page.keyboard.press('Escape');
        await page.getByRole('dialog').waitFor({ state: 'hidden' });
      }
    } else {
      assert.equal(step, '15');
      console.log('Passo 15 min · sem horários com sobreposição visual nesta amostra.');
    }
  }
  await page.getByLabel('Intervalo da grade').selectOption('30');
  await axe(page, '.adm-root', 'alvos da Agenda Pro com eventos de 15 minutos na grade');
} catch (error) {
  console.error(redact(error?.stack ?? error));
  process.exitCode = 1;
} finally {
  await browser.close();
  for (const account of accounts.reverse()) await removeAccount(auth, account);
}
