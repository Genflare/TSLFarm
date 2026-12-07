import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import { Mascot } from './Mascot.js';

function makeActor ()
{
    const sprite = Object.assign(new EventEmitter(), {
        x: 0, y: 0, anims: {}, flipX: false,
        setOrigin () { return this; }, setDepth () {},
        play (key) { this.clip = key; },
        setFlipX (flip) { this.flipX = flip; },
        setPosition (x, y) { this.x = x; this.y = y; },
        destroy () { this.removeAllListeners(); }
    });
    const scene = {anims: {exists: () => true}, add: {sprite: () => sprite}};
    return new Mascot(scene, 0, 0, {crop: 'kiwi', role: 'planter', speed: 40});
}

test('walking matches travel speed, keeps its facing, and resets cadence for planting and breathing', () =>
{
    const actor = makeActor();
    const {sprite} = actor;
    const actionEvent = 'animationcomplete-mascot-kiwi-planter-action';
    assert.equal(sprite.clip, 'mascot-kiwi-planter-idle');

    actor.walkTo(-40, 0);
    assert.equal(sprite.anims.timeScale, 0.55);
    assert.equal(sprite.flipX, true);
    actor.update(1);
    assert.equal(sprite.x, -40);
    assert.equal(sprite.clip, 'mascot-kiwi-planter-idle');
    assert.equal(sprite.anims.timeScale, 1);
    assert.equal(sprite.flipX, true);

    actor.speed = 220;
    actor.walkTo(50, 0);
    assert.equal(sprite.anims.timeScale, 1.8);
    assert.equal(sprite.flipX, false);

    let finished = 0;
    actor.playAction(() => finished++);
    sprite.emit('animationcomplete-mascot-strawberry-picker-action');
    assert.equal(finished, 0);
    assert.equal(sprite.clip, 'mascot-kiwi-planter-action');
    assert.equal(sprite.anims.timeScale, 1);
    sprite.emit(actionEvent);
    sprite.emit(actionEvent);
    assert.equal(finished, 1);
    assert.equal(sprite.clip, 'mascot-kiwi-planter-idle');
});

test('interrupting or destroying a worker removes its unfinished action callback', () =>
{
    const actor = makeActor();
    const actionEvent = 'animationcomplete-mascot-kiwi-planter-action';
    let finished = 0;
    actor.playAction(() => finished++);
    actor.walkTo(45, 0);
    actor.sprite.emit(actionEvent);
    assert.equal(actor.sprite.clip, 'mascot-kiwi-planter-walk');
    actor.playAction(() => finished++);
    actor.destroy();
    actor.sprite.emit(actionEvent);
    assert.equal(finished, 0);
});
