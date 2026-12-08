/**
 * Slot machine ("The Gilded Skull") rules. Pure: no Foundry globals, randomness comes from `rng` in [0, 1).
 * Tokens are one pool shared by the party and 1 token is 1 gp. The lucky gauge is the party's, the daily limit is shared or per character; effects belong to each character.
 */

export const SPIN_MS = 3000; // how long the eyes turn; nobody else can spin until then
export const SPIN_COST = 10;
export const SYMBOLS = ["coin", "bone", "fang", "gem", "crown", "hourglass", "eye", "flame", "skull"];
export const ANY = "?";

/**
 * In legend order: the first matching line counts. `chance` is in percent; what is left over is "nothing".
 * `lucky` marks lines whose odds double on a boosted spin.
 */
export const OUTCOMES = [
    { key: "bones3", reels: ["bone", "bone", "bone"], chance: 6, gain: 10 },
    { key: "coins3", reels: ["coin", "coin", "coin"], chance: 4.5, gain: 20, lucky: true },
    { key: "fangs3", reels: ["fang", "fang", "fang"], chance: 3, gain: 30, lucky: true },
    { key: "gems3", reels: ["gem", "gem", "gem"], chance: 1, gain: 100, lucky: true },
    { key: "jackpot", reels: ["crown", "crown", "crown"], chance: 0.3, gain: 300, lucky: true },
    { key: "loop", reels: ["hourglass", "hourglass", "hourglass"], chance: 2, free: 2 },
    { key: "gaze", reels: ["eye", "eye", "eye"], chance: 2 },
    { key: "feast", reels: ["flame", "flame", "flame"], chance: 1 },
    { key: "curse", reels: ["skull", "skull", "skull"], chance: 3, lose: 10 },
    { key: "map", reels: ["coin", "coin", "gem"], chance: 2.5, gain: 25, lucky: true },
    { key: "coins2", reels: ["coin", "coin", ANY], chance: 17, gain: 5 },
    { key: "scraps", reels: ["bone", "bone", ANY], chance: 9, gain: 3 },
    { key: "hunt", reels: ["fang", "fang", "bone"], chance: 4, gain: 15 },
    { key: "deal", reels: ["gem", "gem", "coin"], chance: 2, gain: 40, lucky: true },
    { key: "court", reels: ["crown", "crown", ANY], chance: 1, gain: 50, lucky: true },
    { key: "sand", reels: ["hourglass", "hourglass", ANY], chance: 4, free: 1 },
    { key: "omen", reels: ["eye", "eye", "flame"], chance: 2 },
];
export const outcomeByKey = (key) => OUTCOMES.find((o) => o.key === key) ?? null;
export const NOTHING_CHANCE = Math.round((100 - OUTCOMES.reduce((s, o) => s + o.chance, 0)) * 10) / 10;

/** The table of a spin: boosted spins never give nothing or a curse and double the good lines */
export function table(boosted) {
    if (!boosted) return [...OUTCOMES, { key: "nothing", chance: NOTHING_CHANCE }];
    return OUTCOMES.filter((o) => !o.lose).map((o) => ({ ...o, chance: o.chance * (o.lucky ? 2 : 1) }));
}

export function rollOutcome(boosted, rng = Math.random) {
    const rows = table(boosted);
    let roll = rng() * rows.reduce((s, o) => s + o.chance, 0);
    for (const row of rows) {
        roll -= row.chance;
        if (roll < 0) return row.key;
    }
    return rows.at(-1).key;
}

/** Does a set of three symbols (any order) match this line? */
function fits(line, reels) {
    const left = [...reels];
    const fixed = line.reels.filter((s) => s !== ANY);
    for (const s of fixed) {
        const i = left.indexOf(s);
        if (i < 0) return false;
        left.splice(i, 1);
    }
    return left.every((s) => !fixed.includes(s)); // "?" is any OTHER symbol
}

/** What three symbols are worth */
export const matchReels = (reels) => OUTCOMES.find((o) => fits(o, reels))?.key ?? "nothing";

const pick = (list, rng) => list[Math.floor(rng() * list.length) % list.length];

function shuffle(list, rng) {
    for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1)) % (i + 1);
        [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
}

/** What the three eyes show for an outcome */
export function reelsFor(key, rng = Math.random) {
    for (let tries = 0; tries < 200; tries++) {
        const line = outcomeByKey(key);
        const reels = line
            ? line.reels.map((s) => (s === ANY ? pick(SYMBOLS.filter((x) => !line.reels.includes(x)), rng) : s))
            : [pick(SYMBOLS, rng), pick(SYMBOLS, rng), pick(SYMBOLS, rng)];
        if (matchReels(reels) === key) return shuffle(reels, rng);
    }
    return ["bone", "fang", "gem"];
}

/* ---------- state ---------- */

export const STATE_VERSION = 2;
export const emptySlot = () => ({ version: STATE_VERSION, open: false, pool: 0, dayUsed: 0, gauge: 0, players: {}, spin: null });

/** Older saves (personal tokens worth about 7 gp each) start over */
export const migrate = (saved) => (saved?.version === STATE_VERSION ? { ...emptySlot(), ...saved } : emptySlot());

export const playerOf = (state, id) => ({ used: 0, free: 0, gaze: false, omen: false, ...(state.players?.[id] ?? {}) });

/** The lucky gauge is the party's: every spin by anybody fills it */
export const isLucky = (state, every) => every > 0 && ((state.gauge ?? 0) + 1) % every === 0;
export const spinsToLucky = (state, every) => (every > 0 ? every - ((state.gauge ?? 0) % every) : 0);

/** Paid spins left today: the party's shared number when `partySpins` is set, otherwise the character's own */
export function spinsLeft(state, id, { perDay = 3, partySpins = null } = {}) {
    const left = partySpins === null ? perDay - playerOf(state, id).used : partySpins - (state.dayUsed ?? 0);
    return Math.max(0, left);
}

/**
 * How the next spin would be paid.
 * @returns {{type: "lucky"|"free"|"paid", error?: "NoSpins"|"NoTokens"}}
 */
export function nextSpin(state, id, { perDay = 3, partySpins = null, luckyEvery = 15 } = {}) {
    const player = playerOf(state, id);
    if (isLucky(state, luckyEvery)) return { type: "lucky" };
    if (player.free > 0) return { type: "free" };
    if (spinsLeft(state, id, { perDay, partySpins }) < 1) return { type: "paid", error: "NoSpins" };
    if (state.pool < SPIN_COST) return { type: "paid", error: "NoTokens" };
    return { type: "paid" };
}

/**
 * One spin.
 * @param {object} state slot state (not modified)
 * @param {object} o
 * @param {string[]} o.party ids of every character (for Shared Feast)
 * @param {{id: string, name: string, img: string}[]} o.items jackpot items the GM added
 * @returns {{state?: object, spin?: object, error?: string}}
 */
export function spinSlot(state, { actorId, name = "", party = [], now = Date.now(), busyUntil = 0, perDay = 3, partySpins = null, luckyEvery = 15, items = [], isGM = false, rng = Math.random }) {
    if (!state.open && !isGM) return { error: "Closed" };
    if (now < busyUntil) return { error: "Busy" };
    const payment = nextSpin(state, actorId, { perDay, partySpins, luckyEvery });
    if (payment.error) return { error: payment.error };

    const next = structuredClone(state);
    const before = playerOf(state, actorId);
    const player = { ...before };
    const boosted = payment.type === "lucky" || player.omen;
    if (payment.type !== "lucky") player.omen = false; // a lucky spin is boosted anyway, so the Omen waits
    next.gauge = (state.gauge ?? 0) + 1;
    if (payment.type === "free") player.free -= 1;
    if (payment.type === "paid") {
        player.used += 1;
        next.dayUsed = (next.dayUsed ?? 0) + 1;
        next.pool -= SPIN_COST;
    }

    const outcome = rollOutcome(boosted, rng);
    const line = outcomeByKey(outcome);
    const prize = { tokens: line?.gain ?? 0, lost: 0, free: line?.free ?? 0, item: null, doubled: false };
    if (outcome === "jackpot" && items.length) {
        const item = pick(items, rng);
        prize.item = { id: item.id, name: item.name, img: item.img };
        prize.tokens = 0;
    }
    if (prize.tokens > 0 && player.gaze) {
        prize.tokens *= 2;
        prize.doubled = true;
        player.gaze = false;
    }
    next.pool += prize.tokens;
    if (line?.lose) {
        prize.lost = Math.min(line.lose, next.pool); // the curse only takes what there is
        next.pool -= prize.lost;
    }
    player.free += prize.free;
    if (outcome === "gaze") player.gaze = true;
    if (outcome === "omen") player.omen = true;
    next.players[actorId] = player;
    if (outcome === "feast") {
        for (const id of new Set([...party, actorId])) next.players[id] = { ...playerOf(next, id), free: playerOf(next, id).free + 1 };
    }

    next.spin = { id: `${now}-${Math.floor(rng() * 1e6)}`, actorId, name, outcome, type: payment.type, boosted, reels: reelsFor(outcome, rng), prize, before, poolBefore: state.pool };
    return { state: next, spin: next.spin };
}

/** Add (or with a negative number take away) party tokens */
export function addTokens(state, amount) {
    if (!Number.isFinite(amount)) return state;
    return { ...structuredClone(state), pool: Math.max(0, state.pool + Math.round(amount)) };
}

/** Everybody gets their paid spins back. Free spins and effects stay. */
export function newDay(state) {
    const next = structuredClone(state);
    next.dayUsed = 0;
    for (const id of Object.keys(next.players)) next.players[id].used = 0;
    return next;
}

/** How loud a result should be: picks its sound and effects */
export function resultKind(spin) {
    const { prize, outcome } = spin;
    if (outcome === "jackpot") return "jackpot";
    if (outcomeByKey(outcome)?.lose) return "curse";
    if (prize.tokens >= 40) return "big";
    if (prize.tokens > SPIN_COST) return "win";
    if (prize.tokens > 0) return "small";
    if (outcome === "feast" || outcome === "gaze" || outcome === "omen") return "magic";
    if (prize.free > 0) return "free";
    return "nothing";
}

/* ---------- the shop ---------- */

/** Is this stash item (plain data) an artifact the dig delivered? */
export function isArtifact(item, moduleId = "pf2e-tweaks") {
    const flags = item?.flags?.[moduleId];
    if (!flags?.dig || flags.document || flags.resonatorComponent) return false;
    if (flags.dig.kind) return flags.dig.kind === "artifact";
    return item.type === "treasure" && !!flags.dig.digId; // found before 0.14.0
}
