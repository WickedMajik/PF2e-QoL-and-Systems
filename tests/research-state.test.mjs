import assert from "node:assert/strict";
import { reduce, emptyData, rpFloor } from "../scripts/features/research/state.js";

const mk = (rp) => ({ id: "t", name: "T", rp, docRp: 0, docMax: 5, visible: true, thresholds: [{ id: "a", rp: 3 }, { id: "b", rp: 5 }, { id: "c", rp: 10 }],
    checks: [{ id: "c1", label: "x", maxRp: 10, rp, visible: true, options: [{ skill: "arcana", dc: 20 }] }] });
const run = (rp) => {
    const data = { ...emptyData(), topics: { t: mk(rp) } };
    return reduce(data, { type: "result", topicId: "t", checkId: "c1", actorId: "a", skill: "arcana", total: 1, degree: 0 }, { gm: true, canControl: () => true }).data?.topics?.t;
};
assert.equal(rpFloor(mk(7)), 5);
assert.equal(rpFloor(mk(2)), 0);
assert.equal(run(7)?.rp, 6);   // above a threshold: loses 1
assert.equal(run(5)?.rp, 5);   // on a threshold: nothing lost
assert.equal(run(2)?.rp, 1);   // below the first threshold: loses 1
assert.equal(run(0)?.rp, 0);
console.log("research-state ok");

// findings stay unlocked after RP is lowered by hand
{
    const ctx = { isGM: true, gm: true, canControl: () => true };
    let data = { ...emptyData(), topics: { t: mk(6) } };
    data = reduce(data, { type: "rpAdjust", topicId: "t", delta: -5 }, ctx).data;
    const t = data.topics.t;
    assert.equal(t.rp, 1);
    assert.deepEqual(t.thresholds.map((x) => x.revealed === true), [true, true, false]);
    data = reduce(data, { type: "rpReset", topicId: "t" }, ctx).data;
    assert.ok(data.topics.t.thresholds.every((x) => !x.revealed));
}
console.log("lock-in ok");
