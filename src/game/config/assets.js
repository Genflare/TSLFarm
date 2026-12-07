import { PICKER_HARVEST_MS } from './balance.js';

// The loader, release cache and private asset workshop share these dimensions.
// Preserve texture keys when replacing art so saved content keeps its identity.
const workerOrigin = [0.5, 82 / 96];
const crop = (url, ground = 0.76) => ({url, frameWidth: 96, frameHeight: 96, columns: 4, rows: 1,
    origin: [0.5, ground]});
const worker = url => ({url, frameWidth: 96, frameHeight: 96, columns: 8, rows: 6, origin: workerOrigin});

export const ASSETS = {
    plot: {url: 'plot.png', frameWidth: 128, frameHeight: 64, columns: 1, rows: 1, origin: [0.5, 0.5]},
    strawberry: crop('strawberry.png', 0.5),
    kiwi: crop('kiwi.png', 0.5),
    yuzu: crop('yuzu.png', 0.5),
    'crop-strawberry': crop('crop-strawberry.png'),
    'crop-kiwi': crop('crop-kiwi.png'),
    'crop-yuzu': crop('crop-yuzu.png'),
    mascot: {url: 'mascot.png', frameWidth: 96, frameHeight: 96, columns: 7, rows: 1, origin: workerOrigin},
    'mascot-strawberry': worker('mascot-strawberry-full.png'),
    'mascot-kiwi': worker('mascot-kiwi-full.png'),
    'mascot-yuzu': worker('mascot-yuzu-full.png'),
    warehouse: {
        url: 'farm-warehouse-v2.png', frameWidth: 512, frameHeight: 384, columns: 1, rows: 1,
        displayWidth: 256, displayHeight: 192, origin: [0.5, 2 / 3]
    }
};

// Eight columns per row. The one-shot action is planting or harvesting by role.
const harvestFrames = 8;
const harvestFrameMs = PICKER_HARVEST_MS / harvestFrames;
export const MASCOT_CLIPS = {
    planter: { idle: [0, 8, 4], walk: [8, 8, 10], action: [16, 8, 16] },
    picker: { idle: [24, 8, 4], walk: [32, 8, 10], action: [40, harvestFrames, 1000 / harvestFrameMs] },
};

// Scale walk playback with travel speed. Idle and one-shot actions play at the authored rate.
export const WALK_CADENCE = {referenceSpeed: 90, minScale: 0.55, maxScale: 1.8};

// Match the zero-based poses and hand positions of the right-facing atlas.
export const HARVEST_BEATS = {
    contact: {time: 2 * harvestFrameMs, x: 23, y: -6},
    lift: {time: 4 * harvestFrameMs, x: 19, y: -29},
    basket: {time: 6 * harvestFrameMs, x: -17, y: -14}
};

export const mascotAnimationKey = (crop, role, clip) => `mascot-${crop}-${role}-${clip}`;

// Semantic name → frame index within each sheet. Lets behavior code say
// "show the ripe frame" without hardcoding numbers. If real art reorders its
// frames, fix the indices here only. All crops share the same growth-stage
// layout, so the crop-agnostic loop reads them the same way.
export const FRAMES = {
    plot:       { empty: 0 },
    strawberry: { sprout: 0, growing: 1, nearly: 2, ripe: 3 },
    kiwi:       { sprout: 0, growing: 1, nearly: 2, ripe: 3 },
    yuzu:       { sprout: 0, growing: 1, nearly: 2, ripe: 3 },
    //  Crop-specific planter variants: planter[crop].hat (idle/walk) and .plant
    //  (planting action). idle is the plain mascot, reserved for future roles.
    mascot: {
        idle: 0,
        planter: {
            strawberry: { hat: 1, plant: 2 },
            kiwi:       { hat: 3, plant: 4 },
            yuzu:       { hat: 5, plant: 6 },
        },
    },
};
