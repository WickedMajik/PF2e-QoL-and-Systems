/** Turns the installed components into rule elements, notes, action items and set bonuses. Pure: no Foundry globals. */
import { ROMAN, TOGGLES, componentById, costLabel, setById } from "./data.js";

const FREQUENCY = { day: "once per day", turn: "once per turn", round: "once per round", PT1M: "once per minute", PT10M: "once per 10 minutes", PT1H: "once per hour" };
const frequencyText = (f) => (f ? FREQUENCY[f.per] ?? "" : "");

/** What one component does at its tier, as plain text (used by the window, the device item and the notes) */
export function describeComponent(c) {
    const def = componentById(c.cid);
    if (!def) return "";
    const tier = def.tiers[(c.rank ?? 1) - 1];
    return def.notes ? `${tier} ${def.notes}` : tier;
}

/** The set ability as text for a given number of matching pieces */
export function abilityText(set, pieces) {
    const a = set.ability;
    const parts = [];
    if (a.trigger) parts.push(`<strong>Trigger</strong> ${a.trigger}`);
    const freq = frequencyText(a.frequency);
    if (freq) parts.push(`<strong>Frequency</strong> ${freq}`);
    return { trigger: parts.map((p) => `<p>${p}</p>`).join(""), effect: a.effect(pieces) };
}

/** What a set gives at 2 and at 3 pieces (for the window's set panel) */
export function setPreview(setId) {
    const set = setById(setId);
    return [2, 3].map((pieces) => {
        const { effect } = abilityText(set, pieces);
        const extra = [set.ability.trigger ? `Trigger: ${set.ability.trigger}` : "", frequencyText(set.ability.frequency) ? `Frequency: ${frequencyText(set.ability.frequency)}.` : ""].filter(Boolean).join(" ");
        return { pieces, actions: set.ability.actions, cost: set.ability.passive ? "Passive" : costLabel(set.ability.actions), name: pieces === 2 ? set.ability.name : `${set.ability.name}+`, body: `${effect}${extra ? ` ${extra}` : ""}` };
    });
}

/** The action item for a set ability */
function abilityAction(set, pieces) {
    const { trigger, effect } = abilityText(set, pieces);
    return {
        key: set.id, set: set.id, name: set.ability.name, actions: set.ability.actions, frequency: set.ability.frequency,
        body: `<p>${effect}</p>`, description: `${trigger}<hr /><p>${effect}</p>${pieces >= 3 ? "<p><em>Improved by a third matching component.</em></p>" : ""}`,
    };
}

/** @param {{cid: string, rank: number}[]} installed components in the slots */
export function buildResonator(installed) {
    const rules = [];
    const notes = [];
    const actions = [];
    const toggles = new Map();

    for (const c of installed) {
        const def = componentById(c.cid);
        if (!def) continue;
        const tier = c.rank ?? 1;
        for (const key of def.toggles ?? []) toggles.set(key, TOGGLES[key]);
        if (def.rules) rules.push(...def.rules(tier).map((r) => structuredClone(r)));
        notes.push(`<strong>${def.name} (${ROMAN[tier]}).</strong> ${describeComponent(c)}`);
        if (def.action) {
            const a = def.action(tier);
            const parts = [a.trigger ? `<p><strong>Trigger</strong> ${a.trigger}</p><hr />` : "", `<p>${a.text}</p>`].join("");
            actions.push({ key: def.id, set: def.set, name: a.name, actions: a.actions, frequency: a.frequency ?? null, body: `<p>${a.text}</p>`, description: parts });
        }
    }
    for (const t of toggles.values()) rules.unshift({ key: "RollOption", domain: "all", option: t.option, toggleable: true, value: false, label: t.label });

    const sets = [];
    for (const set of (installed.length ? [...new Set(installed.map((c) => c.set))] : [])) {
        const pieces = Math.min(3, installed.filter((c) => c.set === set).length);
        const s = setById(set);
        const action = pieces >= 2 ? abilityAction(s, pieces) : null;
        sets.push({ id: set, name: s.name, pieces, unlocked: pieces >= 2, ability: s.ability.name, body: action?.body ?? "" });
        if (action && !s.ability.passive) actions.push(action);
    }
    return { rules, notes, actions, sets };
}

/** The description of the device itself: what is installed and the full text of every active set bonus */
export function deviceDescription({ notes, sets }) {
    const list = notes.length ? `<ul>${notes.map((n) => `<li>${n}</li>`).join("")}</ul>` : "<p><em>Nothing is installed.</em></p>";
    const active = sets.filter((s) => s.pieces >= 2).map((s) => `<h4>${s.name} set bonus: ${s.ability} (${s.pieces} pieces)</h4>${s.body}`).join("");
    return `<p>A personal device with three component slots: Lens (offense), Regulator (defense) and Core (utility). Matching components unlock a set ability at 2 pieces and improve it at 3. Components can only be changed during the daily preparations. Conditions such as "in darkness" are toggles on this item.</p><h4>Installed</h4>${list}${active ? `<h3>Set bonuses</h3>${active}` : ""}`;
}

/** Rule-text enrichers turned into plain words, for places that cannot show inline roll buttons */
export function plain(html) {
    return String(html ?? "")
        .replace(/@Damage\[([^\[\]]+)\[(\w+)\]\]/g, "$1 $2")
        .replace(/\[\[\/r ([^\]#]+?)(?: #[^\]]*)?\]\]/g, "$1");
}
