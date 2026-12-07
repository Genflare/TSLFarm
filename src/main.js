import { installReleaseUpdates } from './release.js';

async function openFarm ()
{
    const startup = document.getElementById('farm-startup');
    try
    {
        const release = await installReleaseUpdates(document.getElementById('app'));
        const {default: StartGame} = await import('./game/main.js');
        const game = StartGame('game-container');
        game.events.once('tslfarm:assets-ready', () => release?.prepareOffline().catch(() => {}));
        startup.remove();
    }
    catch (error)
    {
        console.error(error);
        startup.textContent = 'The farm could not load. Reload to try again.';
    }
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', openFarm, {once: true});
else openFarm();
