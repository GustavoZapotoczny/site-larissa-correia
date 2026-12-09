import http from 'node:http';

const upstream = new URL('http://127.0.0.1:54321');
let nextFault;
const fixtures = {
  'sdk-error': [422, 'unexpected_failure'],
  unavailable: [503, 'unexpected_failure'],
};

http.createServer((request, response) => {
  const path = new URL(request.url, upstream).pathname;
  if (path.startsWith('/__test/')) {
    const mode = path.slice('/__test/'.length);
    if (request.method !== 'POST' || !(mode === 'network' || Object.hasOwn(fixtures, mode))) {
      response.writeHead(404).end();
      return;
    }
    nextFault = mode;
    response.writeHead(204).end();
    return;
  }

  if (path === '/auth/v1/logout' && nextFault) {
    const fault = nextFault;
    nextFault = undefined;
    if (fault === 'network') {
      request.socket.destroy();
      return;
    }
    const [status, code] = fixtures[fault];
    response.writeHead(status, { 'Content-Type': 'application/json' })
      .end(JSON.stringify({ code, message: 'Falha fictícia de autenticação para teste.' }));
    return;
  }

  if (!request.url.startsWith('/') || request.url.startsWith('//') || request.url.includes('\\')) {
    response.writeHead(400).end();
    return;
  }
  const forwarded = http.request(upstream, {
    path: request.url, method: request.method, headers: { ...request.headers, host: upstream.host },
  }, (result) => {
    response.writeHead(result.statusCode, result.headers);
    result.pipe(response);
  });
  forwarded.on('error', () => response.writeHead(503).end());
  request.pipe(forwarded);
}).listen(3543, '127.0.0.1', () => console.log('Fixture HTTP de Auth na porta local 3543.'));
