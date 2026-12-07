import {
    CROP_ORDER, CROPS, MAX_SUPPORTED_UPGRADE_LEVEL, MIN_CROP_GROW_MS,
    TUTORIAL_PICKER_TYPES, UPGRADES, WORKERS
} from '../config/balance.js';
import { formatCoins, plotPrice, purchasePrice, scaleCoins } from './pricing.js';

const STARTER_CROP = CROP_ORDER[0];
const UPGRADE_LEVELS = { cropSpeed: 0, cropYield: 0, pickerSpeed: 0, pickerCapacity: 0 };

function cropGrowthTime (crop, level)
{
    return Math.max(MIN_CROP_GROW_MS, Math.round(CROPS[crop].growMs * UPGRADES.cropSpeed.timeMultiplier ** level));
}

function cropYield (crop, level)
{
    const base = BigInt(CROPS[crop].yield);
    const { yieldMultiplier, minimumGain } = UPGRADES.cropYield;
    const scaled = scaleCoins(base, yieldMultiplier, level);
    const minimum = base + BigInt(level) * BigInt(minimumGain);
    return scaled > minimum ? scaled : minimum;
}

function pickerSpeed (crop, level)
{
    return WORKERS.picker[crop].speed * (1 + level * UPGRADES.pickerSpeed.speedPerLevel);
}

function pickerCapacity (crop, level)
{
    return WORKERS.picker[crop].capacity + level * UPGRADES.pickerCapacity.capacityPerLevel;
}

function upgradeEffect (kind, crop, level)
{
    switch (kind)
    {
        case 'cropSpeed': return `${cropGrowthTime(crop, level) / 1000} s to ripen`;
        case 'cropYield': return `${formatCoins(cropYield(crop, level))} coins per harvest`;
        case 'pickerSpeed': return `${Math.round(pickerSpeed(crop, level) * 100) / 100} px/s`;
        case 'pickerCapacity': return `${pickerCapacity(crop, level)} crops per trip`;
    }
}

// Farm transactions share one source of truth, independent of the live scene and clock.
export class FarmState
{
    #plotCounts;
    #pickerCounts;

    constructor (now, snapshot = null)
    {
        this.coins = snapshot?.coins ?? 0n;
        this.unlocked = new Set(snapshot?.unlocked ?? [ STARTER_CROP ]);
        this.plots = snapshot?.plots.map(plot => ({ ...plot })) ?? [];
        this.pickers = snapshot?.pickers.map(picker => ({ ...picker })) ?? [];
        this.upgrades = Object.fromEntries(CROP_ORDER.map(crop => [
            crop,
            { ...UPGRADE_LEVELS, ...snapshot?.upgrades[crop] },
        ]));
        this.tutorialComplete = snapshot?.tutorialComplete ?? false;
        this.lastSettledAt = snapshot?.lastSettledAt ?? Math.floor(now);

        this.#plotCounts = Object.fromEntries(CROP_ORDER.map(crop => [ crop, 0 ]));
        this.#pickerCounts = Object.fromEntries(CROP_ORDER.map(crop => [ crop, 0 ]));
        for (const plot of this.plots) this.#plotCounts[plot.crop]++;
        for (const picker of this.pickers) this.#pickerCounts[picker.type]++;

        if (!snapshot) this.#addPlot(STARTER_CROP, now);
    }

    plotCount (crop)
    {
        return this.#plotCounts[crop] ?? 0;
    }

    getPlot (id)
    {
        return Number.isInteger(id) ? this.plots[id] : undefined;
    }

    cropStats (crop)
    {
        const { cropSpeed, cropYield: yieldLevel } = this.upgrades[crop];
        return { growMs: cropGrowthTime(crop, cropSpeed), yield: cropYield(crop, yieldLevel) };
    }

    pickerStats (crop)
    {
        const { pickerSpeed: speedLevel, pickerCapacity: capacityLevel } = this.upgrades[crop];
        return { speed: pickerSpeed(crop, speedLevel), capacity: pickerCapacity(crop, capacityLevel) };
    }

    harvest (plotId, now, expectedRipeAt = undefined)
    {
        const plot = this.getPlot(plotId);
        if (!plot || !Number.isFinite(now) || now < plot.ripeAt) return null;
        if (expectedRipeAt !== undefined && expectedRipeAt !== plot.ripeAt) return null;

        const coins = plot.yield;
        this.#startCycle(plot, now);
        this.coins += coins;
        return { plot, coins };
    }

    offer (kind, crop)
    {
        if (!Object.hasOwn(CROPS, crop)) return null;
        const profile = CROPS[crop];
        const unlocked = this.unlocked.has(crop);
        const lockedReason = unlocked ? undefined : `Unlock ${crop} first`;

        if (kind === 'unlock')
        {
            if (unlocked) return this.#quote(0n, 'Already unlocked');
            const previous = CROP_ORDER[CROP_ORDER.indexOf(crop) - 1];
            const reason = this.unlocked.has(previous) ? undefined : `Unlock ${previous} first`;
            return this.#quote(BigInt(profile.unlockCost), reason);
        }
        if (kind === 'plot')
        {
            return this.#quote(plotPrice(profile.plot, this.plotCount(crop) + 1), lockedReason);
        }
        if (kind === 'picker')
        {
            return this.#quote(purchasePrice(WORKERS.picker[crop], this.#pickerCounts[crop]), lockedReason);
        }
        if (!Object.hasOwn(UPGRADES, kind)) return null;

        const { maxLevel, priceMultiplier } = UPGRADES[kind];
        const level = this.upgrades[crop][kind];
        const limit = Math.min(maxLevel ?? MAX_SUPPORTED_UPGRADE_LEVEL, MAX_SUPPORTED_UPGRADE_LEVEL);
        const maxed = level >= limit;
        const reason = lockedReason ?? (maxed ? 'Max level' : undefined);
        const price = maxed ? 0n : scaleCoins(profile.upgrades[kind], priceMultiplier, level, true);
        const effect = upgradeEffect(kind, crop, level + (maxed ? 0 : 1));
        // If a release lowers a cap, an already earned level remains effective.
        const displayedLimit = maxed || maxLevel !== undefined ? Math.max(level, limit) : undefined;
        return { ...this.#quote(price, reason), level, maxLevel: displayedLimit, effect };
    }

    purchase (kind, crop, now)
    {
        if (!Number.isFinite(now)) return null;
        const quote = this.offer(kind, crop);
        if (!quote?.enabled) return null;

        this.coins -= quote.price;
        if (kind === 'unlock' || kind === 'plot')
        {
            if (kind === 'unlock') this.unlocked.add(crop);
            return { plot: this.#addPlot(crop, now) };
        }
        if (kind === 'picker')
        {
            const picker = { id: `w${this.pickers.length}`, type: crop };
            this.pickers.push(picker);
            this.#pickerCounts[crop]++;
            const tutorialCompleted = !this.tutorialComplete && TUTORIAL_PICKER_TYPES.every(type => this.#pickerCounts[type] > 0);
            if (tutorialCompleted) this.tutorialComplete = true;
            return { picker, tutorialCompleted };
        }

        this.upgrades[crop][kind]++;
        return {};
    }

    #quote (price, reason)
    {
        const disabledReason = reason ?? (this.coins < price ? 'Not enough coins' : undefined);
        return { price, enabled: disabledReason === undefined, reason: disabledReason };
    }

    #addPlot (crop, now)
    {
        const plot = { id: this.plots.length, crop };
        this.#startCycle(plot, now);
        this.plots.push(plot);
        this.#plotCounts[crop]++;
        return plot;
    }

    #startCycle (plot, now)
    {
        const { growMs, yield: coins } = this.cropStats(plot.crop);
        plot.plantedAt = Math.floor(now);
        plot.ripeAt = plot.plantedAt + growMs;
        plot.yield = coins;
    }
}
