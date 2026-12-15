import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { artigos } from '../src/content/blog/artigos.ts';
import { artigoPublicado } from '../src/content/blog/publication.ts';
import { tratamentos } from '../src/content/tratamentos.ts';
import { servePublicSite } from './serve-public-site.mjs';

const server = servePublicSite(process.env.PUBLIC_TEST_DIRECTORY);
await new Promise((done) => server.listen(0,'127.0.0.1',done));
const local = 'http://127.0.0.1:' + server.address().port;
const approvedOrigin = process.env.PUBLIC_TEST_APPROVED_ORIGIN;
let browser;
try {
  const editorialPaths = artigos.filter(artigoPublicado).map(({slug})=>'/blog/' + slug);
  const institutionalRoutes = ['/','/sobre','/contato','/tratamentos','/simulador','/blog','/agendamento','/molar-3d',
    ...tratamentos.map(({slug})=>'/tratamentos/' + slug), ...editorialPaths];
  const indexable = new Set(['/','/sobre','/contato','/simulador',...editorialPaths,...(editorialPaths.length ? ['/blog'] : [])]);
  for (const path of institutionalRoutes) {
    const result = await fetch(local + path);
    assert.equal(result.status,200,path);
    const html = await result.text();
    assert.match(html,/<html lang="pt-BR"/,path);
    assert.match(html,/<title>[^<]+<\/title>/,path);
    assert.match(html,/<meta name="description" content="[^"]+/i,path);
    assert.doesNotMatch(html,/<a [^>]*href="\/(?:admin|portal|api)(?:\/|")/i,path);
    if (approvedOrigin && indexable.has(path)) {
      const canonical = html.match(/rel="canonical" href="([^"]+)"/)?.[1];
      assert.ok(canonical,path);
      assert.equal(new URL(canonical).href,new URL(path,approvedOrigin).href,path);
      assert.doesNotMatch(html,/<meta name="robots" content="noindex/i,path);
    } else {
      assert.match(html,/<meta name="robots" content="noindex/i,path);
    }
  }

  const blocked = ['/admin','/admin/agenda','/admin/login','/admin/mfa','/admin/pacientes','/portal','/portal/privacidade',
    '/portal/api/data','/portal/api/session/login','/api/admin','/api/admin/agenda','/api/admin/session/login',
    '/api/admin/documentos','/api/agendamento','/api/agendamento/servicos','/api/agendamento/disponibilidade',
    '/api/agendamento/solicitacoes','/.env','/supabase/seed.sql','/simulador/modelo/inexistente.wasm',
    ...artigos.filter((article)=>!artigoPublicado(article)).map(({slug})=>'/blog/' + slug)];
  for (const path of blocked) {
    const response = await fetch(local + path);
    assert.equal(response.status,404,path);
    assert.equal(response.headers.get('set-cookie'),null,path);
    await response.arrayBuffer();
  }
  for (const path of ['/api/agendamento/solicitacoes','/api/admin/agenda','/portal/api/data']) {
    const response = await fetch(local + path,{method:'POST',body:'{}'});
    assert.equal(response.status,405,path);
    await response.arrayBuffer();
  }
  const robots = await (await fetch(local + '/robots.txt')).text();
  const sitemap = await (await fetch(local + '/sitemap.xml')).text();
  if (approvedOrigin) {
    assert.ok(robots.includes('Sitemap: ' + approvedOrigin + '/sitemap.xml'));
    assert.deepEqual([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match)=>match[1]).sort(),
      [...indexable].map((path)=>approvedOrigin + path).sort());
  } else {
    assert.match(robots,/Disallow:\s*\/\s*$/);
    assert.doesNotMatch(sitemap,/<loc>/);
  }

  const assets = ['/images/hero-molar-desktop.webp','/images/icon-simulador-exemplo.webp','/models/molar.glb',
    ...['libheif-bundle.mjs','heif-worker.js','face_mesh.js','face_mesh.binarypb','face_mesh_solution_packed_assets.data',
      'face_mesh_solution_packed_assets_loader.js','face_mesh_solution_simd_wasm_bin.data','face_mesh_solution_simd_wasm_bin.js',
      'face_mesh_solution_simd_wasm_bin.wasm','face_mesh_solution_wasm_bin.js','face_mesh_solution_wasm_bin.wasm']
      .map((file)=>'/simulador/modelo/' + file)];
  for (const path of assets) {
    const response = await fetch(local + path,{method:'HEAD'});
    assert.equal(response.status,200,path);
    if (path.endsWith('.wasm')) assert.equal(response.headers.get('content-type'),'application/wasm');
  }
  console.log('HTTP e SEO:',institutionalRoutes.length,'páginas,',blocked.length,'rotas indisponíveis e',assets.length,'ativos.');
  if (!approvedOrigin) {
    const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
    browser = await chromium.launch({args:['--no-sandbox','--enable-unsafe-swiftshader'],...(executablePath && {executablePath})});
    const page = await browser.newPage({viewport:{width:1440,height:950},locale:'pt-BR',acceptDownloads:true,reducedMotion:'reduce'});
    const errors = [];
    const unexpected = [];
    page.on('pageerror',(error)=>errors.push(error.message));
    page.on('request',(request)=>{
      if (/^https?:/.test(request.url()) && (!request.url().startsWith(local + '/') || request.method()!=='GET')) {
        unexpected.push(request.method() + ' ' + request.url());
      }
    });
    for (const width of [360,390,768,1440,1920]) {
      await page.setViewportSize({width,height:950});
      for (const path of ['/','/contato','/tratamentos','/simulador','/agendamento']) {
        assert.equal((await page.goto(local + path)).status(),200,path);
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth + 1),true,width + ' ' + path);
      }
    }
    await page.setViewportSize({width:390,height:844});
    await page.goto(local + '/');
    await page.getByRole('button',{name:'Abrir menu'}).click();
    const nav = page.getByRole('dialog',{name:'Menu de navegação'});
    await nav.getByRole('link',{name:'Tratamentos',exact:true}).click();
    await page.waitForURL('**/tratamentos');
    await page.getByRole('link',{name:/clareamento dental/i}).first().click();
    await page.waitForURL('**/tratamentos/clareamento-dental');
    assert.equal(await page.locator('img').first().evaluate((img)=>img.complete && img.naturalWidth>0),true);
    await page.goto(local + '/simulador');
    await page.getByRole('button',{name:'Tom BL1',exact:true}).click({timeout:20000});
    assert.equal(await page.getByRole('button',{name:'Tom BL1',exact:true}).getAttribute('aria-pressed'),'true');
    await page.getByRole('button',{name:'Ampliar comparação'}).click();
    await page.getByRole('dialog',{name:'Comparação ampliada'}).waitFor();
    await page.keyboard.press('Escape');
    await page.getByRole('dialog',{name:'Comparação ampliada'}).waitFor({state:'hidden'});
    const download = page.waitForEvent('download');
    await page.getByRole('button',{name:'Salvar minha simulação'}).click();
    assert.match((await download).suggestedFilename(),/\.png$/i);
    await page.getByLabel('Fotografia para simular').setInputFiles('public/images/icon-simulador-exemplo.webp');
    await page.getByRole('img',{name:'Fotografia original selecionada'}).waitFor({timeout:30000});
    await page.locator('.whitening-preview[aria-busy="false"]').first().waitFor();
    await page.getByRole('link',{name:'Quero avaliar meu caso'}).click();
    await page.waitForURL('**/contato?tratamento=clareamento-dental#avaliacao');
    assert.equal(await page.locator('form').count(),0);
    await page.goto(local + '/molar-3d');
    await page.getByRole('button',{name:'Tom BL1',exact:true}).click();
    assert.equal(await page.getByRole('slider',{name:'Tom de clareamento'}).getAttribute('aria-valuetext'),'BL1');
    assert.deepEqual(errors,[]);
    assert.deepEqual(unexpected,[]);
    console.log('Chromium: cinco larguras, navegação móvel, imagens, tons, comparação ampliada, seleção e exportação de foto local.');
  }
} finally {
  await browser?.close();
  await new Promise((done)=>server.close(done));
}
