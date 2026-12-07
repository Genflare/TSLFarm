import { PICKER_HARVEST_MS } from '../config/balance.js';
import { Mascot } from './Mascot.js';

export class PickerCrew
{
    constructor (scene, farm, {home, positionOf, takeHarvest})
    {
        this.scene = scene;
        this.farm = farm;
        this.home = home;
        this.positionOf = positionOf;
        this.takeHarvest = takeHarvest;
        this.workers = new Map();
        this.availablePlots = new Map();
        this.claims = new Map();
        this.idle = new Set();
        this.moving = new Set();
        this.recovering = new Set();
        this.needsAssignment = false;
    }

    sync ()
    {
        const owned = new Map(this.farm.pickers.map(picker => [picker.id, picker.type]));
        for (const [id, worker] of this.workers)
        {
            if (owned.get(id) !== worker.type) this.#removeWorker(worker);
        }

        for (const [id, type] of owned)
        {
            if (this.workers.has(id)) continue;

            const actor = new Mascot(this.scene, this.home.x, this.home.y, {
                crop: type,
                role: 'picker',
                speed: this.farm.pickerStats(type).speed
            });
            const worker = {id, type, actor, claim: null, cargo: 0, capacity: null, readyAt: 0};
            this.workers.set(id, worker);
            this.#setIdle(worker);
        }
    }

    setRipe (plotId, ripe)
    {
        if (!ripe)
        {
            // The scene also clears availability during a successful picker harvest.
            // Its arrival handler releases that claim after the transaction returns.
            this.availablePlots.delete(plotId);
            return;
        }

        const plot = this.farm.getPlot(plotId);
        if (!plot) return;

        const claim = this.claims.get(plotId);
        if (claim?.ripeAt === plot.ripeAt) return;
        if (claim) this.cancelClaim(plotId);

        this.availablePlots.set(plotId, plot.ripeAt);
        this.needsAssignment = true;
    }

    cancelClaim (plotId)
    {
        this.availablePlots.delete(plotId);
        const claim = this.claims.get(plotId);
        if (!claim) return;

        const {worker} = claim;
        this.#releaseClaim(worker);
        this.moving.delete(worker);
        worker.actor.stop();
        this.#setIdle(worker);
    }

    update (now, dtSeconds)
    {
        this.now = now;
        for (const worker of this.moving) worker.actor.update(dtSeconds);

        for (const worker of this.recovering)
        {
            if (now < worker.readyAt) continue;

            this.recovering.delete(worker);
            if (worker.cargo < worker.capacity) this.#setIdle(worker);
            else this.#returnHome(worker);
        }

        if (!this.needsAssignment) return;
        this.needsAssignment = false;

        for (const worker of this.idle)
        {
            if (!this.availablePlots.size) break;

            const job = this.#nearestPlot(worker.actor.sprite);
            if (!job) continue;

            this.idle.delete(worker);
            this.#claimPlot(worker, job);
        }
    }

    #nearestPlot ({x, y})
    {
        let nearest = null;
        let bestDistance = Infinity;

        for (const [plotId, ripeAt] of this.availablePlots)
        {
            const plot = this.farm.getPlot(plotId);
            const point = this.positionOf(plotId);
            if (!plot || plot.ripeAt !== ripeAt || !point)
            {
                this.availablePlots.delete(plotId);
                continue;
            }
            if (ripeAt > this.now) continue;

            const distance = (point.x - x) ** 2 + (point.y - y) ** 2;
            if (nearest === null || distance < bestDistance ||
                (distance === bestDistance && plotId < nearest.plotId))
            {
                nearest = {plotId, ripeAt, point};
                bestDistance = distance;
            }
        }

        return nearest;
    }

    #claimPlot (worker, {plotId, ripeAt, point})
    {
        const claim = {worker, plotId, ripeAt};
        worker.claim = claim;
        this.claims.set(plotId, claim);
        this.availablePlots.delete(plotId);
        worker.capacity ??= this.farm.pickerStats(worker.type).capacity;
        this.#walkTo(worker, point, () => this.#harvest(worker, claim));
    }

    #harvest (worker, claim)
    {
        if (worker.claim !== claim) return;

        let harvest;
        try
        {
            const plot = this.farm.getPlot(claim.plotId);
            if (plot?.ripeAt === claim.ripeAt && this.now >= claim.ripeAt)
                harvest = this.takeHarvest(claim.plotId, this.now, claim.ripeAt, worker.actor);
        }
        finally
        {
            this.#releaseClaim(worker);
            if (!harvest)
            {
                this.#requeueRipe(claim.plotId);
                this.#setIdle(worker);
            }
        }
        if (!harvest) return;

        this.availablePlots.delete(claim.plotId);
        worker.cargo += 1;
        worker.readyAt = this.now + PICKER_HARVEST_MS;
        this.recovering.add(worker);
        worker.actor.playAction();
    }

    #requeueRipe (plotId)
    {
        const plot = this.farm.getPlot(plotId);
        if (plot && plot.ripeAt <= this.now) this.setRipe(plotId, true);
    }

    #releaseClaim (worker)
    {
        const claim = worker.claim;
        if (claim && this.claims.get(claim.plotId) === claim) this.claims.delete(claim.plotId);
        worker.claim = null;
    }

    #returnHome (worker)
    {
        this.#walkTo(worker, this.home, () =>
        {
            worker.cargo = 0;
            worker.capacity = null;
            this.#setIdle(worker);
        });
    }

    #walkTo (worker, {x, y}, onArrive)
    {
        worker.actor.speed = this.farm.pickerStats(worker.type).speed;
        this.moving.add(worker);
        worker.actor.walkTo(x, y, () =>
        {
            this.moving.delete(worker);
            onArrive();
        });
    }

    #setIdle (worker)
    {
        this.idle.add(worker);
        this.needsAssignment = true;
    }

    #removeWorker (worker)
    {
        const claim = worker.claim;
        this.#releaseClaim(worker);
        if (claim) this.#requeueRipe(claim.plotId);
        this.idle.delete(worker);
        this.moving.delete(worker);
        this.recovering.delete(worker);
        this.workers.delete(worker.id);
        worker.actor.destroy();
    }

    destroy ()
    {
        for (const worker of this.workers.values()) worker.actor.destroy();
        this.workers.clear();
        this.availablePlots.clear();
        this.claims.clear();
        this.idle.clear();
        this.moving.clear();
        this.recovering.clear();
        this.needsAssignment = false;
    }
}
