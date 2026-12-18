# Shadow Assassin

Visual assets for the Shadow Assassin tower in Riftbound.

## Character animation strips

All character strips use PNG frames at **96 × 112 px per frame**, arranged horizontally.

- `shadow_assassin_idle_sheet.png` — 8-frame looping idle; integrated into the battlefield renderer.
- `shadow_assassin_movement_sheet.png` — 8-frame movement cycle, retained for future use.
- `shadow_assassin_attack_sheet.png` — 8-frame action sequence, retained as an art asset.
- `shadow_assassin_critical_attack_sheet.png` — 8-frame alternate action sequence, retained as an art asset.
- `shadow_assassin_death_sheet.png` — 5-frame defeat sequence, retained as an art asset.
- `frame_01.png`–`frame_08.png` — individual 96 × 112 character frames; `frame_01.png` is used as the unit portrait.

## Effects

- `shadow_assassin_effects_atlas.png` — effect reference atlas.
- `shadow_assassin_slash_smoke_crit_atlas.png` — additional effect reference atlas.
- `shadow_assassin_idle_preview.gif` — idle animation preview.

## Runtime integration

The battlefield renderer loads and plays the idle strip using Riftbound's 96 × 112 frame standard. The movement, action, defeat and effect sheets are retained in the folder but are not connected to runtime playback.

Animation metadata: `shadow_assassin_animation_data.json`.
