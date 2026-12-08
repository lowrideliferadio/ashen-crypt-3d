# Ashen Crypt 3D: credits and licences

Code (TypeScript, shaders, game logic, UI): original work for this demo.
All place, character and quest names (Cinderwatch Camp, Mournfield, Ruins of Vael, Hollowmere Graves,
Crypt of the Bell-King, Ysolde, Vharzul, "The Silent Bells") are original.

## Engine and libraries
| What | Licence |
| --- | --- |
| three.js r181 (rendering, GLTFLoader, EffectComposer, UnrealBloomPass, meshopt decoder) | MIT |
| Vite, TypeScript | MIT / Apache-2.0 |
| gltf-transform, meshoptimizer (build-time optimisation only) | MIT |
| Fonts: Cinzel, EB Garamond via Google Fonts | SIL Open Font License 1.1 |

## 3D models: CGTrader, "Royalty Free" licence (free downloads)
Used under the CGTrader Royalty Free licence. They're converted to optimised GLB (Meshopt + WebP) and only
used inside this game. They may not be extracted, resold or redistributed as standalone models.
| In game | Source file |
| --- | --- |
| Hero knight and NPC Ysolde | LowPoly.fbx ("LowPoly knight") |
| Bone Thrall skeletons | skeleton_animated.FBX (with Textures.zip) |
| Ashspawn and boss Vharzul | Demon.fbx / Demon_apose_clean.fbx (re-materialed at runtime) |
| Crypt Fiend and Rotting Husk | Monster1_Demo (with Unity5 MetalRough textures) |
| Ruins of Vael chapel | Stylized Ruins (Merged Assets) |
| Graveyard headstones, crosses, walls, skulls | Graveyard pack |

## CC0 (public domain)
| What | Source |
| --- | --- |
| Animation clips retargeted onto the hero and fiend (idle, walk, jog, sword attack, spell, hit, death, roll, talk) | Quaternius, Universal Animation Library (CC0 1.0) |
| Ground and terrain textures: forrest_ground_01, rocky_trail, burned_ground_01, cobblestone_floor_04, fabric_leather_02, leather_red_03 | Poly Haven (polyhaven.com), CC0 |
| HDRI sky / environment: kloppenheim_02_puresky | Poly Haven, CC0 |
| Models: modular_fort_01, stone_fire_pit, large_castle_door, large_iron_gate, gothic_statue, treasure_chest, wooden_lantern_01, Lantern_01, Barrel_01, wooden_barrels_01, wooden_crate_01, wooden_bucket_01, wooden_picnic_table, antique_estoc, ornate_medieval_mace, kite_shield, boulder_01, namaqualand_boulder_02, rock_moss_set_01, rock_moss_set_02, dead_tree_trunk, dead_tree_trunk_02, tree_stump_01, root_cluster_01, dry_branches_medium_01, shrub_01, shrub_02, grass_medium_01 (with alpha maps) | Poly Haven, CC0 |

Raw source files are kept off the served site; only optimised GLB/WebP files are shipped.

## Packed asset bundle
Every 3D model (all CGTrader Royalty-Free models and all CC0 models) and every texture is packed into a single
obfuscated bundle, `assets/pack.bin` (AES-256-CTR, decoded in memory at load time). The site ships no loose
.glb, .gltf or texture files. The CGTrader Royalty-Free models are packed and are **not redistributable**:
they may not be extracted, unpacked, resold or shared as standalone models.
