# TSLFarm project runbook

**7 December 2026 · Playable milestone and release runbook**

TSLFarm is The Skin Lovers’ portrait-first browser idle farm. Tap a ripe fruit plot to earn coins, watch it replant, then spend the coins on new plots and fruit tiers, stronger harvests and mascot pickers. Hat-wearing planters provide cute movement and planting cues. Basket-wearing pickers make the farm run by itself. See the [design spec](DESIGN_SPEC.md) for the agreed v1 scope.

## Current build

| Area | Observed in the working copy |
| --- | --- |
| Core loop | Phaser 4.0.0 with Vite. Tap ripe plots, then use the coin counter to open the purchase panel. Kiwi and yuzu unlock in sequence with an included first plot. Extra plots are permanently typed and use independent price curves. Owning one picker of each fruit completes the tutorial. |
| Expansion and controls | Isometric diamond hit-testing, bounded drag-to-pan, cached spiral placement and four reserved warehouse tiles. The camera bounds expand as the farm grows. The local expansion editor creates layout drafts. |
| Mascots and art | Free crop-specific planters animate replanting. Shared pickers harvest, fill their baskets and return to the warehouse. Each worker has a transparent sheet with six clips and each crop has four growth stages. |
| Progress and offline play | [FarmState.js](../src/game/economy/FarmState.js) owns growth and purchases. Versioned browser saves preserve progress and settle up to eight hours of offline earnings. Production releases support offline reloads after the first connected visit and can stage updates online. |
| Source and deployment | This working copy has local Git history. Publish the complete `dist/` folder from a named release to the chosen static host. |

To run from the project folder use `npm ci` and `npm run dev-nolog` (default port 8080). Use `npm run release` for a tested and verified static build in `dist/`. The local preview and release commands are in [package.json](../package.json).

## Approved decisions

Navi approved these rules during the project and milestone reviews on 7 December 2026.

- **Planters** are free, crop-specific and scale automatically. Harvesting always starts the next crop immediately.
- **Pickers** are purchased, and any picker can collect any crop. The player earns coins as soon as a picker harvests. A picker returns to the warehouse when its basket fills, then resumes work.
- **Progression** reaches the first picker in about one to two minutes, unlocks yuzu around minute five and reaches all three picker types around minute ten. Hiring the third distinct picker type completes the tutorial. Repeated purchases rise exponentially and income scales as the farm grows.
- **Offline earnings** come from owned pickers and cap at eight hours per absence as a configurable starting value. On a manual-only farm, crops can ripen while the player is away and are ready to tap on return.
- **Art** starts with an original strawberry character shown at game size. Use the actual fruit as the visual reference and let the sample establish the mascot style. Show the same character in the hat and basket roles, then carry the approved look across kiwi and yuzu.

## Playable milestone

The first playable takes a player from one growing strawberry plot through an upgrade, early automation across all three crops and a successful return visit. The current uncommitted planter and warehouse work is the starting point.

### Farm state and upgrades

- Keep farm rules outside the Phaser scene. Give manual, picker and offline harvests the same transaction. It checks plot ID and that the intended growth cycle is ripe, awards the cycle’s yield once, then starts the next cycle. A purchase checks prerequisites and the live balance, then deducts coins and applies the grant together. Preserve permanent crop types, ordered plot IDs and the free plot per unlock. Apply the repeat purchase curve independently to each crop’s extra plots.
- Cache spiral placement as the farm expands and track ripe plots for job assignment. Recompute world bounds when plots are added. Use exact large integer coin amounts, serialize them as decimal strings and abbreviate large values in the HUD. Use integer ratio arithmetic for price and yield growth so balances, displayed prices and purchases agree even after many upgrades.
- Pay the current cycle’s promised yield. A crop speed or yield upgrade affects that crop’s next planting. Picker speed takes effect on the next movement leg and capacity on the next trip from the warehouse. Display the next effect and cost before purchase. Multiple pickers of a type share its purchased upgrades.
- Buy strawberry pickers from the start. Buying a kiwi or yuzu picker requires the corresponding crop unlock. Each type can be purchased repeatedly and has its own price curve. The first picker should be reachable in roughly one to two minutes from a fresh farm. A player can choose a second plot, a crop upgrade or saving directly for the picker.

Keep the 20-coin kiwi unlock and use 80 coins for the yuzu unlock in the first playtest. Unlocks are one-time purchases and each includes its first plot. Keep the current crop timers of 3/12/40 seconds and first yields of 1/8/50 coins. Use the following pace to tune the playable build.

| Tutorial milestone | Time in the model |
| --- | ---: |
| Hire strawberry picker | 1:15 |
| Unlock kiwi | 2:37 |
| Hire kiwi picker | 3:30 |
| Unlock yuzu | 5:00 |
| Hire yuzu picker and complete the tutorial | 10:04 |

The timing model uses the first three plot positions and planned picker behavior. It assumes prompt strawberry taps up to the first hire, then picker-only earnings and purchases as soon as affordable in the order above. Extra plots, upgrades, additional taps and a different purchase order can change the pace.

| Crop | Unlock | First extra plot | First picker | Crop speed / yield upgrade | Picker speed / capacity upgrade | Picker move speed / basket |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Strawberry | 0 | 10 | 25 | 12 / 15 | 30 / 35 | 120 px/s / 1 |
| Kiwi | 20 | 15 | 40 | 24 / 30 | 50 / 60 | 40 px/s / 5 |
| Yuzu | 80 | 40 | 600 | 50 / 60 | 75 / 90 | 75 px/s / 3 |

Price each repeatable purchase by rounding up `base price × multiplier^prior purchases`. Count prior buys for that particular crop, picker type or upgrade. The starter and included unlock plots leave the corresponding paid plot count at zero. Seed the curves at 1.15× for extra plots, 1.25× for picker hires, 1.35× for yield upgrades and 1.45× for speed and capacity upgrades. Strawberry picker costs start at **25, 32, 40, 49, 62** coins.

Give each crop a repeatable yield upgrade so earnings can keep growing with costs. For a purchased yield level, use the greater of `base yield + level` and `floor(base yield × 1.30^level)`. Start speed and capacity with five levels each. Crop growth time multiplies by 0.9 per speed level, picker speed adds 15% of base per level, and picker capacity adds one harvest per trip. Keep base prices, multipliers, level caps and effects in [balance.js](../src/game/config/balance.js). Check that a late farm can still afford meaningful upgrades as income grows.

### Tutorial

Use a short next-goal prompt for the first harvest and the tutorial milestones. The tutorial suggests hiring kiwi before saving for yuzu and can point out the first affordable upgrade. The player can buy available items in any order. Complete the tutorial when the farm first owns a strawberry, kiwi and yuzu picker. Record completion with the purchase, show a brief completion message and restore completed farms directly to normal play.

### Live picker behavior

1. Find the nearest unclaimed ripe plot to the picker’s current position, breaking ties by stable plot ID. Claim that plot’s current growth cycle and walk there using the existing movement and depth sorting. Check for new jobs when crops ripen, claims clear or pickers become free.
2. On arrival, recheck the claim and cycle. A manual tap that lands first collects the crop immediately, releases the claim and lets the picker choose again. When the picker gets there first, award the coins and restart growth immediately. Play its harvest clip as a short recovery before another move.
3. With basket space left, continue to another ripe plot or wait in place for work. At capacity, return to the warehouse, empty the basket and make the next pickup. Each harvest uses one basket slot at every crop tier.
4. Release the claim on every exit, including travel cancellation, invalidated cycles, worker removal and scene shutdown. Rebuild workers at the warehouse on restore. Keep picker reservations and planter visual claims independent.

### Saves and offline settlement

- Store one versioned local snapshot with coins, crop unlocks, ordered plot IDs and crop keys, each cycle’s planted time, ripe time and yield, picker IDs and types, upgrade levels, tutorial completion and the last settled timestamp. Store coin amounts and cycle yields as decimal strings. Derive layout and planter counts when restoring. Keep movement, basket contents, claims and animation state in memory. Checkpoint after a valid purchase or harvest, on a short interval and when the page hides; use `pagehide` as a fallback.
- For offline earnings, start each owned picker at the warehouse with an empty basket. Use plot-ready and picker-ready schedules to estimate completed harvests. Take the oldest ripe unclaimed plot first, breaking ties by plot ID. Charge travel from the virtual picker’s position, the harvest recovery and full-basket trips to the warehouse. Count only harvests that complete within the earning window and advance those growth cycles through the same farm rules.
- The default earning window covers the first eight hours away. After that the pickers stop earning, each plot can finish its current growth cycle, and ripe crops wait for collection. On return the player and pickers can harvest those crops in the live farm. Keep the cap adjustable in balance configuration. Advance catch-up from one scheduled event to the next and process larger workloads in batches. Profile return-time performance on large farms before raising the cap to cover multi-day absences.
- On return to the page or reload, settle and write the coins, plot cycles and new timestamp in one snapshot before showing the welcome-back amount. A positive award gets a compact, dismissible message and has already been applied to the balance. A clock rollback earns zero offline coins; active growth uses elapsed session time so players can continue.
- Validate snapshot versions and values. Recover a clean farm from malformed data and preserve the original if storage permits. Keep unknown newer snapshots intact and allow a session-only farm. If storage is blocked or full, let the player continue and show that progress is currently session-only. Pause active progression while hidden. Coordinate overlapping tabs with a single writer where Web Locks is available, and use storage change and revision checks on older browsers. On taking over, reload the latest saved state before applying earnings. [HTML Web Storage](https://html.spec.whatwg.org/multipage/webstorage.html) · [HTML page visibility](https://html.spec.whatwg.org/multipage/interaction.html#page-visibility) · [Web Locks API](https://w3c.github.io/web-locks/)

### Purchase panel and mobile play

Keep the coin counter as the entry point. Use a scrollable panel with Plots, Pickers and Upgrades sections. Show locked prerequisites, repeat costs, upgrade level and effect, and disabled unaffordable choices. Prefer HTML controls for scrolling, focus and 44 CSS px tap targets. Consume panel input before it reaches the farm. Keep precise soil-diamond taps and the existing tap-versus-drag behavior. Use a minimum world display scale on narrow viewports so each tile occupies at least 44 CSS px in height. Give coin payouts and ripe plots readable feedback at game scale.

### Sprite contract

Use a 128 × 64 soil tile and 96 × 96 crop frames. Crop sheets use the semantic order of sprout, growing, nearly ripe and ripe. Each worker uses a transparent PNG, eight columns by six rows, 768 × 576 px total. Each frame is 96 × 96 px, with the foot anchor at (48, 82) and no padding between cells. Draw one isometric three-quarter view facing screen-right and mirror for leftward travel. Retain the last facing while idle. Give the planter a recognizable hat brim and the picker a readable basket. Bake each accessory into its role’s frames so it follows the action. Leave unused cells transparent.

| Row (top to bottom) | Clip | Used cells from left | Playback |
| ---: | --- | ---: | --- |
| 1 | Planter idle | 8 | Breathing loop at 4 fps |
| 2 | Planter walk | 8 | Loop at 10 fps base, scaled with travel speed |
| 3 | Planter plant | 8 | Play once at 16 fps |
| 4 | Picker idle | 8 | Breathing loop at 4 fps |
| 5 | Picker walk | 8 | Loop at 10 fps base, scaled with travel speed |
| 6 | Picker harvest | 8 | Play once at 16 fps |

The [worker motion preview](worker-motion-preview.png) shows breathing, walking, planting and harvesting at game scale. Both roles use grounded breathing and alternating-foot walks. The planter crouches, digs, sets the seed, pats the soil and rises. The [harvest sequence](harvest-motion-preview.png) starts with anticipation and a forward reach. Pose 3 is contact, pose 5 raises the fruit and pose 7 drops it into the basket. Pose 8 returns to idle. The ripe crop remains visible through the reach and a fruit matching the harvested crop follows the hand into the basket. The picker stays planted for the 500 ms action. The harvest transaction starts regrowth and saves the coins at arrival, and the floating coin feedback plays at the basket drop. [assets.js](../src/game/config/assets.js) maps the atlas rows and motion anchors.

The 512 × 384 hut displays at 256 × 192 in the world with its ground center at (256, 256) in the source. Keep the four-cell footprint when replacing the art. The hut fades when a ripe plot sits behind it so the player can still see and tap that plot.

#### Artwork source briefs

- **Workers:** built-in ImageGen, original fruit identity references and transparent right-facing pose contacts. Draw opposing stride and passing poses with the hat or basket attached. Planting uses crouch, dig, seed and pat poses. Harvesting uses a low reach, grip, lift, transfer and drop. Grounded breathing is packed from the idle pose. Pack the active sheets as `mascot-strawberry-full.png`, `mascot-kiwi-full.png` and `mascot-yuzu-full.png` under `public/assets/`.
- **Crops:** built-in ImageGen, isolated botanical growth contacts for each fruit with a sprout, young plant, flowering or unripe stage, and ripe fruit. Pack in stage order as `crop-strawberry.png`, `crop-kiwi.png` and `crop-yuzu.png` under `public/assets/`.
- **Warehouse:** built-in ImageGen, an isometric produce hut with a curved golden thatched roof, terracotta ridge, sage shutters, a carved strawberry sign, a lit entrance and a trimmed stone diamond. Use the mascot art for style and the previous hut for geometry. Pack as `public/assets/farm-warehouse-v2.png`. The strawberry picker frame supplies `public/farm-icon.png`.

## Implementation handoff

The lead owns [Game.js](../src/game/scenes/Game.js), the purchase and welcome-back UI, integration and mobile verification. The following ownership boundaries were used for the build and can guide future changes.

| Package | Ownership and handoff | Done when |
| --- | --- | --- |
| State and progression | Core farm rules under `src/game/economy/` and tunables in `src/game/config/balance.js`. Publish the state shape, timestamp semantics, purchase and harvest interface before the dependent packages wire in. | Manual loop, every purchase and upgrade, and failed/repeated transactions work from a fresh or restored state. |
| Live pickers | Picker jobs and claims under `src/game/entities/`. Reuse the mascot movement and return through the farm interface. | Multiple pickers avoid duplicate claims, a tap interrupts a job safely, and full baskets cause a round trip. |
| Saves and offline earnings | Save format, lifecycle, tab ownership and offline settlement under `src/game/persistence/`. Keep lifecycle/rendering hooks explicit for the lead. | Reload restores the farm, hidden time settles once, and corrupt saves, time jumps and storage failures recover as specified. |
| Fruit art | Strawberry sample, three worker sheets and three crop sheets under the shared sprite contract. | Both roles and the walk read at portrait game size, with the feet holding the agreed anchor. |

The implementation seams use one `FarmState`. Plots are identified by their ordered numeric ID and a job targets the plot’s current `ripeAt` timestamp. The farm owns harvest and purchase transactions and publishes picker stats by type. The live scene supplies position, clock and visual feedback. Persistence captures that same data and uses the same harvest operation during offline catch-up. The mascot sheets use the 96 px frames and six role clips above.

The state and strawberry art packages can be developed in parallel. The live picker and persistence packages depend on the shared state contract. Finish each release with a no-telemetry production build. Publish the source under the chosen GitHub owner and repository visibility, then deploy the static build to Cloudflare Pages per the spec. [Cloudflare Pages Vite build settings](https://developers.cloudflare.com/pages/configuration/build-configuration/)

## Content management

| Change | Workflow |
| --- | --- |
| Crop tier | Add a stable crop entry with growth, yield, unlock prerequisites, upgrade costs and its own plot curve. Register its label, crop frames and matching worker visuals. Grant its first plot on unlock. Keep existing save IDs stable. |
| Picker or upgrade | Add a cost curve, profile and clear effect. Use the same worker job flow across types. Show the next level, its effect and affordability in the purchase panel. |
| Crop and mascot art | [assets.js](../src/game/config/assets.js) points to the active art under `public/assets/`. Keep the texture keys stable, align the feet and ground anchors, and check each clip in the asset workshop before shipping. |
| Warehouse and expansion | [world.js](../src/game/config/world.js), [layout.js](../src/game/world/layout.js) and [iso.js](../src/game/world/iso.js) own the footprint, placement and depth. Preserve the four reserved cells, fixed crop identity, full diamond tap targets and bounded camera as plot count grows. |
| Later versions | The spec defers survey zoom, product links, cloud saves and competitive features. Treat each as a separate change when v1 is in use. Keep local saves and the asset manifest simple enough to extend. |

### Creator reference

#### Find the active asset

Use the filename in the current game manifest. The texture key is the stable name used by the scene and workshop. To change a filename, edit its `url` under `ASSETS`, add that PNG to `public/assets/` and rebuild. Keep the texture key and approved crop IDs stable. The loader, workshop and release cache all read the manifest. [Asset manifest](../src/game/config/assets.js)

| Active file | Source canvas and grid | Display size per frame | Ground or layout anchor |
| --- | --- | --- | --- |
| `public/assets/plot.png` | 128 × 64, one cell | 128 × 64 world px | Center `(64,32)`. Keep the diamond vertices at the side midpoints so its clickable area follows the painted soil. |
| `public/assets/crop-strawberry.png`, `crop-kiwi.png`, `crop-yuzu.png` | 384 × 96, four horizontal 96 × 96 cells | 96 × 96 world px | Center the plant root at `(48,73)` approximately. Normalized origin `(0.5,0.76)`. Frames 0–3 are sprout, growing, nearly ripe and ripe. |
| `public/assets/mascot-strawberry-full.png`, `mascot-kiwi-full.png`, `mascot-yuzu-full.png` | 768 × 576, eight columns × six rows of 96 × 96 cells | 96 × 96 world px | Pin the standing foot center at `(48,82)`, normalizing to `(0.5,82/96)`. Draw facing screen-right. The game mirrors leftward movement. |
| `public/assets/farm-warehouse-v2.png` | 512 × 384, one cell | 256 × 192 world px | Center the stone diamond at `(256,256)` in the source, `(128,128)` at world scale. Normalized origin `(0.5,2/3)`. Place the roof above the ground point and keep the four-cell base readable. |
| `public/farm-icon.png` | 96 × 96, single PNG | Browser-scaled tab icon | Center the silhouette in the square with a clear margin. The page references this path directly. [Page shell](../index.html) |

The runtime uses the built-in fallback crop sheets `strawberry.png`, `kiwi.png` and `yuzu.png` (384 × 96, four cells, centered origin) and fallback worker sheet `mascot.png` (672 × 96, seven cells, worker foot origin). The worker fallback poses are mapped in `FRAMES.mascot.planter`. A healthy release should use the full role sheets above. [Fallback mapping](../src/game/config/assets.js)

The earlier `mascot-{strawberry,kiwi,yuzu}.png` and `mascot-{strawberry,kiwi,yuzu}-motion.png` are 768 × 576 source archives. `warehouse.png` and `farm-warehouse.png` are 256 × 192 hut archives. `bg.png` (1024 × 768), `logo.png` (500 × 108) and `public/favicon.png` (16 × 16) are template artwork. The live meadow is drawn procedurally, and the live title is text. Keep `farm-icon.png` available for the live page. The production build ships the active files and fallbacks listed in the manifest, plus the shell, CSS and active icon. [Scene configuration](../src/game/main.js) · [Release generator](../vite/offline-release.mjs)

#### Export, align and preview

1. Export an 8-bit-per-channel RGBA PNG in sRGB, with real transparency outside the artwork. Preserve partial alpha in shadows and antialiased edges. A white or colored canvas, a flattened checkerboard or an opaque matte will show up as a box over the meadow.
2. Keep every frame inside its bounds. Leave a small clear margin around hats, hands, leaves and other silhouettes. Pack cells edge-to-edge with zero gutters and no outer padding, even if the source pose contact sheet used gutters. Put the first atlas cell at the upper-left and leave spare cells transparent where a custom clip map has unused slots.
3. Use one scale, one camera angle and one planted-foot line throughout a worker sheet. Idle breathing should change the torso, rather than slide both feet. Walking should exchange the support foot with hat or basket follow-through. Planting and harvesting should begin and end close to the corresponding idle pose. Keep accessories within the cell during the widest poses.
4. Run `npm run assets` and open `http://127.0.0.1:8092/`. Choose the active slot, load your PNG and inspect the anchor, frame-by-frame preview and loop at game size. The workshop checks file type, decoded dimensions and visible alpha in every used cell. Export under the active filename, keep the previous PNG outside the live slot as a rollback copy and put the export in `public/assets/`. [Replacement workflow](#replace-game-art)
5. Run `npm run build-nolog` and `npm run preview`. The production build checks PNG dimensions and versions the offline cache from the deployed files. Review the replacement in the game at a narrow portrait width, then reload offline after the initial online visit. [Shipping workflow](#publish-a-game-update)

| Source tool | Input and output |
| --- | --- |
| [Crop and original role packer](../scripts/pack-fruit-sprites.ps1) | Windows PowerShell 7 script with `-Source`, `-Fruit`, `-Kind crop` or `-Kind mascot`, and optional `-Destination` pointing to an existing directory. Crop art uses a 2 × 2 contact sheet, read left to right, top to bottom. The original mascot mode uses a 3 × 2 contact sheet of idle, stride and action for planter then picker. It outputs `crop-<fruit>.png` or the original `mascot-<fruit>.png` atlas format. Use a staging directory when preserving source masters. |
| [Harvest packer](../scripts/pack-harvest-motion.ps1) | Windows PowerShell 7 script with `-Source`, `-Fruit` and optional `-Destination`. Feed a transparent 4 × 2 harvest contact sheet. It reads `mascot-<fruit>.png`, replaces the picker’s last row and emits `mascot-<fruit>-motion.png`. Copy the finished row into a full six-clip worker atlas to retain its newer idle, walk and plant frames. |
| [Full worker packer](../scripts/pack-worker-motion.ps1) | Windows PowerShell 7 script with `-Source`, `-Fruit` and optional `-Destination`. Feed a transparent 4 × 3 contact sheet. Row 1 is four planter walk poses, row 2 is four picker walk poses and row 3 is crouch, dig, seed and pat. In each walk row use left contact, left passing, right contact, right passing. It reads the pose and harvest baseline from `mascot-<fruit>-motion.png` and produces the active `mascot-<fruit>-full.png`. |
| [Placeholder generator](../scripts/generate-placeholder-assets.mjs) | `node scripts/generate-placeholder-assets.mjs` regenerates the fallback crops and worker, the stock soil tile and the original warehouse in `public/assets/`. It overwrites those filenames. Keep a copy of a custom `plot.png` before running it. |

#### Frame map and timing

`MASCOT_CLIPS` stores `[startFrame, frameCount, framesPerSecond]`. Frame IDs are zero-based and read left to right, then top to bottom. For any frame ID `i`, its top-left corner is `(96 × (i % 8), 96 × floor(i / 8))`. The loader derives the inclusive end frame from the count. [Clip map](../src/game/config/assets.js) · [Animation registration](../src/game/scenes/Preloader.js)

| Atlas row | Pose range | Playback and visual checks |
| --- | --- | --- |
| 1 · Planter idle | 0–7 | 4 fps loop. One breath takes 2 s, with a stable foot anchor and a clear hat silhouette. |
| 2 · Planter walk | 8–15 | 10 fps base loop. Alternate planted feet and let the hat move with the stride. |
| 3 · Plant | 16–23 | 16 fps one-shot, 500 ms by default. Lower toward the plot, plant and settle back into idle. |
| 4 · Picker idle | 24–31 | 4 fps loop. One breath takes 2 s. Keep the basket attached and the feet planted. |
| 5 · Picker walk | 32–39 | 10 fps base loop. Alternate planted feet and let the basket follow the stride. Returning to the hut uses this walk. |
| 6 · Harvest | 40–47 | 16 fps one-shot at the default 500 ms. The reach starts first, the fruit follows contact, lift and basket drop, and the worker returns to idle. |

- Change the base cadence in `MASCOT_CLIPS`. The walk rate is multiplied by `clamp(move speed / 90, 0.55, 1.8)` using `WALK_CADENCE`. This affects walk playback only. Travel remains set by worker speed. For example, a 120 px/s strawberry picker walks at about 13.3 fps and a 40 px/s kiwi picker at 5.5 fps with these defaults. [Asset manifest](../src/game/config/assets.js) · [Worker playback](../src/game/entities/Mascot.js)
- The picker harvest rate is derived from `PICKER_HARVEST_MS`, which also sets live recovery and offline simulation time. The default contact, lift and basket beats occur at frame offsets 2, 4 and 6, or 125, 250 and 375 ms. Their offsets from the foot in the right-facing frame are `(23,-6)`, `(19,-29)` and `(-17,-14)` world px. Edit `HARVEST_BEATS` to line these up with custom art. The x offsets mirror for left-facing workers. [Asset manifest](../src/game/config/assets.js) · [Balance settings](../src/game/config/balance.js)
- To use a new frame canvas or anchor, set the appropriate `frameWidth`, `frameHeight`, `columns`, `rows` and normalized `origin` in `ASSETS`, then confirm the frame ranges, art scale and hit geometry in the game. The hut uses `displayWidth` and `displayHeight` separately from its source size. Worker and crop frames draw at atlas frame size, so resize those at export to retain their current world scale. Changing an atlas size can require retuning frame indices and motion anchors. Changing the soil shape or scale also affects isometric placement and tap targets. [Asset manifest](../src/game/config/assets.js) · [World settings](../src/game/config/world.js)

#### Visual settings and file ownership

| What to change | Source and current values |
| --- | --- |
| Colors, type, panels, badges and touch controls | [style.css](../public/style.css) holds the palette variables, typography, backgrounds, visible focus, sizing and viewport safe areas. Use 44 CSS px minimum targets in the purchase panel and test the game at 320 and 390 CSS px widths. |
| In-game heading, purchase tab names, button messages and icons | [PurchasePanel.js](../src/game/ui/PurchasePanel.js) builds the shop, uses the formatted coin labels and supplies accessible action names. The fruit icons, crop names, upgrade names, tutorial goal text and toast content live in [Game.js](../src/game/scenes/Game.js). The flying fruit is rendered as the corresponding fruit emoji. |
| Browser tab name, favicon and entry point | [index.html](../index.html) sets the title, icon, viewport, stylesheet and `src/main.js` entry point. The release cache includes the shell, CSS, icon, bundled scripts and art from the runtime manifest. Add any new standalone file needed offline to the release generator. [Offline release](../vite/offline-release.mjs) |
| Canvas and meadow | [main.js](../src/game/main.js) uses a 540 × 960 logical canvas with aspect-fit and centered letterboxing. `createMeadow` draws the repeating 256 × 256 field pattern and `Preloader` draws the loading bar. In `addPlotView`, the ripe glow is 65 × 25 world px at 58% alpha. Crop stages become growing and nearly ripe at 24% and 74% of the planted cycle. [Game scene](../src/game/scenes/Game.js) · [Preloader](../src/game/scenes/Preloader.js) |
| World geometry, hub and camera | [world.js](../src/game/config/world.js) owns the 128 × 64 axes, the four reserved `[col,row]` cells `[0,0]`, `[1,0]`, `[0,1]`, `[1,1]`, 85% idle hut alpha, 10 CSS px drag threshold and 300 world px camera padding. `applyDisplayScale` in [Game.js](../src/game/scenes/Game.js) keeps the minimum tile height at 44 CSS px. `revealPlotBehindHut` fades the hut to 48% over 180 ms when a ripe crop is behind it. `iso.js` and `layout.js` derive world positions and cache the expanding square spiral. |
| Feedback and planter animation placement | [Game.js](../src/game/scenes/Game.js) owns the flights and payouts. The scene draws up to 16 fruit flights and 12 coin popups at once. Coin popups animate for 950 ms. Planter assignment checks every 150 ms and plants 22 world px forward of the crop center. A planter can join during the first half of a growth cycle after the crop reveals. This animation is cosmetic and growth follows the simulation clock. |

#### Balance and coin purchases

Edit [balance.js](../src/game/config/balance.js) and use the [price and pacing tables](#farm-state-and-upgrades) for the starting values. The source uses integer coin amounts, milliseconds for growth and `125` to express a 1.25× price multiplier.

| Setting | Current value and effect |
| --- | --- |
| Crop sequence, initial growth and yield | `CROP_ORDER` is strawberry, kiwi, yuzu. Start with `0` coins and one strawberry plot. `CROPS` gives 3,000/12,000/40,000 ms and 1/8/50 coins per ripe crop. Unlock kiwi for 20 and yuzu for 80, each with one included plot. |
| First extra plots and picker hires | `CROPS[crop].plot` starts at 10/15/40 coins with `multiplier: 115`. `WORKERS.picker` starts at 25/40/600 coins with `multiplier: 125`, speeds of 120/40/75 world px/s and basket capacities of 1/5/3. Each crop and each picker type has its own purchase counter. The included plot stays outside the paid counter. |
| Initial upgrade prices | `CROPS[crop].upgrades` lists crop speed, crop yield, picker speed and basket capacity in that order. Strawberry uses 12, 15, 30, 35. Kiwi uses 24, 30, 50, 60. Yuzu uses 50, 60, 75, 90. |
| Repeat cost and level effects | The next price is `ceil(basePrice × (multiplier / 100)^priorPaidPurchases)`. `UPGRADES` sets crop yield costs at 135 and the other upgrade cost multipliers at 145. Growth is `max(MIN_CROP_GROW_MS, round(base growMs × 0.9^level))` with a 250 ms floor. Yield is `max(base + level, floor(base × 1.30^level))`. Picker speed is `base × (1 + 0.15 × level)`. Capacity adds one crop per level. The other three upgrades cap new buys at level five, and earned levels retain their effect if that cap is lowered. `MAX_SUPPORTED_UPGRADE_LEVEL` is the 10,000-level safety limit. |
| Planter density and pick timing | The free planters move at 90 world px/s. The desired planter count for each crop is `min(12, ceil(plotCount / (4 × effectiveGrowMs / 3000)))`. `PICKER_HARVEST_MS` defaults to 500. `OFFLINE_CAP_MS` defaults to 28,800,000 ms (eight hours). |
| Tutorial | [Game.js](../src/game/scenes/Game.js) shows the next goal and reads the current quote. [FarmState.js](../src/game/economy/FarmState.js) marks completion when all types in `TUTORIAL_PICKER_TYPES` are owned. The required types are strawberry, kiwi and yuzu. Appending a new crop to `CROP_ORDER` keeps the original tutorial requirement. After a price, speed or layout change, compare the tutorial times with the [playtest](#7-december-portrait-playtest). |

**Redemption means spending farm coins.** The Plots tab unlocks crops and buys plots. Pickers hires workers. Upgrades buys the four per-crop upgrade effects. `FarmState.offer()` owns the live quote and eligibility. `FarmState.purchase()` rechecks that quote, deducts the exact `BigInt` cost and grants the item in the same operation. `Game.purchase()` refreshes the farm and panel and checkpoints a successful transaction. The compact HUD value may be abbreviated, so use the full price in a button’s title or accessible label when checking a deduction. [Transaction model](../src/game/economy/FarmState.js) · [Purchase panel](../src/game/ui/PurchasePanel.js) · [Exact price math](../src/game/economy/pricing.js)

For a future cosmetic or item, add a stable purchase ID, an offer with a price and eligibility, a corresponding grant in `FarmState.purchase()` and a button in `Game.purchaseItems()`. Persist ownership and equipped state with a versioned save migration if they should survive reload. Test that one click grants one item, double-clicking a one-time item preserves the balance, repeatable items use the next live quote, and a failed purchase leaves coins and ownership intact.

#### Expansion, automation and save compatibility

- Home Farm gives every purchased plot the next contiguous `id`. Its grid position is recomputed through `plotCellForIndex(id)`, skipping the warehouse. Change the spiral or footprint only after checking older saves for shifted plots, accessibility and travel time. To plan another location, run `npm run expand` and open `http://127.0.0.1:8091/`. The editor exports `tslfarm-expansion-draft.json` version 1 with `locations[{id,name,plots:[{col,row}]}]`. Use unique lowercase hyphenated IDs and whole-number, unique cells per location. The draft is separate from the game save and needs a travel, unlock and persistence implementation to become playable. [Expansion workflow](#add-plots-and-draft-locations) · [Draft schema](../tools/expansion-editor/model.mjs)
- Live pickers choose the nearest ripe unclaimed plot, breaking ties by plot ID. The claim includes the current `ripeAt`, so only that crop cycle can pay. Any picker can harvest any unlocked crop. Take the timestamped reward once on arrival, then walk to the next plot or return to the warehouse when full. A manual tap can take the ripe crop first and release a picker’s claim. Upgraded picker speed applies to its next movement leg and capacity to its next trip. [Live picker logic](../src/game/entities/PickerCrew.js)
- Offline settlement starts owned pickers at the warehouse with empty baskets and assigns the oldest ripe plot first, breaking ties by ID. Travel time is projected world distance divided by picker speed, rounded up to the next millisecond. A trip includes `PICKER_HARVEST_MS` and return travel when full. Settlement credits only arrivals within the cap and commits the reward with the new timestamp. The welcome-back message reports already credited coins. [Offline settlement](../src/game/persistence/settleOffline.js)
- The live save is the origin-local `localStorage` key `tslfarm-save`, version 1. It keeps revision, exact coin strings, unlocked crops, contiguous plot and picker IDs, cycle timestamps and yields, upgrade levels, tutorial completion and the last settled timestamp. Worker motion, current cargo, reservations and draft layouts do not travel in that save. A harvest or purchase, a five-second interval, page hide and release activation can checkpoint it. Test a release update on the same host, scheme and port to preserve existing progress. [Save schema](../src/game/persistence/SaveStore.js) · [Checkpoints and tab ownership](../src/game/persistence/FarmSession.js)
- Price and income changes feed future offers and cycles. Existing crops keep the growth time and yield promised in their save until harvested. Lowering an upgrade cap blocks further buys at or above the cap and keeps the purchased levels active. Keep crop IDs and their order stable, and append new locked crops after the existing ones. Renaming or reordering saved IDs or changing the tutorial’s required types needs an explicit compatibility or migration plan verified with a previous-release save. Treat changes to `PICKER_HARVEST_MS`, travel speeds, tiles and warehouse location as economy changes as well as presentation changes.

#### Verify a creator change

- Run `node --test`. Test art from the workshop on the active tab, and verify both idle loops, both mirrored walks, plant and harvest transitions, and a basket trip. Check first and last poses and ensure the feet hold their point, the fruit follows the hand and a plot behind the hut stays visible and tappable.
- Buy an exact-funds offer and a second repeatable offer, and confirm each saved deduction equals the matching full quote and grants the expected item. Try an unaffordable purchase, a locked tier, a repeated one-time unlock and a capped upgrade. Reload and compare ownership, rates, plot order and balance. Test across several rings of farm growth with more than one picker working.
- Run `npm run build-nolog` and `npm run preview`. Confirm a connected visit, an offline reload with the replacement art, one settlement after return and a subsequent reload that keeps the settled balance. For a live update, publish all of `dist/` together and use the update prompt to activate the new release. The release client checks periodically while visible and online, on a five-minute interval. [Release client](../src/release.js) · [Shipping workflow](#publish-a-game-update)

### Harvest motion and art polish

| Package | Work | Acceptance |
| --- | --- | --- |
| Picker art | Author a new eight-frame harvest row at 16 fps for each fruit mascot, starting with strawberry. Show anticipation, reach, contact, lift, transfer to the basket and recovery. Keep the foot anchor at (48, 82), the existing 96 px cells and the other five rows. | The reach and the basket transfer read at phone size as distinct poses. The character returns to its idle silhouette at the end of the 500 ms action. |
| Live harvest presentation | Hold the ripe crop visually until contact, then show the harvested fruit move from the plant into the basket. Keep the picker paused for the full action and retain the existing harvest transaction and payout. | A strawberry visibly leaves the plant and lands in the basket even when a different picker type harvests it. Manual harvest, interruptions and saves still work. |
| Center hut art | Create a polished original 512 × 384 transparent hut. Display it in the existing 256 × 192 world footprint and keep the ground anchor at two thirds of the sprite height. | Roof, entrance and materials read clearly at portrait scale. The warehouse still occupies the same four cells and nearby plots remain tappable. |
| Asset workshop | Add a private preview and export panel that uses the runtime asset manifest, previews mascot clips at game size and checks replacement sheet dimensions. | The owner can preview a local PNG and export it with the correct filename. Publish changes with a new game build. |

### Replace game art

1. Run `npm run assets` and open `http://127.0.0.1:8092/`. Select a worker sheet, crop sheet, soil tile or hut. The workshop shows the active PNG and reads its clip map and dimensions from the game manifest.
2. Load your replacement PNG in the workshop. Check the foot alignment during idle, movement and the action, and check the first and last poses at game scale. Export under the filename shown for that slot.
3. Put the exported PNG in `public/assets/` under the active filename. Run `npm run build-nolog` and `npm run preview`. The production build checks sheet dimensions before generating the release cache. Changes enter the game with the next release and use the same saves and balance rules.

For a custom picker motion, keep the reach, lift and drop at poses 3, 5 and 7, or update `HARVEST_BEATS` in [assets.js](../src/game/config/assets.js) to match your hand and basket positions. Offsets are measured from the foot anchor on the right-facing sprite. The game mirrors them for left-facing pickers.

## Shipping updates and planning expansion

| Package | Ownership and handoff | Done when |
| --- | --- | --- |
| Offline release and updates | Build-time service worker and browser update controls. Cache a complete production build after the first connected visit. Ship a new cache as one version and let the player install it at a safe moment. | A previously loaded game opens offline and keeps local progress. A new static build can be staged online, accepted without resetting the save, and opened offline afterward. |
| First download | Use a small bootstrap for first registration, then cache the actual game loads as they arrive. Stage an entire later release before offering an update. | Cold visits fetch each large file once. The game can start if service worker registration is unavailable, and an interrupted update leaves the active release playable. |
| Repeatable release | Keep the test, build, artifact inventory and verification steps in one local release workflow. Run it on a clean dependency install in CI. | Two unchanged builds have the same release identifier and file hashes. The production artifact can be verified before shipping. |
| Private expansion editor | Local creator panel and location draft schema. Keep the panel separate from the public game build and balance config. | The owner can add locations, mark plot coordinates, preview the layout and export or reopen a validated draft. Publishing a playable location will also need a runtime unlock, navigation and save migration. |

### Publish a game update

1. Change official prices, yields, caps and progression in [balance.js](../src/game/config/balance.js). Validate tutorial pacing and offline earnings against both a new and a restored farm. Existing planted cycles keep their promised yield and ripe time. Older saves retain their progress through the versioned reader.
2. Use the Node version in [`.node-version`](../.node-version), then run `npm ci` from the release source and `npm run release`. The release command runs the tests, rebuilds `dist/` without telemetry and writes `dist/release-manifest.json` with the release ID and exact file hashes. `npm run release:verify` checks the staged directory for missing, extra or modified files. Use `npm run release:verify -- path/to/dist` for an extracted copy. Keep each verified artifact and the source revision that produced it. The [GitHub Actions workflow](../.github/workflows/release.yml) performs the clean install and build and produces a static artifact on a manual run.
3. Run `npm run preview` for a local production smoke test. On a completely fresh browser visit, wait for offline readiness, then disconnect and reload. Test a purchase and compare the balance and plot count after reload. Repeat at the intended HTTPS origin before inviting players. Keep the origin stable so players keep their browser-local saves.
4. Publish the complete verified `dist/` together. Retain the previous artifact and test rollback with a saved farm before a save-format change. An online player can accept a staged update and reload while preserving the save. The installed release remains playable while a new build is downloading or the connection is unavailable.
5. Keep balancing and creator tools out of the player interface. The published build is the source of official balance values. Browser-local gameplay remains editable by a technically proficient player with access to their own browser, which matters if features such as shared rankings are added later.

### First visit and update behavior

The small entry script gives the first service worker a bounded window to take control before loading the game. The first worker installs the shell and then caches the same game files requested for play. The offline notice waits until that cache is complete. If worker control is unavailable or too slow, the browser can open the game online and a subsequent controlled visit can finish offline setup. Later updates verify the entire new release before they can replace the old one. The active release survives a missing or mismatched file in the staged update. [Service worker lifecycle](https://w3c.github.io/ServiceWorker/#serviceworkerregistration-interface) · [Release generator](../vite/offline-release.mjs) · [Browser bootstrap](../src/release.js)

The Chromium production smoke test used gzip for text files and `Cache-Control: no-store`. The cold visit fell from 4,077,590 to 2,058,961 transferred bytes and from 35 to 23 responses. Each large game asset arrived once. The shell, small startup script, CSS and favicon can be requested twice when the host disallows HTTP caching. The same test verified offline reload after a purchase, preserved an existing 40-coin balance and two plots through an update, and rejected a staged release with an incorrect PNG. Repeat cold and update checks on the public host because its compression and cache configuration can affect transfer sizes.

For the verified local release, all 30 Node tests passed. Two builds from the working copy and one build from a separate lockfile install produced the same manifest and release ID. The clean-install test skipped dependency lifecycle scripts. The CI workflow runs the normal clean install on its pinned Node version.

| Shipping lever | What to check before release |
| --- | --- |
| First prices and repeat multipliers | Check the tutorial from a new save and affordability on a mature farm. Existing purchases still retain their counts and any subsequent purchase uses the new curve. |
| Growth, yield, picker stats and limits | Check upgrades and live versus offline earnings. Previously planted crops retain the saved promise for the current growth cycle. |
| Offline earning window | Tune `OFFLINE_CAP_MS`. Verify a return near the cap and a much longer absence. Confirm the second reload grants only newly elapsed earnings. |
| Asset or layout changes | Rebuild the full release and check a connected update followed by an offline reload. Validate with an existing farm before publishing a layout change that could move occupied plots. |
| Save format | Version the schema when its meaning changes and add an explicit migration before release. Keep a test fixture from the previous release and check it in both the new build and any intended rollback build. |

### Add plots and draft locations

Run `npm run expand` to open the private editor at `http://127.0.0.1:8091/`. Name a location, give it a stable ID, lay out plots on grid coordinates and export the draft JSON. Keep drafts separate from published assets, and preserve previously released identifiers. The current Home Farm continues to expand through the in-game Plots tab. A future playable location needs a published layout, an unlock rule, a way to travel, and save support for location membership. Review warehouse footprints, plot collisions and camera bounds before adding that location to a release.

### Expansion plan

The first playable expansion adds one small second farm after the original tutorial. Give it an authored layout with a reachable hut and a few plantable cells, a one-time coin unlock, travel both ways and a way to assign a picker. Reuse strawberry, kiwi and yuzu, the same four upgrades and a shared wallet. Keep the unlock price and included cells in the release catalog. Playtest the amount before publishing it. This slice exercises location ownership, migration, travel and automation before adding more crops or a cosmetics tab.

| Boundary | What belongs there |
| --- | --- |
| **Creator controls** | Let the private editor draft names, labels, layout coordinates, reserved hut cells, arrival cells and approved art references. Allow starting plots, plot availability and one-time unlock price as validated catalog fields. Keep balance values such as growth, yield, repeat price multipliers and upgrade caps in checked-in creator config. Export data and PNGs for review and publish them in a release. The player can buy, travel and equip owned art using the game UI. [Location draft schema](../tools/expansion-editor/model.mjs) · [Asset manifest](../src/game/config/assets.js) · [Balance settings](../src/game/config/balance.js) |
| **Modules with explicit interfaces** | Keep catalog import and validation separate from location layout and travel. Let one world adapter resolve a saved plot to a location, cell and world position for the scene and both automation paths. Keep rendering, art loading and optional location packs separate from the clock, worker assignment and transactions. Add new locations by adding validated catalog entries that use the existing grid, crop cycles and worker routines. [World layout](../src/game/world/layout.js) · [Live pickers](../src/game/entities/PickerCrew.js) · [Offline settlement](../src/game/persistence/settleOffline.js) |
| **Rules enforced in code** | Keep eligibility and ownership checks, the exact `BigInt` quote, the one-time charge and grant, duplicate-harvest protection, plot identity, worker assignment, settlement timestamps, the catch-up cap and save migrations in game code. Offer records may select from known unlock requirements such as tutorial completion. Adding another condition type requires code and tests. Requote on purchase. Keep shared crop, hire and upgrade counters global so changing farms preserves the next price. [Farm transactions](../src/game/economy/FarmState.js) · [Exact price math](../src/game/economy/pricing.js) · [Save schema](../src/game/persistence/SaveStore.js) |

#### Content and save contract

- The editor’s current version 1 draft contains `locations[{id,name,plots:[{col,row}]}]`. Keep the draft and release catalog separate. On promotion, validate unique, stable location and cell IDs, integer grid coordinates, crop and asset references, allowed unlock fields, and accessible arrival and hut cells. A crop cell must be distinct from every other crop cell and outside the hut footprint. Keep published IDs and occupied coordinates stable. Art paths must resolve to packaged files. [Draft validator](../tools/expansion-editor/model.mjs)
- Reserve `home` for the existing farm. Bump `SAVE_VERSION` when adding location ownership and membership, and retain the same save key. Migrate coins, crop ownership, tutorial completion, upgrades, global plot and picker IDs, and each plot’s promised yield and cycle timestamps. Assign every existing plot and picker to `home` and retain each Home plot’s existing spiral cell. Record the location and stable cell ID of later plots. Use a per-location placement cursor so buying a plot elsewhere cannot move a Home plot or skip a Home spiral cell. Keep `CROP_ORDER` append-only and retain the original tutorial picker types. Test the intended rollback build against a migrated save and preserve a pre-migration fixture. [Current layout](../src/game/world/layout.js) · [Current save decoder](../src/game/persistence/SaveStore.js)
- Keep cosmetics as a later catalog module. Give each cosmetic a stable purchase ID and store ownership and equipped choice separately from growth, yield, worker stats and collision. Validate the replacement atlas against the same frame sizes, anchors and action timing. A cosmetic’s purchase uses the same quote and grant transaction, and equipping requires ownership. [Creator art and purchase reference](#creator-reference)

#### Travel, automation and optional art

- Render the farm the player is visiting. A picker owns jobs in exactly one assigned farm at a time and returns to that farm’s hut. On travel or reassignment, settle eligible time under the previous assignment and checkpoint before changing the active scene. Release live claims as the scene detaches. An inactive farm can advance through a deterministic simulation without loading its textures. Carry its simulation state through consecutive batches so a short batch preserves an unfinished trip. Use a per-farm settlement cursor and a shared away-time cutoff with the existing eight-hour default. Repeated travel or reloads must preserve the same elapsed-time entitlement and pay each crop cycle once. [Session checkpointing](../src/game/persistence/FarmSession.js) · [Offline settlement](../src/game/persistence/settleOffline.js)
- Ship Home Farm and the small catalog needed to validate saves with the base release. Defer location-specific art until the player is likely to visit or explicitly chooses to download it. Verify and cache each location pack with a version that matches the catalog before presenting it as ready offline. If saved art is unavailable offline, let the player use Home Farm and retain their saved location, ownership and progress. Stage updates to required files before offering activation. [Release generator](../vite/offline-release.mjs)

#### Expansion acceptance checks

1. Load a version 1 save from a previous release, compare balances, yields, plot cells, worker ownership and upgrades, then close and reopen. Confirm the original tutorial, early purchases and Home Farm spiral still behave the same.
2. Visit the second farm from a new save after the tutorial. Check a locked offer, an exact-funds unlock, a repeated attempt and a reload. Verify the one-time grant and the shared wallet. Buy alternating plots at both farms and confirm stable placement and the expected next quotes.
3. Assign a picker, harvest manually while the picker approaches, travel during a trip and return after closing the game. With a fixed clock and assignment, compare one headless settlement against consecutive batches over the same interval. Check the shared eight-hour cutoff, one assignment per picker and a single payout per crop cycle across travel and reloads. Check the render and simulation workload on a mature two-farm save in a small portrait viewport.
4. Test a cold start and confirm that the optional farm art arrives on demand. Test offline travel before and after downloading the pack, a failed pack download, and a release update with an owned location. For cosmetics, verify that an owned skin can be equipped and restored while prices, collision and worker output remain equal.

## Completion and later testing

A complete v1 starts immediately, teaches one manual harvest, leads naturally to the first upgrade and picker, lets the player expand through strawberry, kiwi and yuzu, and restores progress plus eligible earnings on return. Check the following before calling the milestone playable.

- **Progression:** follow the tutorial route from a fresh save and time the first picker, yuzu unlock and final picker hire. Verify completion when buying the types in a different order and after reloading. Verify included plots and independent price curves for plots, pickers and upgrades. Try buying with exact funds and insufficient funds, buying again quickly, and applying an upgrade while a crop or picker trip is underway. Verify that mature farms can buy meaningful yield upgrades, including with coin totals above JavaScript’s safe integer range.
- **Pickers:** race two pickers to one plot, tap during a picker walk, invalidate and reassign a job, and check capacity changes and warehouse trips. Compare the deterministic offline result on a simple known farm with its live earning rate.
- **Saves:** test a manual-only farm, a short and an over-cap absence, repeated reloads, backgrounding and resuming, two tabs, bad and newer save versions, blocked writes and a clock rollback. Verify that a harvest already counted offline produces a later growth cycle on return.
- **Presentation:** check the actual game on small portrait Android and iOS viewports, including taps versus drags, scrolled purchases, warehouse occlusion, sprite feet and facing, UI tap sizes and the welcome-back message. Run a larger farm and check for assignment or settlement stalls. Build from the lockfile and measure startup and asset size before release.

### 7 December portrait playtest

Chromium at 390 and 320 CSS px widths verified tap versus drag, purchases, the first yield upgrade, tutorial completion, reload and a single offline award after a nine-hour absence. An accelerated fresh-save run through the actual farm reached the first picker at 1:15, yuzu at 5:01 and tutorial completion at 10:03. The follow-up check observed the eight-frame harvest, the moving berry and a successful yuzu tap behind the faded hut. The private workshop previewed and exported the active sheets, and rejected a replacement with an empty harvest frame.

### Full motion and progression verification

| Package | Work and acceptance |
| --- | --- |
| Worker art | Keep the 8 × 6 atlas and all verified harvest frames. Build foot-anchored breathing with a smooth loop, alternating footfalls for both role walks and a full planter action. Keep the start and end of each one-shot aligned to the idle pose. Review all 18 clips at game scale. |
| Runtime motion and integration | Verify idle, walk, plant and harvest transitions for both roles and all crops, including mirrored movement, interruptions, a full basket trip and a restore. Adjust walk cadence visually while keeping timed actions synchronized with the farm. |
| Game and purchase playtest | Verify all existing coin purchases by checking their exact costs and grants, prerequisites, disabled states, next prices and restored outcomes. Test expansion beyond the first farm ring, tutorial pacing, shared pickers, offline earnings and large integer balances. Redemption in this milestone means spending coins in the purchase panel. |
| Creator documentation | Record live asset filenames, fallback and archive files, dimensions, alpha and anchors, packing and ship workflow, clip timing, gameplay knobs and how to verify a replacement. |

#### Verification results

- **All worker clips:** Chromium played all eight frames in each of the 18 crop, role and action combinations. All 144 cells contain visible art. Planting starts and ends in the same idle pose. The three harvest rows match the prior approved pixels. The live strawberry planter finished its plot job and returned to breathing. Both facings, walk cadence, one-shot completion and cancellation passed without stale callbacks.
- **Redemption:** The real panel deducted an exact-funds 20-coin kiwi unlock to zero and granted its included plot once. Locked, unaffordable and already-owned unlocks were unavailable. All four upgrades charged their displayed prices, and the speed offer stopped at its cap. All purchased items and the exact 21-digit balance survived reload. Further cosmetic purchases should use the same offer, transaction and save checks.
- **Expansion and automation:** The farm reached 39 distinct plots outside the hut footprint and restored the same layout. A swipe panned without harvesting. Tapping plot 21 in the outer ring paid the exact yield and replanted it. Four hires completed the tutorial. A strawberry picker harvested all three crops and emptied four baskets. Offline credit was applied once across return and reload.
- **Release:** 28 Node tests passed. The production build passed with Vite’s existing Phaser chunk-size warning. Chromium reopened the final build offline with all three full worker atlases and restored the same plot state. The Asset Workshop rejected an older atlas with blank required cells and exported the active replacement under its exact filename.
