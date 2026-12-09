import assert from "node:assert/strict";
import { renderResearchHtml, roman } from "../scripts/features/research/view.js";

assert.deepEqual([1, 4, 9, 14, 40, 2026].map(roman), ["I", "IV", "IX", "XIV", "XL", "MMXXVI"]);

const t = (k, d) => k + (d ? JSON.stringify(d) : "");
const topic = { id: "a", name: "The Sunken Vault", level: 5, rp: 4, visible: true, description: "Old halls.", docOpen: true, showDc: true, showLocked: true, docMax: 4, docRp: 0,
    checks: [{ id: "c1", label: "Study murals", description: "", visible: true, exhausted: false, rp: 0, maxRp: 3, options: [{ skill: "Arcana", dc: 20 }] }],
    thresholds: [{ rp: 2, title: "First clue", text: "Seals.", unlocked: true, revealed: false }, { rp: 6, title: "", text: "", unlocked: false, revealed: false }] };
const data = { topics: { a: topic, b: { ...topic, id: "b", name: "Second" } }, order: ["a", "b"] };
const base = { isGM: true, t, pub: data, full: data, topicId: "a", researchers: [{ id: "r", name: "Kyra" }], actorId: "r", modFor: () => 7, docs: [], skillNames: ["Arcana"] };

const play = renderResearchHtml({ ...base, mode: "play" });
for (const mark of ['class="wm-topic-no">I<', 'class="wm-topic-no">II<', "wm-orn", "wm-seal open", "wm-redact", "wm-folio", "wm-notes-title", "rsTab", "rsRoll"]) assert.ok(play.includes(mark), mark);
const edit = renderResearchHtml({ ...base, mode: "edit" });
assert.ok(edit.includes("data-path") && edit.includes("rsAddTopic"));
const empty = renderResearchHtml({ ...base, mode: "play", pub: { topics: {}, order: [] }, isGM: false });
assert.ok(empty.includes("EmptyPlayer"));
console.log("research view ok");
