// WORLD / VIEW TUNABLES — iso projection, layout, and camera knobs.
//
// This is DATA, not behavior (see DESIGN_SPEC.md §3a, §8). The iso math, spiral
// layout, and camera live in small modules that read these numbers.

// Isometric tile size in screen pixels. Standard 2:1 diamond (height = width/2).
// These define the SPACING between grid cells, independent of placeholder art.
// When real iso art arrives, size art to match (or tune these to the art).
export const ISO = {
    tileWidth: 128,   // full width of one iso diamond tile (matches plot.png frame)
    tileHeight: 64,   // full height — 2:1 ratio. Spacing == tile size, so diamond
                      // ground tiles tile edge-to-edge with no overlap and no gap.
};

export const CAMERA = {
    // Pointer travel (screen px) allowed before a press becomes a DRAG (pan)
    // instead of a TAP (harvest). DESIGN_SPEC.md §3a: ~10 px.
    dragThreshold: 10,

    // Extra world px kept around the occupied farm area so the camera has a
    // little framing room and edges aren't flush. Bounds are derived from the
    // occupied tiles + this padding, so they grow automatically with the farm.
    boundsPadding: 300,
};

// Warehouse / hub (DESIGN_SPEC.md §7a). A permanent center structure and the
// spawn/return anchor for workers. Gates nothing — visual + organisational only.
//   cells   — the reserved center grid cells (a 2x2 block). Plots NEVER place
//             here; the layout spirals plots in the ring around them. The
//             warehouse is drawn centered on the average of these cells.
//   opacity — always mildly transparent so plots behind stay visible & tappable.
export const WAREHOUSE = {
    cells: [ [0, 0], [1, 0], [0, 1], [1, 1] ],
    opacity: 0.85,
};
