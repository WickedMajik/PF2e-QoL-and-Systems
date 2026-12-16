import assert from "node:assert/strict";
import { SETS, COMPONENTS } from "../scripts/features/resonator/data.js";
import { guidePages } from "../scripts/features/resonator/guide-pages.js";

const pages = guidePages();
assert.equal(pages.length, SETS.length + 1);
assert.equal(new Set(pages.map((p) => p.name)).size, pages.length, "unique page names");
for (const set of SETS) {
    const page = pages.find((p) => p.name === `${set.name} set`);
    assert.ok(page, `${set.id} page`);
    for (const c of COMPONENTS.filter((x) => x.set === set.id)) assert.ok(page.html.includes(c.name), `${c.name} listed`);
    assert.ok(page.html.includes("3 pieces"), `${set.id} shows the 3 piece bonus`);
}
assert.ok(!pages.some((p) => /undefined|NaN/.test(p.html)));
console.log("resonator guide tests passed");
