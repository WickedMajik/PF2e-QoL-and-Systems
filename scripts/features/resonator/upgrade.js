/**
 * Raising a component's tier by feeding it spares. Pure: no Foundry globals.
 * Spend UPGRADE_COST other components of the same tier (any set, any slot) from the party's bay to raise one
 * component by one tier. A tier opens only when the character's level reaches it (tiers: 1-7, 8-14, 15+).
 */
import { tierForLevel } from "./data.js";

export const UPGRADE_COST = 3;
/** The level at which each tier opens for upgrades */
export const TIER_LEVEL = { 1: 1, 2: 8, 3: 15 };

/** Other components in the bay that could be fed into `target` */
export const spareCandidates = (pool, target) => pool.filter((c) => c.id !== target.id && c.rank === target.rank);

/** What the player may do with `target`: status is "ok", "max" (already tier III), "level" (tier not open yet), "spares" (not enough of them) */
export function upgradeInfo(target, pool, level) {
    if (!target) return { status: "none" };
    if (target.rank >= 3) return { status: "max" };
    const next = target.rank + 1;
    if (tierForLevel(level ?? 1) < next) return { status: "level", next, level: TIER_LEVEL[next] };
    const spares = spareCandidates(pool, target);
    if (spares.length < UPGRADE_COST) return { status: "spares", next, have: spares.length, need: UPGRADE_COST };
    return { status: "ok", next, spares };
}

/** The bay after the upgrade, or null when the request is not valid (the GM client uses this, so it must not trust the player) */
export function applyUpgrade(pool, targetId, spareIds, level) {
    const target = pool.find((c) => c.id === targetId);
    const ids = [...new Set(spareIds ?? [])];
    if (!target || ids.length !== UPGRADE_COST || ids.includes(targetId)) return null;
    const info = upgradeInfo(target, pool, level);
    if (info.status !== "ok" || !ids.every((id) => info.spares.some((c) => c.id === id))) return null;
    return pool.filter((c) => !ids.includes(c.id)).map((c) => (c.id === targetId ? { ...c, rank: target.rank + 1 } : c));
}
