import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { ASSETS } from '../src/game/config/assets.js';

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const sheets = new Map(Object.values(ASSETS).map(asset => [`assets/${asset.url}`, asset]));
const shellFiles = ['index.html', 'style.css', 'farm-icon.png'];
const publicFiles = [...shellFiles.slice(1), ...sheets.keys()];

function verifySheet (file, contents, asset)
{
    const width = asset.frameWidth * asset.columns;
    const height = asset.frameHeight * asset.rows;
    const png = contents.length >= 24 && contents.subarray(0, 8).equals(PNG_SIGNATURE) &&
        contents.toString('ascii', 12, 16) === 'IHDR';
    if (!png || contents.readUInt32BE(16) !== width || contents.readUInt32BE(20) !== height)
        throw new Error(`${file} must be a ${width} × ${height} PNG. Preview replacements in the asset workshop.`);
}

function runWorker (release, files, bootstrap)
{
    const scope = new URL(self.registration.scope);
    const cachePrefix = `tslfarm-release:${scope.href}:`;
    const cacheName = `${cachePrefix}${release}`;
    const urlOf = file => new URL(file, scope).href;
    const shell = new URL('index.html', scope);
    const assets = new Map(Object.entries(files).map(([file, integrity]) => [urlOf(file), integrity]));
    const pendingLoads = new Map();

    function releaseRequest (url, cache)
    {
        return new Request(url, {cache, mode: 'same-origin', integrity: assets.get(url)});
    }

    function loadFile (url)
    {
        if (pendingLoads.has(url)) return pendingLoads.get(url);
        const load = (async () =>
        {
            const cache = await caches.open(cacheName).catch(() => null);
            const cached = await cache?.match(url).catch(() => null);
            if (cached) return cached;

            // Reuse an HTTP-cache response only if it matches this release exactly.
            const response = await fetch(releaseRequest(url, 'force-cache'))
                .catch(() => fetch(releaseRequest(url, 'reload')));
            if (cache && response.ok) await cache.put(url, response.clone()).catch(() => {});
            return response;
        })();
        pendingLoads.set(url, load);
        const clearLoad = () => { pendingLoads.delete(url); };
        load.then(clearLoad, clearLoad);
        return load;
    }

    async function prepareOffline ()
    {
        const cache = await caches.open(cacheName);
        const current = new Set((await cache.keys()).map(request => request.url));
        const missing = [...assets.keys()].filter(url => !current.has(url));
        // Most files are already cached from gameplay. Only fill gaps here.
        while (missing.length) await Promise.all(missing.splice(0, 3).map(loadFile));
        const saved = new Set((await cache.keys()).map(request => request.url));
        return [...assets.keys()].every(url => saved.has(url));
    }

    self.addEventListener('install', event =>
    {
        event.waitUntil((async () =>
        {
            const cache = await caches.open(cacheName);
            const updating = Boolean(self.registration.active);
            try
            {
                if (updating)
                {
                    // A replacement release is offered only after all its bytes are verified.
                    await cache.addAll([...assets.keys()].map(url => releaseRequest(url, 'reload')));
                }
                else
                {
                    const smallFiles = bootstrap.map(urlOf);
                    // Claim the page early so normal game requests fill the cache once.
                    await cache.addAll(smallFiles.map(url => releaseRequest(url, 'force-cache')))
                        .catch(() => cache.addAll(smallFiles.map(url => releaseRequest(url, 'reload'))));
                }
            }
            catch (error)
            {
                await caches.delete(cacheName);
                throw error;
            }
        })());
    });

    self.addEventListener('activate', event =>
    {
        event.waitUntil((async () =>
        {
            const keys = await caches.keys();
            await Promise.all(keys.filter(key => key.startsWith(cachePrefix) && key !== cacheName)
                .map(key => caches.delete(key)));
            await self.clients.claim();
        })());
    });

    self.addEventListener('message', event =>
    {
        if (event.data === 'tslfarm:activate-release') event.waitUntil(self.skipWaiting());
        if (event.data === 'tslfarm:prepare-offline' && event.ports[0])
        {
            const port = event.ports[0];
            event.waitUntil(prepareOffline().catch(() => false).then(ready => port.postMessage(ready)));
        }
    });

    self.addEventListener('fetch', event =>
    {
        const { request } = event;
        if (request.method !== 'GET') return;

        const url = new URL(request.url);
        const openingFarm = request.mode === 'navigate' && url.origin === scope.origin &&
            (url.pathname === scope.pathname || url.pathname === shell.pathname);
        if (!openingFarm && !assets.has(url.href)) return;

        event.respondWith(loadFile(openingFarm ? shell.href : url.href).then(response => response.clone()));
    });
}

export async function writeOfflineRelease (outDir, entryFiles, outputFiles)
{
    const worker = runWorker.toString();
    const bootstrap = [...new Set([...shellFiles, ...entryFiles])].sort();
    const paths = [...new Set([...bootstrap, ...publicFiles, ...outputFiles])]
        .filter(file => !file.endsWith('.map')).sort();
    const files = {};
    const hash = createHash('sha256').update(worker).update(JSON.stringify(bootstrap));
    for (const file of paths)
    {
        const contents = await readFile(resolve(outDir, file));
        if (sheets.has(file)) verifySheet(file, contents, sheets.get(file));
        files[file] = `sha256-${createHash('sha256').update(contents).digest('base64')}`;
        hash.update(file).update('\0').update(files[file]).update('\0');
    }
    const release = hash.digest('hex').slice(0, 24);
    await writeFile(resolve(outDir, 'sw.js'), `(${worker})(${JSON.stringify(release)}, ${JSON.stringify(files)}, ${JSON.stringify(bootstrap)});\n`);
}

export function offlineRelease ()
{
    let publicDir;
    return {
        name: 'tslfarm-offline-release',
        apply: 'build',
        configResolved (config) { publicDir = config.publicDir; },
        async writeBundle (options, bundle)
        {
            // Ship active art and the shell, leaving source atlases and template assets in the workspace.
            for (const file of publicFiles)
            {
                const output = resolve(options.dir, file);
                await mkdir(dirname(output), {recursive: true});
                await writeFile(output, await readFile(resolve(publicDir, file)));
            }
            const entries = Object.values(bundle).filter(file => file.type === 'chunk' && file.isEntry)
                .map(file => file.fileName);
            await writeOfflineRelease(options.dir, entries, Object.keys(bundle));
        },
    };
}
