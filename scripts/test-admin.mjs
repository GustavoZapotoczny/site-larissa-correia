import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { profA, profB, removeAccount, sql } from './admin-local-fixtures.mjs';
import { otp, sensitive, origin, production, auth, browser, accounts, observed, snapshot, redact, watch, fixture, stateCookie,
  title, loginApi, rpc, state, showMfa, enroll, verify, refreshCapture, checkPlans, checkMonthTotal, logoutRequest, verifyLogoutFaults, axe } from './admin-browser-fixtures.mjs';

import { available, chooseDay, createPayload, futureDay, runCommand, services } from './agenda-browser-actions.mjs';

try {
  const owner = await fixture('administrador');
  const reception = await fixture('recepcao');
  const dentist = await fixture('dentista');
  const finance = await fixture('financeiro');
  const inactive = await fixture('inativo');
  const noProfile = await fixture('sem-perfil');
  const desktop = await browser.newContext({ viewport: { width: 1440, height: 980 }, reducedMotion: 'reduce', timezoneId: 'Asia/Tokyo' });
  const page = await desktop.newPage();
  watch(page);
  await page.goto(origin + '/admin/agenda');
  await page.waitForURL(origin + '/admin/login');
  await state(page, 401);
  await state(page, 401, '/agenda');
  const login = await page.goto(origin + '/admin/login?next=https://example.invalid/');
  assert.match(login.headers()['x-robots-tag'], /noindex/);
  assert.match(login.headers()['cache-control'], /no-store/);
  assert.equal(login.headers()['x-frame-options'], 'DENY');
  await refreshCapture(page, '01-login-desktop');
  await axe(page, '.adm-root', 'login desktop');
  const mobileLogin = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  watch(mobileLogin);
  await mobileLogin.goto(origin + '/admin/login');
  await refreshCapture(mobileLogin, '02-login-mobile');
  await mobileLogin.close();
  await page.goto(origin + '/admin/indisponivel');
  await page.getByRole('alert').filter({ hasText: 'Aguarde alguns instantes' }).waitFor();
  await page.goto(origin + '/admin/login?next=https://example.invalid/');

  await page.getByLabel('E-mail', { exact: true }).fill(owner.email);
  await page.getByLabel('Senha', { exact: true }).fill('senha-ficticia-incorreta');
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await page.getByRole('alert').filter({ hasText: 'E-mail ou senha inválidos.' }).waitFor();
  assert.ok(await page.getByLabel('E-mail', { exact: true }).inputValue() === owner.email, 'O formulário não preservou o campo.');
  assert.equal((await loginApi(page, owner, { Origin: 'http://outro.invalid' })).status(), 403);
  for (const user of [inactive, noProfile]) {
    const response = await loginApi(page, user);
    assert.equal(response.status(), 401);
    assert.equal((await response.json()).mensagem, 'E-mail ou senha inválidos.');
    assert.equal((await desktop.cookies()).filter(({ name }) => name.startsWith('icon_admin_access')).length, 0);
  }
  await showMfa(page, owner, true);
  const firstFactor = stateCookie(await desktop.cookies());
  assert.equal(firstFactor.decoded.aal, 'aal1');
  assert.equal((await rpc('admin_register_access', firstFactor.token.value)).ok, false);
  assert.equal((await rpc('admin_audit_recent', firstFactor.token.value)).ok, false);
  await state(page, 403);
  await state(page, 403, '/agenda');
  await page.goto(origin + '/admin/auditoria');
  await page.waitForURL(origin + '/admin/mfa');
  const beforeEnrollment = await page.request.post(origin + '/api/admin/session/verify', {
    headers: { Origin: origin }, data: { factor: randomUUID(), code: '123456' },
  });
  assert.equal(beforeEnrollment.status(), 403);
  const abandoned = await enroll(page);
  assert.ok(abandoned.factor);
  await page.reload();
  const ownerFactor = await enroll(page, true);
  assert.ok(ownerFactor.factor !== abandoned.factor, 'A matrícula incompleta não foi reiniciada.');
  for (const bad of ['123', otp(ownerFactor.secret, -4)]) {
    const response = await page.request.post(origin + '/api/admin/session/verify', {
      headers: { Origin: origin }, data: { factor: ownerFactor.factor, code: bad },
    });
    assert.equal(response.status(), bad.length === 3 ? 400 : 422);
  }
  await verify(page, ownerFactor.secret);
  const issued = stateCookie(await desktop.cookies());
  assert.equal(issued.decoded.aal, 'aal2');
  assert.ok(page.url().startsWith(origin));
  assert.equal((await (await state(page, 200)).json()).perfil, 'administrador');
  const profileTampered = await page.request.get(origin + '/api/admin/context?perfil=financeiro');
  assert.equal(profileTampered.status(), 400);
  assert.equal((await rpc('admin_register_access', issued.token.value)).status, 200);
  assert.equal(sql(`select count(*) from booking.audit_logs where actor_id='${owner.id}' and action='admin.access' and outcome='permitido';`), '1');
  console.log('OK login válido/inválido, CSRF, inativos, sem perfil, redirecionamento local, AAL1, matrícula reiniciada e AAL2 com auditoria real');

  await refreshCapture(page, '04-visao-clara');
  await axe(page, '.adm-root', 'visão executiva clara');
  await page.getByRole('button', { name: 'Ativar tema escuro' }).click();
  await page.reload();
  assert.equal(await page.locator('.adm-shell').getAttribute('data-theme'), 'escuro');
  await refreshCapture(page, '05-visao-escura');
  await axe(page, '.adm-root', 'visão executiva escura');
  await page.getByRole('button', { name: 'Ativar tema claro' }).click();
  const notify = page.getByRole('button', { name: 'Notificações, 2 não lidas' });
  await notify.and(page.locator('button:enabled')).waitFor();
  await notify.focus();
  await page.keyboard.press('Enter');
  const drawer = page.getByRole('dialog', { name: 'Notificações' });
  await drawer.waitFor();
  await drawer.getByRole('button', { name: 'Marcar como lida' }).first().click();
  await page.keyboard.press('Escape');
  await drawer.waitFor({ state: 'hidden' });
  assert.ok(await page.getByRole('button', { name: 'Notificações, 1 não lidas' }).evaluate((item) => document.activeElement === item));

  await page.goto(origin + '/admin/agenda');
  await title(page, 'Agenda Pro').waitFor();
  const week = page.getByRole('region', { name: 'Grade de horários da agenda' });
  await week.waitFor();
  const testName = 'Pessoa Fictícia Série ' + randomUUID().slice(0, 5);
  const testDate = await futureDay(page, async (day) => (await available(page, day, services.long)).includes('14:00'));
  await runCommand(page, createPayload(testDate, '14:00', services.long, testName));
  await chooseDay(page, testDate);
  await page.getByRole('button', { name: 'Semana', exact: true }).click();
  await page.getByLabel('Profissional', { exact: true }).selectOption(profA);
  await week.locator('.adm-cal-day').nth(4).waitFor();
  await refreshCapture(page, '06-agenda-semanal');
  await axe(page, '.adm-root', 'Agenda Pro semanal');
  const event = week.getByRole('button', { name: new RegExp(testName + ', Confirmado') });
  await event.waitFor();
  const eventBox = await event.boundingBox();
  const slotBox = await week.locator('.adm-cal-cell').first().boundingBox();
  assert.ok(eventBox && slotBox && Math.abs(eventBox.height / slotBox.height - 3) < .11);
  await event.focus();
  await page.keyboard.press('Enter');
  const detail = page.getByRole('dialog', { name: testName });
  await detail.waitFor();
  await page.keyboard.press('Escape');
  await detail.waitFor({ state: 'hidden' });
  assert.ok(await event.evaluate((item) => document.activeElement === item));
  await page.getByRole('button', { name: 'Dia', exact: true }).click();
  const metricText = () => page.locator('.adm-metrics dd').allInnerTexts();
  await week.waitFor();
  const firstMetrics = await metricText();
  await page.getByLabel('Profissional', { exact: true }).selectOption('');
  await week.locator('.adm-cal-day').nth(1).waitFor();
  const combinedMetrics = await metricText();
  assert.ok(Number(combinedMetrics[0]) >= Number(firstMetrics[0]));
  await refreshCapture(page, '07-agenda-diaria');
  await page.getByRole('button', { name: 'Mês', exact: true }).click();
  const month = page.getByRole('region', { name: 'Calendário mensal da agenda' });
  await month.waitFor();
  assert.ok(await month.getByRole('button').count() >= 28);
  await checkMonthTotal(month);
  await page.getByLabel('Profissional', { exact: true }).selectOption(profB);
  await checkMonthTotal(month);
  await page.getByLabel('Profissional', { exact: true }).selectOption('');
  await page.getByLabel('Buscar na agenda').fill(testName);
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  await checkMonthTotal(month);
  assert.deepEqual(await metricText(), combinedMetrics);
  await page.getByRole('button', { name: 'Limpar', exact: true }).click();
  await month.waitFor();
  const originalMonth = await page.locator('.adm-period').innerText();
  for (let index = 0; index < 12; index++) await page.getByRole('button', { name: 'Próximo período' }).click();
  assert.notEqual(await page.locator('.adm-period').innerText(), originalMonth);
  await month.waitFor();
  await checkMonthTotal(month);
  await page.getByRole('button', { name: 'Hoje' }).click();
  await refreshCapture(page, '08-agenda-mensal');
  await page.getByRole('button', { name: 'Semana', exact: true }).click();
  await week.locator('.adm-cal-day').nth(9).waitFor();
  await refreshCapture(page, '09-multiprofissional');
  await page.getByLabel('Profissional', { exact: true }).selectOption(profA);
  await page.getByLabel('Intervalo da grade').selectOption('15');
  await week.locator('.adm-cal-hours span').nth(39).waitFor();
  await page.getByLabel('Intervalo da grade').selectOption('60');
  await week.locator('.adm-cal-hours span').nth(9).waitFor();
  await page.getByLabel('Intervalo da grade').selectOption('30');
  const before = await page.locator('.adm-period').innerText();
  await page.getByRole('button', { name: 'Próximo período' }).click();
  assert.notEqual(await page.locator('.adm-period').innerText(), before);
  await page.getByRole('button', { name: 'Hoje' }).click();
  assert.equal(await page.locator('.adm-period').innerText(), before);
  await page.getByLabel('Buscar na agenda').fill('termo inexistente');
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  await page.getByText('Nenhum resultado', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Limpar', exact: true }).click();
  await refreshCapture(page, '09-menu-expandido');
  await page.getByRole('button', { name: 'Recolher menu' }).click();
  await page.reload();
  assert.equal(await page.locator('.adm-shell').getAttribute('data-collapsed'), 'true');
  await refreshCapture(page, '10-menu-recolhido');
  await page.getByRole('button', { name: 'Expandir menu' }).click();
  await page.setViewportSize({ width: 1440, height: 1520 });
  await refreshCapture(page, '10-menu-completo');
  await page.setViewportSize({ width: 1440, height: 680 });
  const sidebar = page.locator('#admin-sidebar');
  await sidebar.getByRole('link', { name: 'Auditoria', exact: true }).scrollIntoViewIfNeeded();
  assert.ok(await sidebar.evaluate((element) => element.scrollTop > 0 && scrollY === 0));
  await snapshot(page, '11-menu-sistema');
  await page.setViewportSize({ width: 1440, height: 980 });
  console.log('OK temas persistentes, notificações, foco/Escape, menu persistente e Agenda Pro com visualizações, proporções, busca e intervalos');

  await page.goto(origin + '/admin/pacientes');
  await page.getByText('Disponível em uma próxima etapa').waitFor();
  await refreshCapture(page, '15-modulo-planejado');
  await page.goto(origin + '/admin/configuracoes');
  await title(page, 'Configurações').waitFor();
  await snapshot(page, '16-configuracoes', [page.locator('[data-account-email]')]);
  await page.goto(origin + '/admin/auditoria');
  await page.getByRole('table', { name: 'Operações da agenda' }).waitFor();
  await page.getByLabel('Tipo de evento').selectOption('acesso');
  await page.getByRole('button', { name: 'Filtrar', exact: true }).click();
  await page.getByRole('table', { name: 'Acessos administrativos' }).waitFor();
  await page.getByText('Acesso administrativo', { exact: true }).first().waitFor();
  await snapshot(page, '24-auditoria', [page.locator('.adm-table tbody td:nth-child(3), .adm-table tbody td:nth-child(5)')]);

  await checkPlans(page, true, true);
  sql(`update booking.admin_users set permissions=array_remove(permissions,'admin.plan.support') where user_id='${owner.id}';`);
  await page.goto(origin + '/admin/laboratorio');
  await title(page, 'Acesso negado').waitFor();
  await refreshCapture(page, '23-acesso-negado');
  sql(`update booking.admin_users set permissions=permissions || array['admin.plan.support'] where user_id='${owner.id}';`);
  assert.equal((await (await state(page, 200)).json()).perfil, 'administrador');
  for (const [user, roleLabel, shot] of [
    [reception, 'Recepção', '11-perfil-recepcao'],
    [dentist, 'Dentista', '12-perfil-dentista'],
    [finance, 'Financeiro', '13-perfil-financeiro'],
  ]) {
    const client = await browser.newContext({ viewport: { width: 1440, height: 980 }, reducedMotion: 'reduce' });
    const scoped = await client.newPage();
    watch(scoped);
    await showMfa(scoped, user);
    const enrollment = await enroll(scoped);
    await verify(scoped, enrollment.secret);
    await scoped.locator('.adm-profile summary').getByText(roleLabel, { exact: true }).waitFor();
    await refreshCapture(scoped, shot);
    const nav = scoped.locator('#admin-sidebar');
    await checkPlans(scoped, user.profile === 'dentista');
    await scoped.goto(origin + '/admin');
    await title(scoped, 'Visão executiva').waitFor();
    if (user.profile === 'financeiro') {
      assert.equal(await nav.getByRole('link', { name: 'Agenda', exact: true }).count(), 0);
      assert.equal(await nav.getByRole('link', { name: 'Prontuários', exact: true }).count(), 0);
      await state(scoped, 403, '/agenda');
      const financeNotice = scoped.getByRole('button', { name: 'Notificações, 0 não lidas' });
      await financeNotice.and(scoped.locator('button:enabled')).waitFor();
      await financeNotice.click();
      const emptyNotices = scoped.getByRole('dialog', { name: 'Notificações' });
      await emptyNotices.waitFor();
      await emptyNotices.getByText('Nenhuma notificação', { exact: true }).waitFor();
      await scoped.keyboard.press('Escape');
      await scoped.goto(origin + '/admin/financeiro/contas-a-pagar');
      await title(scoped, 'Contas a pagar').waitFor();
      await scoped.goto(origin + '/admin/agenda');
      await title(scoped, 'Acesso negado').waitFor();
    } else {
      assert.equal(await nav.getByRole('link', { name: 'Contas a pagar', exact: true }).count(), 0);
      await state(scoped, 200, '/agenda');
      if (user.profile === 'dentista') {
        const part = await (await state(scoped, 200, '/agenda?profissional=' + profA)).json();
        assert.ok(part.events.every(({ professionalId }) => professionalId === profA));
        assert.equal(part.professionals.length, 1);
        await state(scoped, 403, '/agenda?profissional=' + profB);
        await state(scoped, 400, '/agenda?profissional=identificador-invalido');
        const { token } = stateCookie(await client.cookies());
        const changed = await fetch(auth.url + '/auth/v1/user', {
          method: 'PUT', headers: { apikey: auth.publishable, Authorization: 'Bearer ' + token.value, 'Content-Type': 'application/json' },
          body: JSON.stringify({ data: { role: 'administrador', profissionalId: profB } }),
        });
        assert.equal(changed.status, 200);
        assert.equal((await (await state(scoped, 200)).json()).perfil, 'dentista');
        await state(scoped, 403, '/agenda?profissional=' + profB);
      }
      await scoped.goto(origin + '/admin/financeiro/contas-a-pagar');
      await title(scoped, 'Acesso negado').waitFor();
    }
    const scopedToken = stateCookie(await client.cookies()).token.value;
    assert.equal((await rpc('admin_audit_recent', scopedToken)).ok, false);
    await scoped.goto(origin + '/admin/auditoria');
    await title(scoped, 'Acesso negado').waitFor();
    if (user.profile === 'recepcao') {
      sql(`update booking.admin_users set active=false where user_id='${user.id}';`);
      await state(scoped, 403);
    }
    await client.close();
  }
  console.log('OK quatro perfis reais; controles por rota, API, profissional e papel; user_metadata não elevou permissões');

  for (const width of [360, 390, 430, 768, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(() => localStorage.removeItem('icon_admin_agenda_view'));
    await page.goto(origin + '/admin/agenda');
    await title(page, 'Agenda Pro').waitFor();
    const view = page.getByRole('button', { name: width <= 430 ? 'Dia' : 'Semana', exact: true, pressed: true });
    await view.waitFor();
    const viewport = await page.evaluate(() => ({
      width: document.documentElement.scrollWidth,
      reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
    }));
    const overflow = viewport.width > width ? await page.evaluate(() =>
      Array.from(document.querySelectorAll('.adm-root, .adm-root *'))
        .filter((node) => node.getBoundingClientRect().right > innerWidth && !node.closest('.adm-cal-scroll, .adm-month-scroll'))
        .map((node) => [node.tagName, node.getAttribute('class'), Math.round(node.getBoundingClientRect().right)]),
    ) : [];
    assert.deepEqual(viewport, { width, reduced: true }, JSON.stringify(overflow));
    const gridTop = await page.locator('.adm-cal-scroll').evaluate((item) => Math.round(item.getBoundingClientRect().top + scrollY));
    if (width <= 430) await refreshCapture(page, { 360: '18-agenda-360', 390: '19-agenda-390', 430: '20-agenda-430' }[width]);
    if (width === 390) {
      await page.getByText('Filtros', { exact: true }).click();
      await page.getByLabel('Buscar na agenda').waitFor();
      await refreshCapture(page, '21-filtros-mobile');
      await page.getByText('Filtros', { exact: true }).click();
      const trackWithAdjacentSlots = page.locator('.adm-cal-track').filter({
        has: page.locator('.adm-cal-cell button[tabindex="-1"]'),
      }).first();
      const free = trackWithAdjacentSlots.locator('.adm-cal-cell button[tabindex="0"]');
      await free.focus();
      await page.keyboard.press('ArrowDown');
      assert.equal(await free.evaluate((item) => item === document.activeElement), false);
      await page.keyboard.press('Enter');
      await page.getByRole('dialog').waitFor();
      await page.keyboard.press('Escape');
      await page.getByRole('dialog').waitFor({ state: 'hidden' });
      const appointment = page.locator('.adm-cal-event').first();
      if (await appointment.count()) await appointment.click();
      else await page.keyboard.press('Enter');
      await page.getByRole('dialog').waitFor();
      await snapshot(page, '22-painel-mobile');
      await page.keyboard.press('Escape');
      const mobileMenu = page.getByRole('button', { name: 'Abrir menu' });
      await mobileMenu.click();
      const mobileDrawer = page.getByRole('dialog', { name: 'Menu administrativo' });
      await mobileDrawer.waitFor();
      await page.keyboard.press('Escape');
      await mobileDrawer.waitFor({ state: 'hidden' });
      assert.ok(await mobileMenu.evaluate((item) => document.activeElement === item));
      await page.getByRole('button', { name: 'Semana', exact: true }).click();
      await page.reload();
      await page.getByRole('button', { name: 'Semana', exact: true, pressed: true }).waitFor();
    }
    console.log('OK largura ' + width + ' px, movimento reduzido, grade em ' + gridTop + ' px');
  }
  await page.setViewportSize({ width: 1440, height: 980 });

  for (const role of ['anon', 'authenticated', 'service_role']) {
    const grants = sql(`select has_table_privilege('${role}','booking.admin_users','UPDATE')::text
      || ':' || has_table_privilege('${role}','booking.patients','SELECT')::text
      || ':' || has_table_privilege('${role}','booking.audit_logs','SELECT')::text;`);
    assert.equal(grants, 'false:false:false');
  }
  const exposed = sql(`select has_function_privilege('anon','booking_api.admin_context()','EXECUTE')::text
    || ':' || has_function_privilege('authenticated','booking_api.admin_context()','EXECUTE')::text
    || ':' || has_function_privilege('service_role','booking_api.admin_context()','EXECUTE')::text;`);
  assert.equal(exposed, 'false:true:false');
  const anonymous = await fetch(auth.url + '/rest/v1/rpc/admin_context', {
    method: 'POST', headers: { apikey: auth.publishable, 'Content-Profile': 'booking_api', 'Content-Type': 'application/json' }, body: '{}',
  });
  assert.equal(anonymous.ok, false);
  console.log('OK RLS e grants privados, RPC administrativo restrito, captura de auditoria por sessão e AAL2 obrigatório');

  const originalCookies = await desktop.cookies();
  const jwtHeader = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const claims = { ...issued.decoded, iat: now - 900, exp: now - 180 };
  const signed = jwtHeader + '.' + Buffer.from(JSON.stringify(claims)).toString('base64url');
  const expired = signed + '.' + createHmac('sha256', process.env.JWT_SECRET).update(signed).digest('base64url');
  sensitive.push(expired);
  await desktop.addCookies([originalCookies.find((c) => c.name === issued.token.name) &&
    { ...issued.token, value: expired }].filter(Boolean));
  await state(page, 401);
  await page.goto(origin + '/admin/agenda');
  await page.waitForURL(origin + '/admin/login?sessao=expirada');
  await page.getByText('Sua sessão terminou. Entre novamente para continuar.').waitFor();
  const expiredLogout = await logoutRequest(page);
  assert.ok(['encerrada', 'local'].includes(expiredLogout.estado));
  await desktop.addCookies(originalCookies);
  await verifyLogoutFaults(page, originalCookies);

  const beforeLogout = stateCookie(await desktop.cookies());
  await page.goto(origin + '/admin');
  await page.locator('.adm-profile summary').click();
  await page.getByRole('button', { name: 'Sair da sessão' }).click();
  await page.waitForURL(origin + '/admin/login?sessao=revogada');
  await page.getByText('Sessão encerrada neste navegador e revogada no servidor.').waitFor();
  await refreshCapture(page, '25-logout');
  await state(page, 401);
  assert.deepEqual(await logoutRequest(page), { estado: 'encerrada', destino: '/admin/login?sessao=encerrada' });
  assert.equal(sql(`select count(*) from auth.sessions where id='${beforeLogout.decoded.session_id}';`), '0');
  await desktop.addCookies(originalCookies);
  assert.ok([401, 403].includes((await page.request.get(origin + '/api/admin/context')).status()));
  await desktop.clearCookies();
  await showMfa(page, owner);
  await page.getByRole('button', { name: 'Verificar código' }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Configurar autenticador' }).count(), 0);
  await state(page, 403);
  console.log('OK expiração, logout com revogação no Auth e novo login com fator já cadastrado');

  await page.goto(origin + '/');
  await page.locator('.hero h1').waitFor();
  assert.equal(await page.getByRole('link', { name: 'ICON Management', exact: true }).count(), 0);
  await snapshot(page, '27-home-preservada', [page.locator('.footer-legal')]);
  await page.goto(origin + '/agendamento?tratamento=clareamento-dental');
  await page.locator('.agenda-form').waitFor();
  assert.equal(await page.locator('#agenda-motivo').inputValue(), 'clareamento-dental');
  await snapshot(page, '28-agendamento-publico-preservado', [page.locator('.footer-legal')]);
  const prod = await page.goto(production + '/admin/login');
  assert.equal(prod.status(), 404);
  assert.match(prod.headers()['x-robots-tag'] ?? '', /noindex/);
  assert.equal((await page.request.get(production + '/api/admin/context')).status(), 404);
  const closedBooking = await page.goto(production + '/agendamento?tratamento=clareamento-dental');
  assert.equal(closedBooking.status(), 200);
  await page.getByText('O envio online está indisponível.', { exact: true }).waitFor();
  assert.equal((await page.request.post(production + '/api/agendamento/solicitacoes', { data: {} })).status(), 503);
  await snapshot(page, '26-producao-bloqueada', [page.locator('.footer-legal')]);
  await page.goto(production + '/admin');
  await refreshCapture(page, '21-admin-indisponivel-producao');
  console.log('OK Home e agendamento público preservados, administração 404 e agendamento 503 na build de produção');
  assert.deepEqual(observed, [], 'Erros inesperados no navegador.');
  console.log('OK sem erros inesperados de JavaScript ou console');
} catch (error) {
  console.error(redact(error?.stack ?? error));
  process.exitCode = 1;
} finally {
  await browser.close();
  for (const account of accounts.reverse()) await removeAccount(auth, account);
}
