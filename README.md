# The Skin Lovers Farm

A portrait idle farming game built with Phaser and Vite. Grow fruit, collect coins, expand the farm, and hire pickers while the farm develops its illustrated landscape.

The source includes the game, original art masters, browser-based creator tools, automated tests, and a static-release verification system.

## Play and develop locally

Use the Node.js version pinned in [.node-version](.node-version). From the repository root:

    npm ci
    npm run dev

Open the local URL printed by Vite. Tap ripe fruit to harvest, use the coin counter to buy plots, upgrades, and pickers, and drag to explore. Hiring a picker for each fruit completes the tutorial.

Progress is saved in the browser for that site address. Pickers can earn during the first eight hours away. A production build supports offline reloads after an initial online visit.

## Check and build

    npm test
    npm run release
    npm run release:verify
    npm run preview

The release command runs the tests, builds the game, and writes file checksums and a content identifier to dist/release-manifest.json. Verification checks that output. Publish the generated dist directory through a static host; it is excluded from source history.

The default development and build commands run without the upstream template's telemetry. The existing dev-nolog and build-nolog aliases remain available.

## Creator tools

| Command | Tool |
| --- | --- |
| npm run assets | Asset Workshop at http://127.0.0.1:8092/ |
| npm run expand | Layout editor at http://127.0.0.1:8091/ |

These tools run locally. Use the workshop to inspect and pack artwork, and the layout editor to export and import drafts. Browser saves and drafts stay in the browser where they were created.

## Repository guide

| Path | Contents |
| --- | --- |
| [src/game](src/game/) | Gameplay, economy, entities, and configuration |
| [public/assets](public/assets/) | Packed artwork used by the game |
| [art-source](art-source/) | Original art masters and asset index |
| [tools](tools/) | Asset Workshop and layout editor |
| [scripts/release.mjs](scripts/release.mjs) | Build manifest and integrity checks |
| [docs/RUNBOOK.md](docs/RUNBOOK.md) | Gameplay, balance, art replacement, and shipping |
| [docs/DESIGN_SPEC.md](docs/DESIGN_SPEC.md) | Design reference |
| [VALIDATION.md](VALIDATION.md) | Checks performed for this publication |

The GitHub Actions workflow runs release checks on pushes and pull requests. A manual workflow run also saves a verified static artifact. Building this repository does not automatically deploy a website.

## Art, credits, and license

The fruit workers, crop stages, and warehouse artwork were generated with ImageGen and packed for this game. See the [art-source index](art-source/README.md) and [worker motion preview](docs/worker-motion-preview.png).

This project began with Phaser's Vite template. Its supplied [MIT license](LICENSE) and Phaser Studio copyright notice are preserved. Package metadata identifies this game and repository.
