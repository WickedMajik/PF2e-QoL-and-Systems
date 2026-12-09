/**
 * Jackpot prizes. Pure: no Foundry globals. A prize is
 * {id, title, once, items: [{id, name, img, qty, source}]}: one item or a bundle of several, each with an amount.
 */

export const MAX_QTY = 999;
/** These are handed out one by one, so each copy can be equipped on its own */
const SINGLE_TYPES = ["weapon", "armor", "shield", "backpack"];
const MAX_COPIES = 20;

export const cleanQty = (value) => Math.min(MAX_QTY, Math.max(1, Math.round(Number(value)) || 1));

export const MAX_REEL_PRIZES = 4;
export const CHANCE_PRESETS = [["Common", 3], ["Uncommon", 1.5], ["Rare", 0.5], ["Legendary", 0.2]];
export const cleanChance = (value) => Math.min(10, Math.max(0.05, Math.round((Number(value) || 1) * 100) / 100));

/** Saved entries from before 0.17.0 held exactly one item; from 0.18.0 a prize can sit on the reels */
export function normalizePrize(entry) {
    const base = Array.isArray(entry.items)
        ? entry
        : { id: entry.id, title: "", once: entry.once, items: [{ id: entry.id, name: entry.name, img: entry.img, qty: cleanQty(entry.source?.system?.quantity), source: entry.source }] };
    if (base === entry && "reel" in base && "chance" in base && "hidden" in base) return base;
    return { reel: false, chance: 1, hidden: false, ...base };
}

/** "Healing Potion ×10, Longsword ×2", after the bundle's title when it has one */
export function prizeName(prize) {
    const contents = prize.items.map((i) => (i.qty > 1 ? `${i.name} ×${i.qty}` : i.name)).join(", ");
    return prize.title ? `${prize.title} (${contents})` : contents;
}

/** Put an item into a prize; the same item again just raises its amount */
export function addToPrize(prize, item) {
    const same = prize.items.find((i) => i.source?.name === item.source?.name && JSON.stringify(i.source?.system) === JSON.stringify(item.source?.system));
    const items = same
        ? prize.items.map((i) => (i === same ? { ...i, qty: cleanQty(i.qty + item.qty) } : i))
        : [...prize.items, item];
    return { ...prize, items };
}

/** The item data to create on the winner's character */
export function sourcesFor(prize) {
    return prize.items.flatMap((item) => {
        const make = (quantity) => {
            const source = structuredClone(item.source);
            if (source.system && "quantity" in source.system) source.system.quantity = quantity;
            if (source.system && "containerId" in source.system) source.system.containerId = null;
            return source;
        };
        const countable = item.source.system && "quantity" in item.source.system;
        if (!countable || (SINGLE_TYPES.includes(item.source.type) && item.qty <= MAX_COPIES)) {
            return Array.from({ length: Math.min(item.qty, MAX_COPIES) }, () => make(1));
        }
        return [make(item.qty)];
    });
}

/** Prizes with their own icon on the reels (at most MAX_REEL_PRIZES), as the slot rules need them */
export const reelPrizes = (prizes) => prizes.filter((p) => p.reel).slice(0, MAX_REEL_PRIZES)
    .map((p) => ({ id: p.id, name: prizeName(p), img: p.items[0]?.img ?? "", chance: p.chance, hidden: !!p.hidden }));

/** Prizes the crown jackpot draws from: the ones that are not on the reels */
export const crownPrizes = (prizes) => prizes.filter((p) => !p.reel);
