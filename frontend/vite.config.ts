import { existsSync, createReadStream } from 'node:fs';
import { cp, rm, stat } from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import type { IncomingMessage, ServerResponse } from 'node:http';

const frontendDir = dirname(fileURLToPath(import.meta.url));
const generatedDir = resolve(frontendDir, '../data');
const examplesDir = resolve(frontendDir, '../contract/examples');
const dataDir = existsSync(join(generatedDir, 'meta.json')) ? generatedDir : examplesDir;

const serveData = (
  request: IncomingMessage,
  response: ServerResponse,
  next: (error?: unknown) => void,
) => {
  if (!request.url?.startsWith('/data/')) {
    next();
    return;
  }

  void (async () => {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.statusCode = 405;
      response.setHeader('Allow', 'GET, HEAD');
      response.end('Method not allowed');
      return;
    }

    const pathname = new URL(request.url as string, 'http://localhost').pathname;
    const relativePath = decodeURIComponent(pathname.slice('/data/'.length));
    const filePath = resolve(dataDir, relativePath);
    if (!relativePath || (!filePath.startsWith(`${dataDir}${sep}`) && filePath !== dataDir)) {
      response.statusCode = 403;
      response.end('Forbidden');
      return;
    }

    const fileStat = await stat(filePath);
    if (!fileStat.isFile()) {
      response.statusCode = 404;
      response.end('Not found');
      return;
    }

    response.statusCode = 200;
    response.setHeader('Content-Type', 'application/json; charset=utf-8');
    response.setHeader('Content-Length', fileStat.size);
    response.setHeader('Cache-Control', 'no-cache');
    if (request.method === 'HEAD') {
      response.end();
    } else {
      createReadStream(filePath).pipe(response);
    }
  })().catch((error: unknown) => {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') {
      response.statusCode = 404;
      response.end('Not found');
      return;
    }
    next(error);
  });
};

function contractData(): Plugin {
  return {
    name: 'contract-data',
    configureServer(server) {
      server.middlewares.use(serveData);
    },
    configurePreviewServer(server) {
      server.middlewares.use(serveData);
    },
    async closeBundle() {
      const destination = resolve(frontendDir, 'dist/data');
      await rm(destination, { recursive: true, force: true });
      await cp(dataDir, destination, { recursive: true });
      console.log(`Data copied from ${dataDir}`);
    },
  };
}

export default defineConfig({
  plugins: [react(), contractData()],
  server: { port: 5173, strictPort: true },
  preview: { port: 5173, strictPort: true },
});
