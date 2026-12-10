import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const origin=process.env.BOOKING_TEST_URL ?? 'http://127.0.0.1:3611';
assert.equal(new URL(origin).hostname,'127.0.0.1');
const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
async function visit(page,path){
  const response=await page.goto(origin+path,{waitUntil:'domcontentloaded',timeout:35000});
  assert.equal(response.status(),200,path);
  await page.locator('h1').first().waitFor();
  assert.ok((await page.title()).length>0);
}
try {
  const page=await browser.newPage({viewport:{width:390,height:850},reducedMotion:'reduce'});
  page.setDefaultTimeout(16000);
  for (const path of ['/','/sobre','/contato','/tratamentos','/blog']) {
    await visit(page,path);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),path);
    assert.ok(await page.locator('meta[name=description]').getAttribute('content'),path);
  }
  const articleSource=readFileSync(new URL('../src/content/blog/artigos.ts',import.meta.url),'utf8');
  const articles=[...articleSource.matchAll(/slug: '([a-z0-9-]+)'/g)].map(([,slug])=>'/blog/'+slug);
  assert.ok(articles.length>=6);
  for (const href of articles) await visit(page,href);
  const live=process.env.BOOKING_PRODUCTION_URL;
  if (live) {
    for (const href of articles) assert.equal((await page.request.get(live+href)).status(),404);
    console.log('OK rascunhos editoriais preservados fora da publicação.');
  }
  await visit(page,'/tratamentos');
  const treatments=await page.locator('main a[href^="/tratamentos/"]').evaluateAll(links=>[...new Set(links.map(link=>link.getAttribute('href')))]);
  assert.ok(treatments.length>=12);
  for (const href of treatments) await visit(page,href);
  assert.equal((await page.request.get(origin+'/sitemap.xml')).status(),200);
  console.log('OK site, Home, Sobre, Contato, catálogo, detalhes, blog, artigos e sitemap no Chromium.');

  await visit(page,'/simulador');
  const target=page.getByRole('button',{name:'Tom BL1',exact:true});
  await target.click();
  assert.equal(await target.getAttribute('aria-pressed'),'true');
  await page.getByLabel('Divisor entre original e simulação').waitFor();
  console.log('OK simulador ilustrativo, troca de tom e comparador.');

  await visit(page,'/molar-3d');
  const viewport=page.locator('.molar-viewport');
  assert.equal(await viewport.getAttribute('data-state'),'static');
  await page.emulateMedia({reducedMotion:'no-preference'});
  await viewport.scrollIntoViewIfNeeded();
  const interactive=page.locator('[aria-label^="Molar 3D. Arraste"]');
  await interactive.waitFor({timeout:25000});
  await interactive.focus();
  await page.keyboard.press('ArrowLeft');
  console.log('OK molar experimental carregado e controle por teclado exercitado.');
} finally { await browser.close(); }
