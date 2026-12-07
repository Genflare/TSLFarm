import assert from 'node:assert/strict';
import test from 'node:test';
import { FarmState } from '../src/game/economy/FarmState.js';
import { FarmSession } from '../src/game/persistence/FarmSession.js';
import { SAVE_KEY, SaveStore } from '../src/game/persistence/SaveStore.js';
import { settleOffline } from '../src/game/persistence/settleOffline.js';
import { CROP_ORDER, UPGRADES } from '../src/game/config/balance.js';

class MemoryStorage
{
    entries = new Map();

    getItem (key) { return this.entries.get(key) ?? null; }
    setItem (key, raw) { this.entries.set(key, raw); }
}

class TestBrowser extends EventTarget
{
    document = Object.assign(new EventTarget(), { hidden: false });
    navigator = {};
    setTimeout = setTimeout;
    clearTimeout = clearTimeout;
    setInterval = setInterval;
    clearInterval = clearInterval;
}

function farmWithPicker ()
{
    const farm = new FarmState(0);
    farm.coins = 25n;
    farm.purchase('picker', 'strawberry', 0);
    return farm;
}

test('manual growth continues through an absence without awarding coins', async () =>
{
    const farm = new FarmState(0);
    assert.equal(await settleOffline(farm, 20000), 0n);
    assert.equal(farm.getPlot(0).ripeAt, 3000);
    assert.equal(farm.harvest(0, 20000).coins, 1n);
});

test('offline settlement counts only completed trips and finishes at the saved horizon', async () =>
{
    const farm = farmWithPicker();
    assert.equal(await settleOffline(farm, 20000, { capMs: 9000 }), 2n);
    assert.equal(farm.coins, 2n);
    assert.equal(farm.getPlot(0).ripeAt, 11200);
    assert.equal(farm.lastSettledAt, 20000);
    assert.equal(await settleOffline(farm, 20000), 0n);
    assert.equal(farm.harvest(0, 20000).coins, 1n);

    const interrupted = farmWithPicker();
    assert.equal(await settleOffline(interrupted, 4099), 0n);
    assert.equal(interrupted.getPlot(0).ripeAt, 3000);
});

test('save keeps large coin values, cycle state and the offline checkpoint together', async () =>
{
    const memory = new MemoryStorage();
    const save = new SaveStore(() => memory);
    const farm = farmWithPicker();
    farm.coins = 123456789012345678901234567890n;
    assert.equal(await settleOffline(farm, 11000), 2n);
    assert.equal(save.write(farm), 'saved');

    const loaded = save.load();
    assert.equal(loaded.status, 'ready');
    assert.equal(loaded.snapshot.coins, 123456789012345678901234567892n);
    assert.equal(loaded.snapshot.plots[0].ripeAt, 11200);
    const restored = new FarmState(11000, loaded.snapshot);
    assert.equal(await settleOffline(restored, 11000), 0n);
    assert.equal(restored.coins, farm.coins);
});

test('a lower purchase cap preserves an earned level and blocks additional charges', () =>
{
    const memory = new MemoryStorage();
    const save = new SaveStore(() => memory);
    const farm = new FarmState(0);
    farm.coins = 10_000n;
    for (let i = 0; i < 5; i++) assert.ok(farm.purchase('cropSpeed', 'strawberry', 0));
    assert.equal(save.write(farm), 'saved');

    const oldCap = UPGRADES.cropSpeed.maxLevel;
    UPGRADES.cropSpeed.maxLevel = 2;
    try
    {
        const loaded = save.load();
        assert.equal(loaded.status, 'ready');
        const restored = new FarmState(0, loaded.snapshot);
        assert.equal(restored.upgrades.strawberry.cropSpeed, 5);
        assert.equal(restored.cropStats('strawberry').growMs, farm.cropStats('strawberry').growMs);
        assert.equal(restored.offer('cropSpeed', 'strawberry').reason, 'Max level');
        assert.equal(restored.purchase('cropSpeed', 'strawberry', 0), null);
        assert.equal(restored.coins, farm.coins);
    }
    finally { UPGRADES.cropSpeed.maxLevel = oldCap; }
});

test('an appended crop keeps completed tutorials and supplies a zeroed locked upgrade row', () =>
{
    const memory = new MemoryStorage();
    const save = new SaveStore(() => memory);
    const farm = new FarmState(0);
    farm.coins = 1_000n;
    for (const crop of CROP_ORDER)
    {
        if (crop !== 'strawberry') assert.ok(farm.purchase('unlock', crop, 0));
        assert.ok(farm.purchase('picker', crop, 0));
    }
    assert.equal(save.write(farm), 'saved');

    CROP_ORDER.push('future-crop');
    try
    {
        const loaded = save.load();
        assert.equal(loaded.status, 'ready');
        assert.equal(loaded.snapshot.tutorialComplete, true);
        assert.deepEqual(loaded.snapshot.upgrades['future-crop'], {
            cropSpeed: 0, cropYield: 0, pickerSpeed: 0, pickerCapacity: 0,
        });
    }
    finally { CROP_ORDER.pop(); }
});

test('corrupt saves can be backed up and newer versions stay intact', () =>
{
    const memory = new MemoryStorage();
    const save = new SaveStore(() => memory);
    memory.setItem(SAVE_KEY, 'unfinished{');
    assert.equal(save.load().status, 'corrupt');
    assert.equal(memory.getItem(`${SAVE_KEY}-corrupt`), 'unfinished{');
    assert.equal(save.write(new FarmState(0)), 'saved');

    const newer = JSON.stringify({ version: 2, anotherFeature: true });
    memory.setItem(SAVE_KEY, newer);
    assert.equal(save.load().status, 'newer');
    assert.equal(save.write(new FarmState(0)), 'unavailable');
    assert.equal(memory.getItem(SAVE_KEY), newer);
});

test('a stale writer cannot overwrite a changed save', () =>
{
    const memory = new MemoryStorage();
    const first = new SaveStore(() => memory);
    const second = new SaveStore(() => memory);
    assert.equal(first.load().status, 'missing');
    assert.equal(second.load().status, 'missing');
    assert.equal(first.write(farmWithPicker()), 'saved');
    assert.equal(second.didChange(), true);
    assert.equal(second.write(new FarmState(0)), 'conflict');
});

test('hiding a running farm and resuming settles once and handles a clock rollback', async (t) =>
{
    const browser = new TestBrowser();
    const memory = new MemoryStorage();
    const store = new SaveStore(() => memory);
    let wall = 10000;
    let elapsed = 1000;
    let pauses = 0;
    const restores = [];
    const session = new FarmSession({
        browser, store, wallNow: () => wall, elapsedNow: () => elapsed,
        onRestore: (farm, info) => restores.push({ farm, ...info }), onPause: () => pauses++, onStatus: () => {},
    });
    t.after(() => session.destroy());

    const farm = await session.start();
    farm.coins = 25n;
    farm.purchase('picker', 'strawberry', session.now());
    session.checkpoint();
    browser.document.hidden = true;
    browser.document.dispatchEvent(new Event('visibilitychange'));
    assert.equal(pauses, 1);

    wall = 20000;
    browser.document.hidden = false;
    browser.document.dispatchEvent(new Event('visibilitychange'));
    await session.resume();
    assert.equal(restores[1].offlineCoins, 2n);
    assert.equal(store.load().snapshot.coins, 2n);

    session.pause();
    wall = 18000;
    await session.resume();
    assert.equal(restores[2].offlineCoins, 0n);
    elapsed += 1000;
    assert.equal(session.now(), 21000);
});

test('blocked browser storage preserves the current temporary farm through a resume', async (t) =>
{
    const browser = new TestBrowser();
    const store = new SaveStore(() => { throw new Error('blocked'); });
    const statuses = [];
    const session = new FarmSession({ browser, store, onRestore: () => {}, onPause: () => {},
        onStatus: (status) => statuses.push(status), wallNow: () => 0, elapsedNow: () => 0 });
    t.after(() => session.destroy());

    const farm = await session.start();
    farm.coins = 25n;
    farm.purchase('picker', 'strawberry', session.now());
    assert.match(statuses[0], /session/);
    session.pause();
    const resumed = await session.resume();
    assert.equal(resumed.pickers.length, 1);
});

test('overlapping sessions hand off the latest snapshot after the active tab pauses',
    { skip: !globalThis.navigator?.locks }, async (t) =>
    {
        const memory = new MemoryStorage();
        const makeSession = () =>
        {
            const browser = new TestBrowser();
            browser.navigator = { locks: globalThis.navigator.locks };
            return new FarmSession({ browser, store: new SaveStore(() => memory),
                onRestore: () => {}, onPause: () => {}, onStatus: () => {}, wallNow: () => 0, elapsedNow: () => 0 });
        };
        const active = makeSession();
        const waiting = makeSession();
        t.after(() => { active.destroy(); waiting.destroy(); });

        const farm = await active.start();
        const opened = waiting.start();
        await new Promise((resolve) => setImmediate(resolve));
        assert.equal(waiting.farm, null);

        farm.coins = 25n;
        farm.purchase('picker', 'strawberry', 0);
        active.pause();
        const restored = await opened;
        assert.equal(restored.pickers.length, 1);
    });
