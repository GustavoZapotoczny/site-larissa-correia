import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const origin = process.env.BOOKING_TEST_URL ?? 'http://127.0.0.1:3560';
assert.equal(new URL(origin).hostname,'127.0.0.1');
const browser = await chromium.launch({ executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE });
try {
  const page = await browser.newPage({ reducedMotion:'reduce' });
  for (const [path,label,slug,motive] of [
    ['/tratamentos/clareamento-dental','Agendar avaliação','clareamento-dental','clareamento-dental'],
    ['/tratamentos/lentes-de-contato-dental','Agendar avaliação','lentes-de-contato-dental','outros-cuidados'],
    ['/simulador','Quero avaliar meu caso','clareamento-dental','clareamento-dental'],
  ]) {
    const start = await page.goto(origin+path, { waitUntil: 'domcontentloaded' });
    assert.equal(start.status(),200);
    await page.locator('main').getByRole('link',{name:label,exact:true}).first().click();
    await page.waitForURL(origin+'/agendamento?tratamento='+slug);
    await page.getByRole('heading',{name:'Qual é o motivo da avaliação?',exact:true}).waitFor();
    await page.getByText('Ambiente de testes',{exact:true}).waitFor();
    assert.equal(await page.locator('#agenda-motivo').inputValue(),motive);
    if (slug !== motive) await page.getByText(/Motivo selecionado.*Outros cuidados/).waitFor();
    console.log('OK '+path+' preserva o motivo na origem integrada.');
  }
} finally { await browser.close(); }
