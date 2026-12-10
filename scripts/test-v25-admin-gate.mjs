import assert from 'node:assert/strict';
import { auth,browser,fixture,loginApi,origin } from './admin-browser-fixtures.mjs';
import { assertDisposableBrowserTarget,removeAccount } from './admin-local-fixtures.mjs';

assertDisposableBrowserTarget(2511);
const users=[];
try {
  const page=await browser.newPage();
  for(const profile of ['sem-perfil','inativo']){
    const user=await fixture(profile);
    users.push(user);
    const response=await loginApi(page,user);
    assert.equal(response.status(),401);
    assert.equal((await response.json()).mensagem,'E-mail ou senha inválidos.');
  }
  assert.ok((await page.context().cookies()).every(({name})=>!name.startsWith('icon_admin_')));
  const agenda=await page.request.get(origin+'/api/admin/agenda');
  assert.equal(agenda.status(),401);
  assert.match(agenda.headers()['cache-control'],/no-store/);
  console.log('OK conta sem concessões e conta inativa recusadas, sem cookies administrativos nem acesso à Agenda.');
} finally {
  await browser.close();
  for(const user of users) await removeAccount(auth,user);
}
