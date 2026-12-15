import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

const {headers:[{headers:deploymentHeaders}]} = JSON.parse(
  readFileSync(new URL('../vercel.json',import.meta.url),'utf8'),
);
const types = {
  '.html':'text/html; charset=utf-8','.txt':'text/plain; charset=utf-8','.xml':'application/xml',
  '.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.webp':'image/webp',
  '.svg':'image/svg+xml','.ico':'image/x-icon','.glb':'model/gltf-binary','.wasm':'application/wasm',
  '.woff2':'font/woff2',
};

export function servePublicSite(directory = 'out') {
  const output = resolve(directory);
  const notFound = join(output,'404.html');
  if (!existsSync(notFound)) throw new Error('Execute npm run build para gerar o site institucional.');

  return createServer((request,response) => {
    for (const {key,value} of deploymentHeaders) response.setHeader(key,value);
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(request.url,'http://localhost').pathname);
    } catch {
      response.writeHead(400).end();
      return;
    }
    const supported = request.method === 'GET' || request.method === 'HEAD';
    const target = resolve(output,'.' + pathname);
    const matched = supported && [target, target + '.html', join(target,'index.html')]
      .find((path) => path.startsWith(output + sep) && existsSync(path) && statSync(path).isFile());
    const file = matched || notFound;
    response.writeHead(matched ? 200 : supported ? 404 : 405, {
      'Content-Type':types[extname(file)] ?? 'application/octet-stream',
    });
    if (request.method === 'HEAD') response.end();
    else createReadStream(file).pipe(response);
  });
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const port = Number(process.env.PORT || 3000);
  servePublicSite().listen(port,'127.0.0.1',() => console.log(`Site institucional em http://127.0.0.1:${port}`));
}
