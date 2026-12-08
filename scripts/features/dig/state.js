/**
 * Dig session state and its reducer. Pure: no Foundry globals.
 * The GM client is the only one that applies actions; everybody else sends them over the socket.
 */
import { FOCUS_OPTIONS } from "./data.js";

export const emptyState = () => ({
    phase: "idle", // idle | rolling | review | revealed
    digId: null,
    level: 1,
    baseDc: 15,
    focusBonus: 2,
    unit: 0, // gp one plain success is worth in this dig
    equipMult: 1, // multiplier for the budget of an equipment hunt
    location: { name: "", mods: {} },
    participants: {},
    tokens: false, // artifact finds are slot machine tokens in this dig
    boosted: false, // the fortune bar was full when the dig started: better odds for this dig
    results: null,
    opened: [], // indices of the cards players have opened (shared, so everybody sees the same reveal)
});

const FOCUS_KEYS = FOCUS_OPTIONS.map((f) => f.key);
const num = (v) => typeof v === "number" && Number.isFinite(v);

/**
 * @param {object} state current state (not modified)
 * @param {{type: string}} action
 * @param {{isGM: boolean, canControl: (actorId: string) => boolean}} ctx who is asking
 * @returns {{state?: object, error?: string}}
 */
export function reduce(state, action, ctx) {
    const next = structuredClone(state ?? emptyState());
    const fail = (error) => ({ error });
    const gmOnly = () => (ctx.isGM ? null : fail("NotGM"));
    const participant = () => next.participants[action.actorId];

    switch (action.type) {
        case "start": {
            const denied = gmOnly();
            if (denied) return denied;
            if (next.phase === "rolling" || next.phase === "review") return fail("DigRunning");
            if (!action.members?.length) return fail("NoMembers");
            const fresh = emptyState();
            fresh.phase = "rolling";
            fresh.digId = action.digId ?? String(Date.now());
            fresh.level = Math.max(0, Math.round(action.level ?? 1));
            fresh.baseDc = Math.round(action.baseDc ?? 15);
            fresh.focusBonus = Math.round(action.focusBonus ?? 2);
            fresh.location = { name: String(action.location?.name ?? "").slice(0, 80), mods: { ...(action.location?.mods ?? {}) } };
            for (const m of action.members) {
                fresh.participants[m.id] = { id: m.id, name: m.name, img: m.img ?? "", status: "pending", skill: null, skillLabel: "", mode: "normal", focus: "none" };
            }
            fresh.tokens = !!action.tokens;
            fresh.boosted = !fresh.tokens && !!action.pityFull;
            return { state: fresh };
        }

        case "choose": {
            if (next.phase !== "rolling") return fail("NotRolling");
            const p = participant();
            if (!p || p.status !== "pending") return fail("BadParticipant");
            if (!ctx.canControl(p.id)) return fail("NotAllowed");
            if (action.skill !== undefined) { p.skill = action.skill || null; p.skillLabel = String(action.skillLabel ?? ""); }
                        if (action.focus !== undefined) { if (!FOCUS_KEYS.includes(action.focus)) return fail("BadValue"); p.focus = action.focus; }
            return { state: next };
        }

        case "roll": {
            if (next.phase !== "rolling") return fail("NotRolling");
            const p = participant();
            if (!p || p.status !== "pending") return fail("BadParticipant");
            if (!ctx.canControl(p.id)) return fail("NotAllowed");
            if (!num(action.total) || !Number.isInteger(action.degree) || action.degree < 0 || action.degree > 3) return fail("BadValue");
            Object.assign(p, { status: "rolled", total: action.total, degree: action.degree, dc: action.dc ?? null, skill: action.skill ?? p.skill, skillLabel: action.skillLabel ?? p.skillLabel, rank: Number.isInteger(action.rank) ? Math.min(4, Math.max(0, action.rank)) : 0 });
            return { state: next };
        }

        case "skip": {
            if (next.phase !== "rolling") return fail("NotRolling");
            const p = participant();
            if (!p || p.status !== "pending") return fail("BadParticipant");
            if (!ctx.canControl(p.id)) return fail("NotAllowed");
            p.status = "skipped";
            return { state: next };
        }

        case "reset": { // GM puts a participant back to pending (misclick, rerolls)
            const denied = gmOnly();
            if (denied) return denied;
            if (next.phase !== "rolling") return fail("NotRolling");
            const p = participant();
            if (!p) return fail("BadParticipant");
            Object.assign(p, { status: "pending" });
            delete p.total; delete p.degree; delete p.dc;
            return { state: next };
        }

        case "setResults": {
            const denied = gmOnly();
            if (denied) return denied;
            if (!["rolling", "review"].includes(next.phase)) return fail("NotRolling");
            // anybody who has not rolled counts as skipped
            for (const p of Object.values(next.participants)) if (p.status === "pending") p.status = "skipped";
            next.results = action.results;
            next.phase = "review";
            return { state: next };
        }

        case "reveal": { // GM shows the finds to the players (cards still face-down)
            const denied = gmOnly();
            if (denied) return denied;
            if (next.phase !== "review" || !next.results) return fail("NotReview");
            next.phase = "revealed";
            next.opened = [];
            return { state: next };
        }

        case "open":
        case "openAll": { // anybody can turn the cards
            if (next.phase !== "revealed" || !next.results) return fail("NotRevealed");
            const total = next.results.items?.length ?? 0;
            if (action.type === "openAll") next.opened = Array.from({ length: total }, (_, i) => i);
            else {
                if (!Number.isInteger(action.index) || action.index < 0 || action.index >= total) return fail("BadValue");
                if (!next.opened.includes(action.index)) next.opened.push(action.index);
            }
            return { state: next };
        }

        case "openCache": { // a player opens one of their caches (the GM client then builds the item)
            if (next.phase !== "revealed" || !next.results?.caches) return fail("NotRevealed");
            const cache = next.results.caches[action.actorId]?.find((c) => c.id === action.cacheId);
            if (!cache || cache.opened) return fail("BadValue");
            if (!ctx.canControl(action.actorId)) return fail("NotAllowed");
            cache.opened = true;
            cache.choices = action.choices ?? {};
            return { state: next };
        }

        case "cacheOpened": { // GM client: remember what the cache turned into (or put it back if it failed)
            const denied = gmOnly();
            if (denied) return denied;
            const cache = next.results?.caches?.[action.actorId]?.find((c) => c.id === action.cacheId);
            if (!cache) return fail("BadValue");
            if (action.failed) { cache.opened = false; delete cache.choices; }
            else cache.item = { name: String(action.name ?? ""), img: String(action.img ?? ""), uuid: String(action.uuid ?? "") };
            return { state: next };
        }

        case "accept": { // GM sends the (revealed) finds to the party stash
            const denied = gmOnly();
            if (denied) return denied;
            if (next.phase !== "revealed" || !next.results || next.results.delivered) return fail("NotRevealed");
            next.results.delivered = action.delivered ?? { count: 0 };
            return { state: next };
        }

        case "cancel":
        case "close": {
            const denied = gmOnly();
            if (denied) return denied;
            return { state: emptyState() };
        }

        default:
            return fail("UnknownAction");
    }
}

/** Everybody rolled or skipped */
export function allDone(state) {
    const all = Object.values(state.participants);
    return all.length > 0 && all.every((p) => p.status !== "pending");
}

/** Caches nobody has opened yet */
export function unopenedCaches(state) {
    return Object.values(state.results?.caches ?? {}).flat().filter((c) => !c.opened).length;
}
