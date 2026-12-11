import assert from 'node:assert/strict';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createClient } from '@supabase/supabase-js';
import { chromium, firefox, webkit } from 'playwright';
import { container, localSupabase, makeAccount, profA, sql } from '../admin-local-fixtures.mjs';

const origin = new URL(process.env.ICON_UX_URL ?? 'http://127.0.0.1:3611');
assert.equal(origin.hostname, '127.0.0.1');
const engine = process.env.ICON_UX_BROWSER ?? 'chromium';
const browsers = { chromium, firefox, webkit };
assert.ok(Object.hasOwn(browsers, engine));
const groups = new Set(process.argv.slice(2));
const run = (group) => groups.size === 0 || groups.has(group);
const results = [];
const output = process.env.ICON_UX_RESULTS;
const axePath = process.env.ICON_UX_AXE_PATH;
const captures = process.env.ICON_UX_CAPTURE_DIR;
const label = (page, name) => page.getByLabel(name, { exact: true });
const button = (page, name) => page.getByRole('button', { name, exact: typeof name === 'string' });
const browser = await browsers[engine].launch(engine === 'chromium' ? {
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
} : {});
console.log(`Navegador ${engine} ${browser.version()}`);

function record(kind, name, status, detail = '') {
  const result = { kind, name, status, detail };
  results.push(result);
  console.log(`${kind} ${status} ${name}${detail ? ` · ${detail}` : ''}`);
}
async function check(name, callback) {
  try { record('cenário', name, 'passou', await callback()); }
  catch (error) {
    // Never print request payloads, identifiers or browser traces from authenticated runs.
    const site = error.stack?.match(/ux-browser\.mjs:(\d+):\d+/)?.[1];
    const detail = error instanceof assert.AssertionError ? error.message.split('\n')[0] : `${error.name}${site ? ` (linha ${site})` : ''}`;
    record('cenário', name, 'falhou', detail);
  }
}
async function open(page, path, expected = path.split('?')[0]) {
  const response = await page.goto(new URL(path, origin).href, { waitUntil: 'domcontentloaded', timeout: 55000 });
  assert.equal(response.status(), 200, 'Status HTTP ao renderizar a página');
  assert.equal(new URL(page.url()).pathname, expected, 'Destino da navegação');
  await page.locator('main').first().waitFor();
  if (await page.locator('.adm-shell').count()) {
    await page.waitForFunction(() => !document.querySelector('.adm-mobile-menu')?.disabled);
  }
}
async function screen(context, { width = 1024, height = 900 } = {}) {
  const page = await context.newPage();
  await page.setViewportSize({ width, height });
  page.setDefaultTimeout(16000);
  return page;
}
async function overflow(page) {
  return page.evaluate(() => {
    const root = document.documentElement;
    const excess = root.scrollWidth - root.clientWidth;
    const offenders = excess <= 1 ? [] : [...document.querySelectorAll('body *')]
      .filter((element) => {
        if (element.closest('[hidden], dialog:not([open]), nextjs-portal')) return false;
        if (element instanceof SVGElement) return false;
        const rect = element.getBoundingClientRect();
        if (rect.width === 0 || rect.right <= root.clientWidth + 1) return false;
        for (let parent = element.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
          const style = getComputedStyle(parent);
          if (['auto', 'scroll', 'clip', 'hidden'].includes(style.overflowX) &&
              parent.getBoundingClientRect().right <= root.clientWidth + 1) return false;
        }
        return true;
      }).slice(0, 12).map((node) => node.tagName.toLowerCase() + [...node.classList].slice(0, 3).map((item) => '.' + item).join(''));
    return { excess, offenders };
  });
}
async function focusSkip(page, target) {
  await page.keyboard.press('Tab');
  const active = await page.evaluate(() => document.activeElement?.getAttribute('href'));
  assert.equal(active, `#${target}`, 'O primeiro Tab deve alcançar o atalho para o conteúdo');
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => document.activeElement?.id), target, 'Atalho deve transferir o foco ao landmark principal');
}
async function axe(page, name) {
  if (!axePath) return;
  await page.addScriptTag({ path: axePath });
  const audit = await page.evaluate(async () => {
    const data = await window.axe.run({ exclude: [['nextjs-portal']] }, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    });
    return data.violations.map((rule) => ({ id: rule.id, impact: rule.impact,
      nodes: rule.nodes.map((node) => ({ target: node.target, summary: node.failureSummary?.split('\n').at(-1) })) }));
  });
  record('axe', name, audit.length ? 'achados' : 'passou', JSON.stringify(audit));
}
async function capture(page, name) {
  if (!captures) return;
  await mkdir(captures, { recursive: true });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${captures}/${name}.png`, animations: 'disabled' });
}

const index = (await readFile('docs/v25/rotas-componentes.tsv', 'utf8')).trim().split('\n').slice(1)
  .map((line) => line.split('\t')).filter(([kind]) => ['pagina', 'handler'].includes(kind));
async function verifyIndex() {
  const { readdir } = await import('node:fs/promises');
  const dirs = await readdir('src/app', { recursive: true });
  const actual = dirs.filter((file) => /(?:^|\/)(?:page|route)\.(?:ts|tsx)$/.test(file)).map((file) => 'src/app/' + file).sort();
  assert.deepEqual(index.map(([, , , file]) => file).sort(), actual);
  for (const [kind, route, methods, file] of index) {
    if (kind !== 'handler') continue;
    const source = await readFile(file, 'utf8');
    const found = [...source.matchAll(/export\s+(?:async\s+)?(?:function|const)\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b/g)].map((hit) => hit[1]);
    assert.deepEqual([...new Set(found)].sort(), methods.split(',').sort(), `Métodos de ${route}`);
    record('handler', route, 'inventariado', methods);
  }
  record('inventário', 'App Router', 'passou', `${index.filter(([kind]) => kind === 'pagina').length} páginas + ${index.filter(([kind]) => kind === 'handler').length} handlers`);
}

async function browsePublic(context) {
  const page = await screen(context);
  const pages = index.filter(([kind, path]) => kind === 'pagina' && !/^\/(admin|portal)(\/|$)/.test(path));
  await open(page, '/tratamentos');
  const treatments = await page.locator('main a[href^="/tratamentos/"]').evaluateAll((anchors) => [...new Set(anchors.map((a) => a.getAttribute('href')))]);
  const articles = [...(await readFile('src/content/blog/artigos.ts', 'utf8')).matchAll(/slug: '([a-z0-9-]+)'/g)].map((match) => `/blog/${match[1]}`);
  for (const [, pattern] of pages) {
    const paths = pattern.includes('/tratamentos/[') ? treatments : pattern.includes('/blog/[') ? articles : [pattern];
    for (const path of paths) await check(`pública ${path}`, async () => {
      await open(page, path);
      const layout = await overflow(page);
      record('página', pattern, 'renderizou', path);
      assert.ok(layout.excess <= 1, `Overflow em 1024 px: ${layout.excess}px ${layout.offenders.join(' ')}`);
    });
  }
  for (const [path, target] of [['/', 'conteudo'], ['/tratamentos', 'conteudo'], ['/agendamento', 'conteudo']]) {
    await check(`atalho de foco ${path}`, async () => {
      await open(page, path);
      await focusSkip(page, target);
    });
  }
  for (const path of ['/', '/tratamentos', '/agendamento', '/contato']) {
    await open(page, path);
    await axe(page, path);
  }
  await page.close();
}

async function responsive(context) {
  const page = await screen(context);
  for (const [width, height] of [[320, 800], [390, 844], [768, 1024], [1024, 900], [1051, 900], [1151, 900], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    for (const route of ['/', '/agendamento', '/simulador']) await check(`${route} em ${width}px`, async () => {
      await open(page, route);
      const layout = await overflow(page);
      assert.ok(layout.excess <= 1, `Overflow: ${layout.excess}px ${layout.offenders.join(' ')}`);
    });
  }
  await page.close();
}

async function bookingKeyboard(context) {
  const page = await screen(context, { width: 390, height: 844 });
  await check('agendamento · teclado da data ao horário', async () => {
    await open(page, '/agendamento?tratamento=clareamento-dental');
    const next = button(page, 'Continuar');
    await page.waitForLoadState('load');
    await next.press('Enter');
    const calendar = page.getByRole('table', { name: /^Calendário:/ });
    await calendar.waitFor();
    let day = calendar.locator('button[data-date][aria-disabled="false"]').first();
    while (!await day.count() && await button(page, 'Próximo mês').isEnabled()) {
      const previous = await calendar.getAttribute('aria-label');
      await button(page, 'Próximo mês').press('Enter');
      await page.waitForFunction((value) => {
        const current = document.querySelector('.agenda-days')?.getAttribute('aria-label');
        return current && current !== value;
      }, previous);
      day = calendar.locator('button[data-date][aria-disabled="false"]').first();
    }
    const selected = await day.getAttribute('data-date');
    await day.focus(); await page.keyboard.press('ArrowRight');
    assert.notEqual(await page.evaluate(() => document.activeElement?.dataset.date), selected);
    await page.keyboard.press('ArrowLeft');
    assert.equal(await page.evaluate(() => document.activeElement?.dataset.date), selected);
    await page.keyboard.press('Enter');
    await next.press('Enter');
    await page.locator('.agenda-slot-grid button:not([disabled])').first().waitFor();
  });
  await page.close();
}

async function mobileMenu(context) {
  const page = await screen(context, { width: 390, height: 844 });
  await check('menu móvel por teclado e retorno de foco', async () => {
    await open(page, '/');
    await page.waitForLoadState('load');
    const opener = button(page, 'Abrir menu');
    await opener.focus(); await page.keyboard.press('Enter');
    await page.getByRole('dialog', { name: 'Menu de navegação' }).waitFor();
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('aria-label')), 'Fechar menu');
    await page.keyboard.press('Escape');
    await page.getByRole('dialog', { name: 'Menu de navegação' }).waitFor({ state: 'hidden' });
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('aria-label')), 'Abrir menu');
  });
  await page.close();
}

async function media(context) {
  const page = await screen(context, { width: 1440, height: 900 });
  await check('simulador: imagem de teste, máscara local e interação offline', async () => {
    const outgoing = [];
    const writes = [];
    page.on('request', (request) => {
      try { if (new URL(request.url()).origin !== origin.origin && /^https?:/.test(request.url())) outgoing.push('externa'); }
      catch { /* URLs internas ao navegador ficam fora do tráfego HTTP. */ }
      if (['POST', 'PUT', 'PATCH'].includes(request.method())) writes.push(request.method());
    });
    await open(page, '/simulador');
    const divider = label(page, 'Divisor entre original e simulação');
    await divider.waitFor({ timeout: 45000 });
    assert.ok(await page.locator('.whitening-result').isVisible(), 'A camada da máscara deve renderizar');
    const fixture = await readFile('public/images/icon-simulador-exemplo.webp');
    await label(page, 'Fotografia para simular').setInputFiles({ name: 'sorriso-ficticio.webp', mimeType: 'image/webp', buffer: fixture });
    await page.getByRole('status').filter({ hasText: 'Fotografia pronta para comparar.' }).waitFor({ timeout: 45000 });
    await context.setOffline(true);
    try {
      await button(page, 'Tom BL1').click();
      assert.equal(await button(page, 'Tom BL1').getAttribute('aria-pressed'), 'true');
      await divider.press('ArrowRight');
      assert.notEqual(await divider.inputValue(), '50');
    } finally { await context.setOffline(false); }
    assert.equal(writes.length, 0, 'O arquivo da simulação deve permanecer no navegador');
    assert.equal(outgoing.length, 0, 'Recursos do simulador devem permanecer na mesma origem');
  });
  await check('molar: fallback por movimento reduzido e retomada interativa', async () => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page, '/molar-3d');
    const viewport = page.locator('.molar-viewport');
    assert.equal(await viewport.getAttribute('data-state'), 'static');
    await page.locator('picture.tooth-display:not(.molar-still-hidden) img').waitFor();
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await viewport.scrollIntoViewIfNeeded();
    await page.locator('[aria-label^="Molar 3D. Arraste"]').waitFor({ timeout: 30000 });
    await page.locator('[aria-label^="Molar 3D. Arraste"]').press('ArrowLeft');
  });
  await check('molar: fallback com WebGL indisponível', async () => {
    const fallback = await context.newPage();
    try {
      await fallback.emulateMedia({ reducedMotion: 'no-preference' });
      await fallback.addInitScript(() => {
        const getContext = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (kind, options) {
          return kind.startsWith('webgl') ? null : getContext.call(this, kind, options);
        };
      });
      await open(fallback, '/molar-3d');
      await fallback.locator('.molar-viewport[data-state="static"], .molar-viewport[data-state="unavailable"]').waitFor();
      await fallback.locator('picture.tooth-display:not(.molar-still-hidden) img').waitFor();
    } finally { await fallback.close(); }
  });
  await page.close();
}

function qa() {
  const installations = {
    'supabase_db_icon-v2511-homologacao': '28:20261211000200',
    'supabase_db_icon-v2581-homologacao': '29:20261211000300',
  };
  assert.ok(Object.hasOwn(installations, container), 'Use a clínica fictícia A');
  assert.equal(sql("select count(*) || ':' || max(version) from supabase_migrations.schema_migrations"), installations[container]);
  return localSupabase();
}
function totp(secret) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let accumulator = 0;
  let bits = 0;
  const bytes = [];
  for (const letter of secret.replace(/=+$/, '')) {
    accumulator = (accumulator << 5) | alphabet.indexOf(letter);
    bits += 5;
    if (bits >= 8) { bits -= 8; bytes.push((accumulator >> bits) & 255); }
  }
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const digest = createHmac('sha1', Buffer.from(bytes)).update(counter).digest();
  return String((digest.readUInt32BE(digest.at(-1) & 15) & 0x7fffffff) % 1000000).padStart(6, '0');
}
function claims(token) { return JSON.parse(Buffer.from(token.split('.')[1], 'base64url')).aal; }
async function signIn(auth, account) {
  const client = createClient(auth.url, auth.publishable, {
    auth: { persistSession: false, autoRefreshToken: false }, db: { schema: 'booking_api' },
  });
  const login = await client.auth.signInWithPassword({ email: account.email, password: account.password });
  assert.ok(!login.error, 'Auth fictício disponível');
  assert.equal(claims(login.data.session.access_token), 'aal1');
  return { client, session: login.data.session };
}
async function elevate(client) {
  const enrolled = await client.auth.mfa.enroll({ factorType: 'totp' });
  assert.ok(!enrolled.error, 'Fator fictício configurado');
  const remaining = 30000 - Date.now() % 30000;
  if (remaining < 4500) await new Promise((resolve) => setTimeout(resolve, remaining + 200));
  const mfa = await client.auth.mfa.challengeAndVerify({ factorId: enrolled.data.id, code: totp(enrolled.data.totp.secret) });
  assert.ok(!mfa.error, 'Segundo fator fictício válido');
  assert.equal(claims(mfa.data.access_token), 'aal2');
  return mfa.data;
}
async function cookies(context, group, session) {
  const portal = group === 'patient';
  await context.addCookies(Object.entries({ access: session.access_token, refresh: session.refresh_token }).map(([name, value]) => ({
    name: `icon_${group}_${name}`, value, domain: origin.hostname, path: portal ? '/portal' : '/', httpOnly: true,
    sameSite: portal ? 'Strict' : 'Lax',
  })));
}
const operationalGrants = ['portal.identity', 'portal.requests', 'portal.publish', 'plans.read', 'budgets.read', 'procedures.write',
  'crm.read', 'crm.write', 'crm.campaign', 'crm.values', 'bi.read', 'bi.financial', 'bi.operations', 'bi.commercial', 'bi.inventory', 'bi.lab',
  'intelligence.read'];
async function admin(auth, role, grants = [], options = {}) {
  const account = await makeAccount(auth, role);
  if (grants.length || options.professional) {
    sql(`update booking.admin_users set permissions=(select array_agg(distinct permission) from unnest(permissions||array[${grants.map((grant) => `'${grant}'`).join(',')}]::text[]) permission)
      ${options.professional ? `, professional_id='${options.professional}'` : ''} where user_id='${account.id}'`);
  }
  const { client, session } = await signIn(auth, account);
  const context = await browser.newContext({ locale: 'pt-BR', reducedMotion: 'reduce', ...options.browser });
  const challenge = await browser.newContext({ locale: 'pt-BR' });
  await cookies(challenge, 'admin', session);
  await cookies(context, 'admin', await elevate(client));
  return { context, client, challenge };
}
function clinicalRefs() {
  const reference = sql(`select jsonb_build_object('patient',r.patient_id,'visit',r.appointment_id,'professional',r.professional_id,'plan',t.id,'certificate',d.id)
    from booking.clinical_records r join booking.patients p on p.id=r.patient_id
    join booking.treatment_plans t on t.record_id=r.id join booking.clinical_documents d on d.record_id=r.id
    where p.full_name like 'Paciente Fictício Jornada %' and d.kind='certificate' and d.state='final'
    order by d.created_at desc limit 1`);
  assert.ok(reference, 'Amostra fictícia da jornada com prontuário, plano e atestado');
  return JSON.parse(reference);
}
async function patientPortal(auth, owner) {
  const account = { email: `ux-${randomUUID()}@example.invalid`, password: randomBytes(24).toString('hex') + 'A!' };
  const response = await auth.privileged.auth.admin.createUser({ ...account, email_confirm: true });
  assert.ok(!response.error, 'Conta de paciente fictícia provisionada');
  const patient = randomUUID();
  sql(`insert into booking.patients(id,full_name,phone) values('${patient}','Paciente fictício V25.6','+5510000002560')`);
  const code = randomBytes(32).toString('hex');
  const issued = await owner.rpc('portal_staff_write', { p_key: randomUUID(), p_data: {
    op: 'issue', patient, account: response.data.user.id, code, validated: true, reason: 'Validação fictícia de interface',
  } });
  assert.ok(!issued.error, 'Convite vinculado à amostra fictícia');
  const { client, session } = await signIn(auth, account);
  const pending = await browser.newContext({ locale: 'pt-BR' });
  await cookies(pending, 'patient', session);
  const elevated = await elevate(client);
  const invitation = await browser.newContext({ locale: 'pt-BR' });
  await cookies(invitation, 'patient', elevated);
  const page = await screen(invitation);
  await check('Portal · tela de convite', async () => {
    await open(page, '/portal/convite');
    record('página', '/portal/[view]', 'renderizou', '/portal/convite');
  });
  await invitation.close();
  const claimed = await client.rpc('portal_claim', { p_code: code });
  assert.equal(claimed.data, true, 'Convite fictício resgatado');
  const context = await browser.newContext({ locale: 'pt-BR', reducedMotion: 'reduce' });
  await cookies(context, 'patient', elevated);
  return { context, pending };
}
async function monthly(page) {
  await open(page, '/admin/agenda');
  await button(page, 'Mês').click();
  const month = page.getByRole('region', { name: 'Calendário mensal da agenda' });
  await month.waitFor();
  await check('Agenda mensal · indicador de foco dentro da célula', async () => {
    await month.focus(); await page.keyboard.press('Tab');
    const focus = await month.evaluate((region) => {
      const active = document.activeElement;
      const style = getComputedStyle(active);
      return region.contains(active) && active.tagName === 'BUTTON' && active.matches(':focus-visible') &&
        style.outlineStyle !== 'none' && Number.parseFloat(style.outlineOffset) < 0;
    });
    assert.ok(focus, 'A primeira célula precisa apresentar indicador que o contêiner rolável não recorte');
  });
  await check('Agenda mensal · foco no dia aberto pelo teclado', async () => {
    const cell = month.locator('button[aria-current="date"]');
    await cell.focus(); await page.keyboard.press('Enter');
    const day = page.getByRole('region', { name: 'Grade de horários da agenda' });
    await day.waitFor();
    const dayView = button(page, 'Dia');
    assert.equal(await dayView.getAttribute('aria-pressed'), 'true');
    assert.ok(await dayView.evaluate((node) => document.activeElement === node), 'Ao abrir um dia pela grade mensal, o foco deve acompanhar a mudança');
  });
}
async function odontogram(page, reference, client) {
  const draft = await client.rpc('admin_clinical_write', { p_patient: reference.patient, p_key: randomUUID(), p_data: {
    op: 'create', appointment: null, content: { complaint: 'Validação fictícia V25.6', history: '', assessment: '', diagnoses: '', procedures: '', evolution: '', observations: '' },
  } });
  assert.ok(!draft.error, 'Amostra fictícia de evolução em rascunho');
  await open(page, '/admin/prontuarios/' + reference.patient);
  await button(page, 'Odontograma').click();
  for (const [type, count] of [['Permanente', 32], ['Decídua', 20], ['Mista', 52]]) await check(`Odontograma ${type}`, async () => {
    await button(page, type).focus(); await page.keyboard.press('Enter');
    assert.equal(await page.locator('.adm-tooth').count(), count);
    const tooth = page.locator('.adm-tooth').first();
    await tooth.focus(); await page.keyboard.press('Enter');
    assert.equal(await tooth.getAttribute('aria-pressed'), 'true');
    await page.getByRole('heading', { name: /^Histórico do dente / }).waitFor();
  });
  await check('Odontograma · superfícies gráfica e textual sincronizadas', async () => {
    await button(page, /^Dente 16(?:,|$)/).click();
    const map = page.getByRole('group', { name: 'Mapa de superfícies do dente 16' });
    const surface = button(map, /^Oclusal(?:,|$)/);
    await surface.press('Enter');
    assert.equal(await surface.getAttribute('aria-pressed'), 'true');
    assert.ok(await label(page, 'Oclusal').isChecked(), 'A seleção no mapa deve coincidir com o formulário');
    await label(page, 'Oclusal').uncheck();
    assert.equal(await surface.getAttribute('aria-pressed'), 'false');
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await check('Odontograma misto em 390 px', async () => {
    const layout = await overflow(page);
    assert.ok(layout.excess <= 1, `Overflow: ${layout.excess}px ${layout.offenders.join(' ')}`);
  });
  await page.setViewportSize({ width: 1024, height: 900 });
}
async function certificate(page, reference) {
  await open(page, '/admin/documentos-clinicos/' + reference.certificate);
  const preview = page.getByRole('article', { name: 'Prévia de impressão' });
  await preview.waitFor();
  for (const theme of ['claro', 'escuro']) {
    if (theme === 'escuro') await button(page, 'Ativar tema escuro').click();
    await check(`Atestado · contraste em tema ${theme}`, async () => {
      const contrast = await preview.evaluate((node) => {
        const luminance = (color) => color.match(/[\d.]+/g).slice(0, 3).map(Number).map((value) => {
          const component = value / 255;
          return component <= .04045 ? component / 12.92 : ((component + .055) / 1.055) ** 2.4;
        }).reduce((total, value, i) => total + value * [.2126, .7152, .0722][i], 0);
        const back = luminance(getComputedStyle(node).backgroundColor);
        return [...node.querySelectorAll('h2,h3,dt,dd,strong')].map((element) => {
          const fore = luminance(getComputedStyle(element).color);
          return (Math.max(back, fore) + .05) / (Math.min(back, fore) + .05);
        });
      });
      const minimum = Math.min(...contrast);
      assert.ok(minimum >= 4.5, `Contraste mínimo do papel: ${minimum.toFixed(2)}:1`);
      return `${minimum.toFixed(2)}:1`;
    });
    await axe(page, `prévia de atestado ${theme}`);
  }
  await capture(page, '03-atestado-tema-escuro');
}
async function browsePrivate() {
  const auth = qa();
  const owner = await admin(auth, 'administrador', operationalGrants);
  const reference = clinicalRefs();
  const dentist = await admin(auth, 'dentista', ['clinical.read', 'clinical.create', 'plans.read', 'documents.clinical'], { professional: reference.professional });
  const patient = await patientPortal(auth, owner.client);
  const ownerPage = await screen(owner.context);
  const dentistPage = await screen(dentist.context);
  const anonymous = await browser.newContext({ locale: 'pt-BR', reducedMotion: 'reduce' });
  const visitor = await screen(anonymous);
  const variants = new Map([
    ['/admin/crm/[id]', sql('select id from booking.crm_opportunities order by created_at desc limit 1')],
    ['/admin/laboratorio/[id]', sql('select id from booking.lab_orders order by created_at desc limit 1')],
    ['/admin/orcamentos/[id]', sql("select b.id from booking.treatment_budgets b join booking.treatment_budget_versions v on v.budget_id=b.id and v.version=b.version where v.terms ? 'items' order by b.created_at desc limit 1")],
    ['/admin/pacientes/[id]', reference.patient], ['/admin/documentos-clinicos/[id]', reference.certificate],
    ['/admin/planos-de-tratamento/[id]', reference.plan], ['/admin/prontuarios/[id]', reference.patient],
    ['/admin/prontuarios/atendimento/[id]', reference.visit],
  ]);
  const pages = index.filter(([kind, path]) => kind === 'pagina' && /^\/admin(\/|$)/.test(path));
  for (const [, pattern] of pages) await check(`admin ${pattern}`, async () => {
    if (pattern === '/admin/[...module]') {
      const result = await ownerPage.goto(new URL('/admin/modulo-inexistente', origin).href);
      assert.ok([200, 404].includes(result.status()), 'Resposta esperada do App Router');
      await ownerPage.getByRole('heading', { name: 'Página não encontrada' }).waitFor();
      record('página', pattern, 'not-found esperado', `HTTP ${result.status()}`);
      return;
    }
    let page = /^\/admin\/(prontuarios|documentos-clinicos|planos-de-tratamento)/.test(pattern) ? dentistPage : ownerPage;
    if (['/admin/login', '/admin/acesso-negado', '/admin/indisponivel'].includes(pattern)) page = visitor;
    if (pattern === '/admin/mfa') page = await screen(owner.challenge);
    const id = variants.get(pattern);
    assert.ok(!pattern.includes('[id]') || id, 'Fixture fictícia para o parâmetro de rota');
    const path = id ? pattern.replace('[id]', id) : pattern;
    await open(page, path);
    record('página', pattern, 'renderizou');
    const layout = await overflow(page);
    assert.ok(layout.excess <= 1, `Overflow em 1024 px: ${layout.excess}px ${layout.offenders.join(' ')}`);
  });
  await monthly(ownerPage);
  await check('prontuário de homologação', () => odontogram(dentistPage, reference, dentist.client));
  await certificate(dentistPage, reference);
  await open(ownerPage, '/admin');
  await axe(ownerPage, 'Admin em tema claro');
  await button(ownerPage, 'Ativar tema escuro').click();
  await axe(ownerPage, 'Admin em tema escuro');
  await open(ownerPage, '/admin/agenda');
  await axe(ownerPage, 'Agenda Pro');
  await auditPortal(patient, visitor);
}

async function auditPortal(patient, visitor) {
  const patientPage = await screen(patient.context, { width: 390, height: 844 });
  const pending = await screen(patient.pending);
  for (const path of ['/portal/entrar', '/portal/seguranca', '/portal/recuperar', '/portal', '/portal/agenda', '/portal/tratamento',
    '/portal/financeiro', '/portal/documentos', '/portal/comunicacao', '/portal/perfil']) await check(`Portal ${path}`, async () => {
    const page = path === '/portal/seguranca' ? pending : ['/portal/entrar', '/portal/recuperar'].includes(path) ? visitor : patientPage;
    await open(page, path);
    record('página', path === '/portal' ? '/portal' : '/portal/[view]', 'renderizou', path);
    const layout = await overflow(page);
    assert.ok(layout.excess <= 1, `Overflow: ${layout.excess}px ${layout.offenders.join(' ')}`);
  });
  for (const [page, path] of [[visitor, '/portal/entrar'], [patientPage, '/portal/perfil']]) {
    await check(`atalho de foco ${path}`, async () => {
      await open(page, path); await focusSkip(page, 'conteudo-portal');
    });
    await axe(page, path);
  }
  await patientPage.getByRole('heading', { name: 'Preferências de comunicação' }).waitFor();
  await capture(patientPage, '01-portal-foco');
}

async function touchAgenda() {
  const auth = qa();
  const { context, client } = await admin(auth, 'administrador', [], { browser: { hasTouch: true, isMobile: engine !== 'firefox' } });
  const page = await screen(context, { width: 390, height: 844 });
  await check('Agenda Pro · toque em consulta, remarcação e retorno', async () => {
    await open(page, '/admin/agenda');
    await button(page, 'Semana').tap();
    const event = page.locator('.adm-cal-event[data-status="confirmado"]:has(.adm-drag-handle) .adm-event-open').first();
    await event.tap({ timeout: 20000 });
    const drawer = page.getByRole('dialog').filter({ visible: true }).first();
    await drawer.waitFor();
    await button(drawer, 'Remarcar').tap();
    await page.getByRole('heading', { name: 'Remarcar consulta' }).waitFor();
    await button(drawer, 'Fechar painel').tap();
    await drawer.waitFor({ state: 'hidden' });
    const layout = await overflow(page);
    assert.ok(layout.excess <= 1, `Overflow: ${layout.excess}px ${layout.offenders.join(' ')}`);
  });
  await check('Agenda Pro · toque em vaga disponível', async () => {
    const slot = page.locator('.adm-cal-cell button').first();
    await slot.tap({ timeout: 20000 });
    await page.getByRole('dialog', { name: 'Nova consulta' }).waitFor();
    await button(page.getByRole('dialog', { name: 'Nova consulta' }), 'Fechar painel').tap();
  });
  if (engine === 'chromium') await check('Agenda Pro · gesto de arraste por toque', async () => {
    const selection = sql(`with slots as (
      select * from booking.available_slots(booking.online_service('avaliacao-geral'),booking.test_clinic(),
        current_date+1,current_date+20,now(),'${profA}') where extract(minute from starts_at) in (0,30)
    ) select jsonb_build_object('date',a.day,'service',(booking.online_service('avaliacao-geral')).id,
      'time',to_char(a.starts_at at time zone 'America/Sao_Paulo','HH24:MI'),
      'target',to_char(b.starts_at at time zone 'America/Sao_Paulo','HH24:MI'))
      from slots a join slots b on b.day=a.day and lower(b.occupied)>=upper(a.occupied)
        and b.starts_at<=a.starts_at+interval '90 minutes' order by a.starts_at,b.starts_at limit 1`);
    assert.ok(selection, 'Duas vagas fictícias próximas para o gesto');
    const { date, service, time, target } = JSON.parse(selection);
    const created = await client.rpc('admin_agenda_command', { p_key: randomUUID(), p_payload: {
      op: 'create', professionalId: profA, date, time, serviceId: service,
      name: 'Paciente fictício de toque', phone: '+5510000002571',
    } });
    assert.ok(!created.error && created.data?.id, 'Consulta fictícia para o gesto');
    await open(page, `/admin/agenda?data=${date}`);
    await label(page, 'Profissional').selectOption(profA);
    const handle = page.locator(`.adm-cal-event[data-id="${created.data.id}"] .adm-drag-handle`);
    await handle.scrollIntoViewIfNeeded();
    const gesture = await handle.evaluate((node, targetTime) => {
      const scroll = node.closest('.adm-cal-scroll');
      scroll.scrollTop += node.getBoundingClientRect().top - scroll.getBoundingClientRect().top - 130;
      const from = node.getBoundingClientRect();
      const destination = [...node.closest('.adm-cal-track').querySelectorAll('.adm-cal-cell button')]
        .find((element) => element.getAttribute('aria-label')?.endsWith(` às ${targetTime}`));
      if (!destination) return null;
      const bounds = destination.getBoundingClientRect();
      return { x: from.left + from.width / 2, y: from.top + from.height / 2, target: bounds.top + bounds.height / 2 };
    }, target);
    assert.ok(gesture && gesture.y > 0 && gesture.target < 844, 'Origem e destino devem caber na janela móvel');
    const device = await context.newCDPSession(page);
    try {
      const input = (type, y) => device.send('Input.dispatchTouchEvent', { type, touchPoints: y === undefined ? [] : [{ x: gesture.x, y }] });
      await input('touchStart', gesture.y);
      await input('touchMove', (gesture.y + gesture.target) / 2);
      await input('touchMove', gesture.target);
      await input('touchEnd');
      const drawer = page.getByRole('dialog', { name: 'Remarcar consulta' });
      await drawer.waitFor();
      await button(drawer, 'Fechar painel').tap();
    } finally { await device.detach(); }
  });
  await capture(page, '02-agenda-toque');
  await context.close();
}

try {
  if (run('inventory')) await check('índice e métodos HTTP', verifyIndex);
  const publicContext = await browser.newContext({ locale: 'pt-BR', reducedMotion: 'reduce' });
  if (run('public')) { await browsePublic(publicContext); await mobileMenu(publicContext); }
  if (run('layout')) await responsive(publicContext);
  if (run('booking')) await bookingKeyboard(publicContext);
  if (groups.has('controls')) {
    await mobileMenu(publicContext);
    const page = await screen(publicContext, { width: 390, height: 844 });
    for (const path of ['/', '/agendamento']) {
      await check(`atalho de foco ${path}`, async () => {
        await open(page, path);
        await focusSkip(page, 'conteudo');
        await axe(page, path);
      });
    }
    await page.close();
    const owner = await admin(qa(), 'administrador');
    const agenda = await screen(owner.context);
    await monthly(agenda);
    await axe(agenda, 'Agenda Pro');
    await owner.context.close();
    await owner.challenge.close();
  }
  if (run('media')) await media(publicContext);
  if (run('private')) await check('execução do painel e Portal', browsePrivate);
  if (groups.has('portal') && !groups.has('private')) await check('execução independente do Portal', async () => {
    const auth = qa();
    const owner = await admin(auth, 'administrador', operationalGrants);
    const patient = await patientPortal(auth, owner.client);
    await auditPortal(patient, await screen(publicContext));
  });
  if (run('touch')) await touchAgenda();
} finally {
  if (output) await writeFile(output, JSON.stringify({ engine, version: browser.version(), results }, null, 2) + '\n');
  await browser.close();
}
if (results.some((result) => result.status === 'falhou')) process.exitCode = 1;
