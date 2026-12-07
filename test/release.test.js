import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rmdir, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { verifyRelease, writeReleaseManifest } from '../scripts/release.mjs';

async function fixture (t)
{
    const folder = await mkdtemp(join(tmpdir(), 'tslfarm-release-'));
    const assets = join(folder, 'assets');
    await mkdir(assets);

    const manifest = join(folder, 'release-manifest.json');
    const sheet = join(assets, 'worker.png');
    const extra = join(folder, 'stale.js');
    const index = join(folder, 'index.html');
    const worker = join(folder, 'sw.js');
    t.after(async () =>
    {
        for (const path of [manifest, sheet, extra, index, worker])
        {
            await unlink(path).catch(error => { if (error.code !== 'ENOENT') throw error; });
        }
        await rmdir(assets);
        await rmdir(folder);
    });

    await Promise.all([
        writeFile(index, '<title>TSL Farm</title>'),
        writeFile(worker, 'console.log("worker");'),
        writeFile(sheet, 'original')
    ]);
    return { folder, manifest, sheet, extra };
}

test('release manifests are reproducible and identify changes with the same length', async t =>
{
    const { folder, manifest, sheet } = await fixture(t);
    const first = await writeReleaseManifest(folder);
    const bytes = await readFile(manifest, 'utf8');
    assert.deepEqual(first.files.map(file => file.path), ['assets/worker.png', 'index.html', 'sw.js']);
    assert.deepEqual(await verifyRelease(folder), first);
    assert.deepEqual(await writeReleaseManifest(folder), first);
    assert.equal(await readFile(manifest, 'utf8'), bytes);

    await writeFile(sheet, 'replaced');
    await assert.rejects(verifyRelease(folder), /checksum mismatch: assets\/worker\.png/);
    const next = await writeReleaseManifest(folder);
    assert.notEqual(next.releaseId, first.releaseId);
});

test('artifact verification rejects missing files, extra files and a mismatched release ID', async t =>
{
    const { folder, manifest, sheet, extra } = await fixture(t);
    await writeReleaseManifest(folder);
    await unlink(sheet);
    await assert.rejects(verifyRelease(folder), /Missing release file: assets\/worker\.png/);
    await writeFile(sheet, 'original');

    await writeFile(extra, 'obsolete');
    await assert.rejects(verifyRelease(folder), /Unexpected release file: stale\.js/);
    await unlink(extra);

    const stale = JSON.parse(await readFile(manifest, 'utf8'));
    stale.releaseId = 'stale';
    await writeFile(manifest, JSON.stringify(stale));
    await assert.rejects(verifyRelease(folder), /release identifier/);
});
