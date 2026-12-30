import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { renderMenuHtml, shortName, rowHtml } from "../scripts/settings-view.js";

// shortName drops the feature prefix
assert.equal(shortName("Dig: artifact weight"), "Artifact weight");
assert.equal(shortName("Slot: spins per day per character"), "Spins per day per character");
assert.equal(shortName("Forge (component crafting)"), "Forge (component crafting)");

// rows
const cb = rowHtml({ key: "a", label: "A", hint: "h", kind: "checkbox", value: true });
assert.match(cb, /type="checkbox"[^>]*checked/);
const num = rowHtml({ key: "n", label: "N", kind: "number", value: 5, disabled: true });
assert.match(num, /type="number"[^>]*disabled/);
const rng = rowHtml({ key: "r", label: "R", kind: "range", value: 0.6, min: 0, max: 1, step: 0.05 });
assert.match(rng, /type="range"[^>]*min="0"[^>]*max="1"[^>]*step="0.05"/);
assert.match(rng, /range-value">0.6</);
assert.match(rowHtml({ key: "x", label: "<b>", kind: "number", value: 1 }), /&lt;b&gt;/); // escaped

// a whole menu has one submit button and the sections in order
const html = renderMenuHtml({ sections: [{ title: "S1", rows: [{ key: "a", label: "A", kind: "checkbox", value: false }] }, { title: "S2", rows: [] }], saveLabel: "Save", resetLabel: "Defaults" });
assert.equal((html.match(/type="submit"/g) ?? []).length, 1);
assert.ok(html.indexOf("S1") < html.indexOf("S2"));

// every key named in a menu group is a real setting somewhere in the module
const src = readFileSync("scripts/settings.js", "utf8");
const keys = [...src.matchAll(/"((?:dig|slot|ingredients|alchemy)[A-Za-z]+)"/g)].map((m) => m[1]);
assert.ok(keys.length >= 12, "found the group keys");
const walk = (dir) => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]));
const others = walk("scripts").filter((f) => f.endsWith(".js") && !f.endsWith("settings.js") && !f.endsWith("settings-view.js")).map((f) => readFileSync(f, "utf8")).join("\n");
for (const key of new Set(keys)) assert.ok(others.includes(`"${key}"`), `setting key ${key} is registered elsewhere`);
console.log("settings-menus ok");
