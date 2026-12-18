SHADOW ASSASSIN — VISUAL ASSET PACKAGE

Contents
- shadow_assassin_idle_sheet.png: 8-frame idle strip, 96x112 per frame.
- shadow_assassin_movement_sheet.png: 8-frame movement strip, 96x112 per frame.
- shadow_assassin_attack_sheet.png: 8-frame double-slash strip, 96x112 per frame.
- shadow_assassin_critical_attack_sheet.png: 8-frame critical attack strip, 96x112 per frame.
- shadow_assassin_death_sheet.png: 5-frame death strip, 96x112 per frame.
- effects/: generated slash, purple smoke, impact and critical-effect atlases.
- frames/: individual transparent PNG frames for each animation.
- source/: unmodified generated source sheets for reference.
- shadow_assassin_animation_data.json: animation metadata.
- shadow_assassin_idle_preview.gif: quick idle-loop preview.

Riftbound compatibility
The existing tower animation metadata uses 96x112 frames. The animation strips in this package are normalized to that frame size and arranged horizontally, with each frame placed left-to-right.

Important quality note
The idle frames are cut from a dedicated 4x2 character sheet. Attack, critical, movement and death frames are extracted from generated concept atlases and normalized into strips. These are usable starting assets, but should be visually reviewed in-game before final integration; some source atlas frames may include slash trails within the character frame. Effects remain separate atlas images and are not yet split into individual effect-frame sequences.

The Shadow Assassin is a melee unit, so it has no conventional travelling projectile. Its dagger arcs, slash flashes and purple smoke are the relevant effects.

This ZIP contains art and metadata only. It does not modify Riftbound source code or connect the assets to the existing unit renderer.
