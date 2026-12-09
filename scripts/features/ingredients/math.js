/** Pure maths for Ingredients (no Foundry globals). 1 batch = 1 silver = 10 copper. */
import { EARN_INCOME, INCOME_RANKS } from "../dig/data.js";

export const COPPER_PER_BATCH = 10;

/** Copper value of a coin object {pp, gp, sp, cp} */
export const coinsToCopper = (c = {}) => (c.pp ?? 0) * 1000 + (c.gp ?? 0) * 100 + (c.sp ?? 0) * 10 + (c.cp ?? 0);

/** Batches needed to pay an amount of copper (rounded up, never below 1 for a non-zero cost) */
export const copperToBatches = (copper) => (copper > 0 ? Math.ceil(copper / COPPER_PER_BATCH - 1e-9) : 0);

/** Earn Income gp for a degree of success (0 crit failure, 1 failure, 2 success, 3 crit success). Crit success uses task level + 1, failure uses level 0. */
export function incomeGold({ level, rank = "trained", degree }) {
    const col = Math.max(0, INCOME_RANKS.indexOf(rank));
    const row = (n) => EARN_INCOME[Math.min(20, Math.max(0, Math.round(n)))][col];
    if (degree >= 3) return row(level + 1);
    if (degree === 2) return row(level);
    if (degree === 1) return row(0);
    return 0;
}

/** Batches gathered: earned silver (rounded up) times the multiplier */
export function gatherBatches({ level, rank, degree, multiplier = 2 }) {
    const gold = incomeGold({ level, rank, degree });
    if (gold <= 0) return 0;
    const silver = Math.ceil(gold * 10 - 1e-9);
    return Math.ceil(silver * multiplier - 1e-9);
}

export const clampPool = (n, max = 9999) => Math.min(Math.max(0, Math.floor(Number(n) || 0)), Math.max(0, max));

/** Result of spending from a pool: { ok, pool } (nothing is taken when there is not enough) */
export function spend(pool, cost) {
    if (cost > pool) return { ok: false, pool };
    return { ok: true, pool: pool - cost };
}
