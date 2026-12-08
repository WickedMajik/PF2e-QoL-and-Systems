/** Static tables for the Dig feature. Source: PF2e GM Core, Party Treasure by Level and DCs by level. */

/** Standard DC by level, index = level (0-25) */
export const DC_BY_LEVEL = [14, 15, 16, 18, 19, 20, 22, 23, 24, 26, 27, 28, 30, 31, 32, 34, 35, 36, 38, 39, 40, 42, 44, 46, 48, 50];

/** Total treasure value (gp) a party of 4 gets over one level */
export const TREASURE_PER_LEVEL = {
    1: 175, 2: 300, 3: 500, 4: 850, 5: 1350, 6: 2000, 7: 2900, 8: 4000, 9: 5700, 10: 8000,
    11: 11500, 12: 16500, 13: 25000, 14: 36500, 15: 54500, 16: 82500, 17: 128000, 18: 208000, 19: 355000, 20: 490000,
};

/**
 * Earn Income, GM Core table 4-2 (Earn Income, success row), in gp per day.
 * Index = task level 0-20, columns = trained, expert, master, legendary.
 */
export const EARN_INCOME = [
    [0.05, 0.05, 0.05, 0.05], [0.2, 0.2, 0.2, 0.2], [0.3, 0.3, 0.3, 0.3], [0.5, 0.5, 0.5, 0.5], [0.7, 0.8, 0.8, 0.8],
    [0.9, 1, 1, 1], [1.5, 2, 2, 2], [2, 2.5, 2.5, 2.5], [2.5, 3, 3, 3], [3, 4, 4, 4],
    [4, 5, 6, 6], [5, 6, 8, 8], [6, 8, 10, 10], [7, 10, 15, 15], [8, 15, 20, 20],
    [10, 20, 28, 28], [13, 25, 36, 40], [15, 30, 45, 55], [20, 45, 70, 90], [30, 60, 100, 130],
    [40, 75, 150, 200],
];
export const INCOME_RANKS = ["trained", "expert", "master", "legendary"];

/** How a roll turns into finds: crit failure nothing, failure one common find, success two, crit success two with better odds */
export const ITEMS_BY_DEGREE = [0, 1, 2, 2];
export const ROLL_RULES = { critTierFactor: 3, focusKindFactor: 3, focusComponentChance: 0.5 };

/** What a boosted dig (full fortune bar) changes */
export const BOOST = { equipmentWeight: 0, highTierFactor: 2, highTierCost: 4, specialChanceFactor: 1.5 };

/** Value of a roll in "units" (see valueUnit) by degree of success: crit failure, failure, success, crit success */
export const DEGREE_MULTIPLIER = [0, 0.25, 1, 2];

export const DEGREE_KEYS = ["critFail", "fail", "success", "critSuccess"];

export const FOCUS_OPTIONS = [
    { key: "none", group: null },
    { key: "artifact", group: "general" },
    { key: "document", group: "general" },
    { key: "component", group: "special" },
];

/** Location modifiers the GM can set (multipliers on draw weights, 1 = normal) */
export const LOCATION_KEYS = ["artifact", "document", "component"];

/** Equipment rarity weights. `bonus` is used by the pity bonus roll. */
export const RARITY_WEIGHTS = {
    normal: { common: 100, uncommon: 12, rare: 2 },
    bonus: { common: 100, uncommon: 60, rare: 25 },
};

/** Item types that may be drawn from the equipment compendium */
export const EQUIPMENT_TYPES = ["weapon", "armor", "shield", "consumable", "equipment", "backpack"];

/** Items with these traits are never drawn */
export const EXCLUDED_TRAITS = ["artifact", "relic", "cursed"];

/**
 * Artifact tiers. `cost` is in value units. Names are built as "<adjective> <object>".
 * Document tiers give research points.
 */
export const ARTIFACT_TIERS = [
    { key: "trinket", tokens: 1, cost: 0.5, gp: 6, weight: 50, img: "icons/svg/coins.svg" },
    { key: "relic", tokens: 3, cost: 1.5, gp: 18, weight: 30, img: "icons/svg/statue.svg" },
    { key: "treasure", tokens: 8, cost: 4, gp: 50, weight: 15, img: "icons/svg/chest.svg" },
    { key: "masterpiece", tokens: 20, cost: 12, gp: 150, weight: 4, img: "icons/svg/statue.svg" },
    { key: "legendary", tokens: 60, cost: 40, gp: 500, weight: 1, img: "icons/svg/chest.svg" },
];

export const DOCUMENT_TIERS = [
    { key: "fragment", cost: 0.4, gp: 5, weight: 55, points: 1, img: "icons/svg/book.svg" },
    { key: "scroll", cost: 1, gp: 12, weight: 30, points: 2, img: "icons/svg/book.svg" },
    { key: "codex", cost: 2.5, gp: 30, weight: 12, points: 4, img: "icons/svg/book.svg" },
    { key: "archive", cost: 6, gp: 80, weight: 3, points: 8, img: "icons/svg/book.svg" },
];

/** Generic find names carry the rarity: "Ancient Artifact (Rare)" */
export const ARTIFACT_RARITY_LABEL = { trinket: "Common", relic: "Uncommon", treasure: "Rare", masterpiece: "Epic", legendary: "Legendary" };
export const DOCUMENT_RARITY_LABEL = { fragment: "Common", scroll: "Uncommon", codex: "Rare", archive: "Epic" };

export const ARTIFACT_ADJECTIVES = [
    "Weathered", "Gilded", "Sun-bleached", "Salt-crusted", "Carved", "Cracked", "Gleaming", "Moss-covered",
    "Ornate", "Tarnished", "Etched", "Forgotten", "Veiled", "Humming", "Heavy", "Delicate",
];

export const ARTIFACT_OBJECTS = [
    "Idol", "Goblet", "Mask", "Amulet", "Tablet", "Signet", "Figurine", "Censer", "Medallion", "Urn",
    "Bracelet", "Compass", "Dagger Hilt", "Mosaic Tile", "Ritual Bowl", "Crown Fragment", "Seal", "Lantern",
];

export const DOCUMENT_SUBJECTS = [
    "Temple Ledger", "Star Chart", "Burial Rites", "Merchant Contract", "Royal Decree", "Ritual Notes",
    "Map Fragment", "Priest's Journal", "Cipher Key", "Architect's Plans", "Prayer Cycle", "Treaty",
];
