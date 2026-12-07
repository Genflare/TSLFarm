import assert from 'node:assert/strict';
import test from 'node:test';
import { WAREHOUSE } from '../src/game/config/world.js';
import { FarmState } from '../src/game/economy/FarmState.js';
import { SaveStore } from '../src/game/persistence/SaveStore.js';
import { plotCellForIndex } from '../src/game/world/layout.js';

function snapshot (farm)
{
    const {coins, unlocked, plots, pickers, upgrades, tutorialComplete} = farm;
    return structuredClone({coins, unlocked, plots, pickers, upgrades, tutorialComplete});
}

test('each purchase deducts exactly its quote and grants only the chosen item', () =>
{
    const offers = [
        ['unlock', 'kiwi', 20n, (state) => ({
            ...state, unlocked: new Set(['strawberry', 'kiwi']),
            plots: [...state.plots, {id: 1, crop: 'kiwi', plantedAt: 1000, ripeAt: 13000, yield: 8n}]
        })],
        ['plot', 'strawberry', 10n, (state) => ({
            ...state, plots: [...state.plots, {...state.plots[0], id: 1}]
        })],
        ['picker', 'strawberry', 25n, (state) => ({
            ...state, pickers: [{id: 'w0', type: 'strawberry'}]
        })],
        ['cropSpeed', 'strawberry', 12n],
        ['cropYield', 'strawberry', 15n],
        ['pickerSpeed', 'strawberry', 30n],
        ['pickerCapacity', 'strawberry', 35n],
    ];

    for (const [kind, crop, price, grant] of offers)
    {
        const farm = new FarmState(1000);
        farm.coins = price - 1n;
        const original = snapshot(farm);
        assert.equal(farm.offer(kind, crop).price, price);
        assert.equal(farm.offer(kind, crop).reason, 'Not enough coins');
        assert.equal(farm.purchase(kind, crop, 1000), null);
        assert.deepEqual(snapshot(farm), original);

        farm.coins = price;
        const paid = {...snapshot(farm), coins: 0n};
        if (!grant) paid.upgrades[crop][kind]++;

        assert.ok(farm.purchase(kind, crop, 1000));
        assert.deepEqual(snapshot(farm), grant ? grant(paid) : paid, kind);
    }

    const farm = new FarmState(1000);
    farm.coins = 1000n;
    const original = snapshot(farm);
    for (const kind of ['unlock', 'plot', 'picker', 'cropSpeed', 'cropYield', 'pickerSpeed', 'pickerCapacity'])
    {
        assert.equal(farm.offer(kind, 'yuzu').enabled, false);
        assert.equal(farm.purchase(kind, 'yuzu', 1000), null);
    }
    assert.deepEqual(snapshot(farm), original);

    assert.ok(farm.purchase('unlock', 'kiwi', 1000));
    const afterUnlock = snapshot(farm);
    assert.equal(farm.purchase('unlock', 'kiwi', 1000), null);
    assert.deepEqual(snapshot(farm), afterUnlock);
});

test('paid plots beyond the first ring keep their types, cells and next prices after reload', () =>
{
    const farm = new FarmState(1000);
    const opening = 123456789012345678901n;
    farm.coins = opening;
    farm.purchase('unlock', 'kiwi', 1000);
    farm.purchase('unlock', 'yuzu', 1000);
    let spent = 100n;
    const bases = {strawberry: 10n, kiwi: 15n, yuzu: 40n};

    for (let count = 0n; count < 12n; count++)
    {
        for (const [crop, base] of Object.entries(bases))
        {
            const denominator = 100n ** count;
            const price = (base * 115n ** count + denominator - 1n) / denominator;
            const id = farm.plots.length;
            assert.equal(farm.offer('plot', crop).price, price);
            assert.deepEqual(farm.purchase('plot', crop, 1000).plot, farm.getPlot(id));
            assert.equal(farm.getPlot(id).crop, crop);
            spent += price;
        }
    }

    const layout = (state) => state.plots.map(({id, crop}) => ({crop, ...plotCellForIndex(id)}));
    const plots = layout(farm);
    const occupied = new Set(plots.map(({col, row}) => `${col},${row}`));
    assert.equal(plots.length, 39);
    assert.equal(occupied.size, 39);
    for (const [col, row] of WAREHOUSE.cells) assert.equal(occupied.has(`${col},${row}`), false);
    assert.ok(plots.some(({col, row}) => Math.max(Math.abs(col), Math.abs(row)) > 2));
    assert.equal(farm.coins, opening - spent);

    const data = new Map();
    const store = new SaveStore(() => ({getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value)}));
    assert.equal(store.write(farm), 'saved');
    const saved = store.load();
    assert.equal(saved.status, 'ready');
    const restored = new FarmState(1000, saved.snapshot);
    assert.deepEqual(snapshot(restored), snapshot(farm));
    assert.deepEqual(layout(restored), plots);
    for (const crop of Object.keys(bases))
        assert.equal(restored.offer('plot', crop).price, farm.offer('plot', crop).price);
});
