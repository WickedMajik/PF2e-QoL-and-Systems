/** Slot machine ("The Gilded Skull") rules. Pure: no Foundry globals, randomness comes from `rng` in [0, 1). */

export const SPIN_MS = 3000; // how long the eyes turn; nobody else can spin until then
export const SYMBOLS = ["coin", "token", "gem", "bone"];

/** Chance of every outcome. The lucky spin always wins and has better jackpot odds. */
export const ODDS = {
    normal: { nothing: 0.47, gold2: 0.28, gold3: 0.09, token2: 0.11, token3: 0.04, jackpot: 0.01 },
    lucky: { nothing: 0, gold2: 0.40, gold3: 0.30, token2: 0.12, token3: 0.12, jackpot: 0.06 },
};
export const TOKEN_PRIZE = { token2: 2, token3: 4 };
/** Gold prizes relative to each other; the actual gp follows from the GM's "average gold per token" */
export const GOLD_SHARE = { gold2: 1, gold3: 2.5, jackpot: 10 };

export const emptySlot = () => ({ open: false, wallets: {}, spin: null });

export const walletOf = (state, actorId) => ({ tokens: 0, spins: 0, ...(state.wallets?.[actorId] ?? {}) });

/** Is the next spin of this wallet the lucky one? */
export const isLucky = (wallet, every) => every > 0 && (wallet.spins + 1) % every === 0;

/** Spins left until (and including) the lucky one */
export const spinsToLucky = (wallet, every) => (every > 0 ? every - (wallet.spins % every) : 0);

/**
 * gp of each gold prize so that one token is worth `perToken` gp on average, counting losing spins,
 * lucky spins and the extra spins that won tokens buy.
 */
export function goldPrizes(perToken, every = 10) {
    const luckyShare = every > 0 ? 1 / every : 0;
    const mix = (key) => ODDS.normal[key] * (1 - luckyShare) + ODDS.lucky[key] * luckyShare;
    const tokensBack = Object.entries(TOKEN_PRIZE).reduce((s, [key, n]) => s + mix(key) * n, 0);
    const shares = Object.entries(GOLD_SHARE).reduce((s, [key, n]) => s + mix(key) * n, 0);
    const unit = (Math.max(0, perToken) * Math.max(0, 1 - tokensBack)) / shares;
    return Object.fromEntries(Object.entries(GOLD_SHARE).map(([key, n]) => [key, Math.round(unit * n * 10) / 10]));
}

export function rollOutcome(lucky, rng = Math.random) {
    let roll = rng();
    for (const [key, chance] of Object.entries(ODDS[lucky ? "lucky" : "normal"])) {
        roll -= chance;
        if (roll < 0) return key;
    }
    return lucky ? "gold2" : "nothing";
}

const pick = (list, rng) => list[Math.floor(rng() * list.length) % list.length];

/** What the three eyes show for an outcome */
export function reelsFor(outcome, rng = Math.random) {
    if (outcome === "jackpot") return ["gem", "gem", "gem"];
    const symbol = outcome.startsWith("gold") ? "coin" : "token";
    if (outcome === "gold3" || outcome === "token3") return [symbol, symbol, symbol];
    if (outcome === "gold2" || outcome === "token2") {
        const reels = [symbol, symbol, symbol];
        reels[Math.floor(rng() * 3) % 3] = pick(SYMBOLS.filter((s) => s !== symbol), rng);
        return reels;
    }
    const left = [...SYMBOLS]; // nothing: three different symbols
    return [0, 1, 2].map(() => left.splice(Math.floor(rng() * left.length) % left.length, 1)[0]);
}

/**
 * One spin of one token.
 * @param {object} state slot state (not modified)
 * @param {object} o
 * @param {{id: string, name: string, img: string, once: boolean}[]} o.items jackpot items the GM added
 * @returns {{state?: object, spin?: object, error?: string}}
 */
export function spinSlot(state, { actorId, name = "", now = Date.now(), busyUntil = 0, perToken = 7, luckyEvery = 10, items = [], isGM = false, rng = Math.random }) {
    if (!state.open && !isGM) return { error: "Closed" };
    if (now < busyUntil) return { error: "Busy" };
    const before = walletOf(state, actorId);
    if (before.tokens < 1) return { error: "NoTokens" };

    const lucky = isLucky(before, luckyEvery);
    const outcome = rollOutcome(lucky, rng);
    const prize = { gold: 0, tokens: TOKEN_PRIZE[outcome] ?? 0, item: null };
    if (outcome === "jackpot" && items.length) {
        const item = pick(items, rng);
        prize.item = { id: item.id, name: item.name, img: item.img };
    } else if (outcome in GOLD_SHARE) prize.gold = goldPrizes(perToken, luckyEvery)[outcome];

    const spin = { id: `${now}-${Math.floor(rng() * 1e6)}`, actorId, name, outcome, lucky, reels: reelsFor(outcome, rng), prize, before };
    const next = structuredClone(state);
    next.wallets[actorId] = { tokens: before.tokens - 1 + prize.tokens, spins: before.spins + 1 };
    next.spin = spin;
    return { state: next, spin };
}

/** Add (or with a negative number take away) tokens. `grants` is {actorId: amount}. */
export function addTokens(state, grants) {
    const next = structuredClone(state);
    for (const [actorId, amount] of Object.entries(grants)) {
        if (!Number.isFinite(amount)) continue;
        const wallet = walletOf(next, actorId);
        wallet.tokens = Math.max(0, wallet.tokens + Math.round(amount));
        next.wallets[actorId] = wallet;
    }
    return next;
}
