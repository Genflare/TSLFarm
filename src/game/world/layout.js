// PLOT LAYOUT — where plot #N sits on the logical grid.
//
// DESIGN_SPEC.md §3a: plots are placed by an automatic function of their index,
// spiralling outward from the center. Plot #N -> grid cell -> isoToScreen.
// §7a: the center cells are RESERVED for the warehouse — plots spiral in the
// ring AROUND it. Changing the growth pattern later is a change to THIS file.
import { WAREHOUSE } from '../config/world.js';

//  Reserved center cells (warehouse footprint), as a fast lookup set.
const RESERVED = new Set(WAREHOUSE.cells.map(([ c, r ]) => `${c},${r}`));
const cells = [];
const plotCells = [];
const spiral = spiralCells();

// The cell for plot #index, skipping the reserved warehouse cells. plot #0 is
// the first spiral cell outside the warehouse, so plots never land on it.
export function plotCellForIndex (index)
{
    while (plotCells.length <= index) extendSpiral();
    return plotCells[index];
}

// Square spiral around the center cell (0,0).
//   index 0 -> (0,0)
//   then spirals: right, down, left, up, with each leg growing every two turns.
// Passed through the iso projection, this reads as an organic diamond growing
// outward from the middle of the farm.
export function cellForIndex (index)
{
    while (cells.length <= index) extendSpiral();
    return cells[index];
}

function extendSpiral ()
{
    const cell = spiral.next().value;
    cells.push(cell);
    if (!RESERVED.has(`${cell.col},${cell.row}`)) plotCells.push(cell);
}

function* spiralCells ()
{
    let col = 0;
    let row = 0;

    // Direction order: right, down, left, up.
    const dirs = [ [ 1, 0 ], [ 0, 1 ], [ -1, 0 ], [ 0, -1 ] ];
    let dir = 0;
    let legLength = 1;   // how many steps in the current leg
    let stepsLeft = 1;   // steps remaining in the current leg
    let legsDone = 0;    // legs completed at the current length

    while (true)
    {
        yield { col, row };
        col += dirs[dir][0];
        row += dirs[dir][1];

        if (--stepsLeft === 0)
        {
            dir = (dir + 1) % 4;            // turn

            if (++legsDone === 2)           // every 2 turns the legs get longer
            {
                legsDone = 0;
                legLength++;
            }

            stepsLeft = legLength;
        }
    }

}
