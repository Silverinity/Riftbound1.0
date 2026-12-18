# Shadow Assassin

Visual assets for the Shadow Assassin tower in Riftbound.

## Animation strips

All character strips use transparent PNG frames at **96 × 112 px per frame**, arranged horizontally.

- `shadow_assassin_idle_sheet.png` — 8-frame looping idle.
- `shadow_assassin_movement_sheet.png` — 8-frame movement cycle (retained for future moving-unit use).
- `shadow_assassin_attack_sheet.png` — 8-frame double-slash attack.
- `shadow_assassin_critical_attack_sheet.png` — 8-frame stronger critical slash.
- `shadow_assassin_death_sheet.png` — 5-frame defeat sequence (not played for permanent tower units).
- `frame_01.png`–`frame_08.png` — individual 96 × 112 character frames used for the unit portrait/inspection.

## Effects

- `shadow_assassin_effects_atlas.png` — slash arcs, purple smoke and impact sprites.
- `shadow_assassin_slash_smoke_crit_atlas.png` — additional slash, smoke and critical-impact effects.
- `shadow_assassin_idle_preview.gif` — idle animation preview.

## Runtime integration

The battlefield renderer loads the idle and double-slash strips. Attack frames include their slash arcs. Movement and death are retained as source assets because the Shadow Assassin is currently a stationary, permanent tower. The effects atlases are available for later dedicated effect-frame playback.

Animation metadata: `shadow_assassin_animation_data.json`.
