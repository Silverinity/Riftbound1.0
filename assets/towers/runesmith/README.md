# Runesmith

Passive support tower. This directory contains the Runesmith's character animation assets.

## Idle animation

- Files: `idle_01.png` through `idle_08.png`
- Frame size: 96 × 112 px per PNG
- Playback: 8 FPS, looping
- Anchor: bottom-centre (48, 112)
- Format: transparent RGBA PNG
- The hammer/anvil interaction and rune pulse are part of the idle frames.

The game loads these eight individual frames when Runesmith is equipped and displays the loop on the battlefield. If a frame fails to load, the existing procedural fallback is used.

## Gameplay

Runesmith is a passive support unit. Its existing aura increases nearby offensive towers' damage. It does not select targets, attack, launch projectiles, or deal damage. Support upgrades increase aura strength through the existing level scaling; range upgrades extend the aura radius.

## Asset scope

No attack, movement, death, projectile, standalone VFX, or background assets are required.
