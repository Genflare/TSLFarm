# Original art masters

The masters are original ImageGen PNGs at their generated sizes. The twelve fruit sheets below were individually matched to the packed assets by rebuilding with the project packers. The packed worker and crop sheets remain the editable game inputs referenced by the runtime manifest.

| Fruit | Worker pose masters | Crop master | Ready-to-use assets |
| --- | --- | --- | --- |
| Strawberry | [Original worker](strawberry-original-worker-poses.png) · [Harvest](strawberry-harvest-poses.png) · [Walk and plant](strawberry-walk-plant-poses.png) | [Crop stages](strawberry-crop-stages.png) | [Worker atlas](../public/assets/mascot-strawberry-full.png) · [Crop sheet](../public/assets/crop-strawberry.png) |
| Kiwi | [Original worker](kiwi-original-worker-poses.png) · [Harvest](kiwi-harvest-poses.png) · [Walk and plant](kiwi-walk-plant-poses.png) | [Crop stages](kiwi-crop-stages.png) | [Worker atlas](../public/assets/mascot-kiwi-full.png) · [Crop sheet](../public/assets/crop-kiwi.png) |
| Yuzu | [Original worker](yuzu-original-worker-poses.png) · [Harvest](yuzu-harvest-poses.png) · [Walk and plant](yuzu-walk-plant-poses.png) | [Crop stages](yuzu-crop-stages.png) | [Worker atlas](../public/assets/mascot-yuzu-full.png) · [Crop sheet](../public/assets/crop-yuzu.png) |

- [Current hut master](warehouse-hut-v2.png) · [Packed current hut](../public/assets/farm-warehouse-v2.png)
- [Earlier hut master](warehouse-hut-original.png) · [Packed earlier hut](../public/assets/farm-warehouse.png)
- [Soil tile](../public/assets/plot.png) · [Browser icon](../public/farm-icon.png) · [Worker motion preview](../docs/worker-motion-preview.png)

## Rebuild a fruit's sheets

In Windows PowerShell 7, run these commands from the project root. Replace `strawberry` with `kiwi` or `yuzu` to work on another fruit. The default output folder is `public/assets/`; work in a project copy or keep backups before repacking active art.

```powershell
./scripts/pack-fruit-sprites.ps1 -Source art-source/strawberry-crop-stages.png -Fruit strawberry -Kind crop
./scripts/pack-fruit-sprites.ps1 -Source art-source/strawberry-original-worker-poses.png -Fruit strawberry -Kind mascot
./scripts/pack-harvest-motion.ps1 -Source art-source/strawberry-harvest-poses.png -Fruit strawberry
./scripts/pack-worker-motion.ps1 -Source art-source/strawberry-walk-plant-poses.png -Fruit strawberry
```

The second through fourth steps form a chain: the harvest packer reads the packed original worker sheet, and the full worker packer reads the packed harvest sheet. For a directly edited atlas or hut PNG, use the Asset Workshop and the [replacement guide](../docs/RUNBOOK.md#creator-reference). Keep the [asset keys, dimensions, and pivots](../src/game/config/assets.js) aligned with your art.
