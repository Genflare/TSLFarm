import { Game as MainGame } from './scenes/Game';
import { Preloader } from './scenes/Preloader';
import { AUTO, Game, Scale } from 'phaser';

//  The Skin Lovers — Farm Game.
//  Mobile-first, PORTRAIT orientation (see docs/DESIGN_SPEC.md §2).
//  Base resolution is a 9:16 phone canvas. FIT + CENTER_BOTH keeps that
//  aspect ratio: it fills a portrait phone and letterboxes/centers neatly
//  in a desktop browser.
//
//  Find out more information about the Game Config at:
//  https://docs.phaser.io/api-documentation/typedef/types-core#gameconfig
const config = {
    type: AUTO,
    parent: 'game-container',
    backgroundColor: '#cfe8d4', // soft, cozy bars behind the canvas
    scale: {
        mode: Scale.FIT,
        autoCenter: Scale.CENTER_BOTH,
        width: 540,   // 9:16 portrait — logical design resolution
        height: 960,
        autoRound: true // floor display sizes — crisper on low-end phones
    },
    scene: [Preloader, MainGame]
};

const StartGame = (parent) => {

    return new Game({ ...config, parent });

}

export default StartGame;
