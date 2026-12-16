/**
 * Starter content for the "Dig Finds" compendium: one generic "Ancient Artifact (Rarity)" per artifact tier and one
 * generic "Ancient Document (Rarity)" per document tier, so a find never clashes with the place it was dug up.
 * The GM can edit, delete and add items in the compendium or in the "Dig Finds" Items folder.
 * Prices here are only for show: the real value of a tiered find is set by the dig budget when it is delivered.
 */
import { COMPONENTS, setById } from "../resonator/data.js";
import { LEVEL_SCALE } from "../resonator/helpers.js";
import { ARTIFACT_TIERS, DOCUMENT_TIERS, ARTIFACT_RARITY_LABEL, DOCUMENT_RARITY_LABEL } from "./data.js";

export const SEED_VERSION = 7;
const MODULE_ID = "pf2e-tweaks";
export const SEED_ID_PREFIX = "WMdig";

const pad = (code) => `${SEED_ID_PREFIX}${code}`.padEnd(16, "0");

const ARTIFACT_TEXT = "Something old and valuable, dug out of the ground. Scholars and collectors would pay for it.";
const DOCUMENT_TEXT = "Brittle writing from an age long gone. Studying it can add to a research topic.";

const artifact = (tier, i) => ({
    _id: pad(`A${i + 1}`),
    name: `Ancient Artifact (${ARTIFACT_RARITY_LABEL[tier.key]})`,
    type: "treasure",
    img: tier.img,
    system: { category: "art-object", quantity: 1, price: { value: { gp: Math.max(1, Math.round(tier.cost * 40)) } }, description: { value: `<p>${ARTIFACT_TEXT}</p>` }, traits: { rarity: "common", value: [] } },
    flags: { [MODULE_ID]: { dig: { mode: "artifact", tier: tier.key } } },
});

const document = (tier, i) => ({
    _id: pad(`D${i + 1}`),
    name: `Ancient Document (${DOCUMENT_RARITY_LABEL[tier.key]})`,
    type: "consumable",
    img: tier.img,
    system: { category: "other", quantity: 1, price: { value: { gp: Math.max(1, Math.round(tier.cost * 40)) } }, uses: { value: 1, max: 1 }, description: { value: `<p>${DOCUMENT_TEXT}</p>` }, traits: { rarity: "common", value: [] } },
    flags: { [MODULE_ID]: { dig: { mode: "document", tier: tier.key, points: tier.points }, document: { points: tier.points, topic: null } } },
});

/** Resonator components: one find per component, with their own weight inside the special finds. The dig rolls the tier when it delivers them. */
const component = (c, i) => ({
    _id: pad(`C${String(i + 1).padStart(2, "0")}`),
    name: `${c.name} (${setById(c.set).name} ${c.slot.charAt(0).toUpperCase() + c.slot.slice(1)})`,
    type: "treasure",
    img: setById(c.set).img,
    system: { category: "art-object", quantity: 1, price: { value: { gp: 20 } }, description: { value: `<p>${setById(c.set).name} Resonator component. It does not go into your inventory: it is added to the party's component list in the Resonator window.</p>` }, traits: { rarity: "common", value: [] } },
    flags: { [MODULE_ID]: { dig: { mode: "special", chance: 5, once: false }, resonatorComponent: { cid: c.id, rank: 1 } } },
});

/** "Elixir Metabolism" effects (Chemist Regulator), one per tier, so the GM or the player can put them on a character */
const metabolism = (_, i) => ({
    _id: pad(`E${i + 1}`),
    name: `Effect: Elixir Metabolism (${["I", "II", "III"][i]})`,
    type: "effect",
    img: "icons/svg/regen.svg",
    system: {
        description: { value: `<p>The Resonator's Elixir Metabolism turns an elixir into temporary Hit Points: ${LEVEL_SCALE.words[i]}.</p>` },
        duration: { value: 1, unit: "minutes", sustained: false, expiry: "turn-start" },
        tokenIcon: { show: true }, unidentified: false, traits: { rarity: "common", value: [] }, level: { value: 0 }, start: { value: 0, initiative: null },
        rules: [{ key: "TempHP", value: LEVEL_SCALE.formula[i] }],
    },
    flags: { [MODULE_ID]: { metabolism: true } },
});

export const SEED_ITEMS = [...ARTIFACT_TIERS.map(artifact), ...DOCUMENT_TIERS.map(document), ...COMPONENTS.map(component), ...[0, 1, 2].map(metabolism)];
