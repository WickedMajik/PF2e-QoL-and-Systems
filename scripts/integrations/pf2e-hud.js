/**
 * PF2e HUD integration for Split Slot (module "pf2e-hud" by reonZ).
 *
 * The HUD builds its spell list from the spellcasting entry data, so a split slot shows only its first spell.
 * Right before the HUD binds its listeners to a freshly rendered spell list, this adds a row for the second spell
 * (cloned from the first spell's row) and registers it as a normal HUD item. The HUD then treats it like any other
 * spell: cast, description popup, send to chat and drag to the shortcut bar all work.
 */
import { MODULE_ID, t } from "../config.js";

const INJECTED = "data-qol-injected";
const PATCHED = Symbol.for(`${MODULE_ID}.hudPatched`);

/**
 * @param {object} api functions from split-slot.js (kept as an argument to avoid a circular import)
 * @param {(actor: object) => boolean} api.hasSplitSlotAbility
 * @param {(actor: object) => ({entry: object, rank: number, index: number, slot: object} | null)} api.findSplit
 */
export function registerHudIntegration(api) {
    if (!game.modules?.get("pf2e-hud")?.active) return;

    Hooks.on("preRenderApplicationV2", (app) => {
        if (!isSpellsSidebar(app) || app[PATCHED]) return;
        app[PATCHED] = true;
        // _replaceHTML runs after the HUD built its elements and before it binds its listeners to them
        const original = app._replaceHTML;
        app._replaceHTML = function (elements, ...rest) {
            try {
                if (elements?.innerElement) injectSecondSpell(this, elements.innerElement, api);
            } catch (error) {
                console.error("PF2e WickedMajik | Split Slot could not draw in PF2e HUD", error);
            }
            return original.call(this, elements, ...rest);
        };
    });
}

function isSpellsSidebar(app) {
    return app?.name === "spells" && typeof app.getSidebarItemFromElement === "function" && typeof app.addSidebarItem === "function";
}

function actionGlyph(spell) {
    try {
        const helper = Handlebars.helpers?.actionGlyph;
        return helper ? String(helper(spell.system.time.value)) : "";
    } catch {
        return "";
    }
}

function makeTag(text) {
    const tag = document.createElement("span");
    tag.className = "qol-split-tag";
    tag.dataset.tooltip = t("SplitSlot.TagTooltip");
    tag.textContent = text;
    return tag;
}

/** Make the cast button of a row inert (the HUD's own "expended" look) */
function disableCast(row, reason) {
    row.classList.add("inactive");
    const cast = row.querySelector("a.cast");
    if (!cast) return;
    cast.removeAttribute("data-action");
    cast.classList.add("disabled");
    if (reason) cast.dataset.tooltip = reason;
}

export function injectSecondSpell(app, innerElement, { hasSplitSlotAbility, findSplit }) {
    for (const el of innerElement.querySelectorAll(`[${INJECTED}]`)) el.remove();

    const actor = app.actor;
    if (!actor || !hasSplitSlotAbility(actor)) return;
    const found = findSplit(actor);
    if (!found) return;
    const { entry, rank, index, slot } = found;
    const first = slot.id ? entry.spells?.get(slot.id) : null;
    const second = slot.split?.id ? entry.spells?.get(slot.split.id) : null;
    if (!first) return;

    const selector = `.item[data-entry-id="${entry.id}"][data-group-id="${rank}"][data-slot-id="${index}"]`;
    const firstRow = innerElement.querySelector(selector);
    if (!firstRow) return;

    const chosen = slot.split.chosen ?? null;
    const dissipatedText = t("SplitSlot.Dissipated");

    // Copy the first row before touching it: the copy keeps the HUD's own spent/unspent look of this slot
    const firstItem = second ? app.getSidebarItemFromElement(firstRow) : null;
    const row = firstItem ? firstRow.cloneNode(true) : null;

    // First spell: mark it and block it if the other one was chosen
    firstRow.classList.add("qol-split-hud");
    firstRow.querySelector(".name")?.prepend(makeTag(t("SplitSlot.TagPrimary")));
    if (chosen && chosen !== first.id) disableCast(firstRow, dissipatedText);

    if (!row) return;

    // Second spell: the copy with the spell swapped
    row.setAttribute(INJECTED, "");
    row.dataset.itemId = second.id;
    row.dataset.filterValue = second.name.toLocaleLowerCase();
    row.querySelector(".qol-split-tag")?.remove();
    row.querySelector(".name")?.prepend(makeTag(t("SplitSlot.TagSecond")));
    const nameLink = row.querySelector("[data-action='item-description']");
    if (nameLink) nameLink.textContent = second.name;
    const img = row.querySelector(".image img");
    if (img) img.src = second.img;
    const category = row.querySelector("[data-section='category']");
    if (category) {
        const icon = category.querySelector("i");
        category.innerHTML = `${icon ? icon.outerHTML : ""} ${actionGlyph(second)}`;
    }
    if (chosen && chosen !== second.id) disableCast(row, dissipatedText);

    const key = `${second.id}-${rank}-${index}`;
    const data = { ...firstItem, spell: second, castRank: rank, disabled: row.classList.contains("inactive") };
    app.addSidebarItem(firstItem.constructor, key, data);

    firstRow.after(row);

    // Let the group header keep matching a search for the second spell
    let header = firstRow.previousElementSibling;
    while (header && header.tagName !== "HEADER") header = header.previousElementSibling;
    if (header?.dataset.filterValue !== undefined) {
        header.dataset.filterValue = `${header.dataset.filterValue} ${second.name.toLocaleLowerCase()}`;
    }
}
