# Changelog

All notable changes to PF2e WickedMajik - QoL and tweaks, newest first. Versions before 0.9.0 were not always written down one by one, so a few entries are grouped.

## 0.38.0 - Settings in sub-menus

- The module settings page is tidier. It now holds only the on/off switch of each feature (plus "Split Slot: require the feat"), and three buttons open the rest: **Dig** (find odds, focus DC, epic chime), **Gilded Skull** (spin limits, lucky spin, sound and volume) and **Crafting** (ingredient batches, alchemical gathering).
- Each menu groups its settings under headings, shows the hint under every field and greys out fields that do not apply (for example the per-character spin limit while the party limit is on). **Defaults** fills in the default values; nothing is stored until you press **Save**.
- Players can open the menus to change their own sound and volume; the world settings stay GM-only.
- No setting changed its stored name, so all your current values carry over.

## 0.37.1 - Alchemy: bomb riders as effects

- Bombs with off-guard, dazzled or slowed riders now show **Apply** buttons on their damage card. A click puts the effect on the targeted token (or the strike's target): the Off-guard or Dazzled condition, or a Speed penalty, until the start of the thrower's next turn, as the official bombs do.
- Players can apply them to targets they do not own: the active GM's client does it. Applying again replaces the earlier effect. Spirit-touched stays a note.

## 0.37.0 - Alchemy: brew bombs and elixirs from ingredients

- New **Brew bombs and elixirs** button in the Crafting tab opens an alchemist's lab: ingredient shelves, a flask that fills with the colour of the brew, and a parchment label with the result.
- A **base** ingredient decides the item: minerals make bombs (fire, cold, electricity, acid), plants make elixirs (healing, or +Perception, +Speed, +Fortitude, +Will). **Modifiers** from catalysts and essences add an effect each. 19 ingredients, each in four tiers (lesser, moderate, greater, major, at levels 1, 3, 11 and 17).
- Bombs and healing elixirs match PF2e's numbers by tier. On a bomb every modifier costs one die step unless it shares a tag with the base ingredient (resonance); the die never drops below d4.
- Crafting rank gives 1, 2 or 3 modifier slots; each unresonant modifier raises the DC by 1. Greater needs expert and major needs master Crafting. Ingredients replace the gold cost; success makes 2 items, critical success 3; a failure costs only time, a critical failure can ruin one ingredient.
- Buff elixirs and healing elixirs with extras give an effect when drunk (applied by the module).
- Ingredients are inventory items. **Gather Ingredients** can now find them (new setting, on by default): the dialog asks for batches or a category, and the check decides how many (2, or 3 on a critical success) at the tier of the character's level.
- GM **Ingredients** window in the Actors sidebar: give a chosen or random ingredient of any tier to a character or the party, with search and category filter.

## 0.36.1 - Compatibility check

- Checked against Foundry 14.371 and PF2e 8.7.2; no code changes were needed. The verified Foundry version in the module manifest is now 14.371.

## 0.36.0 - Resonator Guide journal

- A world journal **"Resonator Guide"** is created by the GM when the world loads: an overview page (slots, tiers, sets, upgrading, GM tools) and one page per set with the set bonus at 2 and 3 pieces and every component with its three tiers. Players can read it. It is built from the module's data, so it is rebuilt when the guide text changes; edits made to its pages are replaced then (keep your own notes in a separate journal).

## 0.35.0 - Resonator: feedback round

- **Chemist:** *Bomb Sight* is replaced by **Reagent Scanner** (+1/+2/+3 item bonus to Crafting checks to Identify Alchemy). **Elixir Metabolism** is now passive (no action in the action bar) and comes with three effect items in the Dig Finds compendium ("Effect: Elixir Metabolism I/II/III", 1 minute of temporary Hit Points) for a player or the GM to apply. Effects never show up as dig finds.
- **Quick Brew:** using the action from the character sheet now opens the brew window (before, only the card appeared). The Brew button in the Resonator window still works.
- **Communication:** the set bonus is now **Voice Link**, passive: speak with other wearers within 1 mile (2 pieces), or 10 miles plus see their condition (3 pieces). *Scout's Ping* is gone. The Voice Link component is replaced by **Waypoint** (mark places; linked wearers know direction and distance).
- Passive set bonuses are supported: they show in the window and the device description but create no action.
- The Resonator window keeps its scroll position when you install or remove a component.
- The dig compendium is reseeded (SEED_VERSION 7).

## 0.34.0 - Resonator: Chemist and Communication

- **Chemist** (alchemy): *Quick Brew*, once per day: pick one basic alchemical item (minor elixir of life, lesser antidote, antiplague, alchemist's fire, acid flask, bottled lightning, frost vial or smoke ball) and it appears in your inventory. With 3 pieces you brew the next tier of the same items. It crumbles at the start of your next turn in combat, or after a minute outside combat; a night's rest clears any left over. A **Brew** button in the Chemist panel of the Resonator window does it and counts the daily use. Components: Bomb Sight, Volatile Splash, Acid Skin, Elixir Metabolism, Alchemist's Eye, Stable Brew. It does not depend on any other part of the module.
- **Communication** (narrative utility): *Scout's Ping*, a Seek with a circumstance bonus that your Resonator-wearing allies hear about, once per 10 minutes. Components: Imager (narrative images), Spotter, Echo Dampener, Distress Beacon, Voice Link (talk to other wearers at range), Recorder (record sound). Mostly text, no new windows.
- New sheet toggles: "I am crafting alchemical items" and "I am rolling to Seek".
- The Dig Finds compendium gets the 12 new components automatically; the GM can switch both sets off in the Dig finds window.

## 0.33.0 - Resonator: four new sets

- **Vitality** (healing): Surge of Life, a 2-action heal of 2x your level on a creature within 30 feet once per day (3x level and one less sickened with 3 pieces). Components: Medic's Eye, Vital Siphon, Hardy Pulse, Life Ward, Remote Aid, Cleansing Pulse.
- **Archive** (lore): Eureka, a once-per-day reroll of a failed Recall Knowledge, Decipher Writing, Identify Magic or Learn a Spell check (any lore-type check with 3 pieces). Components: Glyph Reader, Index Mind, Mind Lock, Trapwise, Translator, Read Aura.
- **Cooperation** (teamwork): Ready Hands, an Aid reaction without preparing first, once per 10 minutes (a success counts as a critical success with 3 pieces). Components: Guiding Hand, Steady Rhythm, Linked Ward, Shared Ward, Long Reach, Rallying Pulse. New toggle on the sheet: "I am rolling to Aid an ally".
- **Gravity**: Suspend, a floating item that frees your hand for a round, once per 10 minutes (two bigger items with 3 pieces). Components: Pressing Weight, Featherstep, Cushion Field, Grounded Stance, Weightless Pack (raises the Bulk limit and the encumbered threshold), Gravity Skip.
- New toggle for Trapwise: "I am facing a trap or hazard".
- The Dig Finds compendium gets the 24 new components automatically when the GM loads the world; the GM can switch whole sets off in the Dig finds window.

## 0.32.0 - Resonator: feed spares to raise a tier

- Click a component in the party's bay and press **Upgrade**: choose 3 other components of the same tier (any set, any slot) and feed them in to raise the first by one tier. The fed components are used up.
- A tier opens only when the character reaches its level: tier II at level 8, tier III at level 15. Until then the panel says when it opens, and it also explains when there are not enough spares.
- Works on the party's bay only (not on installed or worn components). Any owner of the character can do it, it does not need the daily preparations. The GM client checks every request.

## 0.31.0 - Dig: choose which Resonator sets can be found

- The Dig finds window (GM) has a switch for each Resonator set. A set that is off never drops components in a dig, so the GM can steer what the party might find without the players knowing. All sets are on by default.

## 0.30.0 - Forge: enchantments (test set)

- Every weapon has an **Enchantment** slot. It costs no points and no proficiency slot, makes the weapon magical and leaves property rune slots free.
- Six enchantments: **Glow**, **Cantrip** (Ignition, Telekinetic Hand or Shield, cast from the Spells tab), **Wave of force** (two actions, once a day, 60-foot line, grows with item level) and **Returning call**.
- The cantrip and actions belong to the weapon: they appear for whoever holds it and go when it leaves.
- The component editor can make your own enchantments: drop any cantrip, pick a wave damage type, or add returning call or light.
- Glowing shard is now the Glow enchantment.

## 0.29.0 - Forge: alloys reworked

- An alloy now makes the weapon's die one size smaller and adds **one** elemental die, which does not grow with striking. A d4 weapon keeps its die and gets a small flat bonus instead.
- Ember and Frost alloys come in three strengths: lesser (d4, or +1), greater (d6, or +2, level 10) and major (d8, or +3, level 16). Both cost 0 points and now fit knives.
- Components can have a minimum level. The component editor has an alloy element, alloy die and minimum level.
- Weapons already forged are unchanged.

## 0.28.0 - Forge: component filters

- The GM's Forge window can filter components by search words, slot, weapon type, and built-in or your own, with a count of how many match.

## 0.27.0 - Forge: simple, martial and advanced weapons

- New **Weapon** choice in the forge, showing your character's attack proficiency with each. Simple has a damage die one size below martial; advanced has the martial die, 2 extra points and may reach d10 in one hand.
- No more dead parts: Slim blade is for swords only, and the elemental alloys no longer list knives. Blocked parts now say how to unlock them.
- The forge result is added to the Crafting roll's own chat card, after the dice have landed, instead of a separate message posted first.

## 0.26.0 - The Forge: component weapon crafting (first testing version)

- **Forge a weapon** button in the sheet's Crafting tab: pick a mold (sword, knife, axe, hammer, club, spear, bow), a metal and components slot by slot, with a live preview of the finished weapon.
- Components add traits, change the damage die, split it into an element, and more. A point budget keeps the result as strong as a normal weapon; parts that do not fit are greyed out with the reason.
- Crafting proficiency sets how many slots can be filled (trained 2, expert 3, master and legendary 4). DC is the level DC +1 per component.
- Basic metal costs gold. Silver, cold iron, adamantine and dawnsilver need the system's metal chunks; their value counts toward the PF2e price.
- Critical success saves a chunk (or a quarter of the gold). Failure loses only the time. Critical failure: DC 11 flat check or one component breaks.
- GM **Forge** button in the Actors sidebar: hand out the 25 components, make your own, and drag any weapon in to make a custom mold.

## 0.25.1 - Skull no longer jumps during a spin

- The character row above the skull grew by one line while a spin was running ("spinning…"), which pushed the skull down a little. The row now keeps a fixed height.

## 0.25.0 - Pull a horn to spin

- The lever is gone. Drag either horn of the skull down to start a spin; let go early and the horn springs back. Both horns swing down for everyone when a spin starts. The Spin button still works.

## 0.24.0 - Skull lever and slower reels

- A gold lever beside the skull starts a spin, the same as the Spin button. It is pulled down and springs back, and is greyed out when you cannot spin.
- Longer build-up: the lever pull and a short pause come first, then the eyes turn and stop one by one, about 1.4 seconds apart (the spin now lasts about 6.2 seconds instead of 3). Sounds follow the same timing.

## 0.23.0 - Battle Effects: custom triggers

- The "GM triggers it" option is now **Custom**: write what sets the effect off in your own words (for example "When someone touches the altar"). The text appears in the effect's rules, on its card and in the active list, and you fire it with **Trigger now** or **Trigger on…** when it happens.

## 0.22.0 - Battle Effects: links, drag and drop, more triggers and ways out

- Conditions and effects in the rules are links: open them or drag them onto a token.
- Checks rolled from the card no longer post their own chat messages; the result is written into the card. Players with Hero Points get a **Hero Point** reroll there, and the GM can move a result one step up or down.
- Conditions are picked from a list or dragged in as chips, with their values. Effect items (custom or system) can be dropped in the same way; constant effects can give them while active.
- Up to 3 ways to avoid an effect, each with its own button text, optional check and DC, action cost, use limit, and either "this time" or "safe until the effect ends".
- New triggers: **end of the round**, **an affected creature casts a spell**, **an affected creature attacks** (the last two optionally only for a trait such as fire).
- **Trigger on…**: pick exactly who it happens to (targeted or selected tokens are ticked).
- Checks can use any skill or Perception. Filters: only or never creatures with certain traits, skip airborne tokens.

## 0.21.0 - Battle Effects

- New feature: environmental and room effects that act during a whole encounter, such as poison gas, a collapsing ceiling or a ley line.
- GM window (**Battle Effects** button in the Actors sidebar or in the list at the top of the screen): 9 presets, your own effects, activate, trigger now, end.
- Triggered effects happen at turn start, turn end, round start or on demand and post a chat card. Players roll their own check; the GM presses **Apply** for damage, healing, persistent damage and conditions.
- Optional way to avoid an effect, such as **Hold breath** with a limited number of uses (5 + Con modifier).
- Constant effects give every affected creature a PF2e effect with bonuses or penalties, removed when the effect or the encounter ends.
- A button at the top of the screen lists what is active. Per effect the GM chooses what players see: hidden, name and description, or full rules.

## 0.20.2 - Ingredients: count updates at once

- The batch count in open Craft tabs now updates in place the moment the pool changes, instead of waiting for the sheet to be reopened.

## 0.20.1 - Ingredients: layout, no resource item, batches first

- The batch count, "Use ingredients" box and Gather button now sit in their own row under the Known Formulas header, so a narrow sheet no longer cuts them off.
- Removed the "Ingredient batches" effect/special resource from characters (and from the sheet resources and PF2e HUD). Existing ones are deleted automatically by the GM client. The pool is shown only in the Craft tab; the Gather Ingredients action is the way to use it from the HUD.
- Paying with "Use ingredients" on now takes batches first and pays the rest in coins, so a short pool no longer blocks crafting.

## 0.20.0 - Ingredients

- New crafting system. The party shares one pool of ingredient batches (1 batch = 1 silver). It shows in the Craft tab, and as an "Ingredient batches" special resource on every character (sheet resources and PF2e HUD); editing it there changes the pool for everyone.
- Gather Ingredients: an Earn Income check at the character's level (any trained skill, crafting listed first). Batches gained = earned silver (rounded up) x the multiplier setting (default 2). Failure earns the level 0 amount, critical success uses level + 1. No time limits are enforced; the GM controls that, as for Earn Income.
- Start it from the Gather Ingredients button in the Craft tab, or give a character the Gather Ingredients action (the + button beside it, GM only) and use it from the sheet.
- "Use ingredients" checkbox beside Free Crafting: when on, the Craft chat card's pay buttons take the cost in batches (1 gp = 10 batches, rounded up) instead of coins, for any item. Not enough batches means nothing is paid. Off by default.
- Settings: enable switch, batch multiplier, maximum batches.

## 0.19.2 - Research: unlocked findings are permanent

- Once a topic's RP reaches a threshold, that finding is marked revealed and stays visible, even if RP later drops (GM's manual -1 or anything else). Topics already past thresholds are locked in the first time their RP changes.
- Reset clears the revealed marks together with the RP. The GM can still untick "force reveal" on a single finding to hide it again.

## 0.19.1 - Research: critical failure keeps unlocked findings

- A critical failure still removes 1 RP, but never below the highest threshold the topic has already reached, so findings the players have unlocked stay unlocked. At exactly a threshold, a critical failure removes nothing and the chat card says so.
- The GM's manual -1 RP button is unchanged.

## 0.19.0 - Research: tome and documents look

- The Research window now looks like a book: a leather cover with the topics as ribbon bookmarks (numbered, the open one pulled out), and two parchment pages with a spine between them.
- Left page: topic title with an ink "RP" stamp, a drop cap, an ornamental divider and a page number. Findings are entries with a gold seal; locked ones are sealed with a wax seal and blacked-out lines.
- Right page ("Researcher's notes"): research checks as loose notes, documents as paper slips with a paper clip. The GM editor uses the same paper styling.
- Only the Research window changed (all new styles are scoped to it). Rules and data are unchanged.

## 0.18.0 - Prizes on the reels and jokers

- A jackpot prize or bundle can be put on the reels ("On the reels"): its icon becomes a symbol, and three of them win the whole prize. Up to 4 prizes; the GM sets a chance (Common 3%, Uncommon 1.5%, Rare 0.5%, Legendary 0.2%, or a custom number) and can hide it in the legend as a mystery prize. Chances come out of "nothing", boosted spins double them, "Remove once won" still applies.
- The crown jackpot now draws only from prizes that are not on the reels (300 tokens if there are none).
- Joker symbol: with a pair of the same symbol the joker completes the third. Three jokers are a Wild Card: a random result, good (tokens, free spins, Gaze, Omen, Shared Feast) or bad (lose tokens). Boosted spins never give a bad Wild Card.
- Payout stays at about 111%.

## 0.17.0 - Jackpot amounts and bundles

- Every jackpot item has an amount, for example 10 potions. Weapons, armor, shields and containers arrive as separate copies (up to 20), other items as one stack.
- Bundles: drop more items onto a prize and the jackpot awards them all together. A prize or bundle can be given a name.
- Jackpot items added earlier are kept as prizes of their own.
- The skull window scrolls when it is taller than the screen.

## 0.16.0 - One lucky gauge for the party

- The lucky spin gauge now belongs to the whole party: every spin by anyone fills it, and whoever spins when it is full gets the free boosted spin.
- The gauge is longer: every 15th spin (setting) instead of each character's 10th. On average the skull now pays back about 110% with 10 daily party spins.
- The gauge starts empty after updating.

## 0.15.1 - Resonator: component bay fixed

- Fixed: the component bay showed its rows as small circles with cut-off text, because the slot machine used the same CSS class name. The Resonator rows now have their own names.

## 0.15.0 - Sound, effects and a shared spin limit

- The daily spin limit is now shared by the whole party (10 paid spins, setting). A setting switches back to a limit per character.
- Sounds for the turning eyes, each kind of result and boosted spins, made by the module (no audio files). **Sound** button in the window, volume in settings, both per computer.
- Effects: coin showers, sparks, a green curse haze, flashes, skull shake and a pulsing glow on boosted spins.
- Fixed: a lucky spin used up a waiting Omen even though it was boosted already.

## 0.14.0 - Artifacts are back, the skull gets a shop and a bigger legend

- Digs find artifacts again (to the party stash). They no longer drop tokens, and the dig has no fortune bar.
- Tokens are now one pool shared by the party, and 1 token is 1 gp. Tokens from 0.13.0 are reset to zero.
- **Sell artifacts** inside the skull window: any party player can sell artifacts from the party stash for tokens, or exchange tokens for gold into the stash. Both post to chat. Tokens only come from artifacts.
- A spin costs 10 tokens. Each character has 3 paid spins a day (setting); the GM's **New day** button restores them.
- Nine symbols and 17 winning lines, including free spins, Skull's Gaze (next token win doubled), Omen (next spin boosted), Shared Feast (a free spin for everyone) and a Curse. A **Legend** button lists them.
- Every 10th spin of a character is free and boosted: never nothing or a curse.
- On average a spin pays back about 119% of its price, counting free and lucky spins.
- Settings removed: dig fortune bar size, skull tokens instead of artifacts, average gold per token.

## 0.13.0 - Skull tokens and the Gilded Skull

- Digs now give skull tokens instead of artifacts (1 / 3 / 8 / 20 / 60 by rarity). Tokens belong to the character who rolled them and are not inventory items. Setting "Dig: skull tokens instead of artifacts" brings the old digs back.
- New slot machine window, a three-eyed gold beast skull, opened with the **Skull** button in the Actors sidebar. The GM opens it for the players; one spin at a time, 1 token each, and the spinner gets the prize.
- A spin gives nothing, gold, more tokens or (rarely) a jackpot. Gold averages 7 gp per token (setting). Each character's 10th spin is lucky: it always wins and has better jackpot odds.
- Jackpot items are only the ones the GM drops into the window; with none, a jackpot pays gold. Chat posts only jackpots and lucky spins.
- With tokens on, the fortune bar is gone from the dig. Documents and Resonator components work as before.

## 0.12.1 - Resonator: see who wears what

- Installed components now stay in the component bay, marked "Equipped by <character>". They are dimmed and cannot be dragged or installed by anyone else. Click one to read it; your own can also be removed from there. The bay counter still counts only free components.
- Open Resonator windows update when any character installs or removes a component.

## 0.12.0 - Resonator: icon and arcane-tech look

- The Resonator item now has its own icon (`assets/resonator.svg`). Existing devices switch to it the next time the device is synced (opening the window or changing a slot).
- Window restyled as ancient arcane technology: carved stone panels with notched corners, a bronze rune-etched faceplate, circular ports with a slowly turning runic ring, glowing circuit lines that light up when a component is installed, diamond set pips.
- Pure CSS and SVG, reduced-motion respected. Rules and data are unchanged.

## 0.11.0 - Dig: expedition desk look

- Dig window restyled as an expedition desk: wooden table, brass header plate and buttons, parchment field-note panels with tape.
- New dig site scene under the header (tent, lantern, tools, ladder). The trench gets deeper as players roll and buried finds appear in the layers; it is full depth when the finds are shown.
- Find cards: the face-down card is a wooden crate, the opened card is a specimen label with a catalogue number, rank ribbon and a rank stamp. Cards lie in a green specimen tray.
- Pure CSS and inline SVG: no images, no new settings. Game rules are unchanged.

## 0.10.0 - The four real sets

- Adaptation, Illusion, Shadow and Weave replace the test sets. Each has two components per slot (24 in all), three tiers (levels 1-7, 8-14, 15+) and a resonance ability that unlocks at 2 matching pieces and improves at 3.
- A found component rolls its tier when the GM sends the finds to the stash: any tier up to what the party's level allows, higher tiers rarer (60 / 30 / 15), lower tiers never leave the pool.
- Automated as rule elements on the device item: item bonuses (Impersonate, Performance, Hide, Sneak, Athletics, Learn a Spell, Will vs illusion, saves vs disease and poison), resistances (persistent damage, physical), and senses (low-light vision, darkvision, greater darkvision). Conditions such as "in dim light or darkness" are toggles on the device. Resonance abilities and activities (Adapt, Afterimage, Slip Between, Resonate the Weave, Resonator Recovery, Shadow Protection, Shadow Steps, Concealed Engagement) become action items with frequency while installed.
- Text only: Water Breathing, Feet to Fins, ignoring environmental heat and cold, Figment, Illusory Disguise, counteract bonuses, Shared Focus, Critical Recovery, Magical Awareness.
- The old test sets, their components (including old inventory items) and the old Dig Finds entries are removed automatically when the GM loads the world.

## 0.9.3 - Resonator

- The Resonator window shows a set bonus only while it is active: the 2-piece text with two matching components, the 3-piece text with three.

## 0.9.2

- Resonator components are now a regular kind of find next to artifacts and documents instead of a separate special roll. Only a success can find one (a critical success triples the odds). New setting "Dig: component weight" (default 15, against 60 artifacts and 40 documents); the existing "max special finds per dig" still caps them.

## 0.9.1 - New dig rules

- Every roll finds items directly: critical failure nothing, failure one common find, success two finds, critical success two finds with better odds at higher tiers. There is no gold budget any more; every tier has a fixed value (artifacts 6, 18, 50, 150, 500 gp; documents 5, 12, 30, 80 gp).
- A focused dig raises that player's DC by 2 (setting) and favors the focused kind of find. Component focus raises the chance of component finds.
- Fixed: the Boosted label showed on finds of a normal dig; the Resonator button now goes into the inventory tab content instead of the sheet's tab icons.

## 0.9.0 - Resonator rework

- The Resonator button now sits at the top of the character sheet's Inventory tab, with three LEDs showing how many slots are filled.
- Components are no longer items. The party's components live in a list on the left of the Resonator window; click one to read it, then press Install or drag it onto its socket. Dragging a plugged component back to the list (or pressing Remove) takes it out. Components from older versions are moved into the list automatically when the GM loads the world.
- The window lists every set bonus in full (2 and 3 pieces), and the device item's description does too.
- Digs no longer roll equipment: only artifacts, documents and Resonator components. Focus and location modifiers are now Artifacts, Documents and Components (components multiplies the chance of every special find). The cache code is still in the module but switched off.
- More icons on buttons, and a device-styled Resonator window.

## 0.8.1

- Fixed: the Dig Finds compendium could not be filled ("_id is duplicated") because two Resonator component ids were identical. All components are now created.

## 0.8.0 - Resonator

- New feature: the Resonator, a personal device with a Lens (offense), a Regulator (defense) and a Core (utility) slot. A "Resonator" button in the character sheet header opens it; the GM can click it on any character to hand out a device and, in the window, add components for testing.
- Five test sets (Pyroclast, Stormforged, Glacial, Resonant, Aegis) with three components each, from your prototype file. Each component works on its own. Matching components in one Resonator unlock the set ability at 2 pieces and improve it at 3. The ability appears as an action on the character (once per 10 minutes, DC from the character level table).
- Components have ranks I to III by the party level when they are dug up (below 7, below 14, above). Rank scales the Lens damage (1/2/3), Regulator temporary HP and resistance (3/6/9 and 1/2/3) and the set ability dice (rank I: 2d6 / 3d6).
- Components are special finds in the Dig Finds compendium (5% each by default; change it in the Finds manager). The weapon and armor caches are now off by default (setting "Dig: caches").
- Components can only be changed during the daily preparations: the device unlocks after "Rest for the Night" and the player locks it in again. The GM can always change it.
- Setting to switch the Resonator on or off.
- Not automated yet: Lens "once per round" (a toggle on the sheet), Regulator temporary HP at the start of an encounter, and the Aegis AC bonus are applied by hand. Chain Discharge uses the level DC minus 10 as its attack bonus.

## 0.7.3

- Dig mods: skill item bonuses (Fearsome and the armor skill mods) did nothing in worlds that use the Automatic Bonus Progression variant rule, because PF2e drops item bonuses that come from equipment. They are now marked so ABP leaves them alone.

## 0.7.2

- Dig caches: weapon caches no longer offer bombs (or any alchemical or consumable weapon).
- Armor resistance mods are small now: 1 at common (2 from level 5), plus 1 per tier.
- New module settings to switch features on or off: Split Slot (already existed), Dig, Research, and Dig caches. Reload Foundry after changing the first three.

## 0.7.1

- Dig: the GM sees the earned caches already in the review step (before "Reveal to the players"), shown as a preview; players can open them after the reveal.

## 0.7.0 - caches

- Dig: every roll now also earns the roller caches: critical failure 0, failure 1, success 2, critical success 3. Artifacts and documents still come from the shared gold budget as before.
- Cache tier (common, uncommon, rare, legendary) is rolled with odds that improve with the degree of success, a little with the skill's proficiency, with equipment hunts and with boosted digs.
- The cache kind follows the roller's focus (weapon or armor); other focuses give a random kind. Only weapon and armor caches exist so far; alchemical and spell caches come next.
- After the GM reveals the finds, a "Your caches" panel appears in the Dig window. Each player opens their own caches: pick a category, a base item and a mod (higher tiers offer more choices; legendary attaches two mods). The item is created on their character. Offers are seeded, so reopening the window never rerolls them.
- Starting a new dig warns if caches are still unopened.
- Mod library (starter set): weapons - Emberbound, Rimebound, Stormbound, Caustic (toggle for extra elemental damage, once per 10 minutes), Spellbound (toggle after casting a spell), Lantern-lit (toggle light), Fearsome (Intimidation); armor - four element resistances and item bonuses to Stealth, Athletics, Acrobatics, Perception, Survival and Diplomacy. No flat attack, damage or AC bonuses, so nothing competes with runes. Bonuses and resistances scale with the dig level.
- Items are capped at the dig level +1, get a small price bump per mod and carry the magical trait.
- Not done yet: a window to add or edit your own mods, the GM-curated legendary list, alchemical and spell caches.

## 0.6.5

- Dig: the proficiency colours now match the PF2e system badges (untrained dark grey, trained blue, expert purple, master gold-brown, legendary dark red), in the skill menu and the legend.

## 0.6.4

- Dig: the skill menu is colour-coded by proficiency (untrained grey, trained green, expert blue, master purple, legendary gold), shows the rank next to the bonus, and lists the best-trained skills first. A legend sits in the help panel.

## 0.6.3

- Dig: every roll shows what it added to the dig fund in gp (equipment hunts are marked), with a running "Dig fund so far" total, so players can see how good their roll was.
- Dig: the dig no longer jumps to the loot by itself when everybody has rolled. The GM's *End the dig and see the finds* button pulses once everyone is done, and players are told they are waiting for the GM.

## 0.6.2

- Dig: the mode and focus explanations are a "How a dig works" panel beside the roll menu instead of tooltips that covered the dropdowns. The window is wider.
- Dig: opening a card no longer replays the drop-in animation of every card; only the card you open turns over.
- Research: only documents in the chosen character's own inventory are listed (party stash documents have to be taken first).

## 0.6.1

- **Dig reveal flow:** the GM presses *Reveal to the players*; the cards come up face-down for everybody. Opening a card (or *Reveal all*) is shared, so everyone, GM included, sees the same cards turn. Only when every card is open can the GM press *Send to the party stash*, which delivers the items, posts the chat card and fills the fortune bar.
- **Generic finds:** artifacts and documents are now "Ancient Artifact (Rare)" and "Ancient Document (Rare)" (Common, Uncommon, Rare, Epic, Legendary), so nothing clashes with the dig site. The compendium holds one per tier; the older named starter items are removed from it automatically.
- **Research window:** topic list on the left (scrolls), topic and findings in the middle, rolls and documents on the right.

## 0.6.0 - Research


New feature: the PF2e remaster Research subsystem (GM Core): topics with research checks and findings that unlock at research point (RP) thresholds. Open it from the **Research** button in the Actors sidebar.

- **Rolling:** a player picks a character and a topic, then rolls one of the skills the GM listed for a check. Critical success +2 RP, success +1, failure nothing, critical failure -1 RP (a false discovery). A check gives no more RP once its **max RP** is reached.
- **Documents:** consumables from digs hold research points. A player studies one, picks the topic, and one copy is used up. Each topic has its own **max RP from documents**.
- **GM editor** ("Edit topics"): per topic reveal toggle, level, description, show/hide DCs, show/hide locked findings, document cap, manual RP buttons. Per check: revealed toggle (keep a check hidden until the party finds the book or person), label, description, max RP and any number of skills (or Lores like "Academia Lore") with DCs. Per finding: RP needed, title, text (links like @UUID work) and a force-reveal toggle.
- **Secrets stay secret:** the full data lives in a GM-only journal ("Research data"). Players only get a copy with revealed topics, revealed checks and unlocked findings. When DCs are hidden, the player's client only rolls the die and the GM client works out the degree.
- Everybody gets a chat line for each research roll, and a notification when new information unlocks.

## 0.5.1 - Dig

- The Dig window no longer opens by itself at login (only when the GM starts a dig).
- Cards are opened by the player, booster-pack style: face-down with a rarity glow on hover, click to open. "Reveal all" opens the rest. The dice sound is gone; an optional soft chime for epic+ cards is off by default.
- Finds that came from a boosted dig's better odds carry a **Boosted** ribbon and a purple frame (also in the party stash as a normal item, only the card shows it).
- The GM can edit the fortune bar's current value and size right in the Dig window.

## 0.5.0 - Dig: gacha look, value rework

- **Reveal:** when the GM sends the finds to the stash, every player sees the dig mound shake, then cards drop face-down and flip one by one, best find last. Rarity colours: common, uncommon, rare, epic, legendary, special. Epic and above flash and throw sparks. Click a card to flip it, or press *Reveal all*. Sounds can be turned off per player in settings; reduced-motion users get the static result.
- **Values:** one plain success is now a day of Earn Income (GM Core table 4-2, Expert column) at the dig level times 4 (setting). The old treasure-by-level pace was about a full level of treasure per 8 digs, far too much; it is still available as a value basis.
- **Fortune bar:** no bonus roll any more. Once full it stays full and every dig is *boosted*: better rarity odds for equipment (which can also appear without an equipment hunt), better artifact/document tiers, and special finds drop 1.5x as often. The GM can empty the bar with the small arrow next to it.

## 0.4.0 - Dig finds

- **Start a new dig:** after a dig is revealed the GM gets a "Start a new dig" button (players see a waiting note). The window stays open at idle.
- **Dig Finds compendium:** 40 starter artifacts and documents, created the first time a GM loads the world. Add your own items to it freely.
- **Dig Finds folder (Items tab):** created automatically. Anything inside is part of the pool.
- **Manage finds** (GM button in the Dig window): drop any item on the window to copy it into the folder, then choose per item:
  - *Special (chance %)*: rolled separately each dig, only if somebody succeeded. Optional *one-time*: once found it never drops again until you press Reset. Price stays the item's own.
  - *Artifact / Document (budget)*: drawn like generated finds for the chosen tier; value comes from the dig budget. Documents carry research points.
  - Disable an item to take it out of the pool without deleting it.
- Setting: max special finds per dig (default 2).

## Before 0.4.0

- Split Slot (wizard feat) with PF2e HUD support and libWrapper.
- Dig: shared archaeology window with a gold budget and a fortune bar (these rules were replaced in 0.5.0 and 0.9.1).
- Settings to switch each feature on or off.
