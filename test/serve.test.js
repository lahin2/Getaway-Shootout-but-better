import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer, request } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createGameServer, HOST, PORT } from '../serve.js';

let server;
before(async () => {
  server = createGameServer();
  await new Promise(done => server.listen(0, HOST, done));
});
after(() => server.close());

// fetch tidies paths up before sending them; this sends them as they are.
const ask = (path, method = 'GET') => new Promise((resolve, reject) => {
  request({ host: HOST, port: server.address().port, path, method }, res => {
    const chunks = [];
    res.on('data', chunk => chunks.push(chunk));
    res.on('end', () => resolve({
      status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString(),
    }));
  }).on('error', reject).end();
});

test('it listens on this machine only', () => {
  assert.equal(server.address().address, '127.0.0.1');
});

test('it serves the page and the files in src with their types', async () => {
  const page = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  for (const path of ['/', '/index.html', '/?a=b']) {
    const res = await ask(path);
    assert.equal(res.status, 200, path);
    assert.match(res.headers['content-type'], /^text\/html/);
    assert.equal(res.body, page);
  }
  const script = await ask('/src/sim/race.js');
  assert.equal(script.status, 200);
  assert.match(script.headers['content-type'], /^text\/javascript/);
  assert.match(script.body, /export function createRace/);
});

test('everything else is a 404, and bad paths do not crash it', async () => {
  const paths = [
    '/package.json', '/serve.js', '/README.md', '/test/race.test.js', '/.git/config',
    '/src', '/src/', '/src/sim', '/src/missing.js',
    '/src/../package.json', '/src/../serve.js', '/../../etc/passwd', '//etc/passwd',
    '/src/%2e%2e/serve.js', '/src/..%2fserve.js', '/%2e%2e/%2e%2e/etc/passwd', '/src/..%5cserve.js',
    '/src/%252e%252e/serve.js', '/%', '/src/%ff.js', '/src/main.js%00.html', '/src/sim%2frace.js/..',
  ];
  for (const path of paths) assert.equal((await ask(path)).status, 404, path);
  assert.equal((await ask('/')).status, 200);
});

test('only GET and HEAD are allowed', async () => {
  const head = await ask('/src/sim/race.js', 'HEAD');
  assert.equal(head.status, 200);
  assert.equal(head.body, '');
  assert.ok(Number(head.headers['content-length']) > 0);
  for (const method of ['POST', 'PUT', 'DELETE', 'OPTIONS']) {
    const res = await ask('/', method);
    assert.equal(res.status, 405, method);
    assert.equal(res.headers.allow, 'GET, HEAD');
  }
});

test('npm start says so in one line when the port is taken', async () => {
  const squatter = createServer();
  await new Promise((done, fail) => {
    squatter.once('error', error => (error.code === 'EADDRINUSE' ? done() : fail(error))); // taken already
    squatter.listen(PORT, HOST, done);
  });
  try {
    const child = spawn(process.execPath, [fileURLToPath(new URL('../serve.js', import.meta.url))]);
    let output = '';
    for (const stream of [child.stdout, child.stderr]) stream.on('data', data => { output += data; });
    const code = await new Promise(done => child.on('close', done));
    assert.ok(code > 0, `exit code ${code}`);
    assert.match(output, /^[^\n]*\b8080\b[^\n]*in use[^\n]*\.\n$/);
  } finally {
    squatter.close();
  }
});
