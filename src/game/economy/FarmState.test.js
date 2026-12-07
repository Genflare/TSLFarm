import assert from 'node:assert/strict';
import test from 'node:test';
import { FarmState } from './FarmState.js';
import { formatCoins } from './pricing.js';

test('a ripe cycle can be paid only once even if its stale worker arrives after regrowth', () =>
{
    const farm = new FarmState(1000);
    const firstRipeAt = farm.getPlot(0).ripeAt;

    assert.equal(farm.harvest(0, firstRipeAt - 1), null);
    const harvested = farm.harvest(0, firstRipeAt, firstRipeAt);
    assert.equal(harvested.coins, 1n);
    assert.equal(harvested.plot.ripeAt, firstRipeAt + 3000);
    assert.equal(farm.harvest(0, firstRipeAt, firstRipeAt), null);
    assert.equal(farm.harvest(0, harvested.plot.ripeAt, firstRipeAt), null);
    assert.equal(farm.coins, 1n);
});

test('plots and picker types have distinct curves and included plots do not count as paid', () =>
{
    const farm = new FarmState(1000);
    farm.coins = 5000n;

    assert.equal(farm.purchase('unlock', 'yuzu', 1000), null);
    assert.equal(farm.purchase('unlock', 'kiwi', 1000).plot.crop, 'kiwi');
    assert.equal(farm.purchase('unlock', 'yuzu', 1000).plot.crop, 'yuzu');
    assert.equal(farm.coins, 4900n);
    assert.equal(farm.offer('plot', 'strawberry').price, 10n);
    assert.equal(farm.offer('plot', 'kiwi').price, 15n);
    assert.equal(farm.offer('plot', 'yuzu').price, 40n);
    farm.purchase('plot', 'kiwi', 1000);
    assert.equal(farm.offer('plot', 'kiwi').price, 18n);
    assert.equal(farm.offer('plot', 'strawberry').price, 10n);

    for (const price of [ 25n, 32n, 40n, 49n, 62n ])
    {
        assert.equal(farm.offer('picker', 'strawberry').price, price);
        assert.ok(farm.purchase('picker', 'strawberry', 1000));
    }
    assert.equal(farm.offer('picker', 'kiwi').price, 40n);
    assert.equal(farm.offer('picker', 'yuzu').price, 600n);
});

test('crop upgrades start with the next cycle and picker speed levels stop at the cap', () =>
{
    const farm = new FarmState(1000);
    farm.coins = 5000n;
    farm.purchase('cropSpeed', 'strawberry', 2000);
    farm.purchase('cropYield', 'strawberry', 2000);

    assert.equal(farm.getPlot(0).ripeAt, 4000);
    const harvest = farm.harvest(0, 4000);
    assert.equal(harvest.coins, 1n);
    assert.deepEqual(harvest.plot, { id: 0, crop: 'strawberry', plantedAt: 4000, ripeAt: 6700, yield: 2n });

    for (let level = 0; level < 5; level++) assert.ok(farm.purchase('pickerSpeed', 'strawberry', 4000));
    const balance = farm.coins;
    assert.equal(farm.purchase('pickerSpeed', 'strawberry', 4000), null);
    assert.equal(farm.offer('pickerSpeed', 'strawberry').reason, 'Max level');
    assert.equal(farm.coins, balance);
    assert.equal(farm.pickerStats('strawberry').speed, 210);
});

test('purchases spend exact large coin amounts and complete the tutorial on the third type', () =>
{
    const farm = new FarmState(1000);
    farm.coins = 19n;
    assert.equal(farm.purchase('unlock', 'kiwi', 1000), null);
    assert.equal(farm.coins, 19n);
    const largeBalance = 123_456_789_123_456_789_123n;
    farm.coins = largeBalance;
    farm.purchase('unlock', 'kiwi', 1000);
    farm.purchase('unlock', 'yuzu', 1000);

    assert.deepEqual(farm.purchase('picker', 'yuzu', 1000), { picker: { id: 'w0', type: 'yuzu' }, tutorialCompleted: false });
    assert.equal(farm.purchase('picker', 'strawberry', 1000).tutorialCompleted, false);
    assert.equal(farm.purchase('picker', 'kiwi', 1000).tutorialCompleted, true);
    assert.equal(farm.tutorialComplete, true);
    assert.equal(farm.coins, largeBalance - 765n);
    assert.equal(formatCoins(1234n), '1.2K');
    assert.equal(formatCoins(1234567890123456789012n), '1.2e21');
});
