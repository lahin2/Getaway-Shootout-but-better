import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

export const HOST = '127.0.0.1';
export const PORT = 8080;

const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8' };
// The only paths served. Folder and file names cannot hold dots, so none can climb out.
const SERVED = /^\/(index\.html|src\/(?:[\w-]+\/)*[\w-]+\.js)$/;

// The file a request may have, as a path from this folder, or null.
function fileFor(url) {
  let path;
  try {
    path = decodeURIComponent(url.split('?')[0]);
  } catch {
    return null; // not valid percent-encoding
  }
  return SERVED.exec(path === '/' ? '/index.html' : path)?.[1] ?? null;
}

export function createGameServer() {
  return createServer(async (req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { Allow: 'GET, HEAD' }).end();
      return;
    }
    const file = fileFor(req.url);
    const body = file && await readFile(new URL(file, import.meta.url)).catch(() => null);
    if (!body) {
      res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
      return;
    }
    res.writeHead(200, {
      'Content-Type': TYPES[file.split('.').pop()],
      'Content-Length': body.length,
      'Cache-Control': 'no-cache',
    });
    res.end(body); // node leaves the body out for HEAD
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const server = createGameServer();
  server.on('error', error => {
    if (error.code !== 'EADDRINUSE') throw error;
    console.error(`Turnip Tumble cannot start because port ${PORT} is already in use.`);
    process.exitCode = 1;
  });
  server.listen(PORT, HOST, () => console.log(`Turnip Tumble is at http://${HOST}:${PORT}`));
}
