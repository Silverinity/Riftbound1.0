SHADOW ASSASSIN — VISUAL ASSET PACKAGE

Character animation strips (96x112 pixels per frame, horizontal layout)
- shadow_assassin_idle_sheet.png: 8-frame idle loop.
- shadow_assassin_movement_sheet.png: 8-frame movement cycle.
- shadow_assassin_attack_sheet.png: 8-frame double-slash attack.
- shadow_assassin_critical_attack_sheet.png: 8-frame critical slash.
- shadow_assassin_death_sheet.png: 5-frame defeat sequence.
- frame_01.png through frame_08.png: individual character frames.

Effects
- shadow_assassin_effects_atlas.png: slash, smoke and impact sprites.
- shadow_assassin_slash_smoke_crit_atlas.png: additional slash, smoke and critical effects.
- shadow_assassin_idle_preview.gif: idle preview.

Runtime
- js/game.js loads the idle and attack strips and plays the double-slash animation when the unit attacks.
- js/tower-collection.js uses frame_01.png as the unit portrait.
- Movement and death sheets are retained but are not played for this stationary, permanent tower.
- Effects are stored as atlases; slash arcs are currently included in the attack animation frames.

See shadow_assassin_animation_data.json for frame counts and timing.
