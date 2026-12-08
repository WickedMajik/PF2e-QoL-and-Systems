import assert from "node:assert/strict";
import { ODDS, addTokens, emptySlot, goldPrizes, reelsFor, spinSlot, spinsToLucky, walletOf } from "../scripts/features/dig/slot-rules.js";
import { resolveDig, stackItems } from "../scripts/features/dig/loot.js";
import { emptyState, reduce } from "../scripts/features/dig/state.js";

let seed = 7;
const rng = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);

for (const odds of Object.values(ODDS)) assert.ok(Math.abs(Object.values(odds).reduce((a, b) => a + b, 0) - 1) < 1e-9);
assert.equal(ODDS.lucky.nothing, 0);

// reels always match the outcome
for (let i = 0; i < 3000; i++) {
    for (const outcome of Object.keys(ODDS.normal)) {
        const reels = reelsFor(outcome, rng);
        const count = (s) => reels.filter((r) => r === s).length;
        if (outcome === "nothing") assert.equal(new Set(reels).size, 3);
        else if (outcome === "jackpot") assert.equal(count("gem"), 3);
        else assert.equal(count(outcome.startsWith("gold") ? "coin" : "token"), Number(outcome.at(-1)));
    }
}

// refusals
const closed = addTokens(emptySlot(), { a: 2 });
assert.equal(spinSlot(closed, { actorId: "a" }).error, "Closed");
assert.ok(spinSlot(closed, { actorId: "a", isGM: true }).state);
const open = { ...closed, open: true };
assert.equal(spinSlot(open, { actorId: "b" }).error, "NoTokens");
assert.equal(spinSlot(open, { actorId: "a", now: 5, busyUntil: 10 }).error, "Busy");
assert.equal(walletOf(addTokens(open, { a: -50 }), "a").tokens, 0);
assert.equal(open.wallets.a.tokens, 2, "input not modified");

// every 10th spin of a character is lucky
let s = { ...addTokens(emptySlot(), { a: 100 }), open: true };
for (let i = 1; i <= 30; i++) {
    const r = spinSlot(s, { actorId: "a", rng });
    assert.equal(r.spin.lucky, i % 10 === 0);
    if (r.spin.lucky) assert.notEqual(r.spin.outcome, "nothing");
    s = r.state;
}
assert.equal(spinsToLucky({ spins: 9 }, 10), 1);
assert.equal(spinsToLucky({ spins: 10 }, 10), 10);

// an item jackpot gives the item and no gold; an empty list gives gold
const jack = () => 0.999999;
assert.equal(spinSlot(open, { actorId: "a", rng: jack }).spin.prize.gold, goldPrizes(7).jackpot);
const withItem = spinSlot(open, { actorId: "a", rng: jack, items: [{ id: "i", name: "Idol", img: "" }] }).spin.prize;
assert.deepEqual([withItem.gold, withItem.item.id], [0, "i"]);

// simulation: average gold per token matches the setting
for (const [target, every] of [[5, 10], [7, 10], [10, 10], [7, 0]]) {
    const wallets = 40000;
    let gold = 0, spins = 0;
    for (let w = 0; w < wallets; w++) {
        let state = { ...addTokens(emptySlot(), { a: 25 }), open: true };
        state.wallets.a.spins = w % 10;
        while (state.wallets.a.tokens > 0) {
            const r = spinSlot(state, { actorId: "a", perToken: target, luckyEvery: every, rng: Math.random });
            gold += r.spin.prize.gold; spins++; state = r.state;
        }
    }
    const average = gold / (wallets * 25);
    console.log(`target ${target} gp, lucky every ${every}: ${average.toFixed(2)} gp per token, ${(spins / (wallets * 25)).toFixed(2)} spins per token, prizes`, goldPrizes(target, every));
    assert.ok(Math.abs(average - target) / target < 0.03, `average ${average}`);
}

// digs: tokens belong to the roller, no artifacts, no boost
const members = [{ id: "a", name: "A" }, { id: "b", name: "B" }];
let dig = reduce(emptyState(), { type: "start", members, tokens: true, pityFull: true }, { isGM: true }).state;
assert.equal(dig.boosted, false);
for (const id of ["a", "b"]) Object.assign(dig.participants[id], { status: "rolled", degree: 2, focus: "none" });
let rolls = 0, tokens = 0;
for (let i = 0; i < 20000; i++) {
    for (const item of resolveDig(dig, { weights: { artifact: 60, document: 40 } }, [], Math.random).items) {
        assert.notEqual(item.kind, "artifact");
        if (item.kind === "token") { assert.ok(["a", "b"].includes(item.owner)); tokens += item.tokens; }
    }
    rolls += 2;
}
console.log(`successful roll: ${(tokens / rolls).toFixed(1)} tokens on average`);
let crit = 0;
for (const id of ["a", "b"]) dig.participants[id].degree = 3;
for (let i = 0; i < 20000; i++) for (const item of resolveDig(dig, { weights: { artifact: 60, document: 40 } }, [], Math.random).items) crit += item.tokens ?? 0;
console.log(`critical success: ${(crit / 40000).toFixed(1)} tokens on average`);
const old = resolveDig({ ...dig, tokens: false }, { weights: { artifact: 1, document: 0 } }, [], rng).items;
assert.ok(old.length && old.every((i) => i.kind === "artifact"), "old artifact digs still work");
assert.equal(stackItems([{ kind: "token" }, { kind: "token" }]).length, 2);
console.log("all slot tests passed");
