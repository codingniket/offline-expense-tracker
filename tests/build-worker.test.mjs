import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const generator = fileURLToPath(new URL('../scripts/build-worker.mjs', import.meta.url));

async function fixture(t, assets) {
  const cwd = await mkdtemp(join(tmpdir(), 'splitly-worker-'));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  async function put(path, contents = '') {
    const file = join(cwd, path);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, contents);
  }
  await mkdir(join(cwd, 'public'));
  await put('scripts/worker.js', '// worker template');
  await put('.next/BUILD_ID', 'local-build');
  await put('.next/static/local-build/_buildManifest.js');
  for (const asset of assets) await put('.next/static/' + asset);
  return {
    put,
    read: (path) => readFile(join(cwd, path), 'utf8'),
    run: (deployment = '') =>
      spawnSync(process.execPath, [generator], {
        cwd,
        encoding: 'utf8',
        env: { ...process.env, VERCEL_DEPLOYMENT_ID: deployment, NEXT_DEPLOYMENT_ID: '' },
      }),
  };
}

for (const prefix of ['', 'immutable/']) {
  test(`worker preserves /_next/static/${prefix} asset URLs`, async (t) => {
    const assets = ['chunks/app.js', 'chunks/nested/ui.js', 'chunks/app.css', 'media/font.woff2']
      .map((file) => prefix + file);
    const build = await fixture(t, [...assets, prefix + 'chunks/app.js.map']);
    if (prefix) await build.put('.next/output/static/sw.js', 'stale worker');
    const result = build.run(prefix ? 'dpl_test' : '');
    assert.equal(result.status, 0, result.stderr);
    const worker = await build.read('public/sw.js');
    assert.ok(worker.includes(JSON.stringify(prefix ? 'dpl_test' : 'local-build')));
    for (const asset of assets) assert.ok(worker.includes('/_next/static/' + asset));
    assert.doesNotMatch(worker, /_buildManifest|\.js\.map/);
    if (prefix) assert.equal(await build.read('.next/output/static/sw.js'), worker);
  });
}

test('a build manifest alone cannot substitute for client JavaScript', async (t) => {
  const build = await fixture(t, ['immutable/chunks/style.css']);
  const result = build.run();
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Missing Next.js assets/);
  await assert.rejects(build.read('public/sw.js'), { code: 'ENOENT' });
});
