# PF2e WickedMajik - QoL and tweaks: project notes

Module id and folder: `pf2e-tweaks`. One big Foundry VTT module for the Pathfinder 2e system that gains features over time.
Tested by the user on Foundry 14.370 with PF2e 8.7.x (also uses PF2e Dailies, PF2e HUD, libWrapper). Plain JavaScript, no build step.
Current version: see `module.json`. The GitHub repo `WickedMajik/PF2e-QoL-and-Systems` (branch `main`, private) is the source of truth.

## How we work
- The repo is the module. Claude clones it at the start of a session, makes changes, and commits and pushes to `main`. The user installs from the repo (or a zip made from it) and tests in their own world, reporting with screenshots. If something "still" misbehaves, first check they are on the new version (this has happened).
- Release = bump `module.json` version, add a section at the top of `CHANGELOG.md`, update `README.md` only if the feature list changed (README lists features, never release notes), update this file if layout, rules or lessons changed, commit, push.
- The repo is public. Pushing a new version in `module.json` triggers `.github/workflows/release.yml`, which publishes a GitHub release with `module.json` and `module.zip`; Foundry installs and updates from `module.json`'s manifest link (`releases/latest/download/module.json`). No zip needs to be sent. If a zip is wanted anyway, take it from the release.
- Keep logic in pure modules (no Foundry globals) and test them with node `assert`; render window HTML with Playwright for screenshots (icons from Font Awesome do not load offline).
- `tests/` was restarted in 0.13.0 (slot rules and jackpot prizes; older tests are lost). Run each with `node tests/<file>`.
- The `dig-finds` compendium database (`packs/`) is created by Foundry when the world loads and is seeded by `seed.js`; it is git-ignored.
- Ask before building when a design choice changes the result; otherwise decide, build, and list what was guessed.

## Layout
- `scripts/main.js`: FEATURES list (splitSlot, dig, research, resonator, ingredients, battle, forge), each can be switched off in settings.
- `scripts/config.js`: MODULE_ID and shared constants.
- `scripts/features/split-slot.js` + `scripts/integrations/pf2e-hud.js`: Split Slot wizard feat on the character sheet, libWrapper with fallback, shown in PF2e HUD.
- `scripts/features/dig/`: archaeology gacha shared window.
  - `state.js` pure reducer (start/choose/roll/skip/reveal/open/accept...). The active GM applies player actions received over the module socket `module.pf2e-tweaks`; state lives in the world setting `digState`.
  - `loot.js` pure draws: `drawRoll`, `resolveDig`, `dcFor`. `data.js` tiers and fixed gp values, `ROLL_RULES`.
  - `core.js` settings, socket, rolls, accept (creates stash items, sends components to the Resonator list, chat card).
  - `view.js`/`app.js` DigApp; `finds.js`, `finds-app.js`, `finds-html.js` Finds manager (compendium `dig-finds` plus Dig Finds folder); `seed.js` compendium seed (SEED_VERSION, 16-character ids, old seed ids retired automatically). World setting `digDisabledSets` holds the Resonator sets the GM switched off; `resolveDig` filters finds by `set` (tests/dig-sets.test.mjs).
  - Dig look (0.11.0, "expedition desk"): CSS block "Dig: expedition desk theme" at the end of `styles/tweaks.css`. `view.js` `sceneHtml(state)` draws an inline SVG excavation scene; trench depth = `digDepth(state)`. No image files.
  - Gilded Skull: `slot-rules.js` pure outcome table (`OUTCOMES`), state (version 2: party `pool`, per-character `players`) and `isArtifact`; `slot-view.js` pure HTML/SVG (skull, legend, shop); `slot-core.js` (settings `slotState`, `slotItems`; the active GM applies spin/sell/sellAll/exchange requests, writes are queued); `slot-app.js`; `slot-prizes.js` pure jackpot prizes and bundles (setting `slotItems`, old one-item entries are normalized on read); `slot-sound.js` synthesizes all sounds (WebAudio, also renders offline for previews, keep its stop times equal to `REEL_MS` in the view). Part of the dig feature switch. After changing chances or prizes run `node tests/slot.test.mjs` and check the payout line.
  - `cache*.js`, `mods.js`: old equipment cache code, switched off since 0.9.0 (can be deleted).
- `scripts/features/research/`: PF2e remaster research subsystem, GM-only data in a Journal, three-column window. Look (0.19.0, tome): CSS block "Research: tome and documents" at the end of `styles/tweaks.css`, every rule scoped to `.pf2e-tweaks-research`. The window also carries the class `pf2e-tweaks-dig` (shared Dig variables), so Dig theme rules reach it: override them inside the Research scope, never edit the Dig rules.
- `scripts/features/resonator/`:
  - `helpers.js` shared builders (`by`, `bonus`, `heal`, `LEVEL_SCALE`); `sets-utility.js` the Vitality, Archive, Cooperation and Gravity sets (added to SETS/COMPONENTS at the end of `data.js`). Test: `tests/resonator-data.test.mjs` checks every set and component.
  - `sets-gadgets.js` the Chemist and Communication sets (a set ability with `passive: true` creates no action item; Communication's is passive; Elixir Metabolism effect items are seeded in seed.js and skipped by `collectEntries`; the Quick Brew card opens the dialog through a `createChatMessage` hook because PF2e only posts the card). Chemist's Quick Brew: `brew-rules.js` (pure: item lists by compendium id, expiry rules) and `brew.js` (Foundry: dialog, creates the item on the character, the active GM client deletes expired brews on a 10 s interval and on combat changes; a night's rest clears them). Tests: `tests/brew.test.mjs`.
  - `data.js` pure content: SLOTS, TIERS (levels 1-7, 8-14, 15+), `rollTier`, SETS, COMPONENTS (24), TOGGLES. Adding a set means adding data here; a component has `tiers[3]` text, optional `rules(tier)`, `toggles`, `action(tier)`, `notes`.
  - `build.js` turns installed components into rule elements, notes, action items, set bonuses and the device description.
  - `core.js` components are plain data `{id, cid, set, slot, rank}`, not items. The party's unused ones are in world setting `resonatorPool`; installed ones are in the device item flag `flags.pf2e-tweaks.resonator.slots`. All changes go through `request()`: the active GM client applies them (install/eject/give) so players need no permissions. `sync(actor)` rewrites the device rules/description, sets the device icon `DEVICE_IMG` (`assets/resonator.svg`, only replaces the old default icons) and keeps action items (flag `resonatorAction`) in step. `cleanup()` removes old test content.
  - `upgrade.js` pure feed-upgrade rules (`upgradeInfo`, `applyUpgrade`; cost 3, tiers open at levels 1/8/15); the `upgrade` request is validated again on the GM client in `core.js`. Tests: `tests/resonator-upgrade.test.mjs`, `tests/resonator-view.test.mjs`.
  - `view.js` pure HTML builder, `app.js` ResonatorApp (drag and drop, selection), `index.js` settings, hooks, button strip at the top of the character sheet's Inventory tab.
  - Resonator look (0.12.0, "ancient arcane tech"): CSS block at the end of `styles/tweaks.css` (stone panels with notched corners, bronze faceplate, round ports with runic rings, glowing circuit lines via `:has(.wm-socket.filled)`).
- `scripts/features/ingredients/` (0.20.0): `math.js` pure (batches, Earn Income to batches, tested by `tests/ingredients.test.mjs`); `core.js` pool (world setting `ingredientsPool`, only the active GM writes it, `request()` over the module socket with a reply for spend), (the 0.20.0 mirror effect item with a SpecialResource was dropped in 0.20.1; `removeOldMirrors()` deletes leftovers), Gather roll, action item (flag `gatherIngredients`, starts on its chat card), Craft tab strip. Paying: PF2e charges crafting via the chat card buttons (`pay-crafting-costs`, `lose-materials`) calling `actor.inventory.removeCoins`; a capture click listener arms a prototype patch of `removeCoins` that takes batches first (rest in coins) when the actor's flag `useIngredients` is on. The Craft tab strip is its own row after `.known-formulas > header`.
- `scripts/features/battle/` (0.21.0): `rules.js` and `presets.js` pure (`tests/battle.test.mjs`), `view.js` pure HTML; `core.js` world settings `battleState` and `battleLibrary`, only the active GM writes them. Triggers: `updateCombat` (round), `pf2e.startTurn`, `pf2e.endTurn`; expired effects are removed at turn start. Cards are chat messages with flag `battle`, redrawn per user in `renderChatMessageHTML`; players report rolls over the socket (`type: "battle"`). Damage goes through `actor.applyDamage` (IWR and persistent handled by PF2e). `increaseCondition` takes `value` as an addend when the condition already exists. Passive effects are effect items flagged `battleKey`, kept in step by `syncPassive`. `app.js` GM window, `hud.js` top button.
- Battle Effects 0.22.0: `def.avoids[]` (old `avoid` is converted), outcome `conditions[]` and `def.grants[]` are entries `{kind: "condition"|"effect", slug, value, uuid, name, img}`. Card rolls use `createMessage: false` (no roll messages). Spell casts are detected by `origin.rollOptions` holding `origin:action:slug:cast-a-spell`, attacks by context type `attack-roll`/`spell-attack-roll`. Stored state and cards go through `normalize()` so old data keeps working.
- `scripts/features/forge/` (0.26.0): component weapon crafting. `data.js` molds, components, metals, point costs, slots by rank; `rules.js` pure (`compute`, `validate`, `cost`, `spending`, `weaponSource`, `moldFromWeapon`), test `tests/forge.test.mjs`; `core.js` inventory, payment and the Crafting roll (players change only their own actor, no socket); `view.js`/`app.js` forge window; `gm-view.js`/`gm-app.js` components and custom molds (world settings `forgeComponents`, `forgeMolds`). Components are equipment items holding their definition in flag `component`. Design doc: "Component crafting draft list" (Claude doc). Later: armor, alchemy, discovery, swapping parts, high-level/mythic gear.
- `assets/resonator.svg`: device icon.
- `lang/en.json`: `PF2E_TWEAKS.*`. `styles/tweaks.css`: all styling (proficiency colours: untrained #424242, trained #171f69, expert #3c005e, master #664400, legendary #5e0000).

## Feature rules (current)
- Dig: each participant rolls once against the party-level DC (+2 if focused). Crit failure nothing, failure 1 common find, success 2 finds, crit success 2 finds with better odds. Finds are artifacts, documents, or Resonator components (regular pool kind, setting "component weight" 15 vs 60 artifacts / 40 documents, max special finds per dig caps them; only successes find components). Fixed gp per tier (artifacts 6/18/50/150/500, documents 5/12/30/80). No fortune bar since 0.13.0 (luck lives in the skull). GM reveals cards, players click to open, then GM sends to the stash and a chat card is posted.
- Research: GM adds topics with RP thresholds; players choose a topic for document points; players see only revealed topics.
- Resonator: each player has a device (equipment item) with Lens/Regulator/Core. Two matching components unlock the set ability, three improve it. Slots change only during daily preparations (GM can unlock). Components found in digs go to the party list, installed by button or drag and drop. Set bonuses are shown only when active. Conditions like "in darkness" are toggles (RollOption) on the device.

- Skull (0.14.0): digs give artifacts (flag `dig.kind`); only artifacts can be sold, 1 gp = 1 token, one party pool, exchange to stash gold any time. Spin 10 tokens, 10 paid spins a day shared by the party (setting; per character optional), GM New day button, party lucky gauge (`gauge` in slot state), 15th spin free and boosted (setting), payout about 110%. Jackpot items go to the spinner. 0.18.0: jokers (`JOKER`, `resolveJokers`, `WILD` table, three jokers = "wild") and prizes on the reels (`reel/chance/hidden` on a prize, `itemLines`, outcome key `item:<id>`, max 4; the crown draws from `crownPrizes`). Pass `extra` lines to `table/rollOutcome/reelsFor/matchReels`. No fortune bar on digs.

## Lessons learned (Foundry v14 / PF2e)
- ApplicationV2 `actions` names must not collide with built-ins (`close` broke a dig).
- Compendium seeds need 16-character `_id`s; pad numbers (R1 vs R10 collided). Create with `keepId: true`.
- With Automatic Bonus Progression on, item bonuses from equipment are dropped: use `fromEquipment: false` on FlatModifier.
- Rule elements apply only while the item is equipped/invested. Valid frequency `per`: turn, round, PT1M, PT10M, PT1H, PT24H, day.
- Valid IWR types include `persistent-damage` and `physical`; sense selectors are `low-light-vision`, `darkvision`, `greater-darkvision`.
- Players cannot edit others' documents: use the socket and let the active GM client write.
- The PF2e sheet has a navigation icon and the tab content both with `data-tab="inventory"`; pick the content element.

- All features share `styles/tweaks.css`, so give classes a feature prefix (`wm-respart`, not `wm-tile`): the slot machine's `.wm-tile` broke the Resonator bay in 0.13.0.

- PF2e Bulk bonuses are the rule element paths `inventory.bulk.maxAddend` and `inventory.bulk.encumberedAfterAddend` (`system.attributes.bonusLimitBulk` was removed). Action roll options are `action:<slug>` and exist only for actions the system has macros for (high-jump, long-jump, shove, trip, balance, tumble-through, decipher-writing, identify-magic, recall-knowledge, learn-a-spell; there is none for Seek or Aid, so use a toggle). Verified by sparse-cloning foundryvtt/pf2e.

## Open items / ideas
- Forge 0.29.0 alloys: one die step down plus one non-scaling elemental die (flat bonus on d4), tiers at levels 1, 10, 16. 0.30.0: `enchant` slot (no points, no proficiency slot, DC +1); `enchant.js` creates the cantrip entry and actions for whoever holds the weapon (flag `enchant` on the weapon, `grantedBy` on the granted items). Advanced +2 points looks 1 too generous (not yet changed).
- Forge 0.26.0 tested fine by the user; 0.27.0 (weapon categories via `withCategory`, result on the roll card) untested. A test checks that every component is usable on every mold it fits.
- A Hero Point reroll of the Crafting check does not change the forge result (materials are settled right after the first roll).
- PF2e precious-material weapon price is material price x (1 + Bulk/10, Bulk at least 1); base price is not added.
- Battle Effects 0.21.0 poison gas card tested and liked by the user; 0.22.0 is untested in a real world. Core first, by the user's choice: effects apply to the whole battle, no map areas. Later ideas: templates and more effect types.
- Gilded Skull 0.14.0 tested fine by the user; 0.15.0 sound and effects untested in a real world; tune after play. Later idea from the user: day-long buff outcomes with a chance of a day-long debuff.
- Dig 0.11.0 and Resonator 0.12.0 looks are unverified in a real world (Foundry theme may override input/button styles; dig scene height is 118px).
- Possible dig polish: sound effects, scene reacting to a boosted dig, crate icon that does not depend on Font Awesome.
- Component tier is not shown on the dig card (rolled when delivered).
- Text-only effects in the sets (Water Breathing, Figment and Illusory Disguise spells, counteract bonuses, etc.) could get more automation later.
- Delete the dormant cache code; maybe let players choose a component type or set for a dig.
- Mixed components that count toward several sets; more sets (the user writes them as JSON and sends them).
- Unverified in a real world: the inventory-tab strip placement, innate rule predicates such as `item:trait:poison` for saves.

- Lesson: `_replaceHTML` replaces innerHTML, so scrollable lists (`.wm-bay-list`, `.wm-dev-main`) must have their scrollTop saved and restored.
- Resonator guide: `guide-pages.js` (pure, built from data, tested in `tests/resonator-guide.test.mjs`) and `guide.js` (active GM creates/rebuilds the world journal flagged `resonatorGuide`; bump `GUIDE_VERSION` when guide text changes by hand, set data changes are picked up only after a version bump too).
