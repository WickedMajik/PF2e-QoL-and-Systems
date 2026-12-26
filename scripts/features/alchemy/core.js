/**
 * Alchemy, Foundry side. Ingredients are equipment items (flag `ingredient`); a brew turns one base and some
 * modifiers into bombs or elixirs. A player only changes their own character, so no socket is needed.
 */
import { MODULE_ID } from "../../config.js";
import { levelDC } from "../dig/loot.js";
import { INGREDIENTS, ingredient, tierName } from "./data.js";
import { compute, craftDC, effectSource, gatherPick, ingredientSource, itemSource, slotLimit, tally, tierFor, yieldFor } from "./rules.js";

export const t = (key, data) => (data ? game.i18n.format(`PF2E_TWEAKS.Alchemy.${key}`, data) : game.i18n.localize(`PF2E_TWEAKS.Alchemy.${key}`));
export const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));

export const S = { enabled: "alchemyEnabled", gather: "alchemyGather" };
export const enabled = () => game.settings.get(MODULE_ID, S.enabled);
/** Gather Ingredients may also gather alchemical ingredients */
export const gatherOn = () => enabled() && game.settings.get(MODULE_ID, S.gather);

export const errorText = (error) => t(`Error.${error.code}`, error.data);
export const tierText = (tier) => t(`Tier.${tier}`);
/** Every ingredient definition */
export const allDefs = () => INGREDIENTS;
export const keyOf = (id, tier) => `${id}:${tier}`;
export const nameOf = (def, tier) => `${tierText(tier)} ${def.name}`;

/* -------------------------------------------- */
/*  Ingredients as items                         */
/* -------------------------------------------- */

export const ingredientOf = (item) => item.flags?.[MODULE_ID]?.ingredient ?? null;

/** What an ingredient does, in words */
export function effectText(def) {
    if (def.role === "base") {
        if (def.kind === "bomb") return t("Base.bomb", { element: t(`Element.${def.element}`), die: def.die, extra: t(`Extra.${def.extra}`) });
        if (def.kind === "heal") return t("Base.heal");
        return t("Base.buff", { buff: t(`Buff.${def.buff}`) });
    }
    return t(`Mod.${def.effect}`);
}

export function ingredientItem(def, tier, quantity = 1) {
    const kinds = def.role === "base" ? "" : ` ${t("ForKinds", { kinds: def.for.map((k) => t(`Kind.${k}`)).join(", ") })}`;
    const text = `<p>${esc(effectText(def))}</p><p>${esc(t("IngredientText", { category: t(`Category.${def.category}`), tags: def.tags.join(", ") }))}${esc(kinds)}</p>`;
    return ingredientSource(def, tier, { quantity, name: nameOf(def, tier), description: text });
}

/** Ingredients in a character's inventory, one entry per ingredient and tier */
export function ownedIngredients(actor) {
    const found = new Map();
    for (const item of actor.items) {
        const flag = ingredientOf(item);
        const def = flag && ingredient(flag.id);
        if (!def || item.quantity < 1) continue;
        const key = keyOf(flag.id, flag.tier);
        const entry = found.get(key) ?? { def, tier: flag.tier, items: [], quantity: 0 };
        entry.items.push(item);
        entry.quantity += item.quantity;
        found.set(key, entry);
    }
    return found;
}

export async function giveIngredient(actor, id, tier, quantity = 1, { quiet = false } = {}) {
    const def = ingredient(id);
    if (!def || quantity < 1) return;
    const same = actor.items.find((i) => ingredientOf(i)?.id === id && ingredientOf(i)?.tier === tier);
    if (same) await same.update({ "system.quantity": same.quantity + quantity });
    else await actor.createEmbeddedDocuments("Item", [ingredientItem(def, tier, quantity)]);
    if (!quiet) ui.notifications.info(t("Given", { n: quantity, item: nameOf(def, tier), name: actor.name }));
}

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
/*  Gathering (called by Gather Ingredients)      */
/* -------------------------------------------- */

export const GATHER_CATEGORIES = ["mineral", "plant", "essence", "catalyst"];

/** The ingredients a gather roll found: they go straight into the character's inventory */
export async function gatherFound(actor, category, degree) {
    const picks = tally(gatherPick(category, actor.level ?? 1, degree));
    for (const p of picks) await giveIngredient(actor, p.id, p.tier, p.count, { quiet: true });
    const list = picks.map((p) => `${p.count} &times; ${esc(nameOf(ingredient(p.id), p.tier))}`).join(", ");
    await ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor }),
        content: `<p><i class="fa-solid fa-seedling"></i> ${picks.length ? t("Found", { name: esc(actor.name), list }) : t("FoundNothing", { name: esc(actor.name) })}</p>`,
    });
}

/* -------------------------------------------- */
/*  Brewing                                      */
/* -------------------------------------------- */

const defOf = (key) => ingredient(key?.split(":")[0]);
const tierOf = (key) => Number(key?.split(":")[1]) || 1;

/** Everything the window and the roll need to know about a selection. `free`: the GM brews without owning anything. */
export function plan(actor, { base, mods }) {
    const baseDef = base ? defOf(base) : null;
    const tier = base ? tierOf(base) : Math.max(1, tierFor(actor.level ?? 1));
    const modDefs = mods.map(defOf).filter(Boolean);
    const rank = actor.skills?.crafting?.rank ?? 0;
    const level = actor.level ?? 1;
    const result = compute(baseDef, modDefs, { tier, rank, level });
    return { baseDef, tier, modDefs, rank, level, result, dc: craftDC(levelDC(result.itemLevel), result), keys: [base, ...mods].filter(Boolean) };
}

/** What the character is missing to pay for a plan */
export function missing(actor, p) {
    const owned = ownedIngredients(actor);
    const need = new Map();
    for (const key of p.keys) need.set(key, (need.get(key) ?? 0) + 1);
    const out = [];
    for (const [key, n] of need) if ((owned.get(key)?.quantity ?? 0) < n) out.push(t("Missing", { name: nameOf(defOf(key), tierOf(key)) }));
    return out;
}

export function defaultName(p) {
    const r = p.result;
    const thing = r.kind === "bomb" ? t(`Thing.${r.profile.element}`) : r.kind === "heal" ? t("Thing.heal") : t(`Thing.${p.baseDef.buff}`);
    return t("BrewName", { tier: tierText(r.tier), thing });
}

/** The lines on a finished item: what it does, and where it came from */
function describe(p, actor) {
    const r = p.result, pr = r.profile;
    const lines = [];
    if (r.kind === "bomb") {
        lines.push(t("Desc.bomb", { dice: `${pr.dice}${pr.die}`, element: t(`Element.${pr.element}`), splash: pr.splash, radius: pr.radius, range: pr.range, bonus: pr.bonus }));
        if (pr.persistent) lines.push(t("Desc.persistent", { n: pr.persistent, element: t(`Element.${pr.element}`) }));
        for (const n of pr.notes) lines.push(noteText(n));
    } else if (r.kind === "heal") {
        lines.push(t("Desc.heal", { formula: pr.formula }));
        if (pr.tempHP) lines.push(t("Desc.vigor", { n: pr.tempHP }));
        if (pr.ward) lines.push(t("Desc.ward", { n: pr.ward }));
    } else {
        lines.push(t("Desc.buff", { bonus: pr.bonus, type: t(`BonusType.${pr.type}`), buff: t(`Buff.${pr.buff}`), value: pr.value, unit: t(`Unit.${pr.unit}`) }));
        if (pr.ward) lines.push(t("Desc.ward", { n: pr.ward }));
    }
    const made = t("Desc.made", { name: esc(actor.name), base: esc(nameOf(p.baseDef, r.tier)), mods: p.modDefs.map((m) => m.name).join(", ") || "-" });
    return `<p>${lines.map(esc).join("</p><p>")}</p><p><em>${made}</em></p>`;
}

export function noteText(note) {
    return t(`Note.${note.code}`, { feet: note.data?.feet });
}

let busy = false;

export async function brew(actor, choice) {
    if (busy || !actor?.isOwner) return false;
    busy = true;
    try {
        const p = plan(actor, choice);
        const free = !!choice.free && game.user.isGM;
        if (p.result.errors.length) { ui.notifications.warn(errorText(p.result.errors[0])); return false; }
        const short = free ? [] : missing(actor, p);
        if (short.length) { ui.notifications.warn(short.join(" ")); return false; }

        let message = null;
        const roll = await actor.skills.crafting.roll({
            dc: { value: p.dc }, extraRollOptions: ["action:craft", "pf2e-tweaks:alchemy"],
            callback: (r, outcome, msg) => { message = msg; },
        });
        const degree = roll?.options?.degreeOfSuccess ?? roll?.degreeOfSuccess;
        if (!Number.isInteger(degree)) return false; // the roll dialog was closed
        if (message?.id) await game.dice3d?.waitFor3DAnimationByMessageID?.(message.id);

        const count = yieldFor(degree);
        const name = choice.name?.trim() || defaultName(p);
        const lines = [];
        if (count) {
            if (!free) {
                if (missing(actor, p).length) { ui.notifications.warn(t("Error.Changed")); return false; }
                const owned = ownedIngredients(actor);
                for (const key of p.keys) await useUp(owned.get(key).items, 1);
            }
            const notes = Object.fromEntries((p.result.profile.notes ?? []).map((n) => [n.code, noteText(n)]));
            await actor.createEmbeddedDocuments("Item", [itemSource(p.result, { name, description: describe(p, actor), notes, quantity: count })]);
            lines.push(t("Card.Made", { name: actor.name, n: count, item: name }));
            if (degree === 3) lines.push(t("Card.Extra"));
        } else {
            lines.push(t("Card.Failed", { name: actor.name, item: name }));
            if (degree === 0 && p.keys.length && !free) lines.push(...(await riskIngredient(actor, p)));
        }
        lines.push(t("Card.Time"));
        await report(actor, message, lines);
        return count > 0;
    } finally {
        busy = false;
    }
}

/** The result goes under the Crafting roll on its own card; a new card only if there is none */
async function report(actor, message, lines) {
    const html = `<div class="wm-al-result"><strong>${esc(t("Card.Title"))}</strong>${lines.map((l) => `<p>${esc(l)}</p>`).join("")}</div>`;
    if (message?.id) await message.update({ flavor: `${message.flavor ?? ""}${html}` });
    else await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: html });
}

/** Critical failure: a DC 11 flat check, and one random ingredient is lost if it fails */
async function riskIngredient(actor, p) {
    const flat = await new Roll("1d20").evaluate();
    await game.dice3d?.showForRoll?.(flat, game.user, true);
    const check = t("Card.FlatCheck", { total: flat.total });
    if (flat.total >= 11) return [check, t("Card.Kept")];
    const key = p.keys[Math.floor(Math.random() * p.keys.length)];
    await useUp(ownedIngredients(actor).get(key)?.items ?? [], 1);
    return [check, t("Card.Broke", { item: nameOf(defOf(key), tierOf(key)) })];
}

/* -------------------------------------------- */
/*  Drinking an elixir                           */
/* -------------------------------------------- */

/** Wrapped around the consumable's use: an elixir made here also gives its effect to whoever drinks it */
export async function onConsume(item, run) {
    const flag = item.flags?.[MODULE_ID]?.alchemy?.effect;
    const actor = item.actor;
    const name = item.name;
    const result = await run();
    if (!flag || !actor) return result;
    try {
        const effectName = t("EffectName", { name });
        const old = actor.items.filter((i) => i.type === "effect" && i.name === effectName).map((i) => i.id);
        if (old.length) await actor.deleteEmbeddedDocuments("Item", old);
        await actor.createEmbeddedDocuments("Item", [effectSource(flag, { name: effectName, description: `<p>${esc(t("EffectText", { name }))}</p>` })]);
    } catch (error) {
        console.error("PF2e WickedMajik | Alchemy effect", error);
    }
    return result;
}
