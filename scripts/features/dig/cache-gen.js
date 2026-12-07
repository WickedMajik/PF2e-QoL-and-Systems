/**
 * Cache generation: what a cache offers and the item it becomes. Touches Foundry (compendium, actors).
 * Offers are seeded by the cache id, so closing and reopening the window never changes them.
 */
import { MODULE_ID } from "../../config.js";
import { CATEGORIES, OFFERS, seededSample } from "./cache.js";
import { MOD_PRICE_GP, availableMods, tierIndex } from "./mods.js";
import { coinsToGold, goldToCoins } from "./loot.js";

const PACK = "pf2e.equipment-srd";
const FIELDS = ["system.publication", "system.category", "system.group", "system.baseItem", "system.level.value", "system.runes", "system.traits.rarity", "system.traits.value", "system.price"];
const TYPE_OF_KIND = { weapon: "weapon", armor: "armor" };

/** Plain items from the core books only: the compendium also holds attachments, vehicle parts and odd adventure items */
const PUBLICATIONS = ["Pathfinder Player Core", "Pathfinder GM Core", "Pathfinder Treasure Vault (Remastered)"];

let baseIndex = null;

/** Plain, non-magical, common base weapons and armor from the equipment compendium */
async function loadBases() {
    if (baseIndex) return baseIndex;
    const pack = game.packs.get(PACK);
    if (!pack) return (baseIndex = { weapon: [], armor: [] });
    const index = await pack.getIndex({ fields: FIELDS });
    const out = { weapon: [], armor: [] };
    const collect = (strict) => {
        out.weapon = []; out.armor = [];
        for (const e of index) {
            const kind = Object.keys(TYPE_OF_KIND).find((k) => TYPE_OF_KIND[k] === e.type);
            if (!kind) continue;
            const sys = e.system ?? {};
            if (!sys.baseItem || (sys.level?.value ?? 0) > 2 || (sys.traits?.rarity ?? "common") !== "common") continue;
            const traits = sys.traits?.value ?? [];
            if (["magical", "alchemical", "consumable"].some((tr) => traits.includes(tr)) || sys.group === "bomb") continue; // no bombs or other consumables
            if ((sys.runes?.potency ?? 0) !== 0 || (sys.runes?.property ?? []).length) continue;
            if (!CATEGORIES[kind].includes(sys.category)) continue;
            if (strict && !PUBLICATIONS.some((p) => (sys.publication?.title ?? "").startsWith(p))) continue;
            out[kind].push({ uuid: e.uuid ?? `Compendium.${PACK}.Item.${e._id}`, name: e.name, img: e.img, category: sys.category });
        }
    };
    collect(true);
    if (out.weapon.length + out.armor.length < 20) collect(false); // some other system version: do not be that strict
    for (const kind of Object.keys(out)) out[kind].sort((a, b) => a.name.localeCompare(b.name));
    return (baseIndex = out);
}

export const disabledMods = () => game.settings.get(MODULE_ID, "digDisabledMods") ?? [];

/** What the window shows for a cache, given what has been chosen so far */
export async function getOffers(cache, level, chosen = {}) {
    const bases = await loadBases();
    const rules = OFFERS[cache.tier] ?? OFFERS.common;
    const categories = CATEGORIES[cache.kind].filter((c) => bases[cache.kind].some((b) => b.category === c));
    const category = categories.includes(chosen.category) ? chosen.category : null;
    const offerBases = category
        ? seededSample(bases[cache.kind].filter((b) => b.category === category), rules.bases, `${cache.id}:base:${category}`)
        : [];
    const mods = seededSample(availableMods(cache.kind, disabledMods()), rules.mods, `${cache.id}:mods`)
        .map((m) => ({ id: m.id, name: m.name, text: m.build(cache.tier, level).text }));
    return { categories, category, bases: offerBases, mods, picks: Math.min(rules.picks, mods.length) };
}

/** Check a set of choices against the offers; returns the resolved choice or throws */
export async function resolveChoices(cache, level, choices) {
    const offers = await getOffers(cache, level, { category: choices?.category });
    if (!offers.category) throw new Error("category");
    const base = offers.bases.find((b) => b.uuid === choices.base);
    if (!base) throw new Error("base");
    const ids = [...new Set(choices.mods ?? [])];
    if (ids.length !== offers.picks || !ids.every((id) => offers.mods.some((m) => m.id === id))) throw new Error("mods");
    return { base, mods: ids };
}

/** The item source for an opened cache */
export async function buildSource(cache, level, choices, digId) {
    const { base, mods } = await resolveChoices(cache, level, choices);
    const doc = await fromUuid(base.uuid);
    if (!doc) throw new Error("missing base");
    const source = doc.toObject();
    for (const key of ["_id", "folder", "sort", "ownership"]) delete source[key];
    const defs = mods.map((id) => availableMods(cache.kind, [], []).find((m) => m.id === id)).filter(Boolean);
    const built = defs.map((m) => ({ def: m, ...m.build(cache.tier, level) }));
    const ti = tierIndex(cache.tier);

    source.name = `${defs.map((m) => m.name).join(" ")} ${source.name}`;
    source.system.rules = [...(source.system.rules ?? []), ...built.flatMap((b) => structuredClone(b.rules))];
    const notes = built.map((b) => `<p><strong>${b.def.name}.</strong> ${b.text}</p>`).join("");
    source.system.description = { ...(source.system.description ?? {}), value: `${source.system.description?.value ?? ""}<hr><h4>Dig find (${cache.tier})</h4>${notes}` };
    source.system.level = { value: Math.max(1, Math.min(level + 1, [1, 3, 6, 10][ti])) };
    const baseGp = coinsToGold(source.system.price?.value ?? {});
    source.system.price = { ...(source.system.price ?? {}), value: goldToCoins(baseGp + built.length * MOD_PRICE_GP[ti]) };
    const traits = source.system.traits ?? (source.system.traits = { value: [] });
    traits.value = [...new Set([...(traits.value ?? []), "magical"])];
    traits.rarity = ["common", "common", "uncommon", "rare"][ti];
    source.flags = { ...(source.flags ?? {}), [MODULE_ID]: { dig: { digId }, cache: { tier: cache.tier, kind: cache.kind, mods } } };
    return source;
}

/** GM client: create the item on the actor */
export async function deliver({ cache, level, digId, actorId, choices }) {
    const actor = game.actors.get(actorId);
    if (!actor) throw new Error("actor");
    const source = await buildSource(cache, level, choices, digId);
    const [item] = await actor.createEmbeddedDocuments("Item", [source]);
    return item;
}
