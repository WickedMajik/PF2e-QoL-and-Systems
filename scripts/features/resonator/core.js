import { MODULE_ID } from "../../config.js";
import { buildResonator, deviceDescription } from "./build.js";
import { applyUpgrade } from "./upgrade.js";
import { SLOTS, componentById, componentTitle, setById } from "./data.js";

export const t = (key, data) => (data ? game.i18n.format(`PF2E_TWEAKS.Resonator.${key}`, data) : game.i18n.localize(`PF2E_TWEAKS.Resonator.${key}`));

export const POOL_SETTING = "resonatorPool";
const SOCKET = `module.${MODULE_ID}`;
const flagOf = (item, name) => item?.flags?.[MODULE_ID]?.[name] ?? null;
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/* -------------------------------------------- */
/*  Components: plain data, not items            */
/* -------------------------------------------- */

/** A component is { id, cid, set, slot, rank }: `cid` names the definition in data.js, `rank` is its tier (1-3). The party's unused ones live in one world setting. */
export const componentName = (c) => `${setById(c.set)?.name ?? c.set} - ${componentTitle(c)}`;
export const makeComponent = ({ cid, rank = 1 }) => {
    const def = componentById(cid);
    return { id: foundry.utils.randomID(), cid, set: def.set, slot: def.slot, rank: Math.min(3, Math.max(1, rank)) };
};
const valid = (c) => c && componentById(c.cid) && SLOTS.includes(c.slot);

export const getPool = () => (game.settings.get(MODULE_ID, POOL_SETTING) ?? []).filter(valid);
const setPool = (list) => game.settings.set(MODULE_ID, POOL_SETTING, list);

/** GM client: add freshly found components to the party's list. Returns the created components. */
export async function addToPool(defs) {
    const made = defs.filter((d) => componentById(d.cid)).map(makeComponent);
    if (made.length) await setPool([...getPool(), ...made]);
    return made;
}

/* -------------------------------------------- */
/*  The device                                   */
/* -------------------------------------------- */

export const findDevice = (actor) => actor?.items.find((i) => flagOf(i, "resonator")) ?? null;
export const isUnlocked = (device) => !!flagOf(device, "resonator")?.unlocked;

/** What sits in each slot: { lens: component|null, regulator: ..., core: ... } */
export function slotted(device) {
    const slots = flagOf(device, "resonator")?.slots ?? {};
    return Object.fromEntries(SLOTS.map((s) => [s, valid(slots[s]) ? slots[s] : null]));
}

/** Every component installed in a character's device, with the wearer's name. `viewer` wins if a copied actor holds the same component. */
export function equippedComponents(viewer) {
    const actors = game.actors.filter((a) => a.type === "character")
        .sort((a, b) => (b === viewer) - (a === viewer) || !!b.hasPlayerOwner - !!a.hasPlayerOwner);
    const found = new Map();
    for (const actor of actors) {
        const device = findDevice(actor);
        if (!device) continue;
        for (const comp of Object.values(slotted(device))) {
            if (comp && !found.has(comp.id)) found.set(comp.id, { comp, actorId: actor.id, actorName: actor.name });
        }
    }
    return [...found.values()];
}

export const DEVICE_IMG = `modules/${MODULE_ID}/assets/resonator.svg`;

export function deviceSource() {
    const empty = buildResonator([]);
    return {
        name: t("DeviceName"), type: "equipment", img: DEVICE_IMG,
        system: {
            level: { value: 1 }, quantity: 1, bulk: { value: 0.1 },
            price: { value: { gp: 0 } },
            usage: { value: "worn" },
            equipped: { carryType: "worn" },
            traits: { rarity: "common", value: ["magical"] },
            description: { value: deviceDescription(empty) },
            rules: [],
        },
        flags: { [MODULE_ID]: { resonator: { slots: { lens: null, regulator: null, core: null }, unlocked: true } } },
    };
}

export async function giveDevice(actor) {
    const existing = findDevice(actor);
    if (existing) return existing;
    const [item] = await actor.createEmbeddedDocuments("Item", [deviceSource()]);
    return item;
}

const actionSource = (a) => {
    const typed = a.actions === "reaction" ? { type: "reaction", count: null } : a.actions === "free" ? { type: "free", count: null } : typeof a.actions === "number" ? { type: "action", count: a.actions } : { type: "action", count: null };
    const system = {
        actionType: { value: typed.type }, actions: { value: typed.count }, category: a.set === "adaptation" || a.set === "shadow" ? "defensive" : "offensive",
        description: { value: a.description }, traits: { rarity: "common", value: ["magical"] },
    };
    if (a.frequency) system.frequency = { value: a.frequency.max, max: a.frequency.max, per: a.frequency.per };
    if (typeof a.actions === "string" && !["reaction", "free"].includes(a.actions)) system.description.value = `<p><strong>Activity</strong> ${a.actions}</p>${a.description}`;
    return { name: a.name, type: "action", img: setById(a.set)?.img ?? "icons/svg/aura.svg", system, flags: { [MODULE_ID]: { resonatorAction: a.key } } };
};

/** Rewrite the device's rules and description and keep the set-ability actions in step with what is installed */
export async function sync(actor) {
    const device = findDevice(actor);
    if (!device) return;
    const parts = Object.values(slotted(device)).filter(Boolean);
    const built = buildResonator(parts);
    const update = { "system.rules": built.rules, "system.description.value": deviceDescription(built) };
    if (device.img !== DEVICE_IMG && (!device.img || device.img === "icons/svg/aura.svg" || device.img === "systems/pf2e/icons/default-icons/equipment.svg")) update.img = DEVICE_IMG;
    await device.update(update);

    const have = actor.items.filter((i) => flagOf(i, "resonatorAction"));
    const want = new Map(built.actions.map((a) => [a.key, a]));
    const drop = have.filter((i) => !want.has(flagOf(i, "resonatorAction"))).map((i) => i.id);
    if (drop.length) await actor.deleteEmbeddedDocuments("Item", drop);
    for (const a of want.values()) {
        const current = have.find((i) => flagOf(i, "resonatorAction") === a.key);
        if (current) await current.update({ "system.description.value": actionSource(a).system.description.value });
        else await actor.createEmbeddedDocuments("Item", [actionSource(a)]);
    }
}

/* -------------------------------------------- */
/*  Changing the device (always done by the GM client)  */
/* -------------------------------------------- */

async function writeSlots(device, slots) {
    // update() merges objects, so a slot cannot be emptied by sending null inside a merge on some versions: replace the whole flag
    await device.update({ [`flags.${MODULE_ID}.resonator.slots`]: slots });
}

/** Move a component from the party list into a slot; whatever sat there goes back to the list */
async function doInstall(actor, slot, componentId) {
    const device = findDevice(actor);
    const pool = getPool();
    const comp = pool.find((c) => c.id === componentId);
    if (!device || !comp || comp.slot !== slot) return false;
    const slots = slotted(device);
    const rest = pool.filter((c) => c.id !== componentId);
    if (slots[slot]) rest.push(slots[slot]);
    await setPool(rest);
    await writeSlots(device, { ...slots, [slot]: comp });
    await sync(actor);
    return true;
}

async function doEject(actor, slot) {
    const device = findDevice(actor);
    const slots = slotted(device);
    if (!device || !slots[slot]) return false;
    await setPool([...getPool(), slots[slot]]);
    await writeSlots(device, { ...slots, [slot]: null });
    await sync(actor);
    return true;
}

/** Feed spare components into one to raise its tier. The GM client checks everything: the player's client is not trusted. */
async function doUpgrade(actor, targetId, spareIds) {
    const next = applyUpgrade(getPool(), targetId, spareIds, actor?.level ?? 1);
    if (!next) return false;
    await setPool(next);
    return true;
}

/** Permission check for a request made by `user` */
function allowed(user, actor, device) {
    if (user.isGM) return true;
    return !!actor?.testUserPermission(user, "OWNER") && isUnlocked(device);
}

async function apply(action, user) {
    const actor = game.actors.get(action.actorId);
    const device = findDevice(actor);
    switch (action.type) {
        case "install":
            if (!allowed(user, actor, device)) return false;
            return doInstall(actor, action.slot, action.componentId);
        case "eject":
            if (!allowed(user, actor, device)) return false;
            return doEject(actor, action.slot);
        case "upgrade": // any owner of the character, no daily preparations needed: the components are in the party's bay
            if (!user.isGM && !actor?.testUserPermission(user, "OWNER")) return false;
            return doUpgrade(actor, action.targetId, action.spareIds);
        case "give": // GM only: hand out a test component
            if (!user.isGM) return false;
            return !!(await addToPool([{ cid: action.cid, rank: action.rank }])).length;
        default:
            return false;
    }
}

export function registerSocket() {
    game.socket.on(SOCKET, (message) => {
        if (message?.type !== "resonator" || !game.user.isActiveGM) return;
        const user = game.users.get(message.userId);
        if (user) apply(message.action, user).catch((e) => console.error("PF2e WickedMajik | Resonator request", e));
    });
}

/** Anyone can call this: the GM applies directly, others ask the active GM. Returns false when it cannot be done. */
export async function request(action) {
    if (game.user.isActiveGM) return apply(action, game.user);
    if (!game.users.activeGM) {
        ui.notifications.warn(t("NoGM"));
        return false;
    }
    game.socket.emit(SOCKET, { type: "resonator", userId: game.user.id, action });
    return true;
}

export async function setUnlocked(actor, unlocked) {
    const device = findDevice(actor);
    if (device) await device.update({ [`flags.${MODULE_ID}.resonator.unlocked`]: !!unlocked });
}

/** After the daily preparations: components can be changed again */
export async function onRest(actor) {
    if (!actor?.isOwner || !findDevice(actor)) return;
    await setUnlocked(actor, true);
    await sync(actor); // the character may have levelled up since
}

/* -------------------------------------------- */
/*  Clearing out the test sets (0.8.x and 0.9.x)  */
/* -------------------------------------------- */

/** Old component items (treasure with the old flag) are deleted, and every device is rebuilt from what is really installed */
export async function cleanup() {
    if (!game.user.isActiveGM) return;
    for (const actor of game.actors) {
        const old = actor.items.filter((i) => flagOf(i, "resonatorComponent"));
        if (old.length) await actor.deleteEmbeddedDocuments("Item", old.map((i) => i.id));
        const device = findDevice(actor);
        if (!device) continue;
        const slots = slotted(device);
        const raw = flagOf(device, "resonator")?.slots ?? {};
        const stale = SLOTS.some((s) => raw[s] && !slots[s]);
        if (stale) await writeSlots(device, slots);
        if (stale || old.length || actor.items.some((i) => flagOf(i, "resonatorAction") && !componentById(flagOf(i, "resonatorAction")) && !setById(flagOf(i, "resonatorAction")))) await sync(actor);
    }
}
