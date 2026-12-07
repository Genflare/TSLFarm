import { Scene } from 'phaser';
import { ASSETS, MASCOT_CLIPS, mascotAnimationKey } from '../config/assets.js';
import { CROP_ORDER } from '../config/balance.js';

export class Preloader extends Scene
{
    constructor ()
    {
        super('Preloader');
    }

    init ()
    {
        //  Center everything on the portrait canvas (read live size, don't hardcode).
        const { width, height } = this.scale;
        const cx = width / 2;
        const cy = height / 2;

        this.cameras.main.setBackgroundColor('#dff3e3');

        //  A simple progress bar. This is the outline of the bar.
        const barWidth = Math.min(360, width - 80);
        this.add.rectangle(cx, cy, barWidth + 8, 32).setStrokeStyle(1, 0x3a6b4a);

        //  This is the progress bar itself. It grows from the left as assets load.
        const bar = this.add.rectangle(cx - barWidth / 2, cy, 4, 28, 0x3a6b4a).setOrigin(0, 0.5);

        //  Use the 'progress' event emitted by the LoaderPlugin to update the loading bar
        this.load.on('progress', (progress) => {

            bar.width = 4 + ((barWidth - 4) * progress);

        });
    }

    preload ()
    {
        //  All game art lives under public/assets/.
        this.load.setPath(`${import.meta.env.BASE_URL}assets`);

        //  Load every game sprite sheet from the asset manifest. This is the
        //  real loading pathway: dropping real sprite sheets into public/assets/
        //  under the same file names (keeping these keys) needs no code change
        //  here — only a frame-size tweak in config/assets.js if sizes differ.
        for (const [key, def] of Object.entries(ASSETS))
        {
            this.load.spritesheet(key, def.url, {
                frameWidth: def.frameWidth,
                frameHeight: def.frameHeight
            });
        }
    }

    create ()
    {
        for (const crop of CROP_ORDER)
        {
            const texture = `mascot-${crop}`;
            if (!this.textures.exists(texture)) continue;

            for (const [role, clips] of Object.entries(MASCOT_CLIPS))
            {
                for (const [clip, [start, count, frameRate]] of Object.entries(clips))
                {
                    this.anims.create({
                        key: mascotAnimationKey(crop, role, clip),
                        frames: this.anims.generateFrameNumbers(texture, { start, end: start + count - 1 }),
                        frameRate,
                        repeat: clip === 'action' ? 0 : -1
                    });
                }
            }
        }
        this.game.events.emit('tslfarm:assets-ready');
        this.scene.start('Game');
    }
}
