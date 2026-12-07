import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstat, readdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const PROJECT_ROOT = fileURLToPath(new URL('..', import.meta.url));
const DIST = resolve(PROJECT_ROOT, 'dist');
const MANIFEST_FILE = 'release-manifest.json';
const SCHEMA_VERSION = 1;

const sha256 = data => createHash('sha256').update(data).digest('hex');

async function listFiles (directory, prefix = '')
{
    const files = [];
    for (const entry of await readdir(directory, { withFileTypes: true }))
    {
        const file = prefix + entry.name;
        if (entry.isDirectory()) files.push(...await listFiles(join(directory, entry.name), file + '/'));
        else if (!entry.isFile()) throw new Error(`Unexpected entry in the release: ${file}`);
        else if (file !== MANIFEST_FILE) files.push(file);
    }
    return files;
}

export async function describeRelease (directory)
{
    const names = (await listFiles(directory)).sort();
    for (const required of ['index.html', 'sw.js'])
    {
        if (!names.includes(required)) throw new Error(`Missing required release file: ${required}`);
    }

    const files = [];
    for (const name of names)
    {
        const bytes = await readFile(join(directory, name));
        files.push({ path: name, bytes: bytes.length, sha256: sha256(bytes) });
    }
    const releaseId = sha256(JSON.stringify(files)).slice(0, 24);
    return { schemaVersion: SCHEMA_VERSION, releaseId, files };
}

export async function writeReleaseManifest (directory)
{
    const manifest = await describeRelease(directory);
    const target = join(directory, MANIFEST_FILE);
    const file = await lstat(target).catch(error =>
    {
        if (error.code !== 'ENOENT') throw error;
        return null;
    });
    if (file && !file.isFile()) throw new Error(`Expected a regular file: ${target}`);
    await writeFile(target, JSON.stringify(manifest, null, 2) + '\n');
    return manifest;
}

export async function verifyRelease (directory)
{
    const current = await describeRelease(directory);
    const declared = JSON.parse(await readFile(join(directory, MANIFEST_FILE), 'utf8'));
    if (declared?.schemaVersion !== SCHEMA_VERSION || !Array.isArray(declared.files))
        throw new Error('Unsupported or invalid release manifest.');

    const expected = new Map(declared.files.map(file => [file?.path, file]));
    if (expected.size !== declared.files.length)
        throw new Error('The manifest lists duplicate file paths.');
    for (const file of current.files)
    {
        const entry = expected.get(file.path);
        if (!entry) throw new Error(`Unexpected release file: ${file.path}`);
        if (entry.bytes !== file.bytes || entry.sha256 !== file.sha256)
            throw new Error(`Release file checksum mismatch: ${file.path}`);
        expected.delete(file.path);
    }
    if (expected.size) throw new Error(`Missing release file: ${expected.keys().next().value}`);
    if (declared.releaseId !== current.releaseId) throw new Error('The release identifier does not match its files.');
    return current;
}

async function buildRelease ()
{
    const target = await lstat(DIST).catch(error =>
    {
        if (error.code !== 'ENOENT') throw error;
        return null;
    });
    if (target && !target.isDirectory()) throw new Error(`Expected a real build directory: ${DIST}`);
    execFileSync(process.execPath, ['--test'], { cwd: PROJECT_ROOT, stdio: 'inherit' });
    process.env.NODE_ENV = 'production';
    const { build } = await import('vite');
    await build({
        root: PROJECT_ROOT,
        mode: 'production',
        configFile: join(PROJECT_ROOT, 'vite/config.prod.mjs'),
        build: { outDir: DIST, emptyOutDir: true },
    });
    await writeReleaseManifest(DIST);
    return verifyRelease(DIST);
}

async function main ([command, directory, ...extra])
{
    if (extra.length || (command === 'build' && directory) || !['build', 'verify'].includes(command))
        throw new Error('Usage: node scripts/release.mjs build | verify [release-directory]');
    const target = directory ? resolve(directory) : DIST;
    const manifest = command === 'build' ? await buildRelease() : await verifyRelease(target);
    console.log(`Verified release ${manifest.releaseId} (${manifest.files.length} files) in ${target}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href)
{
    main(process.argv.slice(2)).catch(error =>
    {
        console.error(error.message);
        process.exitCode = 1;
    });
}
