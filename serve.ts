// Tiny static server for local play-testing: `node serve.ts`, then open http://localhost:8080.
// Serves game/ at / and shots.json at /shots.json. Node 22 standard library only.
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' };

const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  let path = url.pathname === '/' ? 'game/index.html' : url.pathname.slice(1);
  if (path === 'shots.json') path = 'shots.json';
  else if (!path.startsWith('game/')) path = `game/${path}`;
  const file = join(here, path);
  if (!existsSync(file)) {
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('not found\n');
    return;
  }
  res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
  res.end(readFileSync(file));
});

server.listen(8080, () => console.log('Turbo Drift GP at http://localhost:8080'));
