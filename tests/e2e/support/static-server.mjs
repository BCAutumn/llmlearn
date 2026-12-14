// 端到端测试用的静态文件服务器：同时托管根路径构建（dist/）和子路径构建（dist-base/，挂在 /llmlearn/ 下）。
// 用自己的小服务器而不是 astro preview，是因为两份构建要同时在线，且行为要和静态托管完全一致。
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function serve(root, base, port) {
  createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (!url.pathname.startsWith(base)) {
      res.writeHead(404).end('outside base');
      return;
    }
    const relative = normalize(decodeURIComponent(url.pathname.slice(base.length))).replace(
      /^(\.\.[/\\])+/,
      '',
    );
    let file = join(root, relative);
    try {
      if ((await stat(file)).isDirectory()) file = join(file, 'index.html');
      const body = await readFile(file);
      res
        .writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' })
        .end(body);
    } catch {
      const notFound = await readFile(join(root, '404.html')).catch(() => Buffer.from('not found'));
      res.writeHead(404, { 'content-type': TYPES['.html'] }).end(notFound);
    }
  }).listen(port, () => console.log(`serving ${root} at http://localhost:${port}${base}`));
}

serve('dist', '/', 4400);
serve('dist-base', '/llmlearn/', 4401);
