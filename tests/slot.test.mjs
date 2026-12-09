import assert from "node:assert/strict";
import { ANY, NOTHING_CHANCE, OUTCOMES, SPIN_COST, addTokens, emptySlot, isArtifact, matchReels, migrate, newDay, nextSpin, playerOf, reelsFor, spinSlot, table } from "../scripts/features/dig/slot-rules.js";

let seed = 7;
const rng = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);

assert.ok(NOTHING_CHANCE > 25 && NOTHING_CHANCE < 40);
assert.ok(table(true).every((o) => o.key !== "nothing" && o.key !== "curse"));

// the eyes always show exactly the outcome, in any order
for (let i = 0; i < 2000; i++) for (const key of [...OUTCOMES.map((o) => o.key), "nothing"]) assert.equal(matchReels(reelsFor(key, rng)), key, key);
assert.equal(matchReels(["gem", "coin", "coin"]), "map");
assert.equal(matchReels(["coin", "fang", "coin"]), "coins2");
assert.ok(OUTCOMES.some((o) => o.reels.includes(ANY)));

const base = { ...addTokens(emptySlot(), 100), open: true };
const only = (key) => { // an rng value that lands on this outcome of a normal spin
    let before = 0;
    for (const o of table(false)) { if (o.key === key) break; before += o.chance; }
    let first = true;
    return () => (first ? ((first = false), (before + 0.01) / 100) : rng());
};
const spin = (state, key, extra = {}) => spinSlot(state, { actorId: "a", party: ["a", "b"], rng: only(key), ...extra });

assert.equal(spinSlot({ ...base, open: false }, { actorId: "a" }).error, "Closed");
assert.equal(spinSlot({ ...base, pool: 9 }, { actorId: "a" }).error, "NoTokens");
assert.equal(spinSlot(base, { actorId: "a", now: 1, busyUntil: 2 }).error, "Busy");
assert.equal(spin(base, "coins3").state.pool, 100 - SPIN_COST + 20);
assert.equal(base.pool, 100, "input not modified");
assert.equal(spin(base, "curse").state.pool, 80);
assert.equal(spin({ ...base, pool: 12 }, "curse").state.pool, 0);

// daily limit, new day, free spins
let s = base;
for (let i = 0; i < 3; i++) s = spin(s, "nothing").state;
assert.equal(spin(s, "nothing").error, "NoSpins");
assert.equal(playerOf(s, "b").used, 0);
assert.equal(newDay(s).players.a.used, 0);
const feast = spin(base, "feast").state;
assert.deepEqual([feast.players.a.free, feast.players.b.free], [1, 1]);
const free = spin(feast, "nothing");
assert.deepEqual([free.spin.type, free.state.pool, free.state.players.a.used], ["free", feast.pool, 1]);
assert.equal(spin(base, "loop").state.players.a.free, 2);

// gaze doubles the next token win only; omen boosts the next spin
const gaze = spin(base, "gaze").state;
const lost = spin(gaze, "nothing").state;
assert.equal(lost.players.a.gaze, true);
const doubled = spin(lost, "coins3");
assert.deepEqual([doubled.spin.prize.tokens, doubled.state.players.a.gaze], [40, false]);
const omen = spin(base, "omen").state;
const after = spinSlot(omen, { actorId: "a", rng });
assert.deepEqual([after.spin.boosted, after.state.players.a.omen], [true, false]);

// the party gauge full: free, boosted, even with no tokens and no spins left
const tenth = { ...emptySlot(), open: true, gauge: 14, players: { a: { used: 3 } } };
assert.equal(nextSpin(tenth, "a").type, "lucky");
const lucky = spinSlot(tenth, { actorId: "a", rng });
assert.ok(lucky.spin.boosted && lucky.spin.outcome !== "nothing" && lucky.state.players.a.used === 3);

// jackpot item replaces tokens
const item = spin(base, "jackpot", { items: [{ id: "i", name: "Idol", img: "" }] }).spin.prize;
assert.deepEqual([item.tokens, item.item.id], [0, "i"]);

assert.equal(migrate({ open: true, wallets: { a: { tokens: 50 } } }).pool, 0);
const flags = (dig, extra = {}) => ({ type: "treasure", flags: { "pf2e-tweaks": { dig, ...extra } } });
assert.ok(isArtifact(flags({ digId: "1", kind: "artifact" })));
assert.ok(isArtifact(flags({ digId: "1" })));
assert.ok(!isArtifact(flags({ digId: "1", kind: "special" })));
assert.ok(!isArtifact(flags({ digId: "1" }, { document: { points: 1 } })));
assert.ok(!isArtifact({ type: "treasure", flags: {} }));

// payout: four characters, three paid spins a day, free and lucky spins taken
const party = ["a", "b", "c", "d"];
let paid = 0, back = 0, total = 0;
let state = { ...emptySlot(), open: true };
for (let day = 0; day < 40000; day++) {
    state = newDay(state);
    state.pool = 100000;
    for (const id of party) {
        while (!nextSpin(state, id).error) {
            const type = nextSpin(state, id).type;
            const r = spinSlot(state, { actorId: id, party, rng: Math.random });
            if (type === "paid") paid += SPIN_COST;
            back += r.spin.prize.tokens - r.spin.prize.lost;
            total++;
            state = r.state;
        }
    }
}
console.log(`payout ${((back / paid) * 100).toFixed(1)}% of what is spent, party profit ${((back - paid) / 40000).toFixed(1)} tokens a day, ${(total / 40000).toFixed(1)} spins a day`);
console.log("all slot tests passed");

// shared party limit: counts everybody's paid spins; free and lucky spins do not count
{
    let s = { ...addTokens(emptySlot(), 1000), open: true };
    const rules = { partySpins: 3 };
    for (const id of ["a", "b", "a"]) s = spinSlot(s, { actorId: id, ...rules, rng: only("nothing") }).state;
    assert.equal(s.dayUsed, 3);
    assert.equal(spinSlot(s, { actorId: "c", ...rules }).error, "NoSpins");
    assert.equal(nextSpin({ ...s, players: { c: { free: 1 } } }, "c", rules).type, "free");
    assert.equal(nextSpin(newDay(s), "c", rules).error, undefined);
}
// an Omen is not wasted on a lucky spin, which is boosted anyway
{
    const s = { ...emptySlot(), open: true, gauge: 14, players: { a: { omen: true } } };
    const r = spinSlot(s, { actorId: "a", rng: only("coins2") });
    assert.equal(r.spin.type, "lucky");
    assert.ok(r.state.players.a.omen);
}
console.log("shared limit and omen tests passed");

// the gauge is shared: different characters fill it, whoever spins next gets the lucky spin
{
    let s = { ...addTokens(emptySlot(), 1000), open: true };
    for (let i = 0; i < 14; i++) s = spinSlot(s, { actorId: "abcd"[i % 4], partySpins: 99, rng: only("nothing") }).state;
    assert.equal(s.gauge, 14);
    for (const id of "abcd") assert.equal(nextSpin(s, id, { partySpins: 99 }).type, "lucky");
    const r = spinSlot(s, { actorId: "c", partySpins: 99, rng });
    assert.equal(r.spin.type, "lucky");
    assert.equal(nextSpin(r.state, "a", { partySpins: 99 }).type, "paid");
}
console.log("party gauge test passed");

// ---- jokers, wild cards and prizes on the reels ----
import { JOKER, WILD, itemLines, resultKind, rollWild, wildLine } from "../scripts/features/dig/slot-rules.js";
{
    // one joker completes a pair; two jokers or a lone joker do nothing; three jokers are wild
    assert.equal(matchReels(["coin", JOKER, "coin"]), "coins3");
    assert.equal(matchReels([JOKER, "gem", "gem"]), "gems3");
    assert.equal(matchReels(["coin", JOKER, "gem"]), "nothing");
    assert.equal(matchReels([JOKER, JOKER, "coin"]), "nothing");
    assert.equal(matchReels([JOKER, JOKER, JOKER]), "wild");
    assert.equal(matchReels(["coin", "coin", "gem"]), "map", "a real gem is not a joker");

    const prizes = [{ id: "A", chance: 1.5 }, { id: "B", chance: 0.5 }];
    const extra = itemLines(prizes);
    assert.equal(matchReels(["item:A", JOKER, "item:A"], extra), "item:A");
    assert.equal(matchReels(["item:A", "item:A", "item:B"], extra), "nothing");
    for (let i = 0; i < 3000; i++) for (const key of [...OUTCOMES.map((o) => o.key), "nothing", "item:A", "item:B"]) assert.equal(matchReels(reelsFor(key, rng, extra), extra), key, key);
    let jokersWin = 0, jokersLose = 0;
    for (let i = 0; i < 3000; i++) { jokersWin += reelsFor("coins3", rng).includes(JOKER); jokersLose += reelsFor("nothing", rng).includes(JOKER); }
    assert.ok(jokersWin > 600 && jokersWin < 1300 && jokersLose > 300, `jokers show up: ${jokersWin} ${jokersLose}`);

    // prize chances come out of "nothing", and are scaled back before "nothing" gets too small
    const sum = (rows) => rows.reduce((s, o) => s + o.chance, 0);
    assert.ok(Math.abs(sum(table(false, extra)) - 100) < 1e-9);
    const greedy = itemLines([{ id: "X", chance: 10 }, { id: "Y", chance: 10 }, { id: "Z", chance: 10 }]);
    assert.ok(table(false, greedy).find((o) => o.key === "nothing").chance >= 9.99);
    assert.ok(table(true, extra).find((o) => o.key === "item:A").chance > extra[0].chance);

    // winning a prize on the reels, as a normal and as a boosted spin
    const open = { ...addTokens(emptySlot(), 100), open: true };
    const reelPrizes = [{ id: "A", name: "Kit", img: "a.png", chance: 1.5 }];
    const ask = (key, state = open) => {
        const lines = itemLines(reelPrizes);
        let before = 0;
        for (const o of table(false, lines)) { if (o.key === key) break; before += o.chance; }
        let first = true;
        return spinSlot(state, { actorId: "a", reelPrizes, rng: () => (first ? ((first = false), (before + 0.01) / 100) : rng()) });
    };
    const won = ask("item:A");
    assert.deepEqual([won.spin.outcome, won.spin.prize.item.id, won.spin.prize.tokens, won.spin.reels.filter((r) => r === "item:A" || r === JOKER).length], ["item:A", "A", 0, 3]);
    assert.equal(resultKind(won.spin), "jackpot");
    assert.equal(won.state.pool, 90);

    // the crown jackpot draws only from prizes that are not on the reels
    const crown = ask("jackpot", open);
    assert.equal(crown.spin.prize.tokens, 300);

    // wild card: every result applies, curses are capped by the pool and never come on boosted spins
    for (const w of WILD) {
        let first = true;
        const s = { ...open, pool: 15 };
        const idx = table(false).findIndex((o) => o.key === "wild");
        const before = table(false).slice(0, idx).reduce((a, o) => a + o.chance, 0);
        const r = spinSlot(s, { actorId: "a", rng: (() => { let n = 0; return () => (n++ === 0 ? (before + 0.1) / 100 : n === 2 ? (WILD.slice(0, WILD.indexOf(w)).reduce((a, x) => a + x.weight, 0) + 0.01) / WILD.reduce((a, x) => a + x.weight, 0) : rng()); })() });
        assert.equal(r.spin.outcome, "wild");
        assert.equal(r.spin.wild, w.key);
        assert.deepEqual(r.spin.reels, [JOKER, JOKER, JOKER]);
        assert.equal(r.state.pool, 5 + r.spin.prize.tokens - r.spin.prize.lost);
        assert.ok(r.state.pool >= 0);
        if (w.free) assert.equal(r.state.players.a.free, w.free);
        if (w.key === "feast") assert.equal(r.state.players.a.free, 1);
    }
    for (let i = 0; i < 4000; i++) assert.ok(!rollWild(true, rng).lose);
    assert.equal(wildLine("wildDoom").lose, 60);
}
console.log("joker, wild and reel prize tests passed");
