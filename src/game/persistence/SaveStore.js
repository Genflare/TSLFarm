import { CROP_ORDER, MAX_SUPPORTED_UPGRADE_LEVEL, TUTORIAL_PICKER_TYPES } from '../config/balance.js';

export const SAVE_KEY = 'tslfarm-save';
export const SAVE_VERSION = 1;

const upgradeKinds = ['cropSpeed', 'cropYield', 'pickerSpeed', 'pickerCapacity'];
const emptyLevels = Object.fromEntries(upgradeKinds.map(kind => [kind, 0]));
const nonnegativeInteger = (value) => Number.isSafeInteger(value) && value >= 0;
const coinString = (value) => typeof value === 'string' && /^(0|[1-9]\d*)$/.test(value);
const objectRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

export function decodeSnapshot (raw)
{
    if (raw === null) return { status: 'missing' };

    let data;
    try { data = JSON.parse(raw); }
    catch { return { status: 'corrupt' }; }

    if (!objectRecord(data)) return { status: 'corrupt' };
    if (nonnegativeInteger(data.version) && data.version > SAVE_VERSION) return { status: 'newer' };
    if (data.version !== SAVE_VERSION
        || !nonnegativeInteger(data.revision)
        || !nonnegativeInteger(data.lastSettledAt)
        || !coinString(data.coins)
        || typeof data.tutorialComplete !== 'boolean'
        || !Array.isArray(data.unlocked)
        || data.unlocked.length < 1
        || data.unlocked.length > CROP_ORDER.length
        || !data.unlocked.every((crop, index) => crop === CROP_ORDER[index])
        || !Array.isArray(data.plots)
        || !Array.isArray(data.pickers)
        || !objectRecord(data.upgrades)) return { status: 'corrupt' };

    const unlocked = new Set(data.unlocked);
    const plotCrops = new Set();
    const plots = [];
    for (const plot of data.plots)
    {
        if (!objectRecord(plot) || plot.id !== plots.length || !unlocked.has(plot.crop)
            || !nonnegativeInteger(plot.plantedAt) || plot.plantedAt > data.lastSettledAt
            || !nonnegativeInteger(plot.ripeAt) || plot.ripeAt <= plot.plantedAt
            || !coinString(plot.yield) || plot.yield === '0') return { status: 'corrupt' };

        plotCrops.add(plot.crop);
        plots.push({ id: plot.id, crop: plot.crop, plantedAt: plot.plantedAt, ripeAt: plot.ripeAt, yield: BigInt(plot.yield) });
    }
    if (plots[0]?.crop !== CROP_ORDER[0] || plotCrops.size !== unlocked.size) return { status: 'corrupt' };

    const pickers = [];
    const pickerTypes = new Set();
    for (const picker of data.pickers)
    {
        if (!objectRecord(picker) || picker.id !== `w${pickers.length}` || !unlocked.has(picker.type))
        {
            return { status: 'corrupt' };
        }
        pickers.push({ id: picker.id, type: picker.type });
        pickerTypes.add(picker.type);
    }
    if (data.tutorialComplete !== TUTORIAL_PICKER_TYPES.every(type => pickerTypes.has(type))) return { status: 'corrupt' };

    const upgrades = {};
    for (const crop of CROP_ORDER)
    {
        // A locked crop added in a later release will not appear in earlier saves.
        const levels = !unlocked.has(crop) && !Object.hasOwn(data.upgrades, crop) ? emptyLevels : data.upgrades[crop];
        // Purchase caps can change. Keep earned levels within the format's numeric bound.
        if (!objectRecord(levels) || !upgradeKinds.every((kind) => nonnegativeInteger(levels[kind])
            && levels[kind] <= MAX_SUPPORTED_UPGRADE_LEVEL
            && (unlocked.has(crop) || levels[kind] === 0))) return { status: 'corrupt' };
        upgrades[crop] = Object.fromEntries(upgradeKinds.map((kind) => [kind, levels[kind]]));
    }

    return {
        status: 'ready',
        revision: data.revision,
        snapshot: {
            coins: BigInt(data.coins), unlocked: [...unlocked], plots, pickers, upgrades,
            lastSettledAt: data.lastSettledAt, tutorialComplete: data.tutorialComplete,
        },
    };
}

function encodeSnapshot (farm, revision)
{
    return JSON.stringify({
        version: SAVE_VERSION,
        revision,
        coins: farm.coins.toString(),
        unlocked: [...farm.unlocked],
        plots: farm.plots.map(({ id, crop, plantedAt, ripeAt, yield: coins }) =>
            ({ id, crop, plantedAt, ripeAt, yield: coins.toString() })),
        pickers: farm.pickers,
        upgrades: farm.upgrades,
        tutorialComplete: farm.tutorialComplete,
        lastSettledAt: farm.lastSettledAt,
    });
}

export class SaveStore
{
    constructor (storage = () => globalThis.localStorage)
    {
        this.storage = storage;
        this.raw = null;
        this.revision = 0;
        this.readOnly = false;
    }

    load ()
    {
        try
        {
            this.raw = this.storage().getItem(SAVE_KEY);
            const result = decodeSnapshot(this.raw);
            this.revision = result.revision ?? 0;
            this.readOnly = result.status === 'newer';
            if (result.status === 'corrupt') this.preserveCorruptSave();
            return result;
        }
        catch { return { status: 'unavailable' }; }
    }

    preserveCorruptSave ()
    {
        try
        {
            const storage = this.storage();
            const key = `${SAVE_KEY}-corrupt`;
            if (storage.getItem(key) === null) storage.setItem(key, this.raw);
        }
        catch { /* The original can only be backed up if space and access allow it. */ }
    }

    write (farm)
    {
        if (this.readOnly) return 'unavailable';
        try
        {
            const storage = this.storage();
            if (storage.getItem(SAVE_KEY) !== this.raw) return 'conflict';

            const revision = this.revision + 1;
            const raw = encodeSnapshot(farm, revision);
            storage.setItem(SAVE_KEY, raw);
            this.raw = raw;
            this.revision = revision;
            return 'saved';
        }
        catch { return 'unavailable'; }
    }

    didChange ()
    {
        try { return this.storage().getItem(SAVE_KEY) !== this.raw; }
        catch { return false; }
    }
}
