import assert from "node:assert/strict";
import * as r from "../scripts/features/battle/rules.js";
import { PRESETS } from "../scripts/features/battle/presets.js";

// conditions text
const short = (list) => list.map((e) => [e.slug, e.value]);
assert.deepEqual(short(r.parseConditions("Sickened 1, prone, off guard, nonsense, prone")), [["sickened", 1], ["prone", null], ["off-guard", null]]);
// editor JSON, effects, old stored entries
assert.deepEqual(short(r.parseConditions('[{"kind":"condition","slug":"doomed","value":2},{"kind":"effect","uuid":"x","name":"Slow"},{"kind":"effect"},{"slug":"persistent-damage"}]')), [["doomed", 2], ["", null]]);
assert.deepEqual(r.parseConditions("[oops"), []);
assert.equal(r.entryLabel(r.parseConditions([{ slug: "frightened", value: 2 }])[0]), "Frightened 2");
assert.equal(r.parseConditions("frightened")[0].value, 1);
assert.equal(r.formatConditions(r.parseConditions("frightened 2, prone")), "Frightened 2, Prone");
// formulas
assert.equal(r.cleanFormula(" 2d6 + 4 "), "2d6+4");
assert.equal(r.cleanFormula("auto"), "auto");
assert.equal(r.cleanFormula("2d6[fire]"), "");
assert.equal(r.resolveFormula("auto", 7), "4d6");
assert.equal(r.resolveFormula("auto", 1), "1d6");
// form round trip
const def = r.fromForm({ name: "X", "check.type": "will", "check.dc": "22", "outcomes.failure.mult": "0.5", "outcomes.failure.conditions": "stupefied 2", "bonuses.0.selector": "ac", "bonuses.0.value": "-1", "bonuses.1.selector": "", "avoids.0.label": "Duck", "avoids.0.check": "athletics", "avoids.0.rounds": "", "avoids.1.label": "", exceptTraits: "Undead, construct" });
assert.equal(def.check.dc, 22);
assert.equal(def.outcomes.failure.mult, 0.5);
assert.deepEqual(short(def.outcomes.failure.conditions), [["stupefied", 2]]);
assert.equal(def.avoids.length, 1);
assert.deepEqual([def.avoids[0].check, def.avoids[0].result], ["athletics", "avoid"]);
assert.deepEqual(def.exceptTraits, ["undead", "construct"]);
// 0.21.0 data had a single "avoid"
assert.equal(r.normalize({ avoid: { label: "Hold breath", rounds: 5, con: true } }).avoids[0].rounds, 5);
assert.equal(def.outcomes.criticalFailure.mult, 2);
assert.deepEqual(def.bonuses, [{ selector: "ac", type: "status", value: -1 }]);
assert.deepEqual(r.normalize(def), def);
// extra rules
assert.deepEqual(r.parseRules(""), []);
assert.equal(r.parseRules('{"key":"Resistance","type":"fire","value":5}').length, 1);
assert.equal(r.parseRules("{oops"), null);
assert.equal(r.parseRules("[1]"), null);
// avoid rounds
const gas = PRESETS.find((p) => p.id === "poison-gas");
assert.equal(r.avoidLimit(gas.avoids[0], 3), 8);
assert.equal(r.avoidLimit(gas.avoids[0], -9), 1);
assert.equal(r.avoidLimit(def.avoids[0], 3), Infinity);
assert.equal(r.shiftDegree("failure", 1), "success");
assert.equal(r.shiftDegree("criticalSuccess", 1), "criticalSuccess");
assert.equal(r.shiftDegree("failure", -1), "criticalFailure");
// filters
const who = [{ id: "z", uuid: "A.z", traits: ["undead"] }, { id: "y", uuid: "A.y", traits: [], airborne: true }, { id: "w", uuid: "A.w", traits: [] }];
const left = (d, extra = {}) => r.targetsOf({ def: r.normalize(d), ...extra }, who).map((c) => c.id);
assert.deepEqual(left({ exceptTraits: "undead", skipAirborne: true }), ["w"]);
assert.deepEqual(left({ onlyTraits: "undead" }), ["z"]);
assert.deepEqual(left({}, { immune: { "A.z": true } }), ["y", "w"]);
// action triggers can be limited to a trait
const fire = { start: 1, def: r.normalize({ when: "spellCast", actionTrait: "Fire" }) };
assert.equal(r.fires(fire, { type: "spellCast", round: 1, traits: ["fire"] }), true);
assert.equal(r.fires(fire, { type: "spellCast", round: 1, traits: ["cold"] }), false);
// degrees
assert.equal(r.degree(5, 5, 5), "success");
assert.equal(r.degree(20, 20, 11), "criticalSuccess");
assert.equal(r.degree(1, 1, 5), "criticalFailure");
assert.equal(r.degree(4, 4, 5), "failure");
// targets
const list = [{ id: "a", alliance: "party" }, { id: "b", alliance: "opposition" }, { id: "c", alliance: "party", defeated: true }, { id: "d", alliance: null }];
const ids = (active) => r.targetsOf(active, list).map((c) => c.id);
assert.deepEqual(ids({ def: { target: "all" } }), ["a", "b", "d"]);
assert.deepEqual(ids({ def: { target: "pcs" } }), ["a"]);
assert.deepEqual(ids({ def: { target: "enemies" } }), ["b"]);
assert.deepEqual(ids({ def: { target: "choose" }, chosen: ["b", "c"] }), ["b"]);
assert.equal(r.randomSubset(list, 2).length, 2);
assert.equal(new Set(r.randomSubset(list, 3, () => 0.99)).size, 3);
assert.equal(r.randomSubset(list, 0).length, 4);
// timing
const every2 = { start: 3, def: r.normalize({ when: "roundStart", every: 2, duration: 4 }) };
const rounds = [1, 2, 3, 4, 5, 6, 7, 8].filter((round) => r.fires(every2, { type: "roundStart", round }));
assert.deepEqual(rounds, [3, 5]);
assert.equal(r.isExpired(every2, 6), false);
assert.equal(r.isExpired(every2, 7), true);
assert.equal(r.fires({ start: 1, def: r.normalize({ kind: "passive" }) }, { type: "turnStart", round: 1 }), false);
// presets
assert.equal(new Set(PRESETS.map((p) => p.id)).size, PRESETS.length);
for (const p of PRESETS) {
    assert.deepEqual(r.normalize(p), p, p.id);
    if (p.kind === "passive") assert.ok(r.passiveRules(p).length, p.id);
    else assert.ok(p.damage || Object.values(p.outcomes).some((o) => o.conditions.length), p.id);
}
// custom trigger text is kept and never fires on its own
const altar = { start: 1, def: r.normalize({ when: "manual", triggerText: " When someone touches the altar " }) };
assert.equal(altar.def.triggerText, "When someone touches the altar");
for (const type of ["turnStart", "turnEnd", "roundStart", "roundEnd", "spellCast", "attack"]) assert.equal(r.fires(altar, { type, round: 1 }), false);
const { summary } = await import("../scripts/features/battle/view.js");
assert.ok(summary(altar.def, (k) => k).startsWith("When someone touches the altar"));
console.log("battle: all tests passed");
