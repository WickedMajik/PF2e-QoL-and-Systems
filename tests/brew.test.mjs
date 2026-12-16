import assert from "node:assert/strict";
import { BREW_ITEMS, BREW_LIFETIME_MS, brewChoices, expiryFor, isExpired } from "../scripts/features/resonator/brew-rules.js";

assert.deepEqual([brewChoices(1).length, brewChoices(2).length, brewChoices(3).length], [0, 8, 8]);
assert.equal(brewChoices(2), BREW_ITEMS[2]);
assert.equal(brewChoices(3), BREW_ITEMS[3]);
assert.deepEqual(BREW_ITEMS[2].map((i) => i.key), BREW_ITEMS[3].map((i) => i.key), "three pieces gives the next tier of the same items");
assert.ok([...BREW_ITEMS[2], ...BREW_ITEMS[3]].every((i) => /^[A-Za-z0-9]{16}$/.test(i.id)), "compendium ids");
assert.equal(new Set([...BREW_ITEMS[2], ...BREW_ITEMS[3]].map((i) => i.id)).size, 16);

// outside combat: one minute of real time
const free = expiryFor({ now: 1000 });
assert.deepEqual([free.combat, free.at], [null, 1000 + BREW_LIFETIME_MS]);
assert.equal(isExpired(free, { now: 1000 + BREW_LIFETIME_MS - 1, combat: null }), false);
assert.equal(isExpired(free, { now: 1000 + BREW_LIFETIME_MS, combat: null }), true);
// a combat that starts later does not change an out-of-combat brew
assert.equal(isExpired(free, { now: 2000, combat: { id: "c1", round: 1, turn: 0 } }), false);

// in combat, made in round 2 by the character whose turn is place 3: gone when round 3 reaches place 3
const fight = expiryFor({ now: 1000, combat: { id: "c1", round: 2 }, ownTurn: 3 });
const at = (round, turn, id = "c1") => ({ now: 5e9, combat: { id, round, turn } });
assert.equal(isExpired(fight, at(2, 3)), false);
assert.equal(isExpired(fight, at(2, 5)), false, "still the same round");
assert.equal(isExpired(fight, at(3, 2)), false, "not their turn yet");
assert.equal(isExpired(fight, at(3, 3)), true, "start of their next turn");
assert.equal(isExpired(fight, at(4, 0)), true);
assert.equal(isExpired(fight, { now: 0, combat: null }), true, "combat is over");
assert.equal(isExpired(fight, at(2, 3, "other")), true, "another combat");
// the real-time limit is not used in combat
assert.equal(isExpired(fight, { now: 1000 + BREW_LIFETIME_MS * 100, combat: { id: "c1", round: 2, turn: 4 } }), false);
// an actor that is not in the turn order gets the out-of-combat rule
assert.equal(expiryFor({ now: 1, combat: { id: "c1", round: 1 }, ownTurn: -1 }).combat, null);
assert.equal(isExpired(null, at(1, 1)), false);
console.log("brew rule tests passed");
