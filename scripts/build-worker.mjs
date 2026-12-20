import { existsSync } from 'node:fs';
import { readdir, readFile, writeFile } from 'node:fs/promises';

// Next can reuse a constant BUILD_ID when deployment skew protection is enabled.
const version =
  process.env.VERCEL_DEPLOYMENT_ID ||
  process.env.NEXT_DEPLOYMENT_ID ||
  (await readFile('.next/BUILD_ID', 'utf8')).trim();

// Keep the adapter's immutable/ prefix in the URLs. Build manifests under
// static/<buildId>/ are not application chunks and cannot hydrate the app.
const files = (await readdir('.next/static', { recursive: true }))
  .map((name) => name.replaceAll('\\', '/'))
  .filter((name) => /^(?:immutable\/)?(?:chunks|media)\/.*\.(?:js|css|woff2)$/.test(name))
  .sort()
  .map((name) => '/_next/static/' + name);
if (!files.some((file) => file.includes('/chunks/') && file.endsWith('.js'))) {
  throw new Error('Missing Next.js assets: no JavaScript in .next/static/{immutable/,}chunks/');
}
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
const template = await readFile('scripts/worker.js', 'utf8');
const worker = `const version=${JSON.stringify(version)};\nconst urls=${JSON.stringify(urls)};\n${template}`;
await writeFile('public/sw.js', worker);

// Vercel's adapter copies public/ during next build, before this script runs.
// Replace any stale worker in that snapshot as well as creating it on a clean build.
if (existsSync('.next/output/static')) {
  await writeFile('.next/output/static/sw.js', worker);
}
