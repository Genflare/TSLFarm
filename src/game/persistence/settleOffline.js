import { OFFLINE_CAP_MS, PICKER_HARVEST_MS } from '../config/balance.js';
import { EventQueue } from '../world/EventQueue.js';
import { plotCellForIndex } from '../world/layout.js';
import { isoToScreen, warehouseCenter } from '../world/iso.js';

const plotOrder = (a, b) => a.ripeAt - b.ripeAt || a.id - b.id;
const eventOrder = (a, b) => a.at - b.at || a.worker.order - b.worker.order;
const workerOrder = (a, b) => a.order - b.order;
const nextTask = () => globalThis.scheduler?.yield?.() ?? new Promise((resolve) => setTimeout(resolve, 0));
const SETTLEMENT_SLICE_MS = 12;

function travelTime (worker, target)
{
    return Math.ceil(Math.hypot(target.x - worker.position.x, target.y - worker.position.y) * 1000 / worker.speed);
}

// The caller settles a fresh restoration copy. An aborted run leaves that copy
// partially advanced so it can be discarded without publishing any changes.
export async function settleOffline (farm, returnedAt, { signal, capMs = OFFLINE_CAP_MS } = {})
{
    const start = farm.lastSettledAt;
    const horizon = Math.min(start + capMs, returnedAt);
    if (!farm.pickers.length || horizon <= start)
    {
        farm.lastSettledAt = Math.max(start, returnedAt);
        return 0n;
    }

    const warehouse = warehouseCenter();
    const plotPositions = new Map();
    const plots = new EventQueue(plotOrder);
    for (const plot of farm.plots)
    {
        const { col, row } = plotCellForIndex(plot.id);
        plotPositions.set(plot.id, isoToScreen(col, row));
        plots.push(plot);
    }

    const events = new EventQueue(eventOrder);
    const workers = new EventQueue(workerOrder);
    farm.pickers.forEach((picker, order) => workers.push({
        ...farm.pickerStats(picker.type), order, position: warehouse, carried: 0,
    }));

    let award = 0n;
    let now = start;
    let steps = 0;
    let yieldAt = performance.now() + SETTLEMENT_SLICE_MS;
    while (true)
    {
        if (signal?.aborted) throw signal.reason;
        const event = events.peek();
        const ripe = plots.peek();
        const nextJob = ripe && workers.size ? Math.max(now, ripe.ripeAt) : Infinity;
        const nextEvent = event?.at ?? Infinity;
        now = Math.min(nextEvent, nextJob);
        if (now > horizon) break;

        if (nextEvent <= nextJob)
        {
            events.pop();
            const { worker, plotId, ripeAt, target } = event;
            if (plotId === undefined) workers.push(worker);
            else
            {
                const result = farm.harvest(plotId, now, ripeAt);
                if (result)
                {
                    award += result.coins;
                    plots.push(result.plot);
                    worker.carried++;
                }
                else
                {
                    const plot = farm.getPlot(plotId);
                    if (plot) plots.push(plot);
                }

                worker.position = target;
                let available = now + PICKER_HARVEST_MS;
                if (worker.carried >= worker.capacity)
                {
                    available += travelTime(worker, warehouse);
                    worker.position = warehouse;
                    worker.carried = 0;
                }
                if (available <= horizon) events.push({ at: available, worker });
            }
        }
        else
        {
            const worker = workers.pop();
            plots.pop();
            const target = plotPositions.get(ripe.id);
            const arrival = now + travelTime(worker, target);
            if (arrival <= horizon) events.push({ at: arrival, worker, plotId: ripe.id, ripeAt: ripe.ripeAt, target });
        }

        if (++steps % 256 === 0 && performance.now() >= yieldAt)
        {
            await nextTask();
            yieldAt = performance.now() + SETTLEMENT_SLICE_MS;
        }
    }

    farm.lastSettledAt = Math.max(start, returnedAt);
    return award;
}
