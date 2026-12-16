/**
 * The Chemist set's brewing: once per day the character makes one basic alchemical item that does not last.
 * Pure rules (no Foundry globals): the item lists, and when a brewed item expires.
 * The items come from the PF2e equipment compendium by id, so the list does not depend on how an item is named.
 */
export const BREW_PACK = "pf2e.equipment-srd";

/** Two Chemist pieces: level 1 items. Three pieces: the next tier of the same items. */
export const BREW_ITEMS = {
    2: [
        { key: "elixir-of-life", name: "Elixir of Life (Minor)", id: "hDLbR56Id2OtU318" },
        { key: "antidote", name: "Antidote (Lesser)", id: "ktjFOp3U0wQD9t0Z" },
        { key: "antiplague", name: "Antiplague (Lesser)", id: "UqinuuCWePTYGhVO" },
        { key: "alchemists-fire", name: "Alchemist's Fire (Lesser)", id: "yd3kEK21YknZLlcT" },
        { key: "acid-flask", name: "Acid Flask (Lesser)", id: "M1k5QQc1qQLxzyCK" },
        { key: "bottled-lightning", name: "Bottled Lightning (Lesser)", id: "AFR01HVd7DcZvkpP" },
        { key: "frost-vial", name: "Frost Vial (Lesser)", id: "EpxmUtLpCkE8R6KJ" },
        { key: "smoke-ball", name: "Smoke Ball (Lesser)", id: "MoBlVd36uD9xVvZC" },
    ],
    3: [
        { key: "elixir-of-life", name: "Elixir of Life (Lesser)", id: "TZUskLT7yvP7N2co" },
        { key: "antidote", name: "Antidote (Moderate)", id: "AJ1dC7EtTIfBey0M" },
        { key: "antiplague", name: "Antiplague (Moderate)", id: "biRbqKo2C97XLfQ0" },
        { key: "alchemists-fire", name: "Alchemist's Fire (Moderate)", id: "gWr4q4HiyGhETA8H" },
        { key: "acid-flask", name: "Acid Flask (Moderate)", id: "SgtqZxt26BdjUmEB" },
        { key: "bottled-lightning", name: "Bottled Lightning (Moderate)", id: "97QyNEOAyYLdGaYc" },
        { key: "frost-vial", name: "Frost Vial (Moderate)", id: "nVvH1ZcM7OwIVIs8" },
        { key: "smoke-ball", name: "Smoke Ball (Greater)", id: "ehss8yPTXxiUdVlJ" },
    ],
};

/** The items a character can brew with this many matching Chemist components in the device */
export const brewChoices = (pieces) => (pieces >= 3 ? BREW_ITEMS[3] : pieces >= 2 ? BREW_ITEMS[2] : []);

/** Outside combat a brewed item lasts this long, in real time (game time often does not move) */
export const BREW_LIFETIME_MS = 60_000;

/**
 * When a brewed item runs out.
 * In combat it lasts until the start of the owner's next turn; outside combat for a minute.
 * @param {{now: number, combat?: {id: string, round: number}|null, ownTurn?: number}} a `ownTurn` is the owner's place in the turn order
 */
export function expiryFor({ now, combat = null, ownTurn = null }) {
    if (combat && ownTurn !== null && ownTurn >= 0) return { at: now + BREW_LIFETIME_MS, combat: { id: combat.id, round: combat.round, turn: ownTurn } };
    return { at: now + BREW_LIFETIME_MS, combat: null };
}

/**
 * Has the item run out? `state` is the current moment: `{ now, combat: {id, round, turn}|null }`.
 * A combat brew ends when the owner's turn comes round again, or when that combat is over.
 */
export function isExpired(expiry, state) {
    if (!expiry) return false;
    if (expiry.combat) {
        const c = state.combat;
        if (!c || c.id !== expiry.combat.id) return true;
        const due = expiry.combat.round + 1;
        return c.round > due || (c.round === due && c.turn >= expiry.combat.turn);
    }
    return state.now >= expiry.at;
}
