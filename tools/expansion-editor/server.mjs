import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

const host = '127.0.0.1';
const port = 8091;
const files = new Map([
    ['/', ['index.html', 'text/html']],
    ['/editor.mjs', ['editor.mjs', 'text/javascript']],
    ['/model.mjs', ['model.mjs', 'text/javascript']],
    ['/style.css', ['style.css', 'text/css']]
]);

export function createExpansionEditor ()
{
    return createServer(serve);
}

async function serve (request, response)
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
    const match = files.get(request.url);
    if (!match)
    {
        response.writeHead(404).end();
        return;
    }
    const [name, type] = match;
    try
    {
        const file = await readFile(new URL(name, import.meta.url));
        response.writeHead(200, {
            'Content-Type': `${type}; charset=utf-8`,
            'Content-Length': file.length,
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
            'Content-Security-Policy': "default-src 'self'; style-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
        });
        response.end(request.method === 'GET' ? file : undefined);
    }
    catch (error)
    {
        console.error(error);
        response.writeHead(500).end();
    }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
{
    createExpansionEditor().listen(port, host, () =>
        console.log(`TSL Farm expansion editor is available at http://${host}:${port}`));
}
