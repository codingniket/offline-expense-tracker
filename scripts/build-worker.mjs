import { readdir, readFile, writeFile } from 'node:fs/promises';

// Embed a manifest for this build, including chunks that are only used offline
// after the user opens a form. No ledger data goes into the HTTP cache.
const version = (await readFile('.next/BUILD_ID', 'utf8')).trim();
const files = (await readdir('.next/static', { recursive: true }))
  .map((name) => name.replaceAll('\\', '/'))
  .filter((name) => /^(chunks|media)\/.*\.(js|css|woff2)$/.test(name))
  .map((name) => '/_next/static/' + name);
if (!files.some((file) => file.endsWith('.js'))) throw Error('Missing Next.js assets');
const urls = [
  '/',
  '/manifest.webmanifest',
  '/icon.svg',
  '/splitly-192.png',
  '/splitly-512.png',
  '/hills.svg',
  '/coast.svg',
  ...files,
];
const worker = await readFile('scripts/worker.js', 'utf8');
await writeFile(
  'public/sw.js',
  'const version=' +
    JSON.stringify(version) +
    ';\nconst urls=' +
    JSON.stringify(urls) +
    ';\n' +
    worker,
);
