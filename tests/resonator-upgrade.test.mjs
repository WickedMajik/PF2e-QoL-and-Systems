import assert from "node:assert/strict";
import { UPGRADE_COST, applyUpgrade, spareCandidates, upgradeInfo } from "../scripts/features/resonator/upgrade.js";

const c = (id, rank, set = "weave") => ({ id, cid: "x", set, slot: "lens", rank });
const pool = [c("t", 1), c("a", 1, "shadow"), c("b", 1, "illusion"), c("d", 1), c("e", 2), c("f", 3)];

assert.equal(UPGRADE_COST, 3);
assert.deepEqual(spareCandidates(pool, pool[0]).map((x) => x.id), ["a", "b", "d"], "same tier, any set, not itself");
assert.equal(upgradeInfo(pool[0], pool, 8).status, "ok");
assert.equal(upgradeInfo(pool[0], pool, 7).status, "level", "tier II opens at level 8");
assert.equal(upgradeInfo(pool[0], pool, 7).level, 8);
assert.equal(upgradeInfo(pool[4], pool, 20).status, "spares", "only one other tier II here");
assert.deepEqual([upgradeInfo(pool[4], pool, 20).have, upgradeInfo(pool[4], pool, 20).need], [0, 3]);
assert.equal(upgradeInfo(pool[5], pool, 20).status, "max");
assert.equal(upgradeInfo(null, pool, 20).status, "none");

// tier II to III needs level 15
const twos = [c("t", 2), c("a", 2), c("b", 2), c("d", 2)];
assert.equal(upgradeInfo(twos[0], twos, 14).status, "level");
assert.equal(upgradeInfo(twos[0], twos, 15).status, "ok");

const after = applyUpgrade(pool, "t", ["a", "b", "d"], 8);
assert.deepEqual(after.map((x) => [x.id, x.rank]), [["t", 2], ["e", 2], ["f", 3]]);
assert.equal(pool[0].rank, 1, "the old list is not changed");

// invalid requests are refused: wrong count, duplicates, other tier, the target itself, not open yet, unknown ids
for (const bad of [["a", "b"], ["a", "a", "b"], ["a", "b", "e"], ["a", "b", "t"], ["a", "b", "zzz"], []]) assert.equal(applyUpgrade(pool, "t", bad, 8), null, JSON.stringify(bad));
assert.equal(applyUpgrade(pool, "t", ["a", "b", "d"], 7), null, "level too low");
assert.equal(applyUpgrade(pool, "nope", ["a", "b", "d"], 8), null);
console.log("resonator upgrade tests passed");
