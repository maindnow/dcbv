# Quellen

## Requisiten und Vegetation (`public/assets/models/props/`)

Fotogescannte Modelle von [Poly Haven](https://polyhaven.com), Lizenz [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) (https://polyhaven.com/license).
Angepasst mit `tools/blender/props_scan.py`: dezimiert, Texturen verkleinert, Pflanzen neu zusammengestellt und eingefärbt, Felswände mit Rückseite versehen.

| Poly-Haven-Name | Link | im Spiel |
|---|---|---|
| Barrel_01 | https://polyhaven.com/a/Barrel_01 | barrel |
| ammo_box | https://polyhaven.com/a/ammo_box | ammo_box |
| boombox | https://polyhaven.com/a/boombox | boombox |
| cement_bag | https://polyhaven.com/a/cement_bag | cement_bag |
| concrete_road_barrier | https://polyhaven.com/a/concrete_road_barrier | barrier |
| covered_car | https://polyhaven.com/a/covered_car | car |
| dead_tree_trunk_02 | https://polyhaven.com/a/dead_tree_trunk_02 | deadtree |
| exterior_aircon_unit | https://polyhaven.com/a/exterior_aircon_unit | aircon |
| grass_medium_01 | https://polyhaven.com/a/grass_medium_01 | grass_a |
| metal_jerrycan | https://polyhaven.com/a/metal_jerrycan | jerrycan |
| namaqualand_boulder_02 | https://polyhaven.com/a/namaqualand_boulder_02 | boulder_a |
| namaqualand_boulder_03 | https://polyhaven.com/a/namaqualand_boulder_03 | boulder_b |
| namaqualand_boulder_05 | https://polyhaven.com/a/namaqualand_boulder_05 | boulder_c |
| namaqualand_cliff_01 | https://polyhaven.com/a/namaqualand_cliff_01 | cliff_a |
| namaqualand_cliff_02 | https://polyhaven.com/a/namaqualand_cliff_02 | cliff_b |
| old_military_crate | https://polyhaven.com/a/old_military_crate | crate_mil |
| old_tyre | https://polyhaven.com/a/old_tyre | tyre |
| portable_generator | https://polyhaven.com/a/portable_generator | generator |
| shrub_02 | https://polyhaven.com/a/shrub_02 | shrub_a |
| shrub_04 | https://polyhaven.com/a/shrub_04 | shrub_c |
| street_lamp_01 | https://polyhaven.com/a/street_lamp_01 | lamp |
| vintage_radio_transceiver | https://polyhaven.com/a/vintage_radio_transceiver | radio |
| wild_rooibos_bush | https://polyhaven.com/a/wild_rooibos_bush | shrub_b |
| wooden_crate_02 | https://polyhaven.com/a/wooden_crate_02 | crate_wood |

Eigene Entwürfe ohne fremde Quellen (`tools/blender/props_eigen.py`): camo_net, flagpole, hesco, jet_wreck, palm_a, palm_b, pipes, power_pole, pumpjack, radar_dish, radome, sandbags, sandbags_corner, tank_big, tent, well, windsock.

## Oberflächen (`public/assets/tex/`) und Himmel (`public/assets/hdri/`)

Poly Haven, CC0 1.0. Geladen und umgewandelt mit `tools/fetch_assets.py`.

| Poly-Haven-Name | Link | im Spiel |
|---|---|---|
| gravelly_sand | https://polyhaven.com/a/gravelly_sand | sand |
| sandstone_cracks | https://polyhaven.com/a/sandstone_cracks | hard |
| dry_ground_rocks | https://polyhaven.com/a/dry_ground_rocks | dirt |
| rock_face_03 | https://polyhaven.com/a/rock_face_03 | cliff |
| cliff_side | https://polyhaven.com/a/cliff_side | layers (Helligkeitsverlauf entfernt) |
| mud_cracked_dry_03 | https://polyhaven.com/a/mud_cracked_dry_03 | mud |
| rocky_trail_02 | https://polyhaven.com/a/rocky_trail_02 | road (Rauheit korrigiert, Helligkeitsverlauf entfernt) |
| rocky_trail | https://polyhaven.com/a/rocky_trail | grit |
| plaster_grey_04 | https://polyhaven.com/a/plaster_grey_04 | plaster (Kalkputz) |
| clay_block_wall | https://polyhaven.com/a/clay_block_wall | stucco (Lehmputz) |
| white_sandstone_bricks_03 | https://polyhaven.com/a/white_sandstone_bricks_03 | blocks (Lehmziegel) |
| concrete_layers_02 | https://polyhaven.com/a/concrete_layers_02 | concrete |
| cracked_concrete | https://polyhaven.com/a/cracked_concrete | slab |
| worn_corrugated_iron | https://polyhaven.com/a/worn_corrugated_iron | iron |
| container_side | https://polyhaven.com/a/container_side | painted |
| metal_plate_02 | https://polyhaven.com/a/metal_plate_02 | steel |
| brown_planks_03 | https://polyhaven.com/a/brown_planks_03 | planks |
| hessian_380 | https://polyhaven.com/a/hessian_380 | cloth |
| kloofendal_48d_partly_cloudy_puresky | https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky | mittag |
| wasteland_clouds_puresky | https://polyhaven.com/a/wasteland_clouds_puresky | abend |
| kloofendal_28d_misty_puresky | https://polyhaven.com/a/kloofendal_28d_misty_puresky | sturm |

## Bodenschichten (`public/assets/boden/`)

Poly Haven, CC0 1.0. Geladen und umgerechnet mit `tools/world/boden.py`: Farben auf eine gemeinsame Palette gebracht, eingebranntes Grosslicht entfernt.
Je Schicht: `_d` Farbe (sRGB), `_m` Verdeckung/Rauheit/Metall in R/G/B, `_nh` drei graue Drittel (Normale x, Normale y im OpenGL-Format, Höhe).

| Poly-Haven-Name | Link | im Spiel |
|---|---|---|
| sandy_gravel_02 | https://polyhaven.com/a/sandy_gravel_02 | sand |
| rocky_trail | https://polyhaven.com/a/rocky_trail | kies |
| dry_ground_rocks | https://polyhaven.com/a/dry_ground_rocks | erde |
| sandstone_cracks | https://polyhaven.com/a/sandstone_cracks | platte |
| mud_cracked_dry_03 | https://polyhaven.com/a/mud_cracked_dry_03 | schlamm |
| rocky_trail_02 | https://polyhaven.com/a/rocky_trail_02 | piste |
| dry_river_pebbles | https://polyhaven.com/a/dry_river_pebbles | geroell |
| rock_face_03 | https://polyhaven.com/a/rock_face_03 | fels |
| cliff_side | https://polyhaven.com/a/cliff_side | baender |

Reifenprofil (`reifen`) und Trittspuren (`tritte`) sind selbst berechnet.

## Verfahren im Gelände

Eigene Umsetzung, kein fremder Code übernommen. Vorbilder für die Methode: Terrain3D (MIT, https://github.com/TokisanGames/Terrain3D) für Clipmap-Ringe, Grund/Auflage/Mischwert, Höhenmischung und Entkachelung; Losasso und Hoppe, «Geometry Clipmaps» (2004); Parallaxe und Mischband der Entkachelung nach allgemein bekannten Verfahren.

## Schrift

Archivo, SIL Open Font License 1.1, Text in `public/assets/fonts/OFL-Archivo.txt`.

## Eigene Arbeiten

Fahrzeuge, Helikopter, Waffen, Zubehör, Soldat und Arme: `tools/blender/`. Töne und Musik: berechnet mit `tools/audio/`. Rauchtextur: `tools/fx/smoke.py`. Gelände: `tools/world/`.

## Programmbibliothek

three.js 0.188.0, MIT.

| Bibliothek | Fassung | Lizenz | Wofür |
|---|---|---|---|
| jolt-physics (JoltPhysics.js) | 1.1.2 | MIT | Starre Körper: Trümmer, lose Requisiten, Fahrzeugteile, Gliederpuppen |
| recast-navigation (recast-navigation-js) | 0.44.0 | MIT (Recast/Detour: zlib) | Navigationsnetze backen und durchsuchen |

Nur Verfahren nachgeschlagen, kein Code übernommen: [godot_voxel](https://github.com/Zylann/godot_voxel) (MIT) für Distanzfeld-Blöcke und Ausschnitte per Maximum, Surface Nets nach S. Gibson (1998).

## Himmel und Licht (Methoden, kein fremder Code)
- Himmelsrechnung (`src/world/atmosphere.js`): Rayleigh, Mie, Ozon und Tabellen nach Bruneton und Neyret, «Precomputed Atmospheric Scattering» (2008), Mehrfachstreuung nach Hillaire, «A Scalable and Production Ready Sky and Atmosphere Rendering Technique» (2020). Phasenfunktion nach Cornette und Shanks (1992).
- Wolken: aus den oben genannten HDRI von Poly Haven (CC0) freigestellt und neu beleuchtet. Der Abend nutzt die Haufenwolken der Mittagsaufnahme.
