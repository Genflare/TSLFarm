import { FarmState } from '../economy/FarmState.js';
import { SAVE_KEY, SaveStore } from './SaveStore.js';
import { settleOffline } from './settleOffline.js';

const CHECKPOINT_MS = 5000;
const TAB_WAIT_MS = 350;
const TAB_BUSY = 'Your farm is open in another tab.';
const TAB_CHANGED = 'Your farm changed in another tab. Switch back here to reload it.';
const STORAGE_UNAVAILABLE = 'Progress is available for this session. Browser saving is unavailable.';
const NEWER_SAVE = 'This browser has a newer farm save. This session is temporary.';

export class FarmSession
{
    constructor ({ onRestore, onPause, onStatus, browser = globalThis.window, store = new SaveStore(),
        wallNow = Date.now, elapsedNow = () => performance.now() })
    {
        this.browser = browser;
        this.document = browser.document;
        this.store = store;
        this.wallNow = wallNow;
        this.elapsedNow = elapsedNow;
        this.onRestore = onRestore;
        this.onPause = onPause;
        this.onStatus = onStatus;
        this.farm = null;
        this.attempt = null;
        this.active = false;
        this.volatile = false;
        this.pageAway = false;
        this.frozen = false;
        this.started = false;
        this.destroyed = false;

        this.actions = new AbortController();
    }

    start ()
    {
        if (this.started || this.destroyed) return this.attempt?.ready ?? Promise.resolve();
        this.started = true;
        const { signal } = this.actions;
        this.document.addEventListener('visibilitychange', () =>
        {
            if (this.document.hidden) this.pause();
            else this.resume();
        }, { signal });
        this.document.addEventListener('freeze', () =>
        {
            this.frozen = true;
            this.pause();
        }, { signal });
        this.document.addEventListener('resume', () =>
        {
            this.frozen = false;
            this.resume();
        }, { signal });
        this.browser.addEventListener('pagehide', () =>
        {
            this.pageAway = true;
            this.pause();
        }, { signal });
        this.browser.addEventListener('pageshow', () =>
        {
            this.pageAway = false;
            this.frozen = false;
            this.resume();
        }, { signal });
        this.browser.addEventListener('focus', () => this.resume(), { signal });
        this.browser.addEventListener('storage', (event) =>
        {
            if ((event.key === SAVE_KEY || event.key === null) && this.active && !this.volatile && this.store.didChange())
            {
                this.loseOwnership();
            }
        }, { signal });

        this.checkpointTimer = this.browser.setInterval(() => this.checkpoint(), CHECKPOINT_MS);
        return this.resume() ?? Promise.resolve();
    }

    resume ()
    {
        if (this.destroyed || this.document.hidden || this.pageAway || this.frozen) return;
        if (this.attempt) return this.attempt.ready;

        const attempt = { controller: new AbortController() };
        attempt.ready = new Promise((resolve) => { attempt.finish = resolve; });
        this.attempt = attempt;

        const { signal } = attempt.controller;
        const restore = async (keepLock) =>
        {
            this.browser.clearTimeout(attempt.waitTimer);
            if (signal.aborted) return;
            await this.restore(attempt);
            if (!signal.aborted && this.active && keepLock && !this.volatile)
            {
                await new Promise((resolve) => { attempt.release = resolve; });
            }
        };

        // Only use revision checks where the browser cannot provide cross-tab locking.
        const locks = this.browser.navigator?.locks;
        if (locks && !this.volatile)
        {
            attempt.waitTimer = this.browser.setTimeout(() => this.onStatus(TAB_BUSY), TAB_WAIT_MS);
            let acquired = false;
            const request = async () => locks.request(SAVE_KEY, { signal }, () =>
            {
                acquired = true;
                return restore(true);
            });
            request().catch((error) =>
            {
                if (signal.aborted) return;
                if (acquired) this.failRestore(attempt, error);
                else restore(false).catch((failure) => this.failRestore(attempt, failure));
            });
        }
        else restore(false).catch((error) => this.failRestore(attempt, error));

        return attempt.ready;
    }

    async restore (attempt)
    {
        const returnedAt = this.wallNow();
        const elapsedAt = this.elapsedNow();
        const loaded = this.volatile ? { status: 'volatile', snapshot: { ...this.farm, unlocked: [...this.farm.unlocked] } }
            : this.store.load();
        const farm = new FarmState(returnedAt, loaded.snapshot);
        const offlineCoins = await settleOffline(farm, returnedAt, { signal: attempt.controller.signal });
        if (attempt.controller.signal.aborted) return;

        this.farm = farm;
        this.clockStart = farm.lastSettledAt;
        this.elapsedStart = elapsedAt;
        if (loaded.status === 'newer') this.useVolatile(NEWER_SAVE);
        else if (loaded.status === 'unavailable') this.useVolatile(STORAGE_UNAVAILABLE);

        if (!this.volatile)
        {
            const saved = this.store.write(farm);
            if (saved === 'conflict')
            {
                this.loseOwnership();
                return;
            }
            if (saved === 'unavailable') this.useVolatile(STORAGE_UNAVAILABLE);
            else this.onStatus('');
        }

        this.active = true;
        this.onRestore(farm, { offlineCoins });
        attempt.finish(farm);
    }

    failRestore (attempt, error)
    {
        if (attempt.controller.signal.aborted) return;
        console.error('Could not restore the farm.', error);
        this.pause(false);
        this.onStatus('The farm could not load. Reload the page to try again.');
    }

    useVolatile (message)
    {
        this.volatile = true;
        this.attempt?.release?.();
        this.onStatus(message);
    }

    loseOwnership ()
    {
        this.pause(false);
        this.onStatus(TAB_CHANGED);
    }

    now ()
    {
        if (!this.active) return this.farm?.lastSettledAt ?? this.wallNow();
        return Math.floor(this.clockStart + Math.max(0, this.elapsedNow() - this.elapsedStart));
    }

    writeCheckpoint ()
    {
        this.farm.lastSettledAt = Math.max(this.farm.lastSettledAt, this.now());
        if (this.volatile) return;

        const saved = this.store.write(this.farm);
        if (saved === 'unavailable') this.useVolatile(STORAGE_UNAVAILABLE);
        return saved;
    }

    checkpoint ()
    {
        if (this.active && this.writeCheckpoint() === 'conflict') this.loseOwnership();
    }

    pause (save = true)
    {
        if (this.active)
        {
            this.onPause();
            if (save) this.writeCheckpoint();
            this.active = false;
        }

        const attempt = this.attempt;
        this.attempt = null;
        if (attempt)
        {
            this.browser.clearTimeout(attempt.waitTimer);
            attempt.controller.abort();
            attempt.release?.();
            attempt.finish();
        }
    }

    destroy ()
    {
        if (this.destroyed) return;
        this.destroyed = true;
        this.pause();
        this.actions.abort();
        this.browser.clearInterval(this.checkpointTimer);
    }
}
