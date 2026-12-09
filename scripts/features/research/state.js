/**
 * Research subsystem (PF2e remaster, GM Core "Research"): pure state and reducer, no Foundry globals.
 *
 * A topic has research checks (each with skill/DC options and a maximum RP) and thresholds (RP needed -> information).
 * The Research activity: critical success +2 RP, success +1 RP, failure nothing, critical failure -1 RP (false discovery).
 * A check stops giving RP once its maximum is reached. Documents add RP too, up to a per-topic cap.
 */
import { degreeFor } from "../dig/loot.js";

export const emptyData = () => ({ topics: {}, order: [] });

let counter = 0;
export const newId = () => `${Date.now().toString(36)}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 5)}`;

export const emptyOption = (dc = 20) => ({ skill: "", dc });
export const emptyCheck = (dc = 20) => ({ id: newId(), label: "New check", description: "", maxRp: 5, rp: 0, visible: false, options: [emptyOption(dc)] });
export const emptyThreshold = (rp = 5) => ({ id: newId(), rp, title: "New information", text: "", revealed: false });
export const emptyTopic = (name = "New topic") => ({
    id: newId(), name, level: 1, description: "", visible: false, showDc: false, showLocked: true,
    docMax: 5, docRp: 0, rp: 0, checks: [], thresholds: [],
});

/** RP change of one Research activity by degree of success (0 crit failure .. 3 crit success) */
export const RP_BY_DEGREE = [-1, 0, 1, 2];

export const isUnlocked = (topic, threshold) => !!threshold.revealed || topic.rp >= threshold.rp;
// A false discovery never takes the topic below the last threshold it has already reached
export const rpFloor = (topic) => topic.thresholds.reduce((m, th) => (th.rp <= topic.rp ? Math.max(m, th.rp) : m), 0);
// Findings stay unlocked: every threshold the RP has reached is marked revealed, so lowering RP later never hides it again
export const lockIn = (topic) => { for (const th of topic.thresholds) if (topic.rp >= th.rp) th.revealed = true; };
export const unlockedCount = (topic) => topic.thresholds.filter((t) => isUnlocked(topic, t)).length;

const num = (v, min = 0, max = 1_000_000) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : null;
};
const str = (v, max = 4000) => String(v ?? "").slice(0, max);

const TOPIC_FIELDS = {
    name: (v) => str(v, 120) || "Topic", level: (v) => num(v, 0, 25), description: (v) => str(v), visible: Boolean, showDc: Boolean, showLocked: Boolean, docMax: (v) => num(v),
};
const CHECK_FIELDS = { label: (v) => str(v, 120), description: (v) => str(v), maxRp: (v) => num(v), visible: Boolean };
const OPTION_FIELDS = { skill: (v) => str(v, 60).trim(), dc: (v) => num(v, 0, 80) };
const THRESHOLD_FIELDS = { rp: (v) => num(v), title: (v) => str(v, 160), text: (v) => str(v), revealed: Boolean };

/** Apply a field edit from a path like "checks.1.options.0.dc". Only known fields are accepted. */
function setPath(topic, path, value) {
    const parts = String(path).split(".");
    let target, fields, field;
    if (parts.length === 1) { target = topic; fields = TOPIC_FIELDS; field = parts[0]; }
    else if (parts[0] === "checks" && parts.length === 3) { target = topic.checks[Number(parts[1])]; fields = CHECK_FIELDS; field = parts[2]; }
    else if (parts[0] === "checks" && parts[2] === "options" && parts.length === 5) { target = topic.checks[Number(parts[1])]?.options[Number(parts[3])]; fields = OPTION_FIELDS; field = parts[4]; }
    else if (parts[0] === "thresholds" && parts.length === 3) { target = topic.thresholds[Number(parts[1])]; fields = THRESHOLD_FIELDS; field = parts[2]; }
    if (!target || !fields || !Object.hasOwn(fields, field)) return false;
    const clean = fields[field](value);
    if (clean === null) return false;
    target[field] = clean;
    return true;
}

/**
 * @param {object} data {topics, order}
 * @param {{type: string}} action
 * @param {{isGM: boolean, canControl: (actorId: string) => boolean}} ctx
 * @returns {{data?: object, error?: string, outcome?: object}}
 */
export function reduce(data, action, ctx) {
    const next = structuredClone(data ?? emptyData());
    const fail = (error) => ({ error });
    const gm = ctx.isGM;
    const topic = next.topics[action.topicId];
    const gmOnly = () => (gm ? null : fail("NotGM"));

    switch (action.type) {
        case "topicAdd": {
            if (!gm) return fail("NotGM");
            const t = emptyTopic(str(action.name, 120) || undefined);
            next.topics[t.id] = t;
            next.order.push(t.id);
            return { data: next, outcome: { topicId: t.id } };
        }
        case "topicDelete": {
            if (!gm) return fail("NotGM");
            if (!topic) return fail("NoTopic");
            delete next.topics[action.topicId];
            next.order = next.order.filter((id) => id !== action.topicId);
            return { data: next };
        }
        case "topicMove": {
            if (!gm) return fail("NotGM");
            const i = next.order.indexOf(action.topicId);
            const j = i + (action.dir < 0 ? -1 : 1);
            if (i < 0 || j < 0 || j >= next.order.length) return fail("BadValue");
            [next.order[i], next.order[j]] = [next.order[j], next.order[i]];
            return { data: next };
        }
        case "set": {
            if (!gm) return fail("NotGM");
            if (!topic) return fail("NoTopic");
            if (!setPath(topic, action.path, action.value)) return fail("BadValue");
            return { data: next };
        }
        case "add": {
            if (!gm) return fail("NotGM");
            if (!topic) return fail("NoTopic");
            const dc = action.dc ?? 20;
            if (action.list === "checks") topic.checks.push(emptyCheck(dc));
            else if (action.list === "thresholds") topic.thresholds.push(emptyThreshold((topic.thresholds.at(-1)?.rp ?? 0) + 5));
            else if (action.list === "options") { const c = topic.checks[action.checkIndex]; if (!c) return fail("BadValue"); c.options.push(emptyOption(dc)); }
            else return fail("BadValue");
            return { data: next };
        }
        case "remove": {
            if (!gm) return fail("NotGM");
            if (!topic) return fail("NoTopic");
            const i = Number(action.index);
            if (action.list === "checks" && topic.checks[i]) topic.checks.splice(i, 1);
            else if (action.list === "thresholds" && topic.thresholds[i]) topic.thresholds.splice(i, 1);
            else if (action.list === "options" && topic.checks[action.checkIndex]?.options[i]) topic.checks[action.checkIndex].options.splice(i, 1);
            else return fail("BadValue");
            return { data: next };
        }
        case "rpAdjust": { // GM corrects the total by hand
            if (!gm) return fail("NotGM");
            if (!topic) return fail("NoTopic");
            const delta = num(action.delta, -1000, 1000);
            if (delta === null) return fail("BadValue");
            lockIn(topic);
            topic.rp = Math.max(0, topic.rp + delta);
            lockIn(topic);
            return { data: next };
        }
        case "rpReset": {
            if (!gm) return fail("NotGM");
            if (!topic) return fail("NoTopic");
            topic.rp = 0; topic.docRp = 0;
            for (const th of topic.thresholds) th.revealed = false;
            for (const c of topic.checks) c.rp = 0;
            return { data: next };
        }

        case "result": { // a Research roll
            if (!topic || (!gm && !topic.visible)) return fail("NoTopic");
            const check = topic.checks.find((c) => c.id === action.checkId);
            if (!check || (!gm && !check.visible)) return fail("NoCheck");
            if (!ctx.canControl(action.actorId)) return fail("NotAllowed");
            const skill = String(action.skill ?? "").trim().toLowerCase();
            const option = check.options.find((o) => o.skill.trim().toLowerCase() === skill);
            if (!option) return fail("BadSkill");
            if (!Number.isFinite(action.total)) return fail("BadValue");
            // The player's client only rolls the die; the DC may be secret, so the degree is worked out here unless the roll already had it
            const degree = Number.isInteger(action.degree) && action.degree >= 0 && action.degree <= 3 ? action.degree : degreeFor(action.total, option.dc, action.natural);
            lockIn(topic);
            const before = unlockedCount(topic);
            const delta = RP_BY_DEGREE[degree];
            let gain = 0;
            let capped = false;
            if (delta > 0) {
                gain = Math.max(0, Math.min(delta, check.maxRp - check.rp));
                capped = gain < delta;
                check.rp += gain;
                topic.rp += gain;
            } else if (delta < 0) {
                gain = -Math.max(0, Math.min(1, topic.rp - rpFloor(topic))) || 0;
                check.rp = Math.max(0, check.rp + gain);
                topic.rp += gain;
            }
            lockIn(topic);
            return { data: next, outcome: { degree, dc: option.dc, delta, gain, capped, exhausted: check.rp >= check.maxRp, total: topic.rp, newlyUnlocked: unlockedCount(topic) - before } };
        }

        case "docPoints": { // core has already checked and will consume the item
            if (!topic || (!gm && !topic.visible)) return fail("NoTopic");
            const points = num(action.points, 0, 1000);
            if (!points) return fail("BadValue");
            const left = Math.max(0, topic.docMax - topic.docRp);
            if (left <= 0) return fail("DocCap");
            lockIn(topic);
            const before = unlockedCount(topic);
            const gain = Math.min(points, left);
            topic.docRp += gain;
            topic.rp += gain;
            lockIn(topic);
            return { data: next, outcome: { gain, wasted: points - gain, total: topic.rp, newlyUnlocked: unlockedCount(topic) - before } };
        }

        default:
            return fail("UnknownAction");
    }
}

/**
 * What players get: only revealed topics, revealed checks and unlocked information. Hidden DCs, hidden checks, locked
 * thresholds and the GM's caps never leave the GM client (the full data lives in a GM-only journal).
 */
export function publicView(data) {
    const topics = {};
    const order = [];
    for (const id of data.order ?? []) {
        const t = data.topics[id];
        if (!t?.visible) continue;
        order.push(id);
        topics[id] = {
            id, name: t.name, level: t.level, description: t.description, rp: t.rp, showDc: t.showDc,
            docOpen: t.docMax > t.docRp,
            checks: t.checks.filter((c) => c.visible).map((c) => ({
                id: c.id, label: c.label, description: c.description, exhausted: c.rp >= c.maxRp,
                options: c.options.filter((o) => o.skill).map((o) => (t.showDc ? { skill: o.skill, dc: o.dc } : { skill: o.skill })),
            })),
            thresholds: t.thresholds.slice().sort((a, b) => a.rp - b.rp).flatMap((th) =>
                isUnlocked(t, th) ? [{ id: th.id, rp: th.rp, title: th.title, text: th.text, unlocked: true }]
                    : t.showLocked ? [{ id: th.id, rp: th.rp, unlocked: false }] : []),
        };
    }
    return { topics, order };
}
