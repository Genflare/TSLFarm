# The Skin Lovers — Farm Game: Design & Technical Spec (v1)

> **Status:** Locked for v1 build. This document is the single source of truth for what we are building. It is written to be handed to Claude Code as the build brief, and kept in the repo at `docs/DESIGN_SPEC.md`.
> **Last updated:** 2026-12-07. See the [runbook](RUNBOOK.md) for the playable milestone, art replacement workflow and portrait playtest.

---

## 1. One-paragraph summary

A cozy, mobile-first idle/automation farming game for the brand **The Skin Lovers**. The player tends three crops, Strawberry, Kiwi and Yuzu, each represented by a fruit mascot. The player taps ripe plots to earn coins, then buys pickers that can harvest any crop. Free planters roam the farm to show where a crop has been replanted. The game runs forever with no win-state, saves locally in the browser, has no login, no server, and no monetization in v1. It is designed so products *can* be promoted later without rework.

---

## 2. Hard constraints (do not violate)

- **Mobile-first, portrait orientation.** Primary device is a phone. One-thumb play. Tap targets ≥ 44×44 CSS px.
- **Lightweight.** Fast to load on a mid-range Android phone on mobile data. Sprite sheets, not video/GIF.
- **Quick to start, quick to stop.** No login, no loading gates. Lands straight into the farm.
- **No backend in v1.** Static site only. All state in the browser.
- **No monetization, no product placement in v1** — but architecture must leave clean room for both later.
- **Cozy, runs forever.** No fail state, no game over, no win screen.

---

## 3. Core gameplay loop

1. **Plots produce.** Each plot grows a crop on a timer.
2. **Player taps a ripe plot to harvest.** Earns coins. (This is the core manual action — the "cookie" of the game.)
3. **Plot auto-replants** itself and starts growing again.
4. **Player reinvests coins** in upgrades (faster growth, bigger yield, and — crucially — mascot workers).
5. **Farm gets busier**; the loop tightens and partially automates.
6. Repeat, forever.

### Offline / return-visit earnings

Purchased pickers earn coins for up to eight hours per absence. After the cap, each plot can finish its current growth cycle and then waits for collection when the farm resumes. On a manual-only farm, plots can ripen while the player is away. The cap is a balance setting.
When the player returns after closing the tab, the game calculates elapsed time and awards what the farm "earned" while away, with a "Welcome back — your farm made X" message. This is the key retention feature. Calculated from timestamps stored in the save. (Known limitation: a user could fast-forward their device clock to cheat this. Acceptable for v1 — there is nothing to cheat *for*. If competitive features are ever added, move time calculation server-side.)

---

## 3a. View, layout, and camera (decided 2026-06-24)

These decisions were made during the build and supersede any earlier flat top-down assumption.

### Isometric LOOK, not a full isometric engine
- The game uses an **isometric visual style** (¾ angled art), NOT a Phaser tilemap / full isometric engine. There is no terrain, no tile layers, no map to paint.
- What we DO build: a lightweight **`isoToScreen(col, row)`** conversion function (standard iso math, a few lines) that turns a plot's logical grid cell into screen pixels. Plots are placed by *logical position*, never hand-set coordinates.
- What we DO NOT build: Phaser tilemap APIs, tile collision layers, or any large-world map tooling. If the farm ever needs a true grid engine (unlikely for a cozy farm), that is a separate future decision.

### Depth / draw order
- A single **depth sort key derived from grid position** (objects further "back" — higher on screen / lower combined row+col — render behind those in front).
- This rule is established BEFORE worker movement is built, because depth is shared between stationary plots and moving mascots. A mascot must correctly render in front of / behind plots as it moves.

### Endless plots + organic layout
- The game is an endless cookie-clicker-style idle game: the player buys **more plots forever**. Plots must therefore be placed by an automatic function of their index, never by hand.
- **Growth pattern: organic diamond/spiral** outward from the center. Plot #N gets a grid cell from a spiral function, then that cell goes through `isoToScreen`. Changing the growth pattern later is a config/function change, not a rewrite. (This is the data-driven principle applied to layout: placement behavior written once, filled cells grow freely.)

### Pannable camera (farm bigger than screen)
- The farm world is **larger than the viewport**; the player **scrolls/drags (pans)** to move around it.
- The draggable camera MUST have **bounds** (cannot pan into infinite empty void; bounds expand as the farm grows).

### Tap vs. drag disambiguation (critical input rule)
- Because the camera pans, every touch is ambiguous: tap-a-plot vs. drag-the-camera.
- Use a **movement threshold** (~10 px): if the pointer moves less than the threshold before release, it is a **tap** (harvest); if more, it is a **drag** (pan) and NO tap fires.
- This must be designed in from the moment panning exists. Retrofitting it after movement/workers depend on input causes fiddly-tap bugs.

### Tap targets
- Hit area is the **whole plot/soil tile**, not just the crop sprite (bigger, thumb-friendly target; satisfies the ≥44 px rule).

---

## 4. Crops (three tiers)

Each crop is its own mini-economy. They unlock in sequence so there is always a "next thing to save for."

| Crop | Tier | Growth speed | Coin value | Role |
|---|---|---|---|---|
| 🍓 Strawberry | Starter | Fast (seconds) | Low | Tap-heavy early game; the first "cookie" |
| 🥝 Kiwi | Mid | Medium | Medium | Unlocks once strawberry income flows |
| 🍋 Yuzu | Premium | Slow | High | Early unlock with a larger payout and slower harvest rhythm |

**Pacing target (Cookie Clicker curve):** snappy and tap-heavy in the first session (strawberries ripen in seconds, low payout), climbing toward slow-but-valuable yuzu as automation takes over the tapping. Tune by editing the config table (Section 8), not code.

### Per-crop upgrades
- **Speed:** crop ripens faster.
- **Yield:** more coins per harvest.

---

## 5. Mascots — the heart of the design

**The mascots ARE the crops AND the workers.** A Strawberry mascot, a Kiwi mascot, a Yuzu mascot. There is no separate "farmhand" character — every worker on the farm is one of the three brand mascots. This maximizes brand presence and minimizes the art needed.

### Two roles, shown by accessory
A mascot's current job is shown by a worn accessory:
- **Hat** = planting (replanting harvested plots).
- **Basket** = picking (harvesting ripe plots).

Same mascot art, swappable accessory overlay.

### Two worker tracks (clarified 2026-06-24) — planters and pickers differ on purpose

The asymmetry is principled: **cosmetic things are expressive/varied; functional things are simple/frictionless.**

**PLANTERS — crop-specific, cosmetic.** Each crop has its OWN planters (strawberry-mascot-with-hat tends only strawberry plots, kiwi only kiwi, etc.). This is *expressive*: the mix of planters wandering the farm visually reflects what you grow, so the workforce tells the story of the farm's composition. Gates nothing (see §6). Per-crop planter **count auto-scales independently per crop** from that crop's work rate — derived cheaply from its own `growMs` (faster crops generate planting-work more often → more planters of that crop). Because each crop's planters serve only that crop, the scaling is three independent self-contained calculations, no cross-crop weighting. Tuning goal: enough to look busy, not so many they visibly idle.

**PICKERS — shared, functional.** Any picker harvests any ripe plot (roams the whole farm). Crop-specificity here would be friction working against the cozy "it runs itself" payoff, so pickers stay shared. Pickers differ by *stats* (below), creating the "which to buy?" choice. **Known accepted quirk:** a shared picker may harvest a crop different from "its" fruit (a strawberry-mascot-with-basket harvesting a kiwi plot). Accepted for frictionlessness; basket = "harvest-anything mode." Revisit only if it reads as too odd.

### Picker stats — specialized by type, shared by scope
Pickers are **shared** (any picker can harvest any ripe plot — they roam the whole farm), but each *type* has distinct stats, creating a meaningful "which pickers do I buy?" choice with no single right answer:

| Mascot | Move speed | Carry capacity | Character |
|---|---|---|---|
| 🍓 Strawberry | Fast | 1 per trip | Eager sprinter |
| 🥝 Kiwi | Slow | 5 per trip | Steady hauler |
| 🍋 Yuzu | Medium | 3 per trip | Balanced all-rounder |

(Exact numbers live in the config table, Section 8, and are placeholders to be tuned.)

### Mascot upgrades
- **Speed:** make a mascot type move faster.
- **Capacity:** make a picker type carry more per trip.
- **More workers:** buy additional pickers of a type. (Planters auto-scale per crop and are vanity; pickers are the bought, functional workers.)

### Decorative mascots vs worker mascots
Before any workers are bought, mascots may still wander the farm as pure decoration (idle ambience). Bought workers are functional. Decorative wandering must never require interaction — the player never taps a mascot. **The player only ever taps plots and UI buttons.**

---

## 6. Upgrade progression (the spine)

Deliberate ordering — the order *is* the pacing:

1. **Early:** manual tapping of ripe plots to harvest. Strawberries only. **Replanting is always automatic/instant** (a harvested plot regrows on its own, from the very start — see §14). The player's only manual action is the harvest tap.
2. **Planter mascot (hat) — COSMETIC but SMART-ROAMING (revised 2026-06-24):** the planter does NOT gate or change replant timing — replanting is always automatic/instant regardless. The planter is the *visual representation*: it roams the farm, finds recently-harvested/replanting plots (nearest-first, like the picker), walks over, and animates planting a seedling. To avoid two planters piling on the same plot, a planter takes a **visual claim** on its target — BUT this claim is cosmetic only: if it fails, expires, or the planter never arrives, **nothing breaks**, because the plot replants on its own anyway. The claim prevents visual overlap, never gates production.
   - **Planter availability:** free planters scale automatically with the work rate of each crop.
   - **Sequencing benefit:** the planter's roam + visual-claim logic is a LOW-RISK rehearsal of the picker's claiming system (§7). A bug here is a cosmetic glitch (brief overlap), not a production error. Get the claiming/routing right on the planter first, then apply the proven pattern to the picker where it actually gates production.
3. **Big moment — Picker (basket) — THE REAL AUTOMATION:** buy a picker mascot. Ripe plots auto-harvest (the picker walks over and collects). THIS is what removes the manual tap — the loop now runs with zero taps, the "it runs itself" payoff. All the functional worker complexity (claiming, nearest-job, player-interrupt) lives here, not in the planter.
4. **Tutorial:** aim for the first picker in one to two minutes, the yuzu unlock around minute five and ownership of all three picker types around minute ten. Crop unlocks make their matching picker types available to buy. Any hired picker can already work all available crops. Hiring the third distinct type completes the tutorial.
5. **Scaling:** buy more pickers, plots and yield upgrades. Repeat purchases grow exponentially by item, and increasing yields support a larger economy as the farm grows.

**Role summary:** replant = always automatic; **planter = cosmetic animation of that replant**; **picker = the functional automation** that removes the harvest tap. The §7 worker-AI rules (claiming, nearest-job, release-on-every-exit-path, player-interrupt) apply to the **picker**; the planter, gating nothing, carries none of that risk and is the safe vehicle for building/testing movement + depth first.

**Rule for every upgrade:** it must do exactly one of three things — *speed the loop*, *fatten the reward*, or *remove a manual tap*. Anything else is a feature, not an upgrade, and is out of scope for v1. (The planter is the one deliberate exception: pure charm, justified by brand/ambience, not mechanics.)

---

## 6a. Economy & purchase UI (decided 2026-06-24)

### Spending is real
- Buying anything **deducts its cost from the coin balance**. Transaction = *check affordable → subtract cost → grant item*, as one atomic action.
- **Affordability gate:** if the player cannot afford an item, the buy action is disabled/rejected. **Coins must never go negative.** (Error path, not just happy path.)
- Coin display updates immediately on any balance change.

### What's buyable (this milestone)
- **Unlock crop types** (kiwi, then yuzu): a **one-time** flat-price purchase. Unlocking a crop makes it available to assign to a plot.
- **Buy new plots:** a **repeatable** purchase. Plots are **typed at purchase (Option A):** when you buy a plot, you choose which *unlocked* crop it grows, permanently. A plot's crop does not change after purchase (replanting/retyping is out of scope for v1).
- **Hire pickers:** buy additional pickers of each unlocked type. Unlocking a type gives the player access to its first hire price.
- **Buy upgrades:** buy crop speed and yield, and picker speed and capacity, for the corresponding unlocked types.

### Unlock grants the first plot (added 2026-06-24)
- Unlocking a crop (paying its one-time unlock cost) **immediately grants one plot of that crop**, placed via the spiral/iso system and pre-typed to the unlocked crop. No second payment to get the first plot.
- The crop's per-crop cost curve therefore starts counting from the player's **second** plot of that crop (the first was included in the unlock).
- Rationale: avoids the anticlimax of "paid to unlock, now pay again to plant one." Unlocking feels immediately rewarding and shows the player what the crop looks like growing. (Strawberry, unlocked from the start, likewise begins with its one starter plot per §14.)

### Scaling repeat purchases

- Charge the base price for the first purchase. For later purchases, multiply the base price by the configured growth factor raised to the number of prior purchases of that item, then round up.
- Count extra plots separately per crop, hires separately per picker type and levels separately per upgrade. The starter plot and included unlock plots leave the paid plot count at zero.
- Keep early costs accessible and give yield upgrades room to grow alongside prices. Seed prices and growth factors are in the [runbook](RUNBOOK.md#farm-state-and-upgrades) and can be tuned in `balance.js`.

### Purchase panel UI
- Opened by **tapping the coin counter** (coins = what you spend, so tapping them to spend reads naturally; keeps the farm uncluttered on a small portrait screen).
- A separate "Upgrades" button is **deferred** — add only if testing shows the coin-tap isn't discoverable. Expected to be a display tweak, not an architecture change.
- Panel content: a list of buyable items with name, price, and a buy action; unaffordable items visibly disabled.
- **Naming discipline:** this is the in-game **purchase/upgrade panel** (spend *coins*). It is NOT the deferred product-promotion "shop" (links to the real store), which remains out of v1 per §12.

---

## 7. Worker AI — behavior spec

This is the one piece of "smarts" in the game. Keep it simple and debuggable.

> **Scope (revised 2026-06-24):** Everything in this section applies to the **picker** (the functional automation). The **planter is cosmetic** (§6) — it animates an always-automatic replant, gates nothing, and so needs NONE of the claiming / nearest-job / interrupt machinery below. A planter "missing" or "racing" another planter has no functional consequence (worst case: a visual quirk). Do not over-engineer the planter. Build movement + depth on the planter first (low risk), then apply these rules to the picker.

### Shared behavior (identical for all mascots — write once)
Every worker runs the same loop:
1. **Look for a job.** A job is either: a ripe plot needing harvest (if carrying a basket) or an empty plot needing replant (if wearing a hat).
2. **Pick the nearest *unclaimed* available job.**
3. **Claim it** (see plot-claiming below).
4. **Walk to it** (at the mascot's `speed`).
5. **Do the job** (harvest up to `capacity`, or plant).
6. **Release the claim. Find the next job.**

The behavior code does NOT branch on mascot type. It reads `speed` and `capacity` from config. This means a balance change can never introduce a behavior bug.

### Job assignment rule (v1)
**Nearest available job.** No global optimization. Each free mascot independently grabs the closest unclaimed job. Predictable, easy to build, reads as "fair" to players. Smarter assignment is explicitly deferred.

### Plot claiming (prevents the race condition)
When a mascot commits to a plot, it stamps `claimedBy = <mascotId>` on that plot. Other mascots **skip any plot where `claimedBy` is set**. This prevents two workers converging on the same plot.

> **CRITICAL — release on every exit path.** The claim must be released not only on successful completion, but on *every* way the job can end: plot destroyed, plot state changed externally, game state reloaded, mascot removed, error mid-walk. A claim that is never released creates a "ghost claim" — a plot locked forever by a worker that is no longer coming. This is the single most common bug in this pattern. Design claim-release as a guaranteed cleanup (e.g. a single code path that always runs when a job ends, regardless of how it ends), not an afterthought sprinkled at success points.

### On load
On game load, **clear all `claimedBy` stamps** (no mascot is mid-walk after a reload, so all claims are stale). This is the simplest correct recovery and avoids ghost claims surviving a refresh.

### Player interrupts a worker (flagged during testing 2026-06-24)
A player may tap a ripe plot that a picker has already claimed and is walking toward. **The player always wins:** the tap harvests immediately. The worker, on arriving to find the plot no longer ripe (its claimed job is gone), must gracefully **release the claim and re-target a new job** — never double-harvest, never freeze, never error. This is a specific instance of the "release on every exit path" rule: "the job became invalid before I arrived" is one of those exit paths and must be handled. Same logic applies to a planter en route to an empty plot that gets filled by another means before it arrives.

---

## 7a. Warehouse / hub (decided 2026-06-24)

- A permanent **warehouse** structure sits at the **center** of the farm. It is the spawn point and return-home anchor for ALL workers (planters now; pickers later reuse it).
- **Footprint:** occupies the center **4 grid cells** (reserved — plots never place on them).
- **Layout impact:** the spiral plot-placement reserves the center cells for the warehouse; plots spiral in the **ring around** the warehouse, never on it. (This changes the existing spiral, which currently starts plot #0 at center.)
- **Starting state:** warehouse (4 cells) + **1 pre-planted starter strawberry plot** adjacent (gentle onboarding per §14 is preserved — NOT a busier 5-plot start).
- **Transparency:** for now, **always mildly transparent (~85% opacity)** so plots rendered behind it stay visible and tappable. (Dynamic transparency tied to zoom level is a future enhancement — see §12 zoom note: transparent when zoomed-in/tending, solid when zoomed-out/surveying.)
- **Gates nothing in v1:** the warehouse is a visual + spawn/return anchor, not a resource or production gate. Workers returning "home" is cosmetic/organizational.

---

## 8. Architecture — data-driven design (the debugging strategy)

**Separate behavior (the "what") from numbers (the "how much").**

- **Behavior** = code. Written once, shared by all mascots/crops. (Walk, plant, harvest, grow.)
- **Numbers** = data, in config tables. Speeds, capacities, costs, growth times, yields.

### Why this matters for debugging
- **Tuning ≠ coding.** Rebalance the whole game by editing config; never touch logic. A balance change cannot cause a behavior bug.
- **Bugs localize.** If *all* mascots misbehave → it's the shared behavior. If only *one type* misbehaves → it's that type's *data*. Instantly halves the search space.
- **Adding content is safe.** A new crop or mascot type = one new config row, zero new behavior code, zero risk to existing content.

### Example config shape (illustrative — final numbers TBD during balancing)
```javascript
// All tunable numbers live here. Editing this file rebalances the game.
// No game logic in this file.

const CROPS = {
  strawberry: { growMs: 3000,  yield: 1,   unlockCost: 0    },
  kiwi:       { growMs: 12000, yield: 8,   unlockCost: 20 },
  yuzu:       { growMs: 40000, yield: 50,  unlockCost: 80 },
};

const MASCOT_TYPES = {
  strawberry: { speed: 120, capacity: 1, cost: 25  }, // fast, carries 1
  kiwi:       { speed: 40,  capacity: 5, cost: 40 }, // slow, carries 5
  yuzu:       { speed: 75,  capacity: 3, cost: 600 }, // in between
};

const UPGRADES = {
  // speed/yield/capacity multipliers and their escalating costs
  // (to be filled in during balancing)
};
```

### Save data shape (illustrative)
```javascript
{
  version: 1,                 // schema version, for future migrations
  coins: '0',                 // exact coin amount as a decimal string
  lastSeen: 1719072000000,    // timestamp (ms) for offline-earnings calc
  tutorialComplete: false,
  plots: [
    { id: 0, crop: 'strawberry', plantedAt: 1719071990000, ripeAt: 1719071993000, yield: '1' }
    // ...
  ],
  workers: [
    { id: 'w0', type: 'strawberry', role: 'picker' }
    // ...
  ],
  upgrades: { /* purchased upgrade levels */ },
}
```

---

## 9. Saving — localStorage (v1)

- Save to the browser's `localStorage` on a short interval, after harvests or purchases and when the page hides. Use `pagehide` as a fallback.
- **Privacy/security win:** data never leaves the device. Nothing for us to breach or leak. No privacy policy obligations for stored gameplay data.
- **Known tradeoff:** save is tied to one browser on one device. Clearing browser data or switching devices loses the save. Acceptable for a cozy brand game.
- **Tamperability:** a technical user can edit their own save. Irrelevant for v1 (no leaderboard, no money). Do not add anti-cheat.
- **Design for graduation.** Put all save/load behind a small `SaveStore` interface (`load()`, `save(state)`) so that swapping `localStorage` for a server-backed store later is a contained change, not a rewrite. Include a `version` field in the save for future schema migrations.

> **Do NOT use** `localStorage`/`sessionStorage` inside any sandboxed artifact preview during development — it fails in some sandboxes. This restriction applies only to artifact previews; in the real deployed static site, `localStorage` is correct and expected.

### Offline release and updates

The production game opens offline after its first connected visit caches the release. While online it can prepare a complete update and reload it when the player chooses, with the local save carried forward. Official balancing ships with each release. Location and plot layouts are drafted in a separate local editor. The [shipping runbook](RUNBOOK.md#shipping-updates-and-planning-expansion) covers updates and future location publication.

---

## 10. Tech stack

| Layer | Choice | Notes |
|---|---|---|
| Game engine | **Phaser 4** (current: v4.2.0, HTML5, MIT license) | Sprite sheets, tweening, animation, input all built in. Stable since Apr 2026. Ships AI Agent Skills (`skills/` folder) for Claude Code — point the agent at them. Bundle size: a full build is sizeable, but Phaser's Compressor strips unused subsystems (no Matter physics, no tilemaps) to target <150 KB min+gz. Treat exact size as something to *measure* on the real build, not a fixed promise. |
| Engine fallback | **Phaser 3.90** | Rock-solid prior stable, larger tutorial corpus. Drop to this only if Phaser 4 causes version-specific friction. API is nearly identical. |
| Language | **JavaScript** (TypeScript optional) | Start in JS for speed; Phaser supports both. |
| Build/bundler | **Vite** | Phaser ships official Vite templates (`create-phaser-game` / `template-vite`). |
| Source control | **GitHub** | Feature branch → PR → main, even solo. |
| Hosting | **Cloudflare Pages** (free tier) | Unlimited bandwidth, global CDN, auto-deploy from GitHub, free managed TLS (HTTPS handled). Commercial-use safe (unlike GitHub Pages free tier). Caveat: Cloudflare has been folding Pages into its Workers product since 2025; for a plain static site this doesn't affect us, and GitHub Pages remains a clean fallback if it ever does. |
| Backend | **None (v1)** | Static site. |
| Cost | **$0/month** | Optional custom domain ~$10–15/yr later. |

### Why not GitHub Pages
GitHub Pages free tier restricts commercial use in some scenarios. The Skin Lovers is a commercial brand, so this is a real risk. Cloudflare Pages avoids it and is better on bandwidth and performance anyway. GitHub still holds the *code*; Cloudflare just *deploys* it.

### Why not Huawei Cloud (the project default) for v1
A full cloud provider is overkill for a static, serverless, free game — you'd hand-configure object storage, CDN, and TLS for what Cloudflare Pages does free in a few clicks. Revisit Huawei Cloud when/if the game grows a backend (server saves, mobile app, leaderboards).

---

## 11. Assets (produced by the brand, in-house)

### Art contract

**This is the binding spec the artist must match so real art drops into the code without realignment.**

| Asset | Frame size | Shape / anchor |
|---|---|---|
| **Ground tile** (`plot`) | **128 × 64 px** (2:1) | Isometric diamond (rhombus). Vertices at the 4 edge midpoints: top (64,0), right (128,32), bottom (64,64), left (0,32). Fills frame to those midpoints. Origin = center. |
| **Crop / mascot** | **96 × 96 px** per frame | Upright sprite, standing on the tile. Anchor worker feet at (48, 82). |
| **Warehouse** | **512 × 384 px** PNG | Ground anchor at (256, 256). Displays at 256 × 192 world px above the four reserved cells. The hut fades when a ripe plot sits behind it. |

- **Engine spacing (must match tile art):** `ISO.tileWidth = 128`, `ISO.tileHeight = 64` in `src/game/config/world.js`.
- **Grid step:** moving one cell shifts screen position by (±64, +32) px — half-tile each axis — which is why diamonds interlock as a clean floor.
- **Scaling rule:** if larger tiles are wanted, keep the **2:1 ratio**, set `ISO.tileWidth`/`tileHeight` to the new diamond size, and set the `plot` frame size in `config/assets.js` to match. The floor still tiles perfectly.
- **Replace art:** preview replacement PNGs in the local Asset Workshop and export under the active filename. Use the dimensions and frame order in `config/assets.js`. The [art replacement guide](RUNBOOK.md#replace-game-art) covers preview, alignment and publishing.

### General

- **Format:** transparent PNG sprite sheets.
- **Style:** original illustrated fruit characters at an isometric ¾ angle (see §3a). The strawberry sample establishes the look, then kiwi and yuzu follow it once approved at game size.
- **Per mascot, the minimum animation set:**
  - Eight-frame grounded breathing loop for both roles at 4 fps.
  - Eight-frame alternating-foot walk loop for both roles. The 10 fps base follows travel speed within the bounds in the asset manifest.
  - Eight-frame planter action over 500 ms, from crouch and dig through seed, pat and recovery.
  - Harvest action with eight poses over 500 ms. The picked fruit follows the hand from contact to the basket.
- **Per crop, the plot states:** sprout, growing, nearly ripe and ripe.
- **Role accessories:** bake the hat and basket into their respective clips.
- **UI:** coin icon, upgrade buttons, "welcome back" panel.

Keep total initial download small. Lazy-load kiwi/yuzu assets until those tiers unlock if it helps first-load time.

---

## 12. Future-proofing (build so these are easy, but DO NOT build them in v1)

- **Product promotion:** upgrade items themed as real products; an optional unlockable "shop"/collection screen linking to the store. When added: links must be hardcoded to the brand's own domain, open in a new tab with `rel="noopener noreferrer"`, and leak no more tracking than intended. Never let a product link target be derived from user/runtime input.
- **Server-backed saves / cross-device:** swap the `SaveStore` implementation. Triggers the need for a backend, encryption at rest, access control, backups, and a privacy policy.
- **Mobile app:** wrap the web build as a PWA or via Capacitor. Game code is reused, not rewritten.
- **Leaderboards / competition:** would require server-side state and server-side validation of time/earnings (the point at which the offline-earnings clock-cheat stops being acceptable).
- **Pinch-to-zoom camera (future; reframed 2026-06-24):** for large farms, pinch-out to survey the whole farm, pinch-in to tend it. **Key simplification (player insight):** at zoomed-out level, precision tapping does NOT need to work — by then pickers auto-harvest, so the player is *surveying*, not precision-tapping. Overlapping/approximate hit areas are acceptable when zoomed out because the only interaction is click=harvest and that's largely automated by that stage. This turns zoom from "risky input-tangling feature" into "an overview/survey camera mode" — much simpler. Still deferred (not needed until the farm is large), but no longer blocked on solving precise multi-zoom hit-testing. When built: zoomed-in keeps the precise diamond hit-test; zoomed-out can relax precision. **Warehouse linkage (2026-06-24):** the warehouse's transparency ties to zoom — zoomed-in it stays mildly transparent (don't block plots being tapped); zoomed-out it becomes solid/opaque as a visual centerpiece to admire. This makes transparency purposeful (tend-mode vs survey-mode) and gives zoom an extra payoff. Until zoom exists, warehouse is simply always mildly transparent (~85%).

---

## 13. Explicitly out of scope for v1

- Login / accounts / user data of any kind
- Any server or database
- Monetization, ads, in-app purchases
- Product placement / shop screen
- Leaderboards, social, multiplayer
- Anti-cheat
- Sound is optional/nice-to-have, not required for first playable
- Smart/global worker job assignment (nearest-job only)

---

## 14. Definition of "first playable"

The smallest thing that proves the fun:
- One screen, portrait.
- Starts with **one strawberry plot, already planted and growing** (demonstrates the loop on arrival).
- Tap ripe plot → coins → auto-replant.
- Buy a speed upgrade and a picker. See free planters show the replanting action.
- Unlock kiwi and yuzu and see shared pickers harvest all three crops. Complete the tutorial by owning one picker of each type.
- localStorage save/load working, including offline earnings on return.
- Runs smoothly on a phone.

The playtest then expands with repeat plots, more picker hires, higher upgrade levels and presentation polish.
