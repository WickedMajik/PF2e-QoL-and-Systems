/** Forge content (pure data): molds, components, metals. Numbers come from the "Component crafting draft list". */

export const DICE = ["d4", "d6", "d8", "d10", "d12"];

/** hands: "1", "2" or "1+" (bows). bulk 0.1 = light. price is in copper. `traits` are fixed and cost no points. */
const mold = (id, name, img, category, group, baseItem, die, damageType, bulk, price, budget, maxDie, extra = {}) =>
    ({ id, name, img, category, group, family: group, baseItem, die, damageType, hands: "1", bulk, price, budget, maxDie, traits: [], range: null, reload: null, ...extra });

const ICON = "icons/weapons";
export const MOLDS = [
    mold("sword", "Sword", `${ICON}/swords/sword-guard-blue.webp`, "martial", "sword", "longsword", "d8", "slashing", 1, 100, 1, "d12"),
    mold("knife", "Knife", `${ICON}/daggers/dagger-straight-blue.webp`, "simple", "knife", "dagger", "d4", "piercing", 0.1, 20, 5, "d6"),
    mold("axe", "Axe", `${ICON}/axes/axe-battle-black.webp`, "martial", "axe", "battle-axe", "d8", "slashing", 1, 100, 1, "d12"),
    mold("hammer", "Hammer", `${ICON}/hammers/hammer-war-rounding.webp`, "martial", "hammer", "warhammer", "d8", "bludgeoning", 1, 100, 1, "d12"),
    mold("club", "Club", `${ICON}/maces/mace-flanged-steel.webp`, "simple", "club", "mace", "d6", "bludgeoning", 1, 100, 1, "d10"),
    mold("spear", "Spear", `${ICON}/polearms/spear-flared-steel.webp`, "simple", "spear", "spear", "d6", "piercing", 1, 10, 1, "d10", { traits: ["thrown-20"] }),
    mold("bow", "Bow", `${ICON}/bows/shortbow-leather.webp`, "martial", "bow", "shortbow", "d6", "piercing", 1, 300, 2, "d8", { hands: "1+", range: 60, reload: "0" }),
];

/** Slot kinds of a weapon family; `extra` can be filled twice (the overall slot limit still applies) */
export const slotsFor = (family) => (family === "bow" ? ["limbs", "string", "grip", "extra", "extra2", "enchant"] : ["head", "handle", "extra", "extra2", "enchant"]);
export const slotType = (slot) => (slot === "extra2" ? "extra" : slot);
export const SLOT_TYPES = ["head", "handle", "extra", "limbs", "string", "grip", "enchant"];

export const FAMILIES = ["sword", "knife", "axe", "hammer", "club", "spear", "bow"];
/** Other PF2e weapon groups that can be turned into a custom mold, and whose components they take */
export const GROUP_FAMILY = { sword: "sword", knife: "knife", axe: "axe", hammer: "hammer", club: "club", spear: "spear", bow: "bow", polearm: "spear", flail: "club", pick: "hammer" };

/** Filled component slots by Crafting proficiency rank (untrained cannot forge) */
export const SLOTS_BY_RANK = [0, 2, 3, 4, 4];

export const CATEGORIES = ["simple", "martial", "advanced"];

export const METALS = {
    steel: { name: "Basic", special: false },
    silver: { name: "Silver", special: true, chunk: { name: "Silver Chunk", id: "Ld8duhvwTQ5lCQmF", gp: 10 }, grades: { low: [2, 40], standard: [10, 880], high: [16, 9000] } },
    "cold-iron": { name: "Cold Iron", special: true, chunk: { name: "Cold Iron Chunk", id: "rEz9WYhlx2Pm0gKk", gp: 10 }, grades: { low: [2, 40], standard: [10, 880], high: [16, 9000] } },
    adamantine: { name: "Adamantine", special: true, chunk: { name: "Adamantine Chunk", id: "Zo5MZWVBKssVPEcv", gp: 500 }, grades: { standard: [11, 1400], high: [17, 13500] } },
    dawnsilver: { name: "Dawnsilver", special: true, chunk: { name: "Dawnsilver Chunk", id: "B0gbs7xKQc2J7AiV", gp: 500 }, grades: { standard: [11, 1400], high: [17, 13500] } },
};

/** Traits a component may add, with what each is worth when a weapon is turned into a mold */
export const TRAIT_COSTS = {
    agile: 2, reach: 2, forceful: 2, "deadly-d8": 2, "deadly-d10": 2, "deadly-d6": 1,
    finesse: 1, versatile: 1, "versatile-p": 1, "versatile-s": 1, "versatile-b": 1, "thrown-10": 1, shove: 1, disarm: 1, trip: 1, parry: 1,
    sweep: 1, backstabber: 1, backswing: 1, grapple: 1, propulsive: 1, twin: 1, "free-hand": 1, concealable: 1, nonlethal: 1,
};
export const ELEMENTS = ["fire", "cold", "electricity", "acid", "sonic"];

/** Alloy strength, unlocked at the same levels as PF2e's precious material grades. `flat` is used on a d4 weapon. */
export const ALLOY_TIERS = [
    { suffix: "", label: "lesser", size: "d4", flat: 1, level: 1 },
    { suffix: "-greater", label: "greater", size: "d6", flat: 2, level: 10 },
    { suffix: "-major", label: "major", size: "d8", flat: 3, level: 16 },
];

const MELEE = ["sword", "knife", "axe", "hammer", "club", "spear"];
const part = (id, name, img, slot, groups, cost, effects, chunks = 0) => ({ id, name, img, slot, groups, cost, chunks, effects });
const trait = (value) => ({ type: "trait", value });
const die = (value) => ({ type: "die", value });
const bulk = (value) => ({ type: "bulk", value });
const TWO = { type: "hands", value: 2 };
const C = "icons/commodities";

const SPELLS = "Compendium.pf2e.spells-srd.Item.";
const enchantment = (id, name, img, effect) => part(id, name, img, "enchant", ["*"], 0, [effect]);

export const COMPONENTS = [
    part("broad-blade", "Broad blade", `${ICON}/swords/greatsword-crossguard-silver.webp`, "head", ["sword"], 0, [TWO, die(2), bulk(1)], 1),
    part("great-head", "Great head", `${ICON}/axes/axe-double-engraved.webp`, "head", ["axe", "hammer"], 0, [TWO, die(2), bulk(1)], 1),
    part("heavy-head", "Heavy head", `${ICON}/hammers/hammer-double-steel-embossed.webp`, "head", ["axe", "hammer", "club"], 1, [die(1), bulk(1)], 1),
    part("slim-blade", "Slim blade", `${ICON}/swords/sword-guard-blue.webp`, "head", ["sword"], -1, [die(-1), trait("finesse")]),
    part("serrated-edge", "Serrated edge", `${C}/metal/fragments-steel-ring.webp`, "head", ["sword", "knife", "axe"], 2, [trait("deadly-d8")]),
    part("double-edge", "Double edge", `${ICON}/daggers/dagger-double-black.webp`, "head", ["sword", "knife", "axe", "spear"], 1, [trait("versatile")]),
    part("curved-edge", "Curved edge", `${ICON}/swords/scimitar-guard-gold.webp`, "head", ["sword", "axe"], 1, [trait("sweep")]),
    part("hooked-tip", "Hooked tip", `${ICON}/polearms/spear-hooked-broad.webp`, "head", ["sword", "axe", "spear"], 1, [trait("trip")]),
    part("crossguard", "Crossguard", `${ICON}/swords/sword-guard-steel-green.webp`, "handle", ["sword", "knife"], 1, [trait("parry")]),
    part("wooden-grip", "Wooden grip", `${C}/wood/kindling-stick-brown.webp`, "handle", MELEE, 0, [bulk(-1)]),
    part("balanced-pommel", "Balanced pommel", `${C}/metal/ingot-plain-steel.webp`, "handle", ["sword", "knife"], 2, [trait("agile")]),
    part("wrapped-grip", "Wrapped grip", `${C}/leather/leather-scraps-tan.webp`, "handle", MELEE, 1, [trait("finesse")]),
    part("long-haft", "Long haft", `${C}/wood/log-cut-cherry-brown.webp`, "handle", ["axe", "hammer", "spear"], -2, [TWO, trait("reach")]),
    part("throwing-weight", "Throwing weight", `${C}/metal/pin-cottar-steel.webp`, "extra", ["knife", "axe", "hammer", "club"], 1, [trait("thrown-10")]),
    part("wolf-teeth", "Wolf teeth", `${C}/leather/fur-white.webp`, "extra", ["sword", "knife", "axe", "spear", "club"], 1, [trait("backstabber")]),
    part("bear-sinew", "Bear sinew", `${C}/biological/organ-heart-red.webp`, "extra", ["axe", "hammer", "club"], 1, [trait("shove")]),
    part("spider-silk", "Spider silk cord", `${C}/cloth/thread-spindle-white-grey.webp`, "extra", MELEE, 1, [trait("disarm")]),
    ...["fire:ember:Ember:barstock-heated-steel", "cold:frost:Frost:ingot-hammered-silver"].flatMap((line) => {
        const [element, id, name, icon] = line.split(":");
        return ALLOY_TIERS.map((tier) => ({
            ...part(`${id}-alloy${tier.suffix}`, `${name} alloy (${tier.label})`, `${C}/metal/${icon}.webp`, "extra", MELEE, 0, [{ type: "alloy", value: element, size: tier.size }]),
            level: tier.level,
        }));
    }),
    part("lead-core", "Lead core", `${C}/metal/ingot-plain-steel.webp`, "extra", MELEE, -1, [bulk(1), { type: "block", value: "agile" }]),
    part("great-limbs", "Great limbs", `${ICON}/bows/longbow-recurve-brown.webp`, "limbs", ["bow"], 0, [TWO, die(1), bulk(1), { type: "range", value: 40 }, trait("volley-30")]),
    part("recurve-limbs", "Recurve limbs", `${ICON}/bows/shortbow-recurve-bone.webp`, "limbs", ["bow"], 1, [{ type: "range", value: 20 }]),
    part("gut-string", "Gut string", `${C}/cloth/thread-spindle-white-grey.webp`, "string", ["bow"], 2, [trait("deadly-d10")]),
    part("composite-grip", "Composite grip", `${C}/leather/leather-scraps-tan.webp`, "grip", ["bow"], 1, [trait("propulsive")]),
    // enchantments: their own slot, effects only (no points, no proficiency slot)
    enchantment("glow", "Glow", "icons/commodities/gems/gem-rough-pendeloque-blue.webp", { type: "light", value: 20 }),
    enchantment("cantrip-ignition", "Cantrip: Ignition", "icons/magic/fire/explosion-embers-evade-silhouette.webp", { type: "cantrip", value: `${SPELLS}6DfLZBl8wKIV03Iq`, name: "Ignition" }),
    enchantment("cantrip-hand", "Cantrip: Telekinetic Hand", "systems/pf2e/icons/spells/mage-hand.webp", { type: "cantrip", value: `${SPELLS}pwzdSlJgYqN7bs2w`, name: "Telekinetic Hand" }),
    enchantment("cantrip-shield", "Cantrip: Shield", "systems/pf2e/icons/spells/shield.webp", { type: "cantrip", value: `${SPELLS}TVKNbcgTee19PXZR`, name: "Shield" }),
    enchantment("wave", "Wave of force", "systems/pf2e/icons/spells/shield.webp", { type: "wave", value: "force" }),
    enchantment("returning-call", "Returning call", "systems/pf2e/icons/spells/mage-hand.webp", { type: "return" }),
];
