import { ASSETS, FRAMES, WALK_CADENCE, mascotAnimationKey } from '../config/assets.js';
import { ISO } from '../config/world.js';

export class Mascot
{
    constructor (scene, x, y, {crop, role, speed})
    {
        this.scene = scene;
        this.speed = speed;
        this.crop = crop;
        this.role = role;
        this.fallback = FRAMES.mascot.planter[crop];
        this.hasClips = scene.anims.exists(mascotAnimationKey(crop, role, 'idle'));
        const key = this.hasClips ? `mascot-${crop}` : 'mascot';
        this.sprite = scene.add.sprite(x, y, key, this.hasClips ? 0 : this.fallback.hat)
            .setOrigin(...ASSETS[key].origin);
        this.moving = false;
        this.onArrive = null;
        this.onAction = null;
        this.actionTween = null;

        this.play('idle');
        this.updateDepth();
    }

    play (clip)
    {
        if (this.hasClips)
        {
            this.sprite.play(mascotAnimationKey(this.crop, this.role, clip), true);
            const {referenceSpeed, minScale, maxScale} = WALK_CADENCE;
            this.sprite.anims.timeScale = clip === 'walk' ? Math.max(minScale, Math.min(maxScale, this.speed / referenceSpeed)) : 1;
        }
        else this.sprite.setFrame(clip === 'action' ? this.fallback.plant : this.fallback.hat);
    }

    walkTo (x, y, onArrive = null)
    {
        this.clearAction();
        this.targetX = x;
        this.targetY = y;
        this.onArrive = onArrive;
        this.moving = true;
        if (Math.abs(x - this.sprite.x) > 1) this.sprite.setFlipX(x < this.sprite.x);
        this.play('walk');
    }

    stop ()
    {
        this.moving = false;
        this.onArrive = null;
        this.clearAction();
        this.play('idle');
    }

    updateDepth ()
    {
        this.sprite.setDepth(this.sprite.y / (ISO.tileHeight / 2) + 0.6);
    }

    update (dt)
    {
        if (!this.moving) return;

        const dx = this.targetX - this.sprite.x;
        const dy = this.targetY - this.sprite.y;
        const distance = Math.hypot(dx, dy);
        const step = this.speed * dt;
        if (distance <= step)
        {
            this.sprite.setPosition(this.targetX, this.targetY);
            this.updateDepth();

            const onArrive = this.onArrive;
            this.moving = false;
            this.onArrive = null;
            this.play('idle');
            onArrive?.();
            return;
        }

        this.sprite.x += dx / distance * step;
        this.sprite.y += dy / distance * step;
        this.updateDepth();
    }

    playAction (done)
    {
        this.stop();
        const finish = () =>
        {
            this.onAction = null;
            this.actionTween = null;
            this.sprite.scaleY = 1;
            this.play('idle');
            done?.();
        };

        if (this.hasClips)
        {
            const event = `animationcomplete-${mascotAnimationKey(this.crop, this.role, 'action')}`;
            this.onAction = {event, finish};
            this.sprite.once(event, finish);
            this.play('action');
        }
        else
        {
            this.play('action');
            this.actionTween = this.scene.tweens.add({
                targets: this.sprite, scaleY: 0.86, duration: 250, yoyo: true,
                onComplete: finish
            });
        }
    }

    clearAction ()
    {
        if (this.onAction) this.sprite.off(this.onAction.event, this.onAction.finish);
        if (this.actionTween) this.actionTween.stop();
        this.onAction = null;
        this.actionTween = null;
        this.sprite.scaleY = 1;
    }

    destroy ()
    {
        this.clearAction();
        this.sprite.destroy();
        this.onArrive = null;
    }
}
