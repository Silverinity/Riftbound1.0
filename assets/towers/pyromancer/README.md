# Pyromancer Tower Assets

The tower animation pack is stored directly in this directory. The runtime loads these individual transparent PNG frames:

- `idle_01.png` through `idle_04.png` — idle animation
- `attack_01.png` through `attack_06.png` — casting animation
- `projectile_01.png` through `projectile_09.png` — fireball travel animation
- `impact_01.png` through `impact_10.png` — impact animation

Animation settings:
- Idle: 6 FPS
- Casting: 12 FPS; fireball releases on frame 5
- Projectile: 18 FPS
- Impact: 24 FPS

The tower uses the idle frame for its catalogue and inventory artwork, and the same animation pack in battle. Its renderer retains trait overlays, range display, and selection/level presentation.

Commander Pyromancer artwork is separate under `assets/commanders/pyromancer/` and is not part of this tower pack.
