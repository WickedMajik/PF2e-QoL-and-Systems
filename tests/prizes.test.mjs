import assert from "node:assert/strict";
import { addToPrize, cleanQty, normalizePrize, prizeName, sourcesFor } from "../scripts/features/dig/slot-prizes.js";

const potion = { id: "p", name: "Potion", img: "", qty: 10, source: { name: "Potion", type: "consumable", system: { quantity: 1, containerId: "box" } } };
const sword = { id: "s", name: "Sword", img: "", qty: 2, source: { name: "Sword", type: "weapon", system: { quantity: 1 } } };

assert.deepEqual([cleanQty("0"), cleanQty("abc"), cleanQty("2.6"), cleanQty(5000)], [1, 1, 3, 999]);

const old = normalizePrize({ id: "x", name: "Idol", img: "i", once: true, source: { name: "Idol", system: { quantity: 3 } } });
assert.deepEqual([old.items.length, old.items[0].qty, old.once, old.id], [1, 3, true, "x"]);
assert.equal(normalizePrize(old), old);

let bundle = { id: "b", title: "", once: true, items: [potion] };
bundle = addToPrize(bundle, sword);
assert.equal(prizeName(bundle), "Potion ×10, Sword ×2");
assert.equal(prizeName({ ...bundle, title: "Kit" }), "Kit (Potion ×10, Sword ×2)");
assert.equal(addToPrize(bundle, { ...sword, id: "s2", qty: 1 }).items[1].qty, 3, "same item stacks");
assert.equal(bundle.items[1].qty, 2, "input not modified");

const made = sourcesFor(bundle);
assert.deepEqual(made.map((m) => [m.name, m.system.quantity]), [["Potion", 10], ["Sword", 1], ["Sword", 1]]);
assert.equal(made[0].system.containerId, null);
assert.equal(potion.source.system.quantity, 1, "stored source not modified");
assert.equal(sourcesFor({ items: [{ ...sword, qty: 50 }] }).length, 1, "huge amounts stay one stack");
assert.equal(sourcesFor({ items: [{ qty: 2, source: { name: "Boon", type: "effect", system: {} } }] }).length, 2);
console.log("all prize tests passed");
