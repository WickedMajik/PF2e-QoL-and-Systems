/**
 * The pool of special finds: the "Dig Finds" compendium (seeded with starter artifacts and documents) plus every
 * item in the world Items folder "Dig Finds". Per-item settings (what it is, chance, one-time, on/off) live in one
 * world setting keyed by the item's uuid, so they also work for locked compendium items.
 */
import { MODULE_ID } from "../../config.js";
import { coinsToGold, normalizeFind } from "./loot.js";
import { componentById } from "../resonator/data.js";
import { SEED_ID_PREFIX, SEED_ITEMS, SEED_VERSION } from "./seed.js";

export const PACK_ID = `${MODULE_ID}.dig-finds`;
export const FOLDER_NAME = "Dig Finds";
const FOLDER_FLAG = "digFolder";
const INDEX_FIELDS = ["type", "img", "system.price", `flags.${MODULE_ID}.dig`, `flags.${MODULE_ID}.resonatorComponent`];

const setting = (key) => game.settings.get(MODULE_ID, key);

export function registerSettings() {
    game.settings.register(MODULE_ID, "digItemConfig", { scope: "world", config: false, type: Object, default: {} });
    // Resonator sets the GM has switched off for digs (players are not told which)
    game.settings.register(MODULE_ID, "digDisabledSets", { scope: "world", config: false, type: Array, default: [] });
    game.settings.register(MODULE_ID, "digFound", { scope: "world", config: false, type: Object, default: {} });
    game.settings.register(MODULE_ID, "digSeedVersion", { scope: "world", config: false, type: Number, default: 0 });
    game.settings.register(MODULE_ID, "digMaxSpecial", {
        name: "PF2E_TWEAKS.Dig.Settings.MaxSpecial.Name",
        hint: "PF2E_TWEAKS.Dig.Settings.MaxSpecial.Hint",
        scope: "world", config: true, type: Number, default: 2,
    });
}

/* -------------------------------------------- */
/*  Folder and compendium                       */
/* -------------------------------------------- */

export function findsFolder() {
    return game.folders?.find((f) => f.type === "Item" && f.getFlag(MODULE_ID, FOLDER_FLAG)) ?? null;
}

export async function ensureFolder() {
    const existing = findsFolder();
    if (existing) return existing;
    return Folder.create({ name: FOLDER_NAME, type: "Item", color: "#b5651d", flags: { [MODULE_ID]: { [FOLDER_FLAG]: true } } });
}

/** Create the starter items in the compendium (only the ones that are missing, once per seed version) */
export async function seedPack() {
    if (!game.user.isGM || setting("digSeedVersion") >= SEED_VERSION) return;
    const pack = game.packs.get(PACK_ID);
    if (!pack) {
        console.warn("PF2e WickedMajik | the Dig Finds compendium was not found; reload after installing the module");
        return;
    }
    const wasLocked = pack.locked;
    try {
        if (wasLocked) await pack.configure({ locked: false });
        const index = await pack.getIndex();
        // retire starter items from older versions (their ids start with the module prefix but are no longer seeded)
        const keep = new Set(SEED_ITEMS.map((s) => s._id));
        const old = index.filter((e) => e._id.startsWith(SEED_ID_PREFIX) && !keep.has(e._id)).map((e) => e._id);
        if (old.length) await Item.implementation.deleteDocuments(old, { pack: PACK_ID });
        const existing = new Set(index.map((e) => e._id));
        const missing = SEED_ITEMS.filter((s) => !existing.has(s._id)).map((s) => foundry.utils.deepClone(s));
        if (missing.length) await Item.implementation.createDocuments(missing, { pack: PACK_ID, keepId: true });
        await game.settings.set(MODULE_ID, "digSeedVersion", SEED_VERSION);
    } catch (error) {
        console.error("PF2e WickedMajik | could not fill the Dig Finds compendium", error);
    } finally {
        if (wasLocked) await pack.configure({ locked: true });
    }
}

/* -------------------------------------------- */
/*  Reading the pool                            */
/* -------------------------------------------- */

const priceOf = (system) => {
    const coins = system?.price?.value;
    if (!coins) return 0;
    const gp = coins.goldValue ?? coinsToGold(coins);
    return gp / (system.price.per || 1);
};

/** Raw entries from the compendium and the folder */
export async function collectEntries() {
    const entries = [];
    const pack = game.packs.get(PACK_ID);
    if (pack) {
        const index = await pack.getIndex({ fields: INDEX_FIELDS });
        for (const e of index) {
            if (e.type === "effect") continue;
            entries.push({
                uuid: e.uuid ?? `Compendium.${PACK_ID}.Item.${e._id}`, name: e.name, img: e.img, type: e.type,
                gp: priceOf(e.system), defaults: e.flags?.[MODULE_ID]?.dig ?? {}, source: "pack", component: e.flags?.[MODULE_ID]?.resonatorComponent?.cid ?? null,
            });
        }
    }
    const folder = findsFolder();
    if (folder) {
        for (const item of game.items) {
            if (!item.folder || item.type === "effect") continue;
            if (item.folder.id !== folder.id && !item.folder.ancestors?.some((a) => a.id === folder.id)) continue;
            entries.push({
                uuid: item.uuid, name: item.name, img: item.img, type: item.type,
                gp: priceOf(item.system), defaults: item.getFlag(MODULE_ID, "dig") ?? {}, source: "world", component: item.getFlag(MODULE_ID, "resonatorComponent")?.cid ?? null,
            });
        }
    }
    return entries;
}

export const getItemConfig = () => foundry.utils.deepClone(setting("digItemConfig") ?? {});
export const getFound = () => Object.keys(setting("digFound") ?? {});

/** Normalized finds: every entry combined with its saved settings */
export async function loadFinds() {
    const config = getItemConfig();
    return (await collectEntries()).map((e) => ({ ...normalizeFind(e, config[e.uuid]), set: componentById(e.component)?.set ?? null }));
}

export const getDisabledSets = () => [...(setting("digDisabledSets") ?? [])];

export async function setSetEnabled(setId, enabled) {
    if (!game.user.isGM) return;
    const off = new Set(getDisabledSets());
    if (enabled) off.delete(setId); else off.add(setId);
    await game.settings.set(MODULE_ID, "digDisabledSets", [...off]);
}

/* -------------------------------------------- */
/*  Changing settings                           */
/* -------------------------------------------- */

export async function setItemConfig(uuid, patch) {
    if (!game.user.isGM) return;
    const config = getItemConfig();
    config[uuid] = { ...(config[uuid] ?? {}), ...patch };
    await game.settings.set(MODULE_ID, "digItemConfig", config);
}

export async function markFound(uuids) {
    if (!uuids.length) return;
    const found = foundry.utils.deepClone(setting("digFound") ?? {});
    for (const uuid of uuids) found[uuid] = true;
    await game.settings.set(MODULE_ID, "digFound", found);
}

/** Forget that a one-time find was found (or all of them when no uuid is given) */
export async function resetFound(uuid) {
    if (!game.user.isGM) return;
    const found = foundry.utils.deepClone(setting("digFound") ?? {});
    if (uuid) delete found[uuid];
    else for (const key of Object.keys(found)) delete found[key];
    await game.settings.set(MODULE_ID, "digFound", found);
}

/** Copy a dropped item into the Dig Finds folder. Items already in the pool are left alone. */
export async function addDroppedItem(uuid) {
    if (!game.user.isGM) return null;
    const item = await fromUuid(uuid);
    if (!item || !(item instanceof Item.implementation)) return null;
    if (item.pack === PACK_ID) return "exists";
    const folder = await ensureFolder();
    if (item.folder && (item.folder.id === folder.id || item.folder.ancestors?.some((a) => a.id === folder.id))) return "exists";
    const source = item.toObject();
    delete source._id;
    source.folder = folder.id;
    return Item.implementation.create(source);
}
