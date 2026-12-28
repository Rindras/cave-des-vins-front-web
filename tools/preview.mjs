/**
 * Serves the built web application with the real API, to try it as in production, offline included:
 * `ng serve` has no service worker, so what it serves cannot open without its server.
 *
 *   node tools/preview.mjs [--port 4202] [--api http://localhost:9090]
 */
import { readFile } from 'node:fs/promises';
import { createServer, request } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { parseArgs } from 'node:util';

const { values: options } = parseArgs({
  options: {
    port: { type: 'string', default: '4202' },
    api: { type: 'string', default: 'http://localhost:9090' },
  },
});
const ROOT = resolve('dist/web/browser');
const TYPES = {
  '.css': 'text/css',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
};

function forward(incoming, response) {
  // For the API this is a request of the same site, as behind a production proxy.
  const { origin: _, ...headers } = incoming.headers;
  const { method, url } = incoming;
  const outgoing = request(new URL(url, options.api), { method, headers }, (answer) => {
    response.writeHead(answer.statusCode, answer.headers);
    answer.pipe(response);
  });
  outgoing.on('error', () => (response.headersSent ? response.destroy() : response.writeHead(502).end()));
  incoming.pipe(outgoing);
}

async function sendFile(path, response) {
  const file = resolve(join(ROOT, extname(path) ? path : 'index.html'));
  if (!file.startsWith(ROOT + sep)) {
    return response.writeHead(404).end();
  }
  try {
    const content = await readFile(file);
    const type = TYPES[extname(file)] ?? 'application/octet-stream';
    response.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache' }).end(content);
  } catch {
    response.writeHead(404).end();
  }
}

createServer((incoming, response) => {
  if (incoming.url.startsWith('/api/')) {
    forward(incoming, response);
  } else {
    void sendFile(new URL(incoming.url, 'http://localhost').pathname, response);
  }
}).listen(Number(options.port), 'localhost', () => {
  console.log(`Application on http://localhost:${options.port}, with the API of ${options.api}`);
});
