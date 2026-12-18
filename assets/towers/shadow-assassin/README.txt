SHADOW ASSASSIN — VISUAL ASSET PACKAGE

Character animation strips (96x112 pixels per frame, horizontal layout)
- shadow_assassin_idle_sheet.png: 8-frame idle loop, integrated into the battlefield renderer.
- shadow_assassin_movement_sheet.png: 8-frame movement cycle, retained for future use.
- shadow_assassin_attack_sheet.png: 8-frame action sequence, retained as an art asset.
- shadow_assassin_critical_attack_sheet.png: 8-frame alternate action sequence, retained as an art asset.
- shadow_assassin_death_sheet.png: 5-frame defeat sequence, retained as an art asset.
- frame_01.png through frame_08.png: individual character frames; frame_01.png is the unit portrait.

Effects
- shadow_assassin_effects_atlas.png: effect reference atlas.
- shadow_assassin_slash_smoke_crit_atlas.png: additional effect reference atlas.
- shadow_assassin_idle_preview.gif: idle preview.

Runtime
- js/game.js loads and plays the idle strip.
- js/tower-collection.js uses frame_01.png as the unit portrait.
- Other animation and effect sheets are stored but are not connected to runtime playback.

See shadow_assassin_animation_data.json for frame counts and timing.
