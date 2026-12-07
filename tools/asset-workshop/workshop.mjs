import {blankUsedFrames, checkPngHeader, frameRect} from './model.mjs';

const get = id => document.getElementById(id);
const controls = {
    asset: get('asset-select'), clip: get('clip-select'), stage: get('stage-select'), zoom: get('zoom-select'),
    frame: get('frame-select'), play: get('play'), checker: get('alpha-grid'), file: get('replacement-file'),
    choose: get('choose-file'), export: get('export-file'), discard: get('discard-file'), current: get('download-current'),
    status: get('file-status')
};
const stage = get('stage');
const canvas = get('art-preview');
const context = canvas.getContext('2d');
const originals = new Map();
const replacements = new Map();
const pendingFiles = new Map();
let manifest = [];
let active;
let soilImage;
let frame = 0;
let playback;

function options (select, entries)
{
    select.replaceChildren(...entries.map(({id, name}) => new Option(name, id)));
}

async function imageFrom (url)
{
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
}

function originalFor (asset)
{
    if (!originals.has(asset.id))
    {
        const source = {image: null, failed: false};
        originals.set(asset.id, source);
        imageFrom(asset.source).then(image => { source.image = image; }).catch(() => { source.failed = true; }).finally(() =>
        {
            if (active === asset) refreshFileControls();
            if (asset.id === 'plot') soilImage = source.image;
            drawPreview();
        });
    }
    return originals.get(asset.id);
}

function currentClip ()
{
    return active?.clips?.find(clip => clip.id === controls.clip.value);
}

function activeFrame ()
{
    if (active.kind === 'worker') return (currentClip()?.start ?? 0) + frame;
    if (active.kind === 'crop') return active.stages.find(item => item.id === controls.stage.value)?.frame ?? 0;
    return 0;
}

function drawPreview ()
{
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pixelWidth = Math.floor(width * dpr);
    const pixelHeight = Math.floor(height * dpr);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight)
    {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
    }
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.clearRect(0, 0, width, height);
    if (!active) return;

    const image = replacements.get(active.id)?.image ?? originalFor(active).image;
    if (!image) return;

    const zoom = Math.min(Number(controls.zoom.value), (width - 18) / active.displayWidth, (height - 26) / active.displayHeight);
    if (zoom <= 0) return;
    const drawWidth = active.displayWidth * zoom;
    const drawHeight = active.displayHeight * zoom;
    const [anchorX, anchorY] = active.anchor;
    const centerY = Math.min(height - 13 - drawHeight * (1 - anchorY), Math.max(height * .59, 13 + drawHeight * anchorY));
    const tile = manifest.find(asset => asset.id === 'plot');
    if (active.kind !== 'world' && soilImage && !controls.checker.checked)
    {
        const tileWidth = tile.displayWidth * zoom;
        const tileHeight = tile.displayHeight * zoom;
        context.drawImage(soilImage, width / 2 - tileWidth / 2, centerY - tileHeight / 2, tileWidth, tileHeight);
    }
    const cell = frameRect(active, activeFrame());
    context.drawImage(image, cell.x, cell.y, cell.width, cell.height,
        width / 2 - drawWidth * anchorX, centerY - drawHeight * anchorY, drawWidth, drawHeight);
}

function showStatus (message, error = false)
{
    controls.status.textContent = message;
    controls.status.classList.toggle('error', error);
}

function refreshFileControls ()
{
    const replacement = replacements.get(active.id);
    const original = originalFor(active);
    controls.choose.disabled = false;
    controls.export.disabled = !replacement;
    controls.discard.hidden = !replacement;
    controls.current.hidden = !original.image;
    controls.current.href = active.source;
    controls.current.download = active.filename;
    get('source-caption').textContent = replacement ? 'Your replacement' : 'Current game art';
    get('publish-note').hidden = !replacement;
    if (replacement) showStatus(`${replacement.file.name} is ready to download.`);
    else if (original.failed) showStatus('The current PNG could not be opened. You can still choose a replacement.', true);
    else showStatus('Your replacement stays in this browser tab.');
}

function selectAsset ()
{
    stopPlayback();
    active = manifest.find(asset => asset.id === controls.asset.value);
    if (!active) return;

    get('asset-title').textContent = active.name;
    get('sheet-name').textContent = active.filename;
    get('sheet-size').textContent = `${active.width} × ${active.height} px`;
    get('sheet-layout').textContent = `${active.columns} × ${active.rows} · ${active.frameWidth} × ${active.frameHeight} px per cell`;
    get('clip-control').hidden = !active.clips;
    get('stage-control').hidden = !active.stages;
    get('timeline').hidden = !active.clips;
    controls.play.hidden = !active.clips;
    options(controls.clip, active.clips ?? []);
    options(controls.stage, active.stages ?? []);
    if (active.stages?.some(item => item.id === 'ripe')) controls.stage.value = 'ripe';
    refreshFileControls();
    changeClip();
}

function setFrame (index)
{
    frame = index;
    controls.frame.value = index;
    const total = currentClip()?.count ?? 1;
    get('frame-output').textContent = `${index + 1} / ${total}`;
    controls.frame.setAttribute('aria-valuetext', `Frame ${index + 1} of ${total}`);
    drawPreview();
}

function changeClip ()
{
    stopPlayback();
    controls.frame.max = (currentClip()?.count ?? 1) - 1;
    setFrame(0);
}

function stopPlayback ()
{
    if (playback) cancelAnimationFrame(playback);
    playback = null;
    controls.play.textContent = 'Play clip';
}

function playClip ()
{
    if (playback) return stopPlayback();
    const clip = currentClip();
    if (!clip) return;
    if (frame === clip.count - 1) setFrame(0);
    const initialFrame = frame;
    let startedAt;
    controls.play.textContent = 'Pause clip';

    function animate (now)
    {
        startedAt ??= now;
        const next = initialFrame + Math.floor((now - startedAt) * clip.frameRate / 1000);
        const index = clip.loop ? next % clip.count : Math.min(next, clip.count - 1);
        if (index !== frame) setFrame(index);
        if (!clip.loop && next >= clip.count) stopPlayback();
        else playback = requestAnimationFrame(animate);
    }

    playback = requestAnimationFrame(animate);
}

async function importReplacement (file)
{
    const asset = active;
    const request = {};
    pendingFiles.set(asset.id, request);
    let url;
    try
    {
        checkPngHeader(new Uint8Array(await file.slice(0, 33).arrayBuffer()), file.type, asset);
        url = URL.createObjectURL(file);
        const image = await imageFrom(url);
        if (image.naturalWidth !== asset.width || image.naturalHeight !== asset.height)
        {
            throw new Error('The decoded PNG does not match the required sheet size.');
        }
        const sheet = document.createElement('canvas');
        sheet.width = asset.width;
        sheet.height = asset.height;
        const pixels = sheet.getContext('2d');
        pixels.drawImage(image, 0, 0);
        const blank = blankUsedFrames(asset, pixels.getImageData(0, 0, asset.width, asset.height).data);
        if (blank.length)
        {
            const first = blank[0];
            const row = Math.floor(first / asset.columns) + 1;
            const column = first % asset.columns + 1;
            throw new Error(`Fill the empty cell in row ${row}, column ${column}. ${blank.length} required ${blank.length === 1 ? 'cell is' : 'cells are'} empty.`);
        }
        if (pendingFiles.get(asset.id) !== request) return;

        discardReplacement(asset);
        replacements.set(asset.id, {file, image, url});
        url = null;
        if (active === asset)
        {
            refreshFileControls();
            changeClip();
        }
    }
    catch (error)
    {
        if (active === asset && pendingFiles.get(asset.id) === request)
        {
            const message = error instanceof Error ? error.message : 'The PNG could not be decoded.';
            showStatus(message, true);
        }
    }
    finally
    {
        if (url) URL.revokeObjectURL(url);
        if (pendingFiles.get(asset.id) === request) pendingFiles.delete(asset.id);
    }
}

function discardReplacement (asset)
{
    const replacement = replacements.get(asset.id);
    if (!replacement) return;
    URL.revokeObjectURL(replacement.url);
    replacements.delete(asset.id);
}

controls.asset.addEventListener('change', selectAsset);
controls.clip.addEventListener('change', changeClip);
controls.stage.addEventListener('change', drawPreview);
controls.zoom.addEventListener('change', drawPreview);
controls.checker.addEventListener('change', () =>
{
    stage.classList.toggle('checker', controls.checker.checked);
    drawPreview();
});
controls.frame.addEventListener('input', () =>
{
    stopPlayback();
    setFrame(Number(controls.frame.value));
});
controls.play.addEventListener('click', playClip);
controls.choose.addEventListener('click', () => controls.file.click());
controls.file.addEventListener('change', () =>
{
    const [file] = controls.file.files;
    if (file) importReplacement(file);
    controls.file.value = '';
});
controls.discard.addEventListener('click', () =>
{
    pendingFiles.delete(active.id);
    discardReplacement(active);
    refreshFileControls();
    drawPreview();
    controls.choose.focus();
});
controls.export.addEventListener('click', () =>
{
    const replacement = replacements.get(active.id);
    if (!replacement) return;
    const link = document.createElement('a');
    link.href = replacement.url;
    link.download = active.filename;
    link.click();
});
new ResizeObserver(drawPreview).observe(stage);

try
{
    const response = await fetch('/manifest.json');
    if (!response.ok) throw new Error('Manifest request failed.');
    manifest = await response.json();
    options(controls.asset, manifest);
    originalFor(manifest.find(asset => asset.id === 'plot'));
    controls.asset.disabled = false;
    selectAsset();
}
catch
{
    showStatus('The game asset list could not be loaded. Restart the workshop to try again.', true);
}
