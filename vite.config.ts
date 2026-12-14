import { defineConfig } from 'vite';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';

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
  plugins: [react(), pwaPrecachePlugin()],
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
