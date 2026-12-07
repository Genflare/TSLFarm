const FRUITS = {strawberry: 'Strawberry', kiwi: 'Kiwi', yuzu: 'Yuzu'};
const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

export function workshopManifest (assets, clips, frames)
{
    const workerClips = Object.entries(clips).flatMap(([role, actions]) =>
        Object.entries(actions).map(([action, [start, count, frameRate]]) => ({
            id: `${role}-${action}`,
            name: `${role === 'picker' ? 'Picker' : 'Planter'} ${action === 'action' ?
                (role === 'picker' ? 'harvest' : 'plant') : action}`,
            start, count, frameRate, loop: action !== 'action'
        })));
    const entries = [];

    function add (id, name, kind, details = {})
    {
        const {url: filename, columns, rows, frameWidth, frameHeight, origin,
            displayWidth = frameWidth, displayHeight = frameHeight} = assets[id];
        entries.push({
            id, name, kind, filename, columns, rows, frameWidth, frameHeight,
            width: columns * frameWidth, height: rows * frameHeight, displayWidth, displayHeight,
            source: `/preview/${id}`, anchor: origin, ...details
        });
    }

    for (const [fruit, name] of Object.entries(FRUITS))
    {
        add(`mascot-${fruit}`, `${name} worker`, 'worker', {clips: workerClips});
    }

    for (const [fruit, name] of Object.entries(FRUITS))
    {
        const stageLabels = {sprout: 'Sprout', growing: 'Growing', nearly: 'Nearly ripe', ripe: 'Ripe'};
        const stages = Object.entries(frames[fruit]).map(([id, frame]) => ({id, name: stageLabels[id] ?? id, frame}));
        add(`crop-${fruit}`, `${name} crop`, 'crop', {stages});
    }

    add('warehouse', 'Center hut', 'world');
    add('plot', 'Soil tile', 'world');
    return entries;
}

export function checkPngHeader (head, mime, asset)
{
    if ((mime && mime !== 'image/png') || head.length < 33 ||
        !PNG_SIGNATURE.every((byte, index) => head[index] === byte))
    {
        throw new Error('Choose a PNG image.');
    }

    const fields = new DataView(head.buffer, head.byteOffset, head.byteLength);
    if (fields.getUint32(8) !== 13 || fields.getUint32(12) !== 0x49484452)
    {
        throw new Error('This PNG header could not be read.');
    }
    const width = fields.getUint32(16);
    const height = fields.getUint32(20);
    if (width !== asset.width || height !== asset.height)
    {
        throw new Error(`This PNG is ${width} × ${height}. ${asset.name} needs ${asset.width} × ${asset.height}.`);
    }
}

export function frameRect (asset, frame)
{
    return {
        x: frame % asset.columns * asset.frameWidth,
        y: Math.floor(frame / asset.columns) * asset.frameHeight,
        width: asset.frameWidth,
        height: asset.frameHeight
    };
}

export function blankUsedFrames (asset, rgba)
{
    const frames = new Set(asset.clips?.flatMap(({start, count}) =>
        Array.from({length: count}, (_, index) => start + index)) ?? asset.stages?.map(stage => stage.frame) ?? [0]);

    function hasVisiblePixel (frame)
    {
        const {x, y, width, height} = frameRect(asset, frame);
        for (let row = y; row < y + height; row++)
        {
            const start = (row * asset.width + x) * 4 + 3;
            const end = start + width * 4;
            for (let offset = start; offset < end; offset += 4)
            {
                if (rgba[offset] >= 16) return true;
            }
        }
        return false;
    }

    return [...frames].filter(frame => !hasVisiblePixel(frame));
}
