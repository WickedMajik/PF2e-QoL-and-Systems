/**
 * Mod library: small extras that get attached to generated weapons and armor.
 * No flat attack, damage or AC bonuses (they would clash with runes). Everything conditional is a sheet toggle,
 * so nothing is calculated until the player switches it on.
 * Pure: no Foundry globals.
 */

const TIER_INDEX = { common: 0, uncommon: 1, rare: 2, legendary: 3 };
export const tierIndex = (tier) => TIER_INDEX[tier] ?? 0;

/**
 * Item bonuses to skills carry `fromEquipment: false`: with the Automatic Bonus Progression variant rule on, PF2e
 * silently drops every item-type bonus that comes from equipment, which made these mods do nothing.
 */

/** Item bonuses follow the usual progression by level, so they stay inside the PF2e budget */
export const maxItemBonus = (level) => (level >= 17 ? 3 : level >= 9 ? 2 : 1);
const itemBonus = (tier, level) => Math.min(maxItemBonus(level), [1, 1, 2, 3][tierIndex(tier)]);

/** A small resistance: 1 at common (2 from level 5), plus 1 per tier */
const resistance = (tier, level) => (level >= 5 ? 2 : 1) + tierIndex(tier);

/** Extra dice of an activated elemental weapon: 1d4, 1d6, 2d6, 3d6, but never more dice than the level allows */
function elementalDice(tier, level) {
    const dice = [[1, "d4"], [1, "d6"], [2, "d6"], [3, "d6"]][tierIndex(tier)];
    const cap = Math.max(1, Math.floor((level + 2) / 4));
    return { diceNumber: Math.min(dice[0], cap), dieSize: dice[1] };
}

const ELEMENTS = {
    fire: { weapon: "Emberbound", armor: "Fireward", text: "flames" },
    cold: { weapon: "Rimebound", armor: "Frostward", text: "frost" },
    electricity: { weapon: "Stormbound", armor: "Stormward", text: "lightning" },
    acid: { weapon: "Caustic", armor: "Acidward", text: "acid" },
};

const SKILLS = {
    stealth: "Silent", athletics: "Brawler's", acrobatics: "Nimble", perception: "Watchful", survival: "Wayfarer's", diplomacy: "Gracious",
};
const label = (slug) => slug.charAt(0).toUpperCase() + slug.slice(1);

/**
 * A mod definition: { id, kind: "weapon" | "armor", name, build(tier, level) => { rules, text } }
 * `rules` are PF2e rule elements, `text` is the player-facing description.
 */
function makeStarterMods() {
    const mods = [];

    for (const [type, e] of Object.entries(ELEMENTS)) {
        const option = `wm-mod-${type}-strike`;
        mods.push({
            id: `weapon-${type}`, kind: "weapon", name: e.weapon,
            build: (tier, level) => {
                const { diceNumber, dieSize } = elementalDice(tier, level);
                return {
                    rules: [
                        { key: "RollOption", option, toggleable: true, label: `${e.weapon}: ${e.text} (once per 10 minutes)` },
                        { key: "DamageDice", selector: "{item|id}-damage", predicate: [option], diceNumber, dieSize, damageType: type },
                    ],
                    text: `Once per 10 minutes, you can wreathe the weapon in ${e.text} with an Interact action. Switch on the toggle on your sheet: your Strikes with it deal an extra ${diceNumber}${dieSize} ${type} damage for 1 minute.`,
                };
            },
        });
    }

    mods.push({
        id: "weapon-spellbound", kind: "weapon", name: "Spellbound",
        build: (tier, level) => {
            const option = "wm-mod-spellbound";
            const rules = [
                { key: "RollOption", option, toggleable: true, label: "Spellbound: cast a spell last turn" },
                { key: "FlatModifier", selector: "{item|id}-attack", predicate: [option], type: "circumstance", value: 1 },
            ];
            let text = "Switch the toggle on after you cast a spell: your next Strike with this weapon gets a +1 circumstance bonus to the attack roll.";
            const bonusDamage = [0, 0, 2, 4][tierIndex(tier)];
            if (bonusDamage && level >= 5) {
                rules.push({ key: "FlatModifier", selector: "{item|id}-damage", predicate: [option], type: "circumstance", value: bonusDamage });
                text += ` It also deals +${bonusDamage} damage.`;
            }
            return { rules, text };
        },
    });

    mods.push({
        id: "weapon-glowing", kind: "weapon", name: "Lantern-lit",
        build: (tier) => {
            const option = "wm-mod-glow";
            const [bright, dim] = [[10, 20], [20, 40], [30, 60], [40, 80]][tierIndex(tier)];
            return {
                rules: [
                    { key: "RollOption", option, toggleable: true, label: "Lantern-lit: glowing" },
                    { key: "TokenLight", predicate: [option], value: { bright, dim, color: "#ffd27a", alpha: 0.4, animation: { type: "torch", speed: 2, intensity: 2 }, coloration: 1 } },
                ],
                text: `The weapon can glow on command, shedding bright light in a ${bright}-foot radius (dim light for another ${dim - bright} feet). Switch the toggle on your sheet.`,
            };
        },
    });

    mods.push({
        id: "weapon-fearsome", kind: "weapon", name: "Fearsome",
        build: (tier, level) => {
            const bonus = itemBonus(tier, level);
            return {
                rules: [{ key: "FlatModifier", selector: "intimidation", type: "item", value: bonus, fromEquipment: false }],
                text: `While you wield it, you gain a +${bonus} item bonus to Intimidation checks.`,
            };
        },
    });

    for (const [type, e] of Object.entries(ELEMENTS)) {
        mods.push({
            id: `armor-${type}`, kind: "armor", name: e.armor,
            build: (tier, level) => {
                const value = resistance(tier, level);
                return {
                    rules: [{ key: "Resistance", type, value }],
                    text: `While you wear it, you have ${type} resistance ${value}.`,
                };
            },
        });
    }

    for (const [slug, name] of Object.entries(SKILLS)) {
        mods.push({
            id: `armor-${slug}`, kind: "armor", name,
            build: (tier, level) => {
                const bonus = itemBonus(tier, level);
                return {
                    rules: [{ key: "FlatModifier", selector: slug, type: "item", value: bonus, fromEquipment: false }],
                    text: `While you wear it, you gain a +${bonus} item bonus to ${label(slug)} checks.`,
                };
            },
        });
    }
    return mods;
}

export const STARTER_MODS = makeStarterMods();

/** Mods of one kind that are not switched off */
export function availableMods(kind, disabled = [], extra = []) {
    return [...STARTER_MODS, ...extra].filter((m) => m.kind === kind && !disabled.includes(m.id));
}

/** Gold added to the base item price for one attached mod, by tier */
export const MOD_PRICE_GP = [10, 40, 150, 500];
