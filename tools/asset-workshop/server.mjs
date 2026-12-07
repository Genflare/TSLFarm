import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {ASSETS, FRAMES, MASCOT_CLIPS} from '../../src/game/config/assets.js';
import {workshopManifest} from './model.mjs';

const host = '127.0.0.1';
const port = 8092;
const contentPolicy = "default-src 'self'; img-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";

export function createAssetWorkshop ()
{
    const manifest = workshopManifest(ASSETS, MASCOT_CLIPS, FRAMES);
    const manifestJson = Buffer.from(JSON.stringify(manifest));
    const files = new Map([
        ['/', [new URL('index.html', import.meta.url), 'text/html; charset=utf-8']],
        ['/workshop.mjs', [new URL('workshop.mjs', import.meta.url), 'text/javascript; charset=utf-8']],
        ['/model.mjs', [new URL('model.mjs', import.meta.url), 'text/javascript; charset=utf-8']],
        ['/style.css', [new URL('style.css', import.meta.url), 'text/css; charset=utf-8']]
    ]);
    for (const {source, filename} of manifest)
    {
        files.set(source, [new URL(`../../public/assets/${filename}`, import.meta.url), 'image/png']);
    }

    return createServer(async (request, response) =>
    {
        if (request.headers.host !== `${host}:${request.socket.localPort}`)
        {
            response.writeHead(403).end();
            return;
        }
        if (request.method !== 'GET' && request.method !== 'HEAD')
        {
            response.writeHead(405, {Allow: 'GET, HEAD'}).end();
            return;
        }

        let type = 'application/json; charset=utf-8';
        let data = manifestJson;
        if (request.url !== '/manifest.json')
        {
            const file = files.get(request.url);
            if (!file)
            {
                response.writeHead(404).end();
                return;
            }
            try
            {
                data = await readFile(file[0]);
                type = file[1];
            }
            catch (error)
            {
                if (error.code !== 'ENOENT') console.error(error);
                response.writeHead(error.code === 'ENOENT' ? 404 : 500).end();
                return;
            }
        }

        response.writeHead(200, {
            'Content-Type': type,
            'Content-Length': data.length,
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
            'Content-Security-Policy': contentPolicy
        });
        response.end(request.method === 'GET' ? data : undefined);
    });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
{
    createAssetWorkshop().listen(port, host, () =>
        console.log(`TSL Farm asset workshop is available at http://${host}:${port}`));
}
