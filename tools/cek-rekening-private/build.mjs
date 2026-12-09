import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';

const base = new URL('../../', import.meta.url);
const read = (path) => readFile(new URL(path, base), 'utf8');
const [page, worker] = await Promise.all([
  read('lib/cek-rekening-demo.html'),
  read('tools/cek-rekening-private/worker.mjs'),
]);

const server = new URL('dist/server/', base);
await mkdir(server, { recursive: true });
await writeFile(new URL('index.js', server), `${worker}\nexport default createDemoWorker(${JSON.stringify(page)});\n`);
await cp(new URL('tools/cek-rekening-private/migrations/', base), new URL('dist/.openai/drizzle/', base), { recursive: true });
