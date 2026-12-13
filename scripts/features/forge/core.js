/**
 * Forge actions. A player only ever changes their own character (items, coins, chunks), so no socket is needed;
 * custom components and molds are world settings only the GM writes.
 */
import { MODULE_ID } from "../../config.js";
import { levelDC } from "../dig/loot.js";
import { COMPONENTS, METALS, MOLDS } from "./data.js";
import { compute, cost, craftDC, spending, validate, weaponSource, withCategory } from "./rules.js";

export const t = (key, data) => (data ? game.i18n.format(`PF2E_TWEAKS.Forge.${key}`, data) : game.i18n.localize(`PF2E_TWEAKS.Forge.${key}`));
export const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));

export const S = { enabled: "forgeEnabled", components: "forgeComponents", molds: "forgeMolds" };
export const enabled = () => game.settings.get(MODULE_ID, S.enabled);

export const customComponents = () => game.settings.get(MODULE_ID, S.components) ?? [];
export const customMolds = () => game.settings.get(MODULE_ID, S.molds) ?? [];
export const allComponents = () => [...COMPONENTS, ...customComponents()];
export const allMolds = () => [...MOLDS, ...customMolds()];

export const coinText = (copper) => {
    const parts = [[Math.floor(copper / 100), "gp"], [Math.floor((copper % 100) / 10), "sp"], [copper % 10, "cp"]].filter(([n]) => n);
    return parts.length ? parts.map(([n, u]) => `${n} ${u}`).join(" ") : "0 gp";
};

export const errorText = (error) => t(`Error.${error.code}`, error.data);

/* -------------------------------------------- */
/*  What the character carries                   */
/* -------------------------------------------- */

export const componentOf = (item) => item.flags?.[MODULE_ID]?.component ?? null;

/** Components in a character's inventory, one entry per component id */
export function ownedComponents(actor) {
    const found = new Map();
    for (const item of actor.items) {
        const def = componentOf(item);
        if (!def || item.quantity < 1) continue;
        const entry = found.get(def.id) ?? { def, items: [], quantity: 0 };
        entry.items.push(item);
        entry.quantity += item.quantity;
        found.set(def.id, entry);
    }
    return found;
}

export function chunkItems(actor, metal) {
    const chunk = METALS[metal]?.chunk;
    if (!chunk) return [];
    return actor.items.filter((i) => [i.sourceId, i._stats?.compendiumSource].some((s) => s?.endsWith(`.${chunk.id}`)) || i.name === chunk.name);
}
export const chunkCount = (actor, metal) => chunkItems(actor, metal).reduce((sum, i) => sum + i.quantity, 0);
export const copperOf = (actor) => actor.inventory.currency.copperValue;

async function useUp(items, count) {
    for (const item of items) {
        if (count <= 0) return;
        const taken = Math.min(count, item.quantity);
        count -= taken;
        if (taken >= item.quantity) await item.delete();
        else await item.update({ "system.quantity": item.quantity - taken });
    }
}

/* -------------------------------------------- */
/*  Components as items                          */
/* -------------------------------------------- */

export function effectText(def) {
    const out = [];
    for (const e of def.effects ?? []) {
        if (e.type === "trait") out.push(t("Effect.Trait", { value: e.value }));
        else if (e.type === "die") out.push(t("Effect.Die", { value: e.value > 0 ? `+${e.value}` : e.value }));
        else if (e.type === "bulk") out.push(t("Effect.Bulk", { value: e.value > 0 ? `+${e.value}` : e.value }));
        else if (e.type === "hands") out.push(t("Effect.TwoHanded"));
        else if (e.type === "range") out.push(t("Effect.Range", { value: e.value }));
        else if (e.type === "light") out.push(t("Effect.Light"));
        else if (e.type === "alloy" || e.type === "split") out.push(t("Effect.Alloy", { die: e.size ?? "d4", value: e.value }));
        else if (e.type === "block") out.push(t("Effect.Block", { value: e.value }));
        else if (e.type === "skill") out.push(t("Effect.Skill", { value: e.value, skill: e.skill }));
        else if (e.type === "note") out.push(e.value);
        else if (e.type === "cantrip") out.push(t("Effect.Cantrip", { value: e.name ?? "?" }));
        else if (e.type === "wave") out.push(t("Effect.Wave", { value: e.value }));
        else if (e.type === "return") out.push(t("Effect.Return"));
    }
    return out.join(", ");
}

export function componentSource(def) {
    const info = t("ComponentText", { slot: t(`Slot.${def.slot}`), groups: def.groups.includes("*") ? t("AnyWeapon") : def.groups.join(", "), cost: def.cost });
    return {
        name: def.name, type: "equipment", img: def.img,
        system: {
            level: { value: def.level ?? 0 }, quantity: 1, bulk: { value: 0.1 }, price: { value: { gp: 0 } },
            traits: { rarity: "common", value: [] },
            description: { value: `<p>${esc(effectText(def))}</p><p>${esc(info)}</p>` },
            rules: [],
        },
        flags: { [MODULE_ID]: { component: foundry.utils.deepClone(def) } },
    };
}

export async function giveComponent(actor, def) {
    const same = actor.items.find((i) => componentOf(i)?.id === def.id);
    if (same) await same.update({ "system.quantity": same.quantity + 1 });
    else await actor.createEmbeddedDocuments("Item", [componentSource(def)]);
    ui.notifications.info(t("Given", { item: def.name, name: actor.name }));
}

/* -------------------------------------------- */
/*  Forging                                      */
/* -------------------------------------------- */

/** Everything the window and the roll need to know about a selection */
export function plan(actor, { moldId, category, metal, grade, selection }) {
    const mold = withCategory(allMolds().find((m) => m.id === moldId) ?? allMolds()[0], category);
    const byId = new Map(allComponents().map((c) => [c.id, c]));
    for (const [id, entry] of ownedComponents(actor)) if (!byId.has(id)) byId.set(id, entry.def);
    const chosen = Object.fromEntries(Object.entries(selection).map(([slot, id]) => [slot, byId.get(id)]).filter(([, def]) => def));
    const parts = Object.values(chosen);
    const rank = actor.skills?.crafting?.rank ?? 0;
    const level = actor.level ?? 1;
    const result = validate(mold, chosen, rank, level);
    const price = cost(mold, metal, grade, result, parts);
    return { mold, metal, grade, chosen, parts, rank, result, price, level, dc: craftDC(levelDC(level), parts) };
}

/** What the character is missing to pay for a plan */
export function missing(actor, p) {
    const out = [];
    const owned = ownedComponents(actor);
    for (const part of p.parts) if (!owned.get(part.id)) out.push(t("Missing.Component", { name: part.name }));
    if (p.price.chunks && chunkCount(actor, p.metal) < p.price.chunks) out.push(t("Missing.Chunks", { n: p.price.chunks, name: METALS[p.metal].chunk.name }));
    if (copperOf(actor) < p.price.copper) out.push(t("Missing.Coins", { coins: coinText(p.price.copper) }));
    return out;
}

let busy = false;

export async function forge(actor, choice) {
    if (busy || !actor?.isOwner) return false;
    busy = true;
    try {
        const p = plan(actor, choice);
        const free = !!choice.free && game.user.isGM;
        if (p.result.errors.length) { ui.notifications.warn(errorText(p.result.errors[0])); return false; }
        if (METALS[p.metal]?.special && !p.grade) { ui.notifications.warn(t("Error.Grade")); return false; }
        const short = free ? [] : missing(actor, p);
        if (short.length) { ui.notifications.warn(short.join(" ")); return false; }

        let message = null;
        const roll = await actor.skills.crafting.roll({
            dc: { value: p.dc }, extraRollOptions: ["action:craft", "pf2e-tweaks:forge"],
            callback: (r, outcome, msg) => { message = msg; },
        });
        const degree = roll?.options?.degreeOfSuccess ?? roll?.degreeOfSuccess;
        if (!Number.isInteger(degree)) return false; // the roll dialog was closed
        // with animated dice, nothing is revealed until they have landed
        if (message?.id) await game.dice3d?.waitFor3DAnimationByMessageID?.(message.id);

        const name = choice.name?.trim() || defaultName(p.mold, p.metal);
        const spent = spending(p.price, degree);
        const lines = [];
        if (spent.made) {
            if (!free) {
                if (missing(actor, p).length) { ui.notifications.warn(t("Error.Changed")); return false; }
                if (spent.copper > 0 && !(await actor.inventory.removeCoins({ cp: spent.copper }))) return false;
                if (spent.chunks) await useUp(chunkItems(actor, p.metal), spent.chunks);
                const owned = ownedComponents(actor);
                for (const part of p.parts) await useUp(owned.get(part.id).items, 1);
            }
            const description = describe(p, actor);
            await actor.createEmbeddedDocuments("Item", [weaponSource({ mold: p.mold, result: p.result, metal: p.metal, grade: p.grade, level: p.level, name, description, dc: levelDC(p.level) })]);
            lines.push(t("Card.Made", { name: actor.name, item: name }));
            if (!free) lines.push(t("Card.Paid", { coins: coinText(spent.copper), chunks: spent.chunks }));
            if (spent.saved) lines.push(t(`Card.Saved.${spent.saved}`));
        } else {
            lines.push(t("Card.Failed", { name: actor.name, item: name }));
            if (degree === 0 && p.parts.length && !free) lines.push(...(await riskComponent(actor, p)));
        }
        lines.push(t("Card.Time"));
        await report(actor, message, lines);
        return spent.made;
    } finally {
        busy = false;
    }
}

/** The result goes under the Crafting roll on its own card; a new card only if there is none */
async function report(actor, message, lines) {
    const html = `<div class="wm-fg-result"><strong>${esc(t("Card.Title"))}</strong>${lines.map((l) => `<p>${esc(l)}</p>`).join("")}</div>`;
    if (message?.id) await message.update({ flavor: `${message.flavor ?? ""}${html}` });
    else await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: html });
}

/** Critical failure: a DC 11 flat check, and one random component breaks if it fails */
async function riskComponent(actor, p) {
    const flat = await new Roll("1d20").evaluate();
    await game.dice3d?.showForRoll?.(flat, game.user, true);
    const check = t("Card.FlatCheck", { total: flat.total });
    if (flat.total >= 11) return [check, t("Card.Kept")];
    const part = p.parts[Math.floor(Math.random() * p.parts.length)];
    await useUp(ownedComponents(actor).get(part.id)?.items ?? [], 1);
    return [check, t("Card.Broke", { item: part.name })];
}

export const defaultName = (mold, metal) => (METALS[metal]?.special ? `${METALS[metal].name} ${mold.name}` : t("ForgedName", { name: mold.name }));

function describe(p, actor) {
    const rows = Object.values(p.chosen).map((c) => `<li><strong>${esc(c.name)}</strong>: ${esc(effectText(c))}</li>`);
    const notes = p.result.notes.map((n) => `<p>${esc(n)}</p>`);
    const metal = METALS[p.metal].special ? `, ${METALS[p.metal].name}` : "";
    return `<p>${esc(t("ForgedBy", { name: actor.name, mold: `${p.mold.name}${metal}` }))}</p>${rows.length ? `<ul>${rows.join("")}</ul>` : ""}${notes.join("")}`;
}
