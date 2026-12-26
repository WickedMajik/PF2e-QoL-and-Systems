/**
 * Alchemy content: ingredients, the four tiers and the numbers behind them (pure data, no Foundry globals).
 * A brew is ONE base ingredient (decides bomb or elixir and the element or effect) plus modifiers (extra effects).
 * Every ingredient exists in four tiers; the tier of the base is the tier of the result.
 */

/** Tier = index + 1. The levels follow PF2e's alchemical bombs (lesser 1, moderate 3, greater 11, major 17). */
export const TIER_LEVELS = [1, 3, 11, 17];
/** Crafting proficiency rank needed per tier (1 trained, 2 expert, 3 master) */
export const TIER_RANK = [1, 1, 2, 3];
/** Modifier slots by Crafting rank: untrained 0, trained 1, expert 2, master and legendary 3 */
export const MODIFIERS_BY_RANK = [0, 1, 2, 3, 3];
export const DIE = ["d4", "d6", "d8", "d10", "d12"];

export const CATEGORIES = ["mineral", "plant", "essence", "catalyst"];
export const ROLES = { mineral: "base", plant: "base", essence: "modifier", catalyst: "modifier" };

/** Numbers per tier, index = tier - 1 */
export const HEAL = ["1d6", "2d6+4", "5d6+12", "8d6+21"];
export const TEMP_HP = [3, 6, 15, 30];
export const WARD_BONUS = [1, 1, 2, 2];
export const SLOW = [5, 10, 10, 15];
export const BOMB_PRICE = [3, 10, 250, 2500];
export const ELIXIR_PRICE = [4, 25, 150, 1500];
export const INGREDIENT_PRICE = [1, 5, 75, 700];
export const BUFFS = {
    perception: { selector: "perception", type: "item", bonus: [1, 2, 2, 3], unit: "hours", value: 1, img: "systems/pf2e/icons/equipment/alchemical-items/alchemical-elixirs/eagle-eyes-elixir.webp" },
    speed: { selector: "land-speed", type: "status", bonus: [5, 10, 10, 15], unit: "minutes", value: 10, img: "systems/pf2e/icons/equipment/alchemical-items/alchemical-elixirs/cheetahs-elixir.webp" },
    fortitude: { selector: "fortitude", type: "item", bonus: [1, 2, 2, 3], unit: "minutes", value: 10, img: "systems/pf2e/icons/equipment/consumables/potions/barkskin-potion.webp" },
    will: { selector: "will", type: "item", bonus: [1, 2, 2, 3], unit: "minutes", value: 10, img: "icons/consumables/potions/potion-flash-open-blue.webp" },
};
export const BOMB_IMG = {
    fire: "systems/pf2e/icons/equipment/alchemical-items/alchemical-bombs/alchemists-fire.webp",
    cold: "systems/pf2e/icons/equipment/alchemical-items/alchemical-bombs/frost-vial.webp",
    electricity: "systems/pf2e/icons/equipment/alchemical-items/alchemical-bombs/bottled-lightning.webp",
    acid: "systems/pf2e/icons/equipment/alchemical-items/alchemical-bombs/acid-flask.webp",
};
export const HEAL_IMG = "systems/pf2e/icons/equipment/alchemical-items/alchemical-elixirs/elixir-of-life.webp";

const base = (def) => ({ role: "base", ...def });
const mod = (def) => ({ role: "modifier", ...def });

/**
 * Bases: `kind` is bomb, heal or buff. A bomb has an element, a die and one built-in extra (`extra`).
 * Modifiers: `effect` is what it adds, `for` the kinds it works with. Tags give resonance: a modifier that shares a
 * tag with the base costs no die step and no extra DC.
 */
export const INGREDIENTS = [
    base({ id: "embershard", name: "Embershard", img: "icons/magic/fire/projectile-embers-orange.webp", category: "mineral", tags: ["fire", "volatile"], kind: "bomb", element: "fire", die: "d8", extra: "persistent" }),
    base({ id: "frostsalt", name: "Frostsalt", img: "systems/pf2e/icons/equipment/alchemical-items/alchemical-bombs/crystal-shards.webp", category: "mineral", tags: ["cold", "dense"], kind: "bomb", element: "cold", die: "d6", extra: "slow" }),
    base({ id: "stormquartz", name: "Stormquartz", img: "icons/commodities/tech/tube-chamber-lightning.webp", category: "mineral", tags: ["shock", "bright"], kind: "bomb", element: "electricity", die: "d6", extra: "offguard" }),
    base({ id: "etchstone", name: "Etchstone", img: "icons/commodities/treasure/glass-crystal-green.webp", category: "mineral", tags: ["acid", "dense"], kind: "bomb", element: "acid", die: "d6", extra: "persistent" }),

    base({ id: "lifebloom", name: "Lifebloom", img: "icons/magic/nature/plant-sprout-hand-flower-pink.webp", category: "plant", tags: ["living", "viscous"], kind: "heal" }),
    base({ id: "hawkweed", name: "Hawkweed", img: "icons/commodities/flowers/daisies-pink.webp", category: "plant", tags: ["living", "bright"], kind: "buff", buff: "perception" }),
    base({ id: "swiftroot", name: "Swiftroot", img: "icons/magic/nature/root-vine-entangle-foot-green.webp", category: "plant", tags: ["living", "fluid"], kind: "buff", buff: "speed" }),
    base({ id: "ironbark", name: "Ironbark", img: "icons/commodities/wood/bark-grey.webp", category: "plant", tags: ["living", "dense"], kind: "buff", buff: "fortitude" }),
    base({ id: "mindleaf", name: "Mindleaf", img: "icons/magic/nature/leaf-glow-green.webp", category: "plant", tags: ["living", "spirit"], kind: "buff", buff: "will" }),

    mod({ id: "quicksilver", name: "Quicksilver Drop", img: "systems/pf2e/icons/equipment/alchemical-items/alchemical-elixirs/quicksilver-mutagen.webp", category: "catalyst", tags: ["fluid", "dense"], effect: "range", for: ["bomb"] }),
    mod({ id: "pitch-resin", name: "Pitch Resin", img: "systems/pf2e/icons/equipment/alchemical-items/alchemical-poisons/repulsion-resin.webp", category: "catalyst", tags: ["viscous"], effect: "persistent", for: ["bomb"] }),
    mod({ id: "flash-powder", name: "Flash Powder", img: "icons/commodities/materials/bowl-powder-yellow.webp", category: "catalyst", tags: ["bright", "volatile"], effect: "dazzle", for: ["bomb"] }),
    mod({ id: "thunder-grit", name: "Thunder Grit", img: "icons/commodities/materials/bowl-powder-gold.webp", category: "catalyst", tags: ["shock", "dense"], effect: "offguard", for: ["bomb"] }),
    mod({ id: "glacier-rime", name: "Glacier Rime", img: "icons/tools/laboratory/bowl-powder-purple.webp", category: "catalyst", tags: ["cold", "fluid"], effect: "slow", for: ["bomb"] }),
    mod({ id: "volatile-ash", name: "Volatile Ash", img: "icons/magic/earth/projectile-boulder-dust.webp", category: "catalyst", tags: ["volatile", "fire"], effect: "burst", for: ["bomb"] }),
    mod({ id: "wraithdust", name: "Wraithdust", img: "systems/pf2e/icons/equipment/alchemical-items/alchemical-poisons/lich-dust.webp", category: "essence", tags: ["spirit"], effect: "ghost", for: ["bomb"] }),

    mod({ id: "honey-amber", name: "Honey Amber", img: "icons/commodities/gems/gem-amber-insect-orange.webp", category: "catalyst", tags: ["viscous", "living"], effect: "linger", for: ["buff"] }),
    mod({ id: "warding-salt", name: "Warding Salt", img: "systems/pf2e/icons/equipment/consumables/other-consumables/life-salt.webp", category: "essence", tags: ["dense", "spirit"], effect: "ward", for: ["heal", "buff"] }),
    mod({ id: "troll-sweat", name: "Troll Sweat", img: "icons/skills/wounds/blood-cells-vessel-red-orange.webp", category: "essence", tags: ["living", "viscous"], effect: "vigor", for: ["heal"] }),
];

export const ingredient = (id) => INGREDIENTS.find((i) => i.id === id) ?? null;
export const tierName = (tier) => ["Lesser", "Moderate", "Greater", "Major"][tier - 1];
