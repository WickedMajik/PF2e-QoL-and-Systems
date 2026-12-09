import assert from "node:assert/strict";
import { coinsToCopper, copperToBatches, incomeGold, gatherBatches, clampPool, spend } from "../scripts/features/ingredients/math.js";

assert.equal(coinsToCopper({ gp: 1, sp: 2, cp: 3 }), 123);
assert.equal(copperToBatches(0), 0);
assert.equal(copperToBatches(1), 1);
assert.equal(copperToBatches(10), 1);
assert.equal(copperToBatches(11), 2);
assert.equal(copperToBatches(coinsToCopper({ gp: 5 })), 50); // 5 gp = 50 batches
assert.equal(incomeGold({ level: 5, rank: "expert", degree: 2 }), 1);
assert.equal(incomeGold({ level: 5, rank: "expert", degree: 3 }), 2); // level 6 row
assert.equal(incomeGold({ level: 5, rank: "expert", degree: 1 }), 0.05); // level 0 row
assert.equal(incomeGold({ level: 5, rank: "expert", degree: 0 }), 0);
assert.equal(gatherBatches({ level: 5, rank: "expert", degree: 2, multiplier: 2 }), 20);
assert.equal(gatherBatches({ level: 1, rank: "trained", degree: 1, multiplier: 2 }), 2); // 5 cp -> 1 silver -> x2
assert.equal(gatherBatches({ level: 5, rank: "expert", degree: 0 }), 0);
assert.equal(gatherBatches({ level: 5, rank: "expert", degree: 2, multiplier: 1.5 }), 15);
assert.equal(clampPool(-4), 0);
assert.equal(clampPool(20000), 9999);
assert.equal(clampPool(12.9, 50), 12);
assert.deepEqual(spend(10, 4), { ok: true, pool: 6 });
assert.deepEqual(spend(3, 4), { ok: false, pool: 3 });
console.log("ingredients ok");
