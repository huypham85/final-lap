# People and garages

The figures come from the [MakeHuman](https://static.makehumancommunity.org) base mesh and system assets, released under CC0.

| File | Source |
|---|---|
| `crew.bin` | MakeHuman body and skeleton at two levels of detail. The race suit is a cloth simulation made for this game; the helmet is generated in code |
| `hands.bin` | One MakeHuman hand under a glove in two shapes, at ease and closed. Made by `build/people/hands.py` |
| `suit-n.webp` | Normal map of the simulated suit |
| `fans.webp` | 32 spectators built from MakeHuman bodies, skins, hair, faces and clothes, rendered from five sides in three poses each. Caps, phones and cups are generated in code. Made by `build/people/crowd.py` and `build/people/pack.py` |
| `garage.bin` | Made for this game: one garage with its lighting traced in advance |

The body, skeleton and faces are read from the [MakeHuman repository](https://github.com/makehumancommunity/makehuman). The clothes, hair, skins, eyes and teeth are the system assets that ship with MakeHuman 1.1.1, read from the Ubuntu package `makehuman-data`. The project's LICENSE.md releases all of these under CC0.
