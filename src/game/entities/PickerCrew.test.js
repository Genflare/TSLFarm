import assert from 'node:assert/strict';
import test from 'node:test';
import { FarmState } from '../economy/FarmState.js';
import { PickerCrew } from './PickerCrew.js';

function createFixture (positions, pickerCount = 1)
{
    const scene = {
        anims: { exists: () => true },
        add: {
            sprite (x, y)
            {
                return {
                    x, y, anims: {}, setOrigin () { return this; }, setDepth () {}, setFlipX () {},
                    setPosition (nextX, nextY) { this.x = nextX; this.y = nextY; },
                    play () {}, once () {}, off () {}, destroy () {}
                };
            }
        }
    };
    const farm = new FarmState(0);
    farm.coins = 2_000n;
    for (let i = 1; i < positions.length; i++) farm.purchase('plot', 'strawberry', 0);
    for (let i = 0; i < pickerCount; i++) farm.purchase('picker', 'strawberry', 0);

    const harvested = [];
    const crew = new PickerCrew(scene, farm, {
        home: {x: 0, y: 0},
        positionOf: id => positions[id],
        takeHarvest: (id, now, ripeAt) =>
        {
            const result = farm.harvest(id, now, ripeAt);
            if (result)
            {
                harvested.push(id);
                crew.setRipe(id, false);
            }
            return result;
        }
    });
    crew.sync();
    for (const plot of farm.plots.slice().reverse()) crew.setRipe(plot.id, true);
    return {crew, farm, harvested};
}

test('a manual harvest cancels a claimed cycle and the picker takes the next nearest job', () =>
{
    const {crew, farm, harvested} = createFixture([{x: 60, y: 0}, {x: -60, y: 0}]);
    crew.update(3_000, 0);
    assert.equal(crew.claims.get(0).worker.id, 'w0');
    crew.update(3_100, 0.1);

    assert.ok(farm.harvest(0, 3_100, 3_000));
    crew.setRipe(0, false);
    crew.cancelClaim(0);
    crew.update(3_100, 0);
    assert.equal(crew.claims.has(0), false);
    assert.equal(crew.claims.get(1).worker.id, 'w0');
    crew.update(4_000, 0.9);
    assert.deepEqual(harvested, [1]);
    assert.equal(farm.getPlot(0).plantedAt, 3_100);
    assert.equal(crew.claims.size, 0);
});

test('a removed picker releases its claim for a waiting picker', () =>
{
    const {crew, farm, harvested} = createFixture([{x: 50, y: 0}], 2);
    crew.update(3_000, 0);
    assert.equal(crew.claims.size, 1);
    assert.equal(crew.claims.get(0).worker.id, 'w0');

    farm.pickers.shift();
    crew.sync();
    crew.update(3_000, 0);
    assert.equal(crew.claims.get(0).worker.id, 'w1');
    crew.update(3_500, 0.5);
    assert.deepEqual(harvested, [0]);
    crew.destroy();
    assert.equal(crew.claims.size, 0);
});

test('upgraded speed applies on the next leg and capacity applies on the next basket trip', () =>
{
    const {crew, farm, harvested} = createFixture([
        {x: 60, y: 0}, {x: 90, y: 0}, {x: 120, y: 0}
    ]);
    crew.update(3_000, 0);
    const worker = crew.workers.get('w0');
    assert.equal(worker.capacity, 1);
    assert.equal(worker.actor.speed, 120);

    farm.purchase('pickerSpeed', 'strawberry', 3_100);
    farm.purchase('pickerCapacity', 'strawberry', 3_100);
    assert.equal(worker.actor.speed, 120);
    assert.equal(worker.capacity, 1);

    crew.update(3_500, 0.5);
    assert.deepEqual(harvested, [0]);
    crew.update(3_999, 0.499);
    assert.equal(worker.actor.sprite.x, 60);
    crew.update(4_000, 0.001);
    assert.equal(worker.actor.speed, 138);
    crew.update(4_500, 0.5);
    assert.equal(worker.actor.sprite.x, 0);
    assert.equal(worker.capacity, 2);
    crew.update(5_200, 0.7);
    crew.update(5_700, 0.5);
    crew.update(6_000, 0.3);
    assert.deepEqual(harvested, [0, 1, 2]);
    assert.equal(worker.cargo, 2);
});
