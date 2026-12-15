import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { artigos } from '../src/content/blog/artigos.ts';
import { artigoPublicado } from '../src/content/blog/publication.ts';

const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL('../', import.meta.url));
const approved = process.env.ICON_PUBLIC_APPROVED === 'true';
const configured = process.env.NEXT_PUBLIC_SITE_URL;
const origin = configured ? new URL(configured) : undefined;

if ((process.env.VERCEL === '1' || process.argv.includes('--release')) && !approved) {
  throw new Error('A publicação institucional na Vercel depende da aprovação do proprietário.');
}
if ((approved && !origin) || (origin &&
  (origin.protocol !== 'https:' || origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash))) {
  throw new Error('Defina NEXT_PUBLIC_SITE_URL como a origem HTTPS canônica aprovada, sem caminhos ou parâmetros.');
}

// A lista de entrada limita a compilação às páginas institucionais.
const publishedArticles = artigos.filter(artigoPublicado);
const siteFiles = [
  'package.json', 'tsconfig.json', 'postcss.config.mjs', 'eslint.config.mjs',
  'public/images', 'public/models',
  ...['agendamento', 'blog', 'contato', 'favicon.ico', 'globals.css', 'icon.svg', 'institucional.css',
    'layout.tsx', 'molar-3d', 'not-found.tsx', 'page.tsx', 'robots.ts', 'simulador', 'sitemap.ts', 'sobre', 'tratamentos']
    .map((name) => 'src/app/' + name),
  ...['Site.tsx', 'blog', 'clinica', 'home', 'simulador', 'tratamentos'].map((name) => 'src/components/' + name),
  'src/content/blog', 'src/content/clinica.ts', 'src/content/tratamentos.ts', 'src/content/tratamento-links.ts',
  'src/lib/blog.ts', 'src/lib/institutional-seo.ts',
];
const isPublicSource = (source) => basename(source) !== 'BookingReason.tsx' &&
  (publishedArticles.length > 0 || basename(source) !== '[slug]' || basename(dirname(source)) !== 'blog');
const permittedOutputs = new Set([
  '404', '404.html', '_next', 'agendamento', 'blog', 'contato', 'favicon.ico', 'icon.svg', 'images',
  'index.html', 'index.txt', 'models', 'molar-3d', 'robots.txt', 'simulador', 'sitemap.xml', 'sobre', 'tratamentos',
  ...['agendamento', 'blog', 'contato', 'molar-3d', 'simulador', 'sobre', 'tratamentos']
    .flatMap((route) => [route + '.html', route + '.txt']),
]);

const stage = mkdtempSync(join(tmpdir(), 'icon-public-build-'));
try {
  for (const path of siteFiles) {
    const target = join(stage, path);
    mkdirSync(dirname(target), {recursive:true});
    cpSync(join(root, path), target, {recursive:true,filter:isPublicSource});
  }
  // Só artigos elegíveis entram no artefato. Sem artigos, a listagem continua disponível.
  writeFileSync(join(stage,'src/content/blog/artigos.ts'),
    "import type { Artigo } from './types';\nexport const artigos: readonly Artigo[] = " + JSON.stringify(publishedArticles) + ';\n');
  symlinkSync(resolve(root,'node_modules'), join(stage,'node_modules'), 'junction');
  writeFileSync(join(stage,'next.config.mjs'), "export default {output:'export',images:{unoptimized:true},devIndicators:false};\n");

  // A compilação não recebe variáveis do Supabase, flags de homologação ou arquivos .env.
  const systemEnv = Object.fromEntries(
    ['PATH','HOME','USERPROFILE','SystemRoot','SYSTEMROOT','TEMP','TMP','TMPDIR','LANG','TZ','CI']
      .filter((name) => process.env[name] !== undefined).map((name) => [name,process.env[name]]),
  );
  execFileSync(process.execPath, [require.resolve('next/dist/bin/next'), 'build'], {
    cwd:stage,stdio:'inherit',env:{
      ...systemEnv,NODE_ENV:'production',NEXT_TELEMETRY_DISABLED:'1',
      ICON_PUBLIC_APPROVED:approved ? 'true' : 'false',
      ...(origin && {NEXT_PUBLIC_SITE_URL:origin.origin}),
    },
  });

  const exported = join(stage,'out');
  const unexpected = readdirSync(exported).filter((name) => !permittedOutputs.has(name));
  if (unexpected.length || !existsSync(join(exported,'index.html')) || !existsSync(join(exported,'404.html'))) {
    throw new Error('Exportação institucional inválida. Verifique as rotas e os arquivos de saída.');
  }
  const target = join(root,'out');
  rmSync(target,{recursive:true,force:true});
  cpSync(exported,target,{recursive:true});
  console.log('Site institucional estático pronto em out/.');
} finally {
  rmSync(stage,{recursive:true,force:true});
}
