# Start here

This repository includes the TSL Farm source, original art masters, packed game assets, creator tools, tests, and runbook. Build the static release locally; generated output stays outside Git history.

## Start developing

Clone or download the repository. Open a terminal in its root, use the Node version in [`.node-version`](.node-version), and run:

```sh
npm ci
npm run dev
```

The development server prints its local URL. Use [README.md](README.md) for the project overview and the [runbook](docs/RUNBOOK.md) for gameplay, tuning, release, and the expansion plan.

## Find and replace assets

- [Art-source index](art-source/README.md) links the original fruit pose sheets, crop stages, and both hut masters to their packed files.
- [Active asset manifest](src/game/config/assets.js) maps texture keys to PNGs in `public/assets/`. This is the folder to edit when changing what the game uses. The [Creator Reference](docs/RUNBOOK.md#creator-reference) covers sizes, transparency, anchors, frame rates, and publishing.
- Run `npm run assets` to open the private Asset Workshop at [localhost:8092](http://127.0.0.1:8092/). Run `npm run expand` for the local layout editor at [localhost:8091](http://127.0.0.1:8091/).
- The game and creator tools use Node. The bundled PowerShell art packers use PowerShell 7 and System.Drawing on Windows. The packed PNGs are ready to use on any development machine.

## Verify or preview

```sh
npm run release
npm run release:verify
npm run preview
```

After building, `dist/` can also be served as a static website over HTTP on localhost. Run `npm run release` again after making changes. Use the same local or public origin when you want an existing browser save to carry forward.

Browser saves and layout drafts stay in the browser where they were made. To move a layout draft, export its JSON in the original editor and import it on the new machine.

Installed dependencies, machine-local settings, browser saves, and generated builds are excluded from source history. Install dependencies from the lockfile after cloning.
