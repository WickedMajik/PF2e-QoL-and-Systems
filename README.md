# PF2e WickedMajik - QoL and tweaks

A growing collection of quality-of-life features and custom subsystems for the Pathfinder 2e system on Foundry VTT. Every feature has its own switch in the module settings.

Tested target: Foundry 14.370, PF2e 8.7.1. Optional: libWrapper, PF2e HUD, PF2e Dailies.

What changed in each version: see [CHANGELOG.md](CHANGELOG.md).

## Features

### Split Slot (wizard feat)
- Works with the **Split Slot** feat from the PF2e compendium (slug `split-slot`). The feat requirement can be turned off in settings.
- A branch icon on the Spellcasting tab turns any prepared slot of a lower rank into the split slot. Drop or search a second spell onto it.
- Cast either spell; the slot is spent and the other spell shows as dissipated until the next rest. Resting for the night resets the choice.
- Also shown in PF2e HUD (SPLIT and OR rows).
- Uses libWrapper when installed, works without it.

### Dig (archaeology gacha)
- A shared window for a "spend a day digging" downtime activity. The GM opens it from the **Dig** button in the Actors sidebar and sets the location, level and DC.
- Every player rolls a skill (optionally focused on artifacts, documents or components) or skips. The result decides how many finds they get and how good they are.
- The GM reveals the finds, players open the cards booster-pack style, then the GM sends everything to the party stash with a chat card.
- Finds are artifacts, documents (which carry research points) and Resonator components.
- **Dig Finds** compendium and folder: add your own items to the pool, as chance-based special finds or as tiered artifacts and documents. Managed from the GM's "Manage finds" window. The same window has a switch per Resonator set: a set that is off never drops components (players are not told).
- Expedition-desk look with an animated dig site scene.
- Macro: `game.modules.get("pf2e-tweaks").api.dig.open()`

### The Gilded Skull
- A shared slot machine window (a three-eyed gold beast skull), opened with the **Skull** button in the Actors sidebar. The GM opens it to the players.
- **Sell artifacts** from the party stash for tokens (1 token = 1 gp), kept in one party pool, and exchange tokens back into gold at any time.
- Drag a horn of the skull down (or press the Spin button) to start a spin; the eyes stop one by one.
- A spin costs 10 tokens, one spin at a time, with a daily limit shared by the party or per character (**New day** button for the GM). Every spin fills a party gauge, and the 15th is free and boosted.
- Nine symbols plus a joker (completes a pair; three jokers are a random Wild Card) with winning lines for tokens, free spins, special effects, a curse and a jackpot, all listed under **Legend**.
- Synthesized sounds and win, magic and curse effects; sound and volume are set per computer.
- Jackpot prizes are set by the GM: single items with an amount, or named bundles of several items. A prize can also go on the reels, using its icon as a symbol (up to 4, with a chance and an optional hidden entry in the legend). The GM can also give or take tokens.

### Research
- The PF2e remaster Research subsystem: topics, research checks and findings that unlock at research point thresholds. Open it from the **Research** button in the Actors sidebar.
- Players pick a character and a topic and roll a listed skill, or study a research document from a dig.
- Full GM editor for topics, checks (hidden until found), DCs and findings. Secret data is kept in a GM-only journal; players only see what is revealed.
- Styled as a book: ribbon-bookmark contents, parchment pages, wax-sealed locked findings.

### Resonator
- A personal device (equipment item) with Lens (offense), Regulator (defense) and Core (utility) slots, opened from a button at the top of the character sheet's Inventory tab.
- Ten component sets (Adaptation, Illusion, Shadow, Weave, Vitality, Archive, Cooperation, Gravity, Chemist, Communication), 60 components in three tiers. The Chemist set's ability brews a basic alchemical item (a button in the Resonator window). Two matching components unlock the set's resonance ability, three improve it. Communication's is passive (a voice link between wearers). A "Resonator Guide" journal with every set and component is created in the world for the players.
- Bonuses, resistances and senses are rule elements on the device; abilities become action items.
- Components are found in digs and go to the party list; install by button or drag and drop. Slots change only during daily preparations (the GM can always unlock). Installed components stay listed, marked with the character who has them equipped. Spare components can be fed into one to raise its tier (3 spares of the same tier per step; tier II opens at level 8, tier III at level 15).
- Arcane-technology look with its own icon.

### Battle Effects
- Environmental and room effects that last for a whole encounter. The GM opens the window from the **Battle Effects** button in the Actors sidebar.
- Presets (Poison Gas, Collapsing Ceiling, Freezing Wind, Spreading Flames, Slick Ice, Dreadful Presence, Healing, Arcane Ley Line, Sacred Ground) and a builder for your own.
- Triggered effects (turn start or end, round start or end, every N rounds, when an affected creature casts a spell or attacks, or a custom trigger described in your own words and fired by the GM, for everyone or chosen creatures) post a chat card: players roll their saves or skill checks inside it (with Hero Point rerolls), the GM applies damage, healing, conditions and effects.
- Conditions and effects are added by drag and drop or from a list, and are linked on the card.
- Up to 3 ways out per effect (such as **Hold breath** or a skill check to find cover), with use limits.
- Constant effects put bonuses or penalties on the affected creatures until they end.
- Affects everyone, the party, enemies, chosen creatures or a random few, with trait and airborne filters. DC and damage can follow the party level.
- A movable button at the top of the screen shows active effects; each one is hidden, shown as name and description, or shown in full.
- Macro: `game.modules.get("pf2e-tweaks").api.battle.open()`

### Forge (component crafting)
- **Forge a weapon** in the sheet's Crafting tab: a mold, a metal and components become a real PF2e weapon with its own name.
- Seven molds (sword, knife, axe, hammer, club, spear, bow) plus custom ones the GM makes by dragging in a weapon.
- Forge it as a simple, martial or advanced weapon.
- An enchantment slot adds an effect: glow, a cantrip, a once-a-day wave, or calling the weapon back.
- Components add traits, change the damage die, make it two-handed or add an elemental die through an alloy; a point budget keeps weapons at normal power.
- Crafting proficiency sets the number of component slots; the DC grows with each component. Special metals need the system's chunk items.
- GM **Forge** window: hand out components or build new ones without code, with search and filters.
- Macro: `game.modules.get("pf2e-tweaks").api.forge.open(actor)`

### Alchemy (brew from ingredients)
- **Brew bombs and elixirs** in the sheet's Crafting tab: an alchemist's lab window with shelves of ingredients, a flask that changes colour with what you brew, and a label with the result.
- One **base** decides what is made: a mineral makes a bomb (fire, cold, electricity, acid), a plant makes an elixir (healing, or a bonus to Perception, Speed, Fortitude or Will). **Modifiers** (catalysts and essences) add effects: long throw, clinging, dazzling, concussive, sluggish, wide burst, spirit-touched, lingering, warding, vigor.
- Four tiers (lesser, moderate, greater, major) follow PF2e's alchemical bombs; the base ingredient's tier is the item's level. Bombs and healing keep official power. A modifier costs one die step on a bomb unless it shares a tag with the base (resonance).
- Crafting rank sets the modifier slots (trained 1, expert 2, master 3); each unresonant modifier adds 1 to the DC. Ingredients are the whole cost; success makes 2, critical success 3, a critical failure can ruin one ingredient.
- Elixirs give their effect to whoever drinks them. A bomb with a rider (off-guard, dazzled, slowed) shows an Apply button on its damage card that puts the effect on the target.
- Ingredients are inventory items. **Gather Ingredients** can find them (setting): pick minerals, plants, essences or catalysts; the tier comes from the character's level.
- GM **Ingredients** window (Actors sidebar): give any ingredient or a random one of a category to a character or the party, with search and filters.
- Macro: `game.modules.get("pf2e-tweaks").api.alchemy.open(actor)`

### Settings
Each feature (Split Slot, Dig, Research, Resonator, Ingredients, Battle Effects, Forge, Alchemy) can be switched on or off. Reload Foundry after changing them. Dig has its own numbers (DC adjustments, component weight, special finds per dig, sounds); the skull has its spin limit, lucky spin interval, sound and volume.

### Ingredients
- The party shares a pool of ingredient batches (1 batch = 1 silver), shown in the Craft tab.
- Gather Ingredients is an Earn Income check that adds batches (earned silver x a multiplier setting). Use it from the Craft tab or as an action the GM gives.
- The "Use ingredients" checkbox next to Free Crafting pays crafting costs with batches first and coins for the rest.

## Adding features

Create a file in `scripts/features/` that exports `registerSettings()` and/or `ready()`, then add it to the list in `scripts/main.js`.
