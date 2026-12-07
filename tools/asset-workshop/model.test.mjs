import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {ASSETS, FRAMES, MASCOT_CLIPS} from '../../src/game/config/assets.js';
import {blankUsedFrames, checkPngHeader, frameRect, workshopManifest} from './model.mjs';
import {createAssetWorkshop} from './server.mjs';

const manifest = workshopManifest(ASSETS, MASCOT_CLIPS, FRAMES);
const asset = id => manifest.find(entry => entry.id === id);

test('the creator previews the runtime sheets, semantic frames, and clip timing', () =>
{
    const strawberry = asset('mascot-strawberry');
    const hut = asset('warehouse');
    const [start, count, frameRate] = MASCOT_CLIPS.picker.action;
    assert.equal(manifest.length, 8);
    assert.equal(strawberry.filename, ASSETS['mascot-strawberry'].url);
    assert.deepEqual([strawberry.width, strawberry.height], [768, 576]);
    assert.deepEqual(strawberry.clips.find(clip => clip.id === 'picker-action'), {
        id: 'picker-action', name: 'Picker harvest', start, count, frameRate, loop: false
    });
    assert.deepEqual(frameRect(strawberry, start + count - 1), {
        x: 96 * (count - 1), y: 5 * 96, width: 96, height: 96
    });
    assert.deepEqual(asset('crop-yuzu').stages.map(({id, frame}) => [id, frame]), Object.entries(FRAMES.yuzu));
    assert.deepEqual([hut.displayWidth, hut.displayHeight], [256, 192]);
    assert.equal(hut.width, ASSETS.warehouse.frameWidth);
});

test('a PNG replacement must start with a valid PNG header and match the selected sheet dimensions', async () =>
{
    const plot = asset('plot');
    const head = (await readFile(new URL(`../../public/assets/${plot.filename}`, import.meta.url))).subarray(0, 33);
    assert.doesNotThrow(() => checkPngHeader(head, 'image/png', plot));
    assert.throws(() => checkPngHeader(head, 'image/jpeg', plot), /Choose a PNG/);
    assert.throws(() => checkPngHeader(Buffer.alloc(33), 'image/png', plot), /Choose a PNG/);
    assert.throws(() => checkPngHeader(head, 'image/png', asset('warehouse')), /128 × 64/);
    const broken = Buffer.from(head);
    broken[12] = 0;
    assert.throws(() => checkPngHeader(broken, 'image/png', plot), /header could not be read/);
});

test('every used animation frame contains artwork and unused cells may be transparent', () =>
{
    const picker = asset('mascot-strawberry');
    const pixels = new Uint8ClampedArray(picker.width * picker.height * 4);
    for (const {start, count} of picker.clips)
    {
        for (let frame = start; frame < start + count; frame++)
        {
            const {x, y} = frameRect(picker, frame);
            pixels[(y * picker.width + x) * 4 + 3] = 255;
        }
    }
    assert.deepEqual(blankUsedFrames(picker, pixels), []);
    const {x, y} = frameRect(picker, 47);
    pixels[(y * picker.width + x) * 4 + 3] = 0;
    assert.deepEqual(blankUsedFrames(picker, pixels), [47]);
});

test('the private workshop serves its read-only manifest and allowlisted PNGs', async () =>
{
    const server = createAssetWorkshop();
    try
    {
        await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
        const origin = `http://127.0.0.1:${server.address().port}`;
        const response = await fetch(`${origin}/manifest.json`);
        assert.ok(response.ok);
        assert.deepEqual(await response.json(), manifest);
        const preview = await fetch(`${origin}${asset('plot').source}`, {method: 'HEAD'});
        assert.ok(preview.ok);
        assert.equal(preview.headers.get('content-type'), 'image/png');
        assert.equal((await fetch(`${origin}/preview/not-listed`)).status, 404);
        assert.equal((await fetch(`${origin}/manifest.json`, {method: 'POST'})).status, 405);
    }
    finally
    {
        await new Promise(resolve => server.close(resolve));
    }
});
