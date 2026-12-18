# Crossbowman

Integrated unit assets for Riftbound.

## Runtime assets
- 7 idle PNG frames (idle_01.png through idle_07.png)
- 8 attack PNG frames (attack_01.png through attack_08.png)
- 6 bolt/projectile PNG frames
- 4 impact effect PNGs
- 3 ability effect PNGs

## Not currently integrated
- A separate reload/crank animation sequence was not supplied; the attack sequence currently handles the firing cycle.
- Critical attack and death animations are not required for the current implementation and are not loaded.
- The idle set contains 7 frames, so the runtime loops the 7 supplied poses.

The Crossbowman uses the existing EPIC tower stats and one-target piercing behavior. Its projectile, impact and piercing cues use the supplied artwork.
