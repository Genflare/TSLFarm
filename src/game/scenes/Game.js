import { Scene } from 'phaser';
import { CROP_ORDER, WORKERS } from '../config/balance.js';
import { ASSETS, FRAMES, HARVEST_BEATS } from '../config/assets.js';
import { CAMERA, ISO, WAREHOUSE } from '../config/world.js';
import { formatCoins } from '../economy/pricing.js';
import { Mascot } from '../entities/Mascot.js';
import { PickerCrew } from '../entities/PickerCrew.js';
import { FarmSession } from '../persistence/FarmSession.js';
import { PurchasePanel } from '../ui/PurchasePanel.js';
import { EventQueue } from '../world/EventQueue.js';
import { isoToScreen, isoDepth, warehouseCenter } from '../world/iso.js';
import { plotCellForIndex } from '../world/layout.js';

const ICON = { strawberry: '🍓', kiwi: '🥝', yuzu: '🍋' };
const CROP_LABEL = { strawberry: 'Strawberry', kiwi: 'Kiwi', yuzu: 'Yuzu' };
const UPGRADE_LABEL = {
    cropSpeed: 'growth speed',
    cropYield: 'harvest yield',
    pickerSpeed: 'picker speed',
    pickerCapacity: 'basket capacity'
};
const eventOrder = (a, b) => a.time - b.time || a.plotId - b.plotId;
const cellKey = (col, row) => `${col},${row}`;

export class Game extends Scene
{
    constructor () { super('Game'); }

    create ()
    {
        this.playing = false;
        this.farm = null;
        this.views = [];
        this.viewsByCell = new Map();
        this.planters = [];
        this.payouts = new Set();
        this.harvestFlights = new Set();
        this.warehouseRipePlots = new Set();
        this.warehouseAlpha = WAREHOUSE.opacity;
        this.crew = null;
        this.drag = null;
        this.nextPlanterCheck = 0;

        this.cameras.main.setBackgroundColor('#e0ebc9');
        this.createMeadow();
        this.home = warehouseCenter();
        this.warehouse = this.add.image(this.home.x, this.home.y, 'warehouse')
            .setOrigin(...ASSETS.warehouse.origin)
            .setDisplaySize(ASSETS.warehouse.displayWidth, ASSETS.warehouse.displayHeight)
            .setAlpha(WAREHOUSE.opacity)
            .setDepth(this.home.y / (ISO.tileHeight / 2));

        this.hud = new PurchasePanel(document.getElementById('app'), section => this.purchaseItems(section));
        this.setupInput();
        this.scale.on('resize', this.applyDisplayScale, this);
        this.applyDisplayScale();

        this.session = new FarmSession({
            onRestore: (farm, result) => this.restoreFarm(farm, result),
            onPause: () => this.pauseFarm(),
            onStatus: message => this.hud.setStatus(message)
        });
        this.checkpointForUpdate = () => this.session.checkpoint();
        window.addEventListener('tslfarm:before-update', this.checkpointForUpdate);
        this.events.once('shutdown', this.shutdownFarm, this);
        this.session.start().catch(error =>
        {
            console.error(error);
            this.hud.setStatus('The farm could not open. Reload to try again.');
        });
    }

    createMeadow ()
    {
        const key = 'meadow-pattern';
        if (!this.textures.exists(key))
        {
            const texture = this.textures.createCanvas(key, 256, 256);
            const ctx = texture.getContext();
            ctx.fillStyle = '#e0ebc9';
            ctx.fillRect(0, 0, 256, 256);

            // A sparse, repeating field texture follows the camera at the world scale.
            for (let index = 0; index < 36; index++)
            {
                const x = 8 + (index * 61) % 240;
                const y = 8 + (index * 173) % 240;
                ctx.strokeStyle = index % 3 ? '#c4d3ac' : '#b5c69f';
                ctx.beginPath();
                ctx.moveTo(x - 3, y - 4);
                ctx.lineTo(x, y);
                ctx.lineTo(x + 2, y - 5);
                ctx.stroke();

                if (index % 4 === 0)
                {
                    ctx.fillStyle = index % 8 === 0 ? '#e6ba85' : '#fbf2c6';
                    ctx.beginPath();
                    ctx.ellipse(x + 5, y + 2, 2.8, 1.6, -0.3, 0, Math.PI * 2);
                    ctx.fill();
                }
            }
            texture.refresh();
        }

        this.meadow = this.add.tileSprite(this.scale.width / 2, this.scale.height / 2,
            this.scale.width, this.scale.height, key).setScrollFactor(0).setDepth(-1000000);
    }

    restoreFarm (farm, {offlineCoins})
    {
        const firstRestore = this.farm === null;
        this.clearFarmView();
        this.farm = farm;
        this.growthEvents = new EventQueue(eventOrder);
        this.plantingJobs = new Map(CROP_ORDER.map(crop => [crop, new Set()]));
        this.nextPlanterCheck = 0;

        const bounds = this.warehouse.getBounds();
        this.worldBounds = { minX: bounds.left, minY: bounds.top, maxX: bounds.right, maxY: bounds.bottom };
        this.crew = new PickerCrew(this, farm, {
            home: this.home,
            positionOf: id => this.views[id]?.position,
            takeHarvest: (id, now, ripeAt, picker) => this.harvest(id, now, ripeAt, picker)
        });
        const now = this.session.now();
        for (const plot of farm.plots) this.addPlotView(plot, now);
        this.updateCameraBounds();
        if (firstRestore) this.cameras.main.centerOn(this.home.x, this.home.y);
        this.syncPlanters();
        this.crew.sync();

        this.playing = true;
        this.hud.setAvailable(true);
        this.updateHud();
        if (offlineCoins > 0n)
        {
            const amount = offlineCoins.toLocaleString('en-US');
            this.hud.showToast('Welcome back', `Your pickers earned ${amount} ${offlineCoins === 1n ? 'coin' : 'coins'} while away.`);
        }
    }

    pauseFarm ()
    {
        this.playing = false;
        this.drag = null;
        this.hud.setAvailable(false);
    }

    clearFarmView ()
    {
        this.crew?.destroy();
        for (const planter of this.planters) planter.destroy();
        for (const view of this.views)
        {
            view.soil.destroy();
            view.fruit.destroy();
            view.ripeGlow.destroy();
        }
        for (const payout of this.payouts)
        {
            this.tweens.killTweensOf(payout);
            payout.destroy();
        }
        for (const {fruit} of this.harvestFlights) fruit.destroy();
        this.planters = [];
        this.views = [];
        this.viewsByCell.clear();
        this.payouts.clear();
        this.harvestFlights.clear();
        this.warehouseRipePlots.clear();
        this.tweens.killTweensOf(this.warehouse);
        this.warehouseAlpha = WAREHOUSE.opacity;
        this.warehouse.setAlpha(this.warehouseAlpha);
    }

    shutdownFarm ()
    {
        this.session.destroy();
        window.removeEventListener('tslfarm:before-update', this.checkpointForUpdate);
        this.clearFarmView();
        this.hud.destroy();
        this.scale.off('resize', this.applyDisplayScale, this);
        this.input.off('pointerdown', this.pointerDown, this);
        this.input.off('pointermove', this.pointerMove, this);
        this.input.off('pointerup', this.pointerUp, this);
        this.input.off('pointerupoutside', this.pointerCancel, this);
    }

    update (time, delta)
    {
        const camera = this.cameras.main;
        this.meadow.tilePositionX = camera.scrollX;
        this.meadow.tilePositionY = camera.scrollY;
        if (!this.playing) return;

        const now = this.session.now();
        const dt = Math.min(delta, 100) / 1000;
        while (this.growthEvents.peek()?.time <= now)
        {
            const {plotId, ripeAt} = this.growthEvents.pop();
            const view = this.views[plotId];
            if (view.record.ripeAt === ripeAt) this.refreshGrowth(view, now);
        }
        this.crew.update(now, dt);
        this.updateHarvestFlights(now);

        for (const planter of this.planters) planter.update(dt);
        if (now >= this.nextPlanterCheck)
        {
            this.nextPlanterCheck = now + 150;
            this.assignPlanters();
        }
    }

    addPlotView (record, now, expansion = false)
    {
        const cell = plotCellForIndex(record.id);
        const position = isoToScreen(cell.col, cell.row);
        const depth = isoDepth(cell.col, cell.row);
        const {x, y} = position;
        const designedCrop = `crop-${record.crop}`;
        const fruitKey = this.textures.exists(designedCrop) ? designedCrop : record.crop;
        const soil = this.add.image(x, y, 'plot', FRAMES.plot.empty).setOrigin(...ASSETS.plot.origin).setDepth(depth);
        const fruit = this.add.sprite(x, y, fruitKey)
            .setOrigin(...ASSETS[fruitKey].origin)
            .setDepth(depth + 0.5);
        const ripeGlow = this.add.ellipse(x, y + 2, 65, 25, 0xffd987, 0.58).setDepth(depth + 0.2);
        const behindHut = depth < this.warehouse.depth && this.warehouse.getBounds().contains(x, y) &&
            Math.abs(x - this.home.x) < ASSETS.warehouse.displayWidth / 2 - 12;
        const view = {record, cell, position, soil, fruit, ripeGlow, behindHut, planter: null};
        this.views[record.id] = view;
        this.viewsByCell.set(cellKey(cell.col, cell.row), view);
        this.expandWorldBounds(x, y);
        this.beginGrowth(view, now);
        if (expansion)
        {
            soil.setScale(0.88);
            this.tweens.add({targets: soil, scale: 1, duration: 260, ease: 'Back.Out'});
        }
    }

    beginGrowth (view, now, revealAt = now)
    {
        if (view.planter) this.releasePlanter(view.planter, true);
        view.harvestRevealAt = revealAt;
        view.plantingPending = true;
        this.plantingJobs.get(view.record.crop).delete(view);
        this.crew.setRipe(view.record.id, false);
        this.refreshGrowth(view, now);
    }

    refreshGrowth (view, now)
    {
        const {crop, plantedAt, ripeAt, id} = view.record;
        if (now < view.harvestRevealAt)
        {
            view.fruit.setFrame(FRAMES[crop].ripe);
            view.ripeGlow.setVisible(false);
            this.revealPlotBehindHut(view, true);
            this.growthEvents.push({time: view.harvestRevealAt, plotId: id, ripeAt});
            return;
        }
        const period = ripeAt - plantedAt;
        if (view.plantingPending)
        {
            view.plantingPending = false;
            if (now < plantedAt + period * 0.5) this.plantingJobs.get(crop).add(view);
        }
        const growingAt = plantedAt + Math.ceil(period * 0.24);
        const nearlyAt = plantedAt + Math.ceil(period * 0.74);
        let stage = 'ripe';
        let next;
        if (now < growingAt) { stage = 'sprout'; next = growingAt; }
        else if (now < nearlyAt) { stage = 'growing'; next = nearlyAt; }
        else if (now < ripeAt) { stage = 'nearly'; next = ripeAt; }

        view.fruit.setFrame(FRAMES[crop][stage]);
        view.ripeGlow.setVisible(stage === 'ripe');
        this.revealPlotBehindHut(view, stage === 'ripe');
        if (next !== undefined) this.growthEvents.push({time: next, plotId: id, ripeAt});
        else
        {
            this.crew.setRipe(id, true);
            if (view.planter) this.releasePlanter(view.planter, true);
            this.plantingJobs.get(crop).delete(view);
        }
    }

    revealPlotBehindHut (view, visible)
    {
        if (!view.behindHut) return;
        if (visible) this.warehouseRipePlots.add(view.record.id);
        else this.warehouseRipePlots.delete(view.record.id);

        const alpha = this.warehouseRipePlots.size ? 0.48 : WAREHOUSE.opacity;
        if (this.warehouseAlpha === alpha) return;
        this.warehouseAlpha = alpha;
        this.tweens.killTweensOf(this.warehouse);
        this.tweens.add({targets: this.warehouse, alpha, duration: 180, ease: 'Sine.InOut'});
    }

    harvest (id, now, ripeAt, picker)
    {
        if (!this.playing) return null;
        const result = this.farm.harvest(id, now, ripeAt);
        if (!result) return null;

        if (ripeAt === undefined) this.crew.cancelClaim(id);
        const view = this.views[id];
        this.beginGrowth(view, now, picker ? now + HARVEST_BEATS.contact.time : now);
        if (picker) this.launchHarvestFlight(view, picker.sprite, result.coins, now);
        else this.showPayout(view.position, result.coins);
        this.updateHud();
        this.session.checkpoint();
        return result;
    }

    launchHarvestFlight (view, picker, coins, now)
    {
        if (this.harvestFlights.size >= 16) return;
        const direction = picker.flipX ? -1 : 1;
        const fruit = this.add.text(picker.x, picker.y, ICON[view.record.crop], { fontSize: '21px' })
            .setOrigin(0.5).setDepth(picker.depth + 0.25).setVisible(false);
        const point = beat => ({x: picker.x + beat.x * direction, y: picker.y + beat.y, time: now + beat.time});
        this.harvestFlights.add({
            fruit, coins,
            start: point(HARVEST_BEATS.contact),
            lift: point(HARVEST_BEATS.lift),
            basket: point(HARVEST_BEATS.basket)
        });
    }

    updateHarvestFlights (now)
    {
        for (const flight of this.harvestFlights)
        {
            const {fruit, coins, start, lift, basket} = flight;
            if (now < start.time) continue;
            if (now >= basket.time)
            {
                this.harvestFlights.delete(flight);
                fruit.destroy();
                this.showPayout(basket, coins);
                continue;
            }

            const [from, to] = now < lift.time ? [start, lift] : [lift, basket];
            const segment = (now - from.time) / (to.time - from.time);
            const slide = segment * segment * (3 - 2 * segment);
            const progress = (now - start.time) / (basket.time - start.time);
            fruit.setVisible(true)
                .setPosition(from.x + (to.x - from.x) * slide, from.y + (to.y - from.y) * slide)
                .setScale(0.9 - 0.5 * progress)
                .setRotation(0.25 * Math.sin(progress * Math.PI) * Math.sign(basket.x - start.x));
        }
    }

    showPayout ({x, y}, coins)
    {
        if (this.payouts.size >= 12) return;
        const payout = this.add.text(x, y - 35, `+${formatCoins(coins)} ✦`, {
            fontFamily: 'system-ui, sans-serif', fontStyle: 'bold',
            fontSize: '24px', color: '#624223', stroke: '#fff7df', strokeThickness: 5
        }).setOrigin(0.5).setDepth(1000000);
        this.payouts.add(payout);
        this.tweens.add({
            targets: payout, y: y - 85, alpha: 0, duration: 950, ease: 'Cubic.Out',
            onComplete: () => { this.payouts.delete(payout); payout.destroy(); }
        });
    }

    syncPlanters ()
    {
        const {refGrowMs, plotsPerPlanter, maxPerCrop, speed} = WORKERS.planter;
        for (const [index, crop] of CROP_ORDER.entries())
        {
            const plotCount = this.farm.plotCount(crop);
            const cropWork = plotsPerPlanter * this.farm.cropStats(crop).growMs / refGrowMs;
            const desired = Math.min(maxPerCrop, Math.ceil(plotCount / cropWork));
            const existing = this.planters.filter(planter => planter.crop === crop).length;
            for (let i = existing; i < desired; i++)
            {
                const homeX = this.home.x + (index - 1) * 30 + i * 12;
                const homeY = this.home.y + 18 + (i % 2) * 12;
                const planter = new Mascot(this, homeX, homeY, {crop, role: 'planter', speed});
                planter.home = {x: homeX, y: homeY};
                planter.job = null;
                this.planters.push(planter);
            }
        }
    }

    assignPlanters ()
    {
        for (const planter of this.planters)
        {
            if (planter.job) continue;
            let best = null;
            let distance = Infinity;
            for (const candidate of this.plantingJobs.get(planter.crop))
            {
                if (candidate.planter) continue;
                const {x, y} = candidate.position;
                const next = Math.hypot(x - planter.sprite.x, y + 22 - planter.sprite.y);
                if (next >= distance) continue;
                best = candidate;
                distance = next;
            }

            if (!best)
            {
                const {x, y} = planter.home;
                if (!planter.moving && Math.hypot(x - planter.sprite.x, y - planter.sprite.y) > 4)
                    planter.walkTo(x, y);
                continue;
            }

            planter.job = best;
            best.planter = planter;
            planter.walkTo(best.position.x, best.position.y + 22,
                () => planter.playAction(() => this.releasePlanter(planter)));
        }
    }

    releasePlanter (planter, cancel = false)
    {
        const view = planter.job;
        if (!view) return;
        planter.job = null;
        view.planter = null;
        this.plantingJobs.get(planter.crop).delete(view);
        if (cancel) planter.stop();
    }

    purchase (kind, crop)
    {
        if (!this.playing) return;
        const now = this.session.now();
        const result = this.farm.purchase(kind, crop, now);
        if (!result) return;

        if (result.plot)
        {
            this.addPlotView(result.plot, now, true);
            this.updateCameraBounds();
        }
        if (result.plot || kind === 'cropSpeed') this.syncPlanters();
        if (result.picker) this.crew.sync();
        if (result.tutorialCompleted) this.hud.showToast('Tutorial complete', 'You hired a picker of every fruit.');
        this.updateHud();
        this.session.checkpoint();
    }

    purchaseItems (section)
    {
        const items = [];
        const add = (kind, crop, label, description = '') =>
        {
            const offer = this.farm.offer(kind, crop);
            const detail = [];
            if (offer.level !== undefined)
            {
                detail.push(offer.maxLevel === undefined ? `Lv. ${offer.level}` :
                    `Lv. ${offer.level}/${offer.maxLevel}`);
                detail.push(offer.effect);
            }
            else if (description) detail.push(description);
            if (offer.reason?.startsWith('Unlock')) detail.push(offer.reason);
            items.push({
                id: `${kind}-${crop}`, icon: ICON[crop], label,
                detail: detail.join(' · '),
                price: offer.price, enabled: offer.enabled,
                maxed: offer.reason === 'Max level',
                action: () => this.purchase(kind, crop)
            });
        };

        for (const crop of CROP_ORDER)
        {
            const name = CROP_LABEL[crop];
            const unlocked = this.farm.unlocked.has(crop);
            if (section === 'Pickers')
            {
                const {speed, capacity} = this.farm.pickerStats(crop);
                add('picker', crop, `${name} picker`, `${Math.round(speed)} px/s · ${capacity} per trip`);
            }
            else if (section === 'Upgrades' && unlocked)
            {
                for (const [kind, label] of Object.entries(UPGRADE_LABEL))
                    add(kind, crop, `${name} ${label}`);
            }
            else if (section === 'Plots')
            {
                if (unlocked) add('plot', crop, `${name} plot`, `${this.farm.plotCount(crop)} on your farm`);
                else add('unlock', crop, `Unlock ${name}`, 'Includes your first plot');
            }
        }
        return items;
    }

    updateHud ()
    {
        const {coins, unlocked, pickers, tutorialComplete} = this.farm;
        let goal = '';
        if (!tutorialComplete)
        {
            const hired = new Set(pickers.map(picker => picker.type));
            const target = (kind, crop, action) =>
            {
                const {price} = this.farm.offer(kind, crop);
                return coins >= price ? `Tap your coins to ${action}.` :
                    `Save ${formatCoins(price)} coins to ${action}.`;
            };
            if (!hired.has('strawberry'))
            {
                if (coins === 0n) goal = 'Tap a ripe strawberry to earn coins.';
                else goal = target('picker', 'strawberry', 'hire a Strawberry picker');
            }
            else if (!unlocked.has('kiwi')) goal = target('unlock', 'kiwi', 'unlock Kiwi');
            else if (!hired.has('kiwi')) goal = target('picker', 'kiwi', 'hire a Kiwi picker');
            else if (!unlocked.has('yuzu')) goal = target('unlock', 'yuzu', 'unlock Yuzu');
            else goal = target('picker', 'yuzu', 'hire a Yuzu picker');
        }
        this.hud.setFarm(coins, goal);
    }

    expandWorldBounds (x, y)
    {
        const current = this.worldBounds;
        current.minX = Math.min(current.minX, x - ISO.tileWidth / 2);
        current.minY = Math.min(current.minY, y - ISO.tileHeight / 2);
        current.maxX = Math.max(current.maxX, x + ISO.tileWidth / 2);
        current.maxY = Math.max(current.maxY, y + ISO.tileHeight / 2);
    }

    updateCameraBounds ()
    {
        const {minX, minY, maxX, maxY} = this.worldBounds;
        const pad = CAMERA.boundsPadding;
        this.cameras.main.setBounds(minX - pad, minY - pad, maxX - minX + 2 * pad, maxY - minY + 2 * pad);
    }

    applyDisplayScale ()
    {
        this.cssScale = this.scale.displaySize.width / this.scale.width || 1;
        this.cameras.main.setZoom(Math.max(1, 44 / (ISO.tileHeight * this.cssScale)));
    }

    setupInput ()
    {
        this.input.on('pointerdown', this.pointerDown, this);
        this.input.on('pointermove', this.pointerMove, this);
        this.input.on('pointerup', this.pointerUp, this);
        this.input.on('pointerupoutside', this.pointerCancel, this);
    }

    pointerDown (pointer)
    {
        if (!this.playing || this.hud.isOpen || this.drag) return;
        this.drag = {id: pointer.id, x: pointer.x, y: pointer.y, lastX: pointer.x, lastY: pointer.y, panning: false};
    }

    pointerMove (pointer)
    {
        const drag = this.drag;
        if (!drag || drag.id !== pointer.id || !pointer.isDown) return;
        const distance = Math.hypot(pointer.x - drag.x, pointer.y - drag.y) * this.cssScale;
        if (distance > CAMERA.dragThreshold) drag.panning = true;

        if (drag.panning)
        {
            const camera = this.cameras.main;
            camera.scrollX -= (pointer.x - drag.lastX) / camera.zoom;
            camera.scrollY -= (pointer.y - drag.lastY) / camera.zoom;
        }
        drag.lastX = pointer.x;
        drag.lastY = pointer.y;
    }

    pointerUp (pointer)
    {
        const drag = this.drag;
        if (!drag || drag.id !== pointer.id) return;
        this.drag = null;
        const moved = Math.hypot(pointer.x - drag.x, pointer.y - drag.y) * this.cssScale;
        if (drag.panning || moved > CAMERA.dragThreshold || !this.playing || this.hud.isOpen) return;
        this.harvestAt(pointer);
    }

    pointerCancel (pointer) { if (this.drag?.id === pointer.id) this.drag = null; }

    harvestAt (pointer)
    {
        const point = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
        const col = point.x / ISO.tileWidth + point.y / ISO.tileHeight;
        const row = point.y / ISO.tileHeight - point.x / ISO.tileWidth;
        let target = null;
        let front = -Infinity;

        // A point on the boundary can belong to either diamond. Prefer the front tile.
        for (const c of [Math.floor(col), Math.ceil(col)])
        {
            for (const r of [Math.floor(row), Math.ceil(row)])
            {
                if (Math.abs(c - col) > 0.500001 || Math.abs(r - row) > 0.500001 || c + r <= front) continue;
                const view = this.viewsByCell.get(cellKey(c, r));
                if (!view) continue;
                target = view;
                front = c + r;
            }
        }
        if (target) this.harvest(target.record.id, this.session.now());
    }
}
