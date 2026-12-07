// Balance values for the tutorial and ongoing farm economy (docs/RUNBOOK.md).
// Coin multipliers are integer percentages, so 115 represents an exact 1.15×.
export const CROP_ORDER = [ 'strawberry', 'kiwi', 'yuzu' ];
export const TUTORIAL_PICKER_TYPES = [ 'strawberry', 'kiwi', 'yuzu' ];

export const CROPS = {
    strawberry: {
        growMs: 3000, yield: 1, unlockCost: 0,
        plot: { basePrice: 10, multiplier: 115 },
        upgrades: { cropSpeed: 12, cropYield: 15, pickerSpeed: 30, pickerCapacity: 35 },
    },
    kiwi: {
        growMs: 12000, yield: 8, unlockCost: 20,
        plot: { basePrice: 15, multiplier: 115 },
        upgrades: { cropSpeed: 24, cropYield: 30, pickerSpeed: 50, pickerCapacity: 60 },
    },
    yuzu: {
        growMs: 40000, yield: 50, unlockCost: 80,
        plot: { basePrice: 40, multiplier: 115 },
        upgrades: { cropSpeed: 50, cropYield: 60, pickerSpeed: 75, pickerCapacity: 90 },
    },
};

export const UPGRADES = {
    cropSpeed: { priceMultiplier: 145, maxLevel: 5, timeMultiplier: 0.9 },
    cropYield: { priceMultiplier: 135, yieldMultiplier: 130, minimumGain: 1 },
    pickerSpeed: { priceMultiplier: 145, maxLevel: 5, speedPerLevel: 0.15 },
    pickerCapacity: { priceMultiplier: 145, maxLevel: 5, capacityPerLevel: 1 },
};

export const PICKER_HARVEST_MS = 500;
export const OFFLINE_CAP_MS = 8 * 60 * 60 * 1000;
export const MAX_SUPPORTED_UPGRADE_LEVEL = 10_000;
export const MIN_CROP_GROW_MS = 250;

// Worker mascots (§5, §6). Cosmetic planters animate automatic replanting.
//
// Planters are CROP-SPECIFIC: a crop's planters tend only that crop's plots, and
// their count AUTO-SCALES per crop, independently, from that crop's own growMs
// (faster crops generate planting-work more often -> more planters of that crop).
//   speed           — movement speed in pixels/second across the iso field
//   refGrowMs       — reference ripen time the density is calibrated against
//   plotsPerPlanter — plots one planter tends AT refGrowMs; for other crops it
//                     scales with growMs (slower crop -> more plots per planter
//                     -> fewer planters). Raise it for a calmer farm.
//   maxPerCrop      — safety cap on planters per crop (keeps a huge farm sane)
export const WORKERS = {
    planter: {
        speed: 90,
        refGrowMs: 3000,
        plotsPerPlanter: 4,
        maxPerCrop: 12,
    },
    picker: {
        strawberry: { speed: 120, capacity: 1, basePrice: 25, multiplier: 125 },
        kiwi: { speed: 40, capacity: 5, basePrice: 40, multiplier: 125 },
        yuzu: { speed: 75, capacity: 3, basePrice: 600, multiplier: 125 },
    },
};
