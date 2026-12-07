// Generates OBVIOUSLY-PLACEHOLDER sprite-sheet PNGs into public/assets/.
//
// These are temporary stand-ins (plain colored blocks) so the core tap loop is
// testable before real art exists. They are genuine multi-frame sprite sheets,
// so the game's loading pathway is the SAME one real art will use.
//
// To swap in real art later: replace the PNG file in public/assets/ with a real
// sprite sheet of the SAME name, keep the loader key, and — only if the real
// frame size differs — update frameWidth/frameHeight in src/game/config/assets.js.
//
// Pure Node, no dependencies. Run with:  node scripts/generate-placeholder-assets.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

// --- minimal PNG encoder (RGBA, 8-bit) ---------------------------------------
const crcTable = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        t[n] = c >>> 0;
    }
    return t;
})();

function crc32(buf) {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const typeBuf = Buffer.from(type, 'ascii');
    const body = Buffer.concat([typeBuf, data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body), 0);
    return Buffer.concat([len, body, crc]);
}

function makePNG(width, height, rgba) {
    const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(width, 0);
    ihdr.writeUInt32BE(height, 4);
    ihdr[8] = 8;   // bit depth
    ihdr[9] = 6;   // color type RGBA
    // 10,11,12 = compression, filter, interlace = 0
    // raw scanlines, each prefixed with filter byte 0
    const raw = Buffer.alloc((width * 4 + 1) * height);
    for (let y = 0; y < height; y++) {
        raw[y * (width * 4 + 1)] = 0;
        rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
    }
    return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

// --- drawing helpers ---------------------------------------------------------
function blankSheet(w, h) { return Buffer.alloc(w * h * 4); }

function fillRect(buf, sheetW, x0, y0, w, h, [r, g, b, a]) {
    for (let y = y0; y < y0 + h; y++) {
        for (let x = x0; x < x0 + w; x++) {
            const i = (y * sheetW + x) * 4;
            buf[i] = r; buf[i + 1] = g; buf[i + 2] = b; buf[i + 3] = a;
        }
    }
}

function setPixel(buf, sheetW, x, y, [r, g, b, a]) {
    const i = (y * sheetW + x) * 4;
    buf[i] = r; buf[i + 1] = g; buf[i + 2] = b; buf[i + 3] = a;
}

// GROUND TILE — an isometric DIAMOND (rhombus) filling the whole frame.
// Vertices touch the 4 edge midpoints, so the frame is a tight 2:1 bounding box
// and tiles placed one grid-cell apart tile edge-to-edge with no overlap/gap.
function drawDiamondFrame(buf, sheetW, fx, fw, fh, fill, border) {
    const cx = fw / 2, cy = fh / 2;
    for (let y = 0; y < fh; y++) {
        for (let x = 0; x < fw; x++) {
            // Normalized diamond distance: inside when nx + ny <= 1.
            const nx = Math.abs(x + 0.5 - cx) / cx;
            const ny = Math.abs(y + 0.5 - cy) / cy;
            const d = nx + ny;
            if (d <= 1) {
                setPixel(buf, sheetW, fx + x, y, d >= 0.86 ? border : fill); // edge = border
            }
        }
    }
}

// CROP — a simple UPRIGHT shape (NOT a diamond): a standing block centered in
// its frame, so it reads as a sprite standing on the tile. Plain placeholder.
function drawUprightFrame(buf, sheetW, fx, fw, fh, fill, marker) {
    const w = Math.round(fw * 0.5);   // narrow, upright
    const h = Math.round(fh * 0.84);
    const x0 = fx + Math.round((fw - w) / 2);
    const y0 = Math.round((fh - h) / 2);
    fillRect(buf, sheetW, x0, y0, w, h, fill);                                   // body
    const b = 4;                                                                 // border
    fillRect(buf, sheetW, x0, y0, w, b, [40, 40, 40, 255]);
    fillRect(buf, sheetW, x0, y0 + h - b, w, b, [40, 40, 40, 255]);
    fillRect(buf, sheetW, x0, y0, b, h, [40, 40, 40, 255]);
    fillRect(buf, sheetW, x0 + w - b, y0, b, h, [40, 40, 40, 255]);
    const m = Math.floor(w / 2);                                                // marker
    fillRect(buf, sheetW, x0 + (w - m) / 2, y0 + (h - m) / 2, m, m, marker);
}

// MASCOT — an upright placeholder worker. A purple body with an optional "hat"
// (planter indicator) on top, and an optional little green seedling for the
// planting-action frame. Obvious placeholder; real art swaps in later.
function drawMascotFrame(buf, sheetW, fx, fw, fh, opts) {
    const body = opts.body || [150, 140, 220, 255]; // crop colour distinguishes variants
    const dark = [40, 40, 40, 255];
    const bw = 48, bh = 56;
    const bx = fx + Math.round((fw - bw) / 2);
    const by = fh - bh - 8;                       // sit near the bottom; hat fits above
    fillRect(buf, sheetW, bx, by, bw, bh, body);  // body
    const b = 4;                                  // border
    fillRect(buf, sheetW, bx, by, bw, b, dark);
    fillRect(buf, sheetW, bx, by + bh - b, bw, b, dark);
    fillRect(buf, sheetW, bx, by, b, bh, dark);
    fillRect(buf, sheetW, bx + bw - b, by, b, bh, dark);
    fillRect(buf, sheetW, bx + 12, by + 16, 8, 8, dark); // a face dot

    if (opts.hat) {                               // planter indicator
        const hat = [180, 90, 55, 255];
        fillRect(buf, sheetW, fx + (fw - 44) / 2, by - 6, 44, 6, hat);  // brim
        fillRect(buf, sheetW, fx + (fw - 26) / 2, by - 20, 26, 16, hat); // crown
    }
    if (opts.plant) {                             // a seedling being placed
        fillRect(buf, sheetW, fx + (fw - 14) / 2, fh - 16, 14, 14, [90, 170, 90, 255]);
    }
}

// WAREHOUSE — an obvious placeholder building on a 2x2 iso footprint. A grey
// platform diamond (256x128, = 2x2 tiles) with a simple tan box + roof + door on
// top. Single frame. Real art swaps in later (same name, same footprint).
function drawWarehouseFrame(buf, sheetW, fx, fw, fh) {
    const dark = [40, 40, 40, 255];

    // Platform: the 2x2 footprint diamond, sat at the bottom of the frame.
    const cx = fw / 2, cy = fh - 64, halfW = fw / 2, halfH = 64;
    const plat = [120, 120, 130, 255], platEdge = [80, 80, 90, 255];
    for (let y = 0; y < fh; y++) {
        for (let x = 0; x < fw; x++) {
            const nx = Math.abs(x + 0.5 - cx) / halfW;
            const ny = Math.abs(y + 0.5 - cy) / halfH;
            const d = nx + ny;
            if (d <= 1) setPixel(buf, sheetW, fx + x, y, d >= 0.92 ? platEdge : plat);
        }
    }

    // Building body (walls), border, roof band, and a door.
    const bx0 = fx + Math.round(fw * 0.22);
    const bx1 = fx + Math.round(fw * 0.78);
    const by0 = Math.round(fh * 0.16);
    const by1 = Math.round(fh * 0.72);
    const bw = bx1 - bx0, bh = by1 - by0, b = 4;
    fillRect(buf, sheetW, bx0, by0, bw, bh, [205, 185, 150, 255]);     // walls
    fillRect(buf, sheetW, bx0, by0, bw, b, dark);
    fillRect(buf, sheetW, bx0, by1 - b, bw, b, dark);
    fillRect(buf, sheetW, bx0, by0, b, bh, dark);
    fillRect(buf, sheetW, bx1 - b, by0, b, bh, dark);
    fillRect(buf, sheetW, bx0, by0, bw, Math.round(bh * 0.22), [150, 90, 70, 255]); // roof band
    const dw = Math.round(bw * 0.26), dh = Math.round(bh * 0.4);       // door
    fillRect(buf, sheetW, fx + Math.round(fw / 2 - dw / 2), by1 - dh, dw, dh, [90, 70, 55, 255]);
}

// --- sprite sheets to generate ----------------------------------------------
// frameWidth/frameHeight here MUST match src/game/config/assets.js.
const sheets = {
    // plot.png — 1 frame: isometric diamond ground tile, 2:1 ratio (128x64).
    'plot.png': {
        frameWidth: 128, frameHeight: 64, shape: 'diamond',
        frames: [
            { fill: [120, 80, 50, 255], border: [70, 48, 30, 255] }, // 0 empty soil
        ],
    },
    // strawberry.png — 4 upright growth frames, color-coded so growing vs ripe
    // is obvious. Upright shapes, NOT diamonds.
    'strawberry.png': {
        frameWidth: 96, frameHeight: 96, shape: 'upright',
        frames: [
            { fill: [190, 220, 170, 255], marker: [120, 170, 90, 255] },  // 0 sprout (pale green)
            { fill: [120, 190, 110, 255], marker: [70, 140, 70, 255] },   // 1 growing (green)
            { fill: [230, 170, 150, 255], marker: [210, 120, 110, 255] }, // 2 nearly (pink)
            { fill: [225, 60, 60, 255], marker: [255, 210, 70, 255] },    // 3 ripe (red w/ yellow dot)
        ],
    },
    // kiwi.png — mid-tier crop. Ripe = kiwi brown with a green dot.
    'kiwi.png': {
        frameWidth: 96, frameHeight: 96, shape: 'upright',
        frames: [
            { fill: [200, 220, 180, 255], marker: [120, 160, 90, 255] },  // 0 sprout
            { fill: [120, 160, 90, 255],  marker: [80, 120, 60, 255] },   // 1 growing
            { fill: [160, 145, 95, 255],  marker: [120, 95, 60, 255] },   // 2 nearly
            { fill: [110, 85, 55, 255],   marker: [120, 180, 90, 255] },  // 3 ripe (brown w/ green dot)
        ],
    },
    // yuzu.png — premium crop. Ripe = yuzu yellow with a leaf-green dot.
    'yuzu.png': {
        frameWidth: 96, frameHeight: 96, shape: 'upright',
        frames: [
            { fill: [225, 230, 180, 255], marker: [150, 170, 90, 255] },  // 0 sprout
            { fill: [200, 210, 120, 255], marker: [150, 160, 70, 255] },  // 1 growing
            { fill: [230, 220, 120, 255], marker: [200, 180, 70, 255] },  // 2 nearly
            { fill: [240, 205, 50, 255],  marker: [120, 150, 60, 255] },  // 3 ripe (yellow w/ green dot)
        ],
    },
    // mascot.png — upright workers. One CROP-SPECIFIC planter variant per crop
    // (body colour = crop), each with the hat indicator + a planting-action frame.
    'mascot.png': {
        frameWidth: 96, frameHeight: 96, shape: 'mascot',
        frames: [
            { hat: false },                                                    // 0 idle / plain
            { hat: true,               body: [225, 120, 130, 255] },           // 1 strawberry planter
            { hat: true, plant: true,  body: [225, 120, 130, 255] },           // 2 strawberry planting
            { hat: true,               body: [150, 180, 110, 255] },           // 3 kiwi planter
            { hat: true, plant: true,  body: [150, 180, 110, 255] },           // 4 kiwi planting
            { hat: true,               body: [235, 215, 110, 255] },           // 5 yuzu planter
            { hat: true, plant: true,  body: [235, 215, 110, 255] },           // 6 yuzu planting
        ],
    },
    // warehouse.png — center hub building on a 2x2 footprint. Single frame.
    'warehouse.png': {
        frameWidth: 256, frameHeight: 192, shape: 'warehouse',
        frames: [ {} ],
    },
};

mkdirSync('public/assets', { recursive: true });
for (const [name, def] of Object.entries(sheets)) {
    const fw = def.frameWidth, fh = def.frameHeight;
    const w = fw * def.frames.length;
    const buf = blankSheet(w, fh);
    def.frames.forEach((f, i) => {
        if (def.shape === 'diamond') drawDiamondFrame(buf, w, i * fw, fw, fh, f.fill, f.border);
        else if (def.shape === 'mascot') drawMascotFrame(buf, w, i * fw, fw, fh, f);
        else if (def.shape === 'warehouse') drawWarehouseFrame(buf, w, i * fw, fw, fh);
        else drawUprightFrame(buf, w, i * fw, fw, fh, f.fill, f.marker);
    });
    writeFileSync(`public/assets/${name}`, makePNG(w, fh, buf));
    console.log(`wrote public/assets/${name} (${w}x${fh}, ${def.frames.length} frame(s), ${def.shape})`);
}
