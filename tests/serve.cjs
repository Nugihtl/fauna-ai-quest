const { createServer } = require('node:http');
const { readFile } = require('node:fs/promises');
const { extname, isAbsolute, relative, resolve, sep } = require('node:path');

const root = resolve(__dirname, '../public');
const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ttf': 'font/ttf',
};

async function serveAsset(request, response) {
  try {
    const { pathname } = new URL(request.url, 'http://127.0.0.1');
    const asset = pathname === '/' ? '/index.html' : decodeURIComponent(pathname);
    const file = resolve(root, '.' + asset);
    const fromRoot = relative(root, file);
    if (!fromRoot || fromRoot === '..' || fromRoot.startsWith('..' + sep) || isAbsolute(fromRoot)) {
      response.writeHead(404).end();
      return;
    }

    const body = await readFile(file);
    const contentType = contentTypes[extname(file)] || 'application/octet-stream';
    response.writeHead(200, { 'Content-Type': contentType }).end(body);
  } catch (error) {
    const notFound = ['ENOENT', 'ENOTDIR', 'EISDIR'].includes(error.code);
    const status = error instanceof URIError ? 400 : notFound ? 404 : 500;
    response.writeHead(status).end();
  }
}

module.exports = async function startServer(config) {
  const { hostname, port } = new URL(config.projects[0].use.baseURL);
  const server = createServer(serveAsset);
  await new Promise((ready, reject) => {
    server.once('error', reject);
    server.listen(Number(port), hostname, ready);
  });
  return () => new Promise((closed, reject) => {
    server.close((error) => {
      if (error) reject(error);
      else closed();
    });
  });
};
