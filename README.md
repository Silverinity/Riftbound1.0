RIFTBOUND — COMPLETE PROJECT MASTER CONTEXT
Use this document as the primary context for all future ChatGPT conversations about Riftbound. Read it before making suggestions, modifying code, designing assets or changing game systems.
The information below combines previous project discussions, recovered decisions and inspection of the GitHub repository.

1. PROJECT IDENTITY
Name: Riftbound
 Developer/owner: Silverinity
 GitHub: https://github.com/Silverinity/Riftbound1.0
 Main development branch: development
 Game type: Browser-based fantasy tower-defense game.
Riftbound is a fantasy tower-defense game built around defending a fortress against enemies emerging from the Rift.
The game combines:
Wave-based tower defense.
Fantasy world-building and story progression.
Different realms, environments and bosses.
Collectible towers and unit summoning.
Tower traits and individual unit customization.
Commanders with unique abilities.
Permanent progression and skill trees.
Raids and rare rewards.
Account-based progression and cloud saves.
The objective is to build a polished, substantial game with its own identity, rather than a basic tower-defense browser game.
2. TECHNOLOGY AND PROJECT STRUCTURE
The project is built using standard web technologies.
Technology
Purpose
HTML
Structure and interface
CSS
Styling and layouts
JavaScript
Gameplay and game systems
HTML Canvas
Battlefield rendering
GitHub
Source control
Discord authentication
Player accounts
Render
Authentication and cloud-save backend

The battlefield uses a 960 × 540 canvas.
Important files
index.html — Main HTML structure and interface.
js/game.js — Main gameplay engine, enemies, towers, battlefield rendering, maps, waves and combat.
js/main.js — Navigation, menus, settings, audio, authentication and cloud saves.
js/raids.js — Raid stage selection and raid interface.
js/commanders.js — Commander selection and commander skill trees.
js/commander-pixel-art.js — Commander sprite definitions.
js/commander-audio.js — Commander-related audio.
js/progression.js — Class progression, skill trees and global tower traits.
js/tower-collection.js — Tower collection, summoning, individual tower traits, inventory and currency systems.
js/devpanel.js — Developer tools.
There are also dedicated CSS files for different interface systems, including commanders, traits and kingdom UI.
3. BATTLEFIELD AND CORE GAMEPLAY
The main gameplay takes place on a Canvas battlefield.
Players:
Start an expedition.
Select and place towers.
Start enemy waves.
Defend the fortress.
Earn gold from defeated enemies.
Upgrade their towers.
Survive increasingly difficult waves.
Defeat bosses and complete acts.
The battlefield includes:
Enemy movement along predefined paths.
Tower targeting and combat.
Projectile systems.
Tower upgrades.
Fortress health.
Wave progression.
Commander abilities.
Enemy and boss encounters.
Combat animations and effects.
Tower placement must respect the battlefield’s build restrictions.
There are also temporary run-based upgrades and cards.
4. COMMANDER SYSTEM
Players can choose between six commanders.
Each commander has a unique passive and an active battlefield ability.
The Warden
Speciality: Defence.
Passive: Fortified Defences.
Starts each expedition with 20 additional fortress health.
Ability: Iron Bastion.
Protects the fortress for 12 seconds.
Halves incoming castle damage.
Makes towers fire 25% faster.
The Arcanist
Speciality: Magic.
Passive: Arcane Mastery.
Arcane Towers deal 25% increased damage.
Ability: Rift Surge.
Deals 120 damage to every enemy.
Slows enemies by 45% for 5 seconds.
The Huntmaster
Speciality: Precision.
Passive: Predator’s Instinct.
Towers deal 20% additional damage to high-health enemies.
Ability: Marked Prey.
Marks the most advanced elite enemy.
Towers prioritise it and deal 60% more damage to it for 10 seconds.
The Treasurer
Speciality: Economy.
Passive: Golden Fortune.
Grants 2 additional gold for every defeated enemy.
Ability: Royal Decree.
Instantly grants 125 gold.
The Pyromancer
Speciality: Area Damage.
Passive: Eternal Flame.
Tower hits have a chance to burn enemies.
Ability: Inferno.
Deals 65 damage to every enemy.
Applies burning for 5 seconds.
The Necromancer
Speciality: Summoning.
Passive: Soul Harvest.
Defeated enemies can leave temporary spectral allies.
Ability: Raise the Fallen.
Summons three spectral wraiths.
They remain for 12 seconds and deal damage to enemies.
Commander abilities have individual cooldowns.
5. CLASS PROGRESSION AND SKILL TREES
Each commander has an individual progression system.
Class progression includes:
Class XP.
Class levels.
Skill points.
Individual skill trees.
Permanent upgrades.
Each class level grants one skill point.
Core skill branches cost one point per rank.
Milestone choices unlock at levels:
5.	
10.	
15.	
20.	
Milestone choices cost two points.
The four shared skill categories include:
Fortress Vitality — Fortress health.
Rift Attunement — Ability cooldown.
Deadly Force — Tower damage.
Extended Reach — Tower range.
Each commander also has specialised skill branches.
Examples include:
Warden: fortress health, damage reduction and attack speed.
Arcanist: arcane damage, slow strength and ability damage.
Huntmaster: elite damage, range and elite gold.
Treasurer: enemy gold, upgrade costs and starting gold.
Pyromancer: burn damage, ignition chance and area damage.
Necromancer: summoning chance, summon damage and summon duration.
Progression is intended to be permanent and apply to future expeditions.
6. TOWER COLLECTION AND SUMMONING
Riftbound has a separate permanent tower collection system.
Players collect individual tower units rather than simply unlocking a tower type once.
The collection system includes:
Unit ownership.
Individual unit IDs.
Equipped units.
Tower inventory.
Team selection.
Summoning.
Rarity probabilities.
Individual tower traits.
Unit evolution.
Permanent currencies.
Summoning probabilities
The current tower banner has:
Rarity
Probability
Rare
70%
Epic
22%
Legendary
7%
Mythic
1%

7. PERMANENT PROGRESSION AND ACCOUNT SYSTEM
Riftbound supports guest play and Discord-authenticated accounts.
Players can play without signing in.
Discord authentication allows:
Saving progress.
Loading progress.
Playing across devices.
Maintaining account progression.
The backend is hosted at:
https://riftbound-auth.onrender.com
The current frontend also supports a local development API configuration.
Permanent progression includes:
Class levels and XP.
Skill trees.
Tower collection.
Equipped units.
Currency.
Tower traits.
Raid progress.
Other permanent account data.
Local storage is used for settings and scoped progression data.
Cloud saves are handled separately from temporary expedition state.
The code includes a serialized cloud-save queue to prevent older requests from overwriting newer saves.
There is also a playtime analytics interface for authenticated players.
8. MAP DESIGN — VERY IMPORTANT
Map design has been a major part of recent development.
Vael Dominion is the main quality reference for map design.
The objective is to create polished, visually coherent maps that look like actual game environments.
Visual rules
Maps should have strong visual quality.
Paths should be clearly visible.
Straight road sections are preferred.
Turns are welcome, provided they are clean and intentional.
Avoid awkward bends and unnatural-looking routes.
Maps should match their realm’s atmosphere.
Different maps can have different layouts.
You have creative freedom as long as the result works visually and technically.
Fortress rules
Do not invent a completely new fortress unnecessarily.
Use the existing fortress artwork.
The fortress belongs at the end of the enemy road.
Make sure it is positioned correctly relative to the map.
Existing fortress assets:
assets/fortress/fortress-animation.png
assets/fortress/fortress.png
The animation is an eight-frame, 160 × 160 idle loop, with a static PNG fallback.
Enemy pathing rules
This is especially important.
Enemies must:
Walk in the exact centre of the road.
Follow the road through every turn.
Not cut corners.
Not drift outside the path.
Follow the actual map artwork.
The path coordinates should be individually traced against the map.
The current implementation uses path waypoints and interpolated enemy movement.
The relevant functions include:
getPathPoints()
getPathPosition()
updateEnemies()
The path should be adjusted to match the actual image, not the other way around.
Existing map updates
The development branch currently references:
Realm 1:
 assets/maps/verdant-reach/694113DC-F5EF-4E35-9A67-CF7714E3AE8F.png
Realm 2:
 assets/maps/ashen-wastes/Mapa pixel art de fortaleza volcánica.png
Realm 3:
 assets/maps/frostbound-expanse/BE8371FF-F43A-4084-8936-4D476EB41552.png
Realm 4:
 assets/maps/hollow-crown/0059A546-C38F-40A5-9553-638C7B07B9E0.png
The first two maps have received recent road-centreline adjustments.
The shared raid map is:
 assets/maps/raid-vael-dominion/vael-raid-background.webp
13. GITHUB AND BRANCH MANAGEMENT
Repository:
https://github.com/Silverinity/Riftbound1.0
There are two important branches:
main
development
They have diverged.
At the time of the latest inspection:
Development was 7 commits ahead of main.
Main was 3 commits ahead of development.
Development is the intended working branch for current development tasks.
Before modifying anything:
Check the current repository state.
Confirm the correct branch.
Read the relevant existing files.
Understand how the existing system works.
Make the smallest appropriate changes.
Avoid overwriting unrelated work.
Verify that changes are on the intended branch.
Never assume main contains the newest work.
Recent commits on development include:
Align Ashen Wastes enemy route and fortress with lava map.
Align Verdant Woods enemy route to road centre.
Fix first Story map road and commander alignment.
14. DESIGN AND DEVELOPMENT PREFERENCES
The game should feel polished, professional and cohesive.
General preferences:
High-quality pixel-art environments.
Consistent visual language.
Clear interface hierarchy.
Functional interactions.
Good animations.
Proper spacing and alignment.
No unnecessary clutter.
No placeholder-looking implementations.
Avoid introducing unnecessary complexity.
When designing maps, use Vael Dominion as the reference for quality.
When designing UI, maintain consistency with the existing Riftbound interface rather than introducing an unrelated design language.
15. RULES FOR CHATGPT WORKING ON RIFTBOUND
These instructions are particularly important.
Before editing code
Inspect the actual GitHub repository.
Work on development unless explicitly told otherwise.
Read existing implementations before changing them.
Check whether a feature already exists.
Understand dependencies between files.
Do not guess file names or asset paths.
Do not assume a previous implementation is still current.
When editing code
Preserve existing functionality.
Avoid unnecessary rewrites.
Do not remove features without permission.
Avoid duplicate functions and conflicting event handlers.
Maintain compatibility with existing progression and cloud saves.
Keep existing asset references intact unless changing them is necessary.
Do not introduce placeholder functionality and describe it as finished.
When working with images
If I have already uploaded an image to GitHub and ask you to implement it:
Edit the code to use that image. Do not generate another image.
If I explicitly ask for a new image, then image creation is appropriate.
Do not confuse image creation with code implementation.
When something is unclear
Ask one focused question rather than making a major assumption.
When reporting changes
Tell me:
What files changed.
What functionality changed.
Which branch was modified.
What was tested.
Anything that still needs attention.
Be honest about whether something was actually implemented and verified.
16. CURRENT PROJECT STATUS AND KNOWN LIMITATIONS
The following information was verified during repository inspection on 16 December 2026.
Four story realms are defined.
Twelve story acts are defined.
Three raid stages are implemented in the raid interface.
The Rifts mode is presented as coming soon.
Six commanders are defined.
Tower collection and summoning systems exist.
Global class progression and skill trees exist.
Individual tower traits exist.
Discord authentication and cloud-save integration exist.
Developer tools exist.
Development and main have diverged.
Recent development work focused on map artwork, road alignment and fortress positioning.
This is not a claim that every system is bug-free or completely balanced.
17. IMPORTANT INSTRUCTIONS FOR FUTURE CONVERSATIONS
When starting a new conversation, use this document as the project’s baseline context.
Do not immediately start changing code.
First:
Understand the task.
Identify the relevant existing system.
Inspect the repository if the task requires it.
Check the current development branch.
Respect previous decisions and design rules.
If the task relates to an existing feature, modify that feature instead of creating a separate replacement.
If the task relates to maps, inspect the current map and path coordinates before making changes.
If the task relates to progression, check how the permanent profile, local storage and cloud-save systems interact.
The long-term objective is to develop Riftbound into a cohesive, polished fantasy tower-defense game with substantial content, meaningful progression, high-quality artwork and reliable technical foundations.
This document is the starting context, not permission to assume that every historical idea or planned feature has already been implemented. Always verify against the current repository.

