// ISOMETRIC MATH — lightweight, reusable. NOT a Phaser tilemap engine.
//
// DESIGN_SPEC.md §3a: we want the iso LOOK, so plots are placed by logical grid
// cell, never hand-set pixels. These few lines are the whole "engine".
import { ISO, WAREHOUSE } from '../config/world.js';

// Convert a logical grid cell (col, row) to world/screen pixels.
// Standard 2:1 isometric projection. Cell (0,0) maps to world origin (0,0);
// callers center the camera on the farm rather than offsetting here.
export function isoToScreen (col, row)
{
    const halfW = ISO.tileWidth / 2;
    const halfH = ISO.tileHeight / 2;

    return {
        x: (col - row) * halfW,
        y: (col + row) * halfH,
    };
}

// Depth sort key derived from grid position (DESIGN_SPEC.md §3a).
// Larger value = nearer the FRONT (drawn on top). Cells further "back"
// (smaller col + row) render behind those in front.
//
// This is shared between stationary plots and (later) moving mascots: a mascot
// passes its FRACTIONAL grid position here, so it sorts smoothly in front of /
// behind plots as it walks. Keep this the single source of depth truth.
export function isoDepth (col, row)
{
    return col + row;
}

export function warehouseCenter ()
{
    const [col, row] = WAREHOUSE.cells.reduce(([x, y], [c, r]) => [x + c, y + r], [0, 0]);
    return isoToScreen(col / WAREHOUSE.cells.length, row / WAREHOUSE.cells.length);
}
