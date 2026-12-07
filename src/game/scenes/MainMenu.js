import { Scene } from 'phaser';

export class MainMenu extends Scene
{
    constructor ()
    {
        super('MainMenu');
    }

    create ()
    {
        //  Center on the portrait canvas (read live size, don't hardcode).
        const { width, height } = this.scale;
        const cx = width / 2;

        this.cameras.main.setBackgroundColor('#dff3e3');

        this.add.image(cx, height * 0.38, 'logo');

        this.add.text(cx, height * 0.58, 'Tap to start', {
            fontFamily: 'Arial Black', fontSize: 32, color: '#3a6b4a',
            align: 'center'
        }).setOrigin(0.5);

        this.input.once('pointerdown', () => {

            this.scene.start('Game');

        });
    }
}
