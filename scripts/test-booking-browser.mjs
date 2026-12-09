import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import { chromium } from 'playwright';

const origin = process.env.BOOKING_TEST_URL ?? 'http://127.0.0.1:3512';
const production = process.env.BOOKING_PRODUCTION_URL ?? 'http://127.0.0.1:3513';
const demo = process.env.BOOKING_DEMO_URL;
const route = '/agendamento?tratamento=clareamento-dental';
const endpoint = '/api/agendamento';
const directory = 'docs/screenshots/v12';
const options = {
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
  args: ['--enable-webgl', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
};

for (const address of [origin, production, ...(demo ? [demo] : [])]) {
  assert.ok(['127.0.0.1', 'localhost'].includes(new URL(address).hostname));
}
await mkdir(directory, { recursive: true });

const browser = await chromium.launch(options);
const desktopOptions = { viewport: { width: 1440, height: 950 }, reducedMotion: 'reduce', timezoneId: 'Asia/Tokyo' };
const errors = [];
const submissions = [];
const expectedFailures = new Set([409, 503, 504]);
const testContactPattern = /Pessoa(?:%20|\+)Exemplo|pessoa(?:%40|@)example\.invalid|10000000000/;

function observe(page) {
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    const status = /status of (\d+)/.exec(message.text());
    if (status && expectedFailures.has(Number(status[1])) && message.location().url.includes(endpoint)) return;
    errors.push(message.text() + ' · ' + message.location().url);
  });
  page.on('request', (request) => {
    assert.doesNotMatch(request.url(), testContactPattern);
    if (request.method() === 'POST' && request.url().includes(endpoint)) submissions.push(request);
  });
}

async function screenshot(page, file, mask = []) {
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.screenshot({ path: directory + '/' + file, fullPage: true, animations: 'disabled', mask, maskColor: '#e8ddcc' });
}

const next = (page) => page.getByRole('button', { name: 'Continuar', exact: true });
const headline = (page, name) => page.getByRole('heading', { name, exact: true });
const timeOptions = (page) => page.locator('.agenda-slot-grid button:not([disabled])');
const availability = (day) => fetch(origin + endpoint + '/disponibilidade?data=' + day, {
  headers: { 'X-Booking-Service': 'clareamento-dental' },
}).then(async (response) => {
  assert.equal(response.status, 200);
  return response.json();
});

async function open(page) {
  assert.equal((await page.goto(origin + route)).status(), 200);
  await headline(page, 'Qual é o motivo da avaliação?').waitFor();
  assert.equal(await page.locator('#agenda-motivo').inputValue(), 'clareamento-dental');
  assert.equal(await page.getByText('Ambiente de testes', { exact: true }).count(), 1);
}

async function viewCalendar(page) {
  await next(page).click();
  await headline(page, 'Escolha a data').waitFor();
  const calendar = page.getByRole('table', { name: /^Calendário:/ });
  const nextMonth = page.getByRole('button', { name: 'Próximo mês', exact: true });
  await calendar.waitFor();
  const choose = calendar.locator('button[data-date][aria-disabled="false"]').last();
  while (!await choose.count() && await nextMonth.isEnabled()) {
    const prior = await calendar.getAttribute('aria-label');
    await nextMonth.click();
    await page.waitForFunction((label) => {
      const current = document.querySelector('.agenda-days')?.getAttribute('aria-label');
      return current && label !== current;
    }, prior);
  }
  await choose.waitFor();
  return choose;
}

async function fillContact(page) {
  await page.getByRole('button', { name: 'Preencher dados fictícios' }).click();
  await page.getByRole('checkbox').check();
}

async function dockerCommand(action) {
  const result = spawnSync('docker', [action, ...(action === 'stop' ? ['--time', '1'] : []), 'supabase_rest_icon-smile-clinic-v12'], {
    encoding: 'utf8', timeout: 15000,
  });
  assert.equal(result.status, 0, result.stderr);
}

try {
  const page = await browser.newPage(desktopOptions);
  observe(page);
  await open(page);
  await screenshot(page, '01-conexao-desktop.png');

  await viewCalendar(page);
  let day;
  let selected;
  for (let month = 0; month < 3 && !day; month++) {
    const dates = await page.locator('button[data-date][aria-disabled="false"]').evaluateAll((buttons) =>
      buttons.map((button) => button.getAttribute('data-date')).reverse());
    for (const candidate of dates) {
      const openings = await availability(candidate);
      if (openings.length < 2) continue;
      const first = openings[0];
      const required = (first.duracaoMinutos + first.padraoIntervaloMinutos) * 60000;
      if (Date.parse(openings.at(-1).id) - Date.parse(first.id) < required) continue;
      day = candidate;
      selected = first;
      break;
    }
    if (!day && !(await page.getByRole('button', { name: 'Próximo mês', exact:true }).isDisabled())) {
      const prior = await page.locator('.agenda-days').getAttribute('aria-label');
      await page.getByRole('button', { name: 'Próximo mês', exact:true }).click();
      await page.waitForFunction((value)=>{
        const label=document.querySelector('.agenda-days')?.getAttribute('aria-label');
        return label && label!==value;
      },prior);
    }
  }
  assert.ok(day && selected, 'A agenda fictícia precisa de dois horários sem sobreposição para o teste.');
  const choose = page.locator(`button[data-date="${day}"]`);
  await choose.focus();
  await page.keyboard.press('ArrowLeft');
  assert.notEqual(await page.evaluate(() => document.activeElement.getAttribute('data-date')), day);
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.evaluate(() => document.activeElement.getAttribute('data-date')), day);
  await screenshot(page, '02-calendario-desktop.png');
  await page.keyboard.press('Enter');
  await next(page).click();
  await headline(page, 'Escolha o horário').waitFor();
  await page.getByRole('button', { name: selected.inicio, exact: true }).click();
  await screenshot(page, '03-horarios-desktop.png');

  await next(page).click();
  await fillContact(page);
  await next(page).click();
  await headline(page, 'Revise sua solicitação').waitFor();
  await screenshot(page, '04-revisao-desktop.png', [page.locator('.agenda-review-contact dd')]);

  const catalogResponse = await fetch(origin + endpoint + '/servicos');
  assert.equal(catalogResponse.status, 200);
  const { avisoVersao } = await catalogResponse.json();
  const other = await fetch(origin + endpoint + '/solicitacoes', {
    method: 'POST', headers: {
      Origin: origin, 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID(),
    }, body: JSON.stringify({
      motivoId: 'clareamento-dental', data: day, horarioId: selected.id, avisoVersao,
      contato: { nome: 'Contato de Concorrência', telefone: '10000000000', email: '', ciente: true },
    }),
  });
  assert.equal(other.status, 200);
  const { protocolo } = await other.json();
  assert.match(protocolo, /^TST-/);

  await next(page).click();
  const send = page.getByRole('button', { name: 'Enviar solicitação' });
  await send.click();
  await headline(page, 'Escolha o horário').waitFor();
  await page.getByRole('alert').filter({ hasText: /não está mais disponível/ }).waitFor();
  await timeOptions(page).first().waitFor();
  assert.equal(await page.getByRole('button', { name: selected.inicio, exact: true }).count(), 0);
  await screenshot(page, '05-horario-ocupado-desktop.png');
  await timeOptions(page).first().click();
  await next(page).click();
  assert.equal(await page.locator('#agenda-nome').inputValue(), 'Pessoa Exemplo');
  assert.equal(await page.getByRole('checkbox').isChecked(), true);
  await next(page).click();
  await next(page).click();
  console.log('OK seis etapas, tema pré-selecionado e escolha de horário atualizada após conflito real com outra solicitação');

  const responseLoss = [];
  const replay = async (route) => {
    const upstream = await route.fetch();
    const body = await upstream.json();
    assert.equal(upstream.status(), 200);
    responseLoss.push({ key: route.request().headers()['idempotency-key'], body });
    if (responseLoss.length === 1) {
      await route.fulfill({
        status: 504,
        json: { erro: 'tempo_esgotado', mensagem: 'Resposta descartada durante a validação automatizada.' },
      });
    } else await route.fulfill({ response: upstream, json: body });
  };
  const match = '**/api/agendamento/solicitacoes';
  await page.route(match, replay);
  await send.click({ clickCount: 2 });
  await page.getByRole('alert').filter({ hasText: /demorou para responder/ }).waitFor();
  assert.equal(responseLoss.length, 1);
  await send.click();
  await headline(page, 'Solicitação registrada').waitFor();
  assert.equal(responseLoss.length, 2);
  assert.equal(responseLoss[0].key, responseLoss[1].key);
  assert.deepEqual(responseLoss[0].body, responseLoss[1].body);
  assert.match(await page.locator('.agenda-protocol').innerText(), /TST-[A-F0-9]{32}.*Solicitado/s);
  assert.equal(await page.getByText('Pessoa Exemplo', { exact: true }).count(), 0);
  const storage = await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]));
  assert.doesNotMatch(storage, /Pessoa Exemplo|pessoa@example\.invalid|10000000000/);
  await screenshot(page, '06-solicitacao-registrada-desktop.png');
  await page.unroute(match, replay);
  console.log('OK clique duplo bloqueado, recuperação do mesmo protocolo após perda da resposta e recibo sem contato');

  let sawFailure = false;
  if (process.env.BOOKING_TEST_DB_OUTAGE === '1') {
    await open(page);
    await dockerCommand('stop');
    try {
      await next(page).click();
      await page.getByRole('alert').filter({ hasText: /Não foi possível acessar a agenda|demorou para responder/ }).waitFor();
      await screenshot(page, '07-falha-servidor-desktop.png');
      assert.equal(await page.locator('button[data-date]').count(), 0);
      sawFailure = true;
    } finally {
      await dockerCommand('start');
    }
    const end = Date.now() + 45000;
    for (;;) {
      const recovered = await fetch(origin + endpoint + '/servicos', { signal: AbortSignal.timeout(6000) }).catch(() => null);
      if (recovered?.ok) break;
      assert.ok(Date.now() < end, 'O gateway não voltou a atender após reiniciar o PostgREST.');
      await wait(500);
    }
    await page.getByRole('button', { name: 'Tentar novamente' }).click();
    await page.getByRole('table', { name: /^Calendário:/ }).waitFor();
  }
  console.log(sawFailure ? 'OK indisponibilidade real do PostgREST e recuperação sem horários fictícios'
    : 'Teste opcional de interrupção do PostgREST não executado.');

  await open(page);
  const cancel = page.getByRole('button', { name: 'Encerrar formulário' });
  await cancel.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog');
  await dialog.waitFor();
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  assert.ok(await cancel.evaluate((button) => document.activeElement === button));
  await cancel.click();
  await dialog.getByRole('button', { name: 'Encerrar formulário' }).click();
  await headline(page, 'Formulário encerrado').waitFor();
  assert.equal(await page.locator('#agenda-nome').count(), 0);
  console.log('OK teclado no calendário, Escape, devolução de foco e encerramento do formulário');

  for (const width of [360, 390, 430, 768, 1280, 1440, 1920]) {
    const responsive = await browser.newPage({ viewport: { width, height: 880 }, reducedMotion: 'reduce', isMobile: width < 769, hasTouch: width < 769 });
    observe(responsive);
    await open(responsive);
    const day = await viewCalendar(responsive);
    await day.click();
    const overflows = () => responsive.evaluate(() => ({
      scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth,
      motion: matchMedia('(prefers-reduced-motion: reduce)').matches,
    }));
    assert.deepEqual(await overflows(), { scroll: width, client: width, motion: true });
    if (width === 390) await screenshot(responsive, '08-calendario-mobile.png');
    await next(responsive).click();
    await timeOptions(responsive).first().waitFor();
    assert.deepEqual(await overflows(), { scroll: width, client: width, motion: true });
    if (width === 390) await screenshot(responsive, '09-horarios-mobile.png');
    await responsive.close();
    console.log(`OK agenda a ${width} px com movimento reduzido e sem rolagem horizontal`);
  }

  const regressions = [
    ['/', '.hero h1'], ['/tratamentos', '.catalog-card'], ['/simulador', '.whitening-result'],
    ['/blog', '.blog-feature .blog-card'], ['/sobre', 'main h1'], ['/contato', 'main h1'], ['/molar-3d', '.hero h1'],
  ];
  for (const [path, selector] of regressions) {
    assert.equal((await page.goto(origin + path)).status(), 200);
    await page.locator(selector).first().waitFor();
  }
  console.log('OK regressão de carregamento da Home, catálogo, simulador, blog, Sobre, Contato e molar experimental');

  if (demo) {
    const count = submissions.length;
    assert.equal((await page.goto(demo + route)).status(), 200);
    await page.getByText('Demonstração', { exact: true }).waitFor();
    await viewCalendar(page);
    assert.equal(submissions.length, count);
    console.log('OK modo de demonstração V11 separado, com calendário local e sem POST');
  }

  assert.equal((await page.goto(production + route + '&cenario=falha-envio')).status(), 200);
  await page.getByText('O envio online está indisponível.', { exact: true }).waitFor();
  assert.equal(await page.locator('.agenda-form').count(), 0);
  assert.equal(await page.getByRole('link', { name: 'Ver canais de contato' }).getAttribute('href'), '/contato#avaliacao');
  await screenshot(page, '10-producao-bloqueada.png');
  console.log('OK produção sem formulário e com caminho de contato');
  assert.deepEqual(errors, []);
  console.log('OK nenhum erro inesperado de página ou console no Chromium emulado');
} finally {
  await browser.close();
}
