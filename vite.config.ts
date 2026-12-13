import { defineConfig } from 'vite';
import type { Plugin, PreviewServer, ViteDevServer } from 'vite';
import react from '@vitejs/plugin-react';
import { WebSocketServer } from 'ws';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { join, relative, sep } from 'node:path';
import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';

const WS_PATH = '/__scoreboard/ws';
const INFO_PATH = '/__scoreboard/info';

function getLanAddress(): string | null {
  const interfaces = networkInterfaces();
  for (const entries of Object.values(interfaces)) {
    if (!entries) continue;
    for (const entry of entries) {
      if (entry.family === 'IPv4' && !entry.internal) return entry.address;
    }
  }
  return null;
}

function attachScoreboardSync(server: ViteDevServer | PreviewServer) {
  const httpServer = server.httpServer;
  if (!httpServer) return;

  const wss = new WebSocketServer({ noServer: true });

  const handleUpgrade = (
    request: IncomingMessage,
    socket: Duplex,
    head: Buffer,
  ) => {
    let pathname = '';
    try {
      pathname = new URL(request.url ?? '', 'http://localhost').pathname;
    } catch {
      return;
    }
    if (pathname !== WS_PATH) return;
    wss.handleUpgrade(request, socket, head, (client) => {
      wss.emit('connection', client, request);
    });
  };

  httpServer.on('upgrade', handleUpgrade);

  wss.on('connection', (client) => {
    client.on('message', (data) => {
      const text = data.toString();
      for (const peer of wss.clients) {
        if (peer !== client && peer.readyState === 1) {
          peer.send(text);
        }
      }
    });
  });

  server.middlewares.use((request, response, next) => {
    let pathname = '';
    try {
      pathname = new URL(request.url ?? '', 'http://localhost').pathname;
    } catch {
      next();
      return;
    }
    if (pathname !== INFO_PATH) {
      next();
      return;
    }
    const lanAddress = getLanAddress();
    const port = request.socket.localPort ?? 5173;
    response.setHeader('Content-Type', 'application/json');
    response.setHeader('Cache-Control', 'no-store');
    response.end(JSON.stringify({ lanAddress, port }));
  });

  httpServer.on('close', () => {
    httpServer.off('upgrade', handleUpgrade);
    wss.close();
  });
}

function scoreboardSyncPlugin(): Plugin {
  return {
    name: 'scoreboard-sync',
    configureServer(server) {
      attachScoreboardSync(server);
    },
    configurePreviewServer(server) {
      attachScoreboardSync(server);
    },
  };
}

async function collectFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectFiles(full)));
    } else {
      files.push(full);
    }
  }
  return files;
}

function pwaPrecachePlugin(): Plugin {
  let outDir = 'dist';
  return {
    name: 'pwa-precache',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir;
    },
    async closeBundle() {
      const swPath = join(outDir, 'sw.js');
      try {
        const sw = await readFile(swPath, 'utf8');
        const token = "'__PRECACHE_MANIFEST__'";
        if (!sw.includes(token)) return;

        const files = await collectFiles(outDir);
        const assets = files
          .map((file) => relative(outDir, file).split(sep).join('/'))
          .filter((file) => file !== 'sw.js' && !file.endsWith('.map'))
          .map((file) => `/${file}`);

        const precache = Array.from(
          new Set(['/', '/index.html', ...assets]),
        );
        await writeFile(
          swPath,
          sw.replace(token, JSON.stringify(precache)),
          'utf8',
        );
      } catch (error) {
        console.warn('Gagal membuat PWA precache manifest.', error);
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), scoreboardSyncPlugin(), pwaPrecachePlugin()],
  server: {
    host: true,
  },
  preview: {
    host: true,
  },
  build: {
    target: 'es2020',
  },
});
