/**
 * Split Slot (wizard feat, level 6)
 *
 * "You can prepare two spells in one slot. When you Cast a Spell from that slot, choose which spell to cast.
 * Once you've chosen, the unused spell dissipates as though you hadn't prepared it at all."
 *
 * How it works:
 * - A prepared spell slot (an entry in `system.slots.slotN.prepared`) can carry an extra property
 *   `split: { id, chosen }`. `id` is the second spell, `chosen` is the spell that was cast from the slot
 *   (null until one is cast). The property lives on the slot itself, so it follows the slot around.
 * - On the character sheet a second row is drawn under that slot for the second spell.
 * - Casting either spell spends the one slot. The cast spell is remembered in `chosen`, the other one
 *   counts as dissipated until the next rest (or until the player resets the choice).
 */
import { MODULE_ID, t } from "../config.js";
import { registerHudIntegration } from "../integrations/pf2e-hud.js";

const FEAT_SLUG = "split-slot";
const SETTING_ENABLED = "splitSlotEnabled";
const SETTING_REQUIRE_FEAT = "splitSlotRequireFeat";
const PATCHED = Symbol.for(`${MODULE_ID}.splitSlotPatched`);
const INJECTED = "data-qol-injected";

/* -------------------------------------------- */
/*  Settings and lifecycle                      */
/* -------------------------------------------- */

export function registerSettings() {
    game.settings.register(MODULE_ID, SETTING_ENABLED, {
        name: "PF2E_TWEAKS.Settings.SplitSlotEnabled.Name",
        hint: "PF2E_TWEAKS.Settings.SplitSlotEnabled.Hint",
        scope: "world",
        config: true,
        type: Boolean,
        default: true,
        requiresReload: true,
    });
    game.settings.register(MODULE_ID, SETTING_REQUIRE_FEAT, {
        name: "PF2E_TWEAKS.Settings.SplitSlotRequireFeat.Name",
        hint: "PF2E_TWEAKS.Settings.SplitSlotRequireFeat.Hint",
        scope: "world",
        config: true,
        type: Boolean,
        default: true,
    });
}

export function ready() {
    if (!game.settings.get(MODULE_ID, SETTING_ENABLED)) return;
    patchConsume();
    Hooks.on("preUpdateItem", carryOverSplitData);
    Hooks.on("renderCharacterSheetPF2e", onRenderCharacterSheet);
    Hooks.on("pf2e.restForTheNight", onRestForTheNight);
    registerHudIntegration({ hasSplitSlotAbility, findSplit });
}

/* -------------------------------------------- */
/*  Reading split data                          */
/* -------------------------------------------- */

/** Whether this actor may use split slots: a character, and (by default) with the Split Slot feat */
export function hasSplitSlotAbility(actor) {
    if (!actor || actor.type !== "character") return false;
    if (!game.settings.get(MODULE_ID, SETTING_REQUIRE_FEAT)) return true;
    return actor.items.some((i) => i.type === "feat" && i.slug === FEAT_SLUG);
}

/** Prepared, non-flexible spellcasting entries: the ones with real slots that hold specific spells */
function slotEntries(actor) {
    return actor.itemTypes.spellcastingEntry.filter((e) => e.isPrepared && !e.isFlexible);
}

/** The highest rank this entry has slots for */
export function highestSlotRank(entry) {
    let highest = 0;
    for (let rank = 1; rank <= 10; rank++) {
        if ((entry.system.slots?.[`slot${rank}`]?.max ?? 0) > 0) highest = rank;
    }
    return highest;
}

/** A slot may be split if it is at least 1 rank lower than the highest rank the entry can cast */
export function canSplitRank(entry, rank) {
    return rank >= 1 && rank <= highestSlotRank(entry) - 1;
}

/** The split slot of this actor (a character has only one), or null */
export function findSplit(actor) {
    for (const entry of slotEntries(actor)) {
        for (let rank = 1; rank <= 10; rank++) {
            const prepared = entry.system.slots?.[`slot${rank}`]?.prepared ?? [];
            const index = prepared.findIndex((s) => s?.split);
            if (index >= 0) return { entry, rank, index, slot: prepared[index] };
        }
    }
    return null;
}

/* -------------------------------------------- */
/*  Writing split data                          */
/* -------------------------------------------- */

function slotPath(rank) {
    return `system.slots.slot${rank}.prepared`;
}

function clonePrepared(entry, rank) {
    return foundry.utils.deepClone(entry.system.slots[`slot${rank}`].prepared);
}

/** Make the slot at entry/rank/index the actor's split slot, removing any other one */
export async function setSplit(entry, rank, index) {
    const actor = entry.actor;
    const previous = findSplit(actor);

    /** @type {Map<string, {entry: object, changes: Record<string, unknown>}>} */
    const updates = new Map();
    const arrays = new Map();
    const getArray = (e, r) => {
        const key = `${e.id}:${r}`;
        if (!arrays.has(key)) {
            const arr = clonePrepared(e, r);
            arrays.set(key, arr);
            if (!updates.has(e.id)) updates.set(e.id, { _id: e.id });
            updates.get(e.id)[slotPath(r)] = arr;
        }
        return arrays.get(key);
    };

    if (previous) {
        const old = getArray(previous.entry, previous.rank)[previous.index];
        old.split = null;
    }
    const slot = getArray(entry, rank)[index];
    slot.split = { id: null, chosen: null };

    await actor.updateEmbeddedDocuments("Item", [...updates.values()]);
    if (previous && (previous.entry.id !== entry.id || previous.rank !== rank || previous.index !== index)) {
        ui.notifications.info(t("SplitSlot.Moved", { rank, slot: index + 1 }));
    }
}

/** Remove the split from the slot */
export async function removeSplit(entry, rank, index) {
    const prepared = clonePrepared(entry, rank);
    prepared[index].split = null;
    await entry.update({ [slotPath(rank)]: prepared });
}

/** Set the second spell of the split slot (null to clear it). Changing a spell resets the choice. */
export async function setSecondSpell(entry, rank, spellId) {
    const prepared = clonePrepared(entry, rank);
    const index = prepared.findIndex((s) => s?.split);
    if (index < 0) return;
    prepared[index].split = { id: spellId, chosen: null };
    await entry.update({ [slotPath(rank)]: prepared });
}

/** Remember which spell was cast from the split slot, or null to forget it */
export async function setChosen(entry, rank, spellId) {
    const prepared = clonePrepared(entry, rank);
    const index = prepared.findIndex((s) => s?.split);
    if (index < 0) return;
    if ((prepared[index].split.chosen ?? null) === spellId) return;
    prepared[index].split = { ...prepared[index].split, chosen: spellId };
    await entry.update({ [slotPath(rank)]: prepared });
}

/* -------------------------------------------- */
/*  Keeping the data when PF2e rewrites a slot  */
/* -------------------------------------------- */

/**
 * PF2e replaces whole slot objects when you prepare or unprepare a spell (`{ id, expended }`), which would drop
 * the `split` property. When an update writes a prepared array that holds no split at all, copy it over from the
 * slot at the same position. Removing a split is done by writing `split: null` on that slot, which is not copied.
 */
export function carryOverSplitData(item, changes) {
    if (item.type !== "spellcastingEntry") return;
    const slots = changes.system?.slots;
    if (!slots || typeof slots !== "object") return;

    for (const [key, group] of Object.entries(slots)) {
        const next = group?.prepared;
        if (!Array.isArray(next)) continue;
        // A split is already present in the new array (slots were swapped or edited): nothing was lost
        if (next.some((s) => s?.split)) continue;
        const previous = item.system.slots?.[key]?.prepared ?? [];
        previous.forEach((old, index) => {
            const replacement = next[index];
            if (old?.split && replacement && replacement.split === undefined) {
                replacement.split = foundry.utils.deepClone(old.split);
            }
        });
    }
}

/* -------------------------------------------- */
/*  Casting                                     */
/* -------------------------------------------- */

/**
 * Wrap SpellcastingEntryPF2e#consume so that
 * - casting the second spell uses the split slot (the system only knows the first spell of a slot)
 * - the spell that was cast is remembered, and the other one is blocked
 */
function patchConsume() {
    const target = "CONFIG.PF2E.Item.documentClasses.spellcastingEntry.prototype.consume";

    /** Runs with `this` as the spellcasting entry; `wrapped` is the next consume in the chain */
    async function splitConsume(wrapped, spell, rank, slotIndex) {
        const context = resolveSplitCast(this, spell, rank, slotIndex);
        if (!context) return wrapped(spell, rank, slotIndex);
        if (context.blocked) {
            ui.notifications.warn(t("SplitSlot.DissipatedWarn", { spell: spell.name }));
            return false;
        }
        const spent = await wrapped(spell, rank, context.index);
        if (spent && context.chooseId) await setChosen(this, rank, context.chooseId);
        return spent;
    }

    // Preferred: libWrapper, so other modules wrapping the same method (e.g. PF2e Dailies) cooperate
    if (globalThis.libWrapper?.register) {
        libWrapper.register(MODULE_ID, target, function (wrapped, ...args) {
            return splitConsume.call(this, wrapped, ...args);
        }, "WRAPPER");
        return;
    }

    // Fallback when libWrapper is not installed
    const proto = CONFIG.PF2E?.Item?.documentClasses?.spellcastingEntry?.prototype;
    if (!proto || proto.consume?.[PATCHED]) return;
    const original = proto.consume;
    const patched = function (...args) {
        return splitConsume.call(this, (...a) => original.apply(this, a), ...args);
    };
    patched[PATCHED] = true;
    proto.consume = patched;
}

/**
 * Work out whether a cast uses a split slot.
 * @returns {null | {blocked: true} | {index: number, chooseId: string | null}} null if the normal flow applies
 */
export function resolveSplitCast(entry, spell, rank, slotIndex) {
    const actor = entry.actor;
    if (!actor || !entry.isPrepared || entry.isFlexible || !hasSplitSlotAbility(actor)) return null;
    if (!(rank >= 1 && rank <= 10)) return null;
    const prepared = entry.system.slots?.[`slot${rank}`]?.prepared;
    if (!prepared) return null;
    const base = spell.original ?? spell;

    let index = -1;
    if (Number.isInteger(slotIndex) && slotIndex >= 0 && prepared[slotIndex]) {
        index = prepared[slotIndex].split ? slotIndex : -1;
    } else {
        // No slot given (macro, other module): prefer an unspent normal slot holding this spell
        if (prepared.some((s) => s && !s.split && s.id === base.id && !s.expended)) return null;
        const holdsSpell = (s) => s?.split && (s.id === base.id || s.split.id === base.id);
        index = prepared.findIndex((s) => holdsSpell(s) && !s.expended);
        if (index < 0) index = prepared.findIndex(holdsSpell);
    }
    if (index < 0) return null;

    const slot = prepared[index];
    if (slot.id !== base.id && slot.split.id !== base.id) return null;
    if (slot.split.chosen && slot.split.chosen !== base.id) return { blocked: true };
    return { index, chooseId: slot.expended ? null : base.id };
}

/** A night's rest is a new preparation: both spells come back */
async function onRestForTheNight(actor) {
    if (!actor?.isOwner) return;
    const found = findSplit(actor);
    if (found?.slot.split.chosen) await setChosen(found.entry, found.rank, null);
}

/* -------------------------------------------- */
/*  Character sheet                             */
/* -------------------------------------------- */

function onRenderCharacterSheet(sheet, html) {
    try {
        const root = html instanceof HTMLElement ? html : html?.[0];
        if (root) decorateSheet(sheet, root);
    } catch (error) {
        console.error("PF2e Tweaks | Split Slot failed to draw", error);
    }
}

function escapeHTML(text) {
    return String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

function findRow(root, entry, rank, index) {
    return root.querySelector(
        `li.spell[data-entry-id="${entry.id}"][data-group-id="${rank}"][data-slot-id="${index}"]`,
    );
}

export function decorateSheet(sheet, root) {
    // Remove anything drawn by an earlier render of the same DOM
    for (const el of root.querySelectorAll(`[${INJECTED}]`)) el.remove();
    for (const el of root.querySelectorAll(".qol-split-primary, .qol-dissipated")) {
        el.classList.remove("qol-split-primary", "qol-dissipated");
    }

    const actor = sheet.actor;
    if (!hasSplitSlotAbility(actor)) return;
    const editable = !!sheet.isEditable;

    for (const entry of slotEntries(actor)) {
        for (let rank = 1; rank <= 10; rank++) {
            const prepared = entry.system.slots?.[`slot${rank}`]?.prepared ?? [];
            prepared.forEach((slot, index) => {
                const row = findRow(root, entry, rank, index);
                if (!row) return;
                const isSplit = !!slot?.split;
                if (editable && (isSplit || canSplitRank(entry, rank))) {
                    row.querySelector(".item-name")?.append(buildToggle({ entry, rank, index, isSplit }));
                }
                if (!isSplit) return;

                row.classList.add("qol-split-primary");
                const chosen = slot.split.chosen;
                if (chosen && chosen !== slot.id) markDissipated(row);
                const primaryName = row.querySelector(".item-name");
                if (primaryName) {
                    const tag = document.createElement("span");
                    tag.className = "qol-split-tag";
                    tag.setAttribute(INJECTED, "");
                    tag.dataset.tooltip = t("SplitSlot.TagTooltip");
                    tag.textContent = t("SplitSlot.TagPrimary");
                    primaryName.prepend(tag);
                }
                row.after(buildSecondRow({ entry, rank, index, slot, editable, actor }));
            });
        }
    }
}

function markDissipated(row) {
    row.classList.add("qol-dissipated");
    const button = row.querySelector("button.cast-spell");
    if (button) {
        button.disabled = true;
        button.dataset.tooltip = t("SplitSlot.Dissipated");
    }
    const name = row.querySelector("h4.name");
    if (name) name.dataset.tooltip = t("SplitSlot.Dissipated");
}

function buildToggle({ entry, rank, index, isSplit }) {
    const a = document.createElement("a");
    a.className = `qol-split-toggle${isSplit ? " active" : ""}`;
    a.setAttribute(INJECTED, "");
    a.dataset.tooltip = isSplit ? t("SplitSlot.Untoggle") : t("SplitSlot.Toggle");
    a.innerHTML = `<i class="fa-solid fa-code-branch"></i>`;
    a.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        return isSplit ? removeSplit(entry, rank, index) : setSplit(entry, rank, index);
    });
    return a;
}

function controlLink(icon, tooltip, handler) {
    const a = document.createElement("a");
    a.dataset.tooltip = tooltip;
    a.innerHTML = `<i class="fa-solid fa-fw ${icon}"></i>`;
    a.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        return handler(event);
    });
    return a;
}

function actionGlyph(spell) {
    try {
        const helper = Handlebars.helpers?.actionGlyph;
        return helper ? String(helper(spell.system.time.value)) : "";
    } catch {
        return "";
    }
}

function buildSecondRow({ entry, rank, index, slot, editable, actor }) {
    const spell = slot.split.id ? entry.spells?.get(slot.split.id) : null;
    const chosen = slot.split.chosen;

    const li = document.createElement("li");
    li.className = "spell qol-split-row";
    li.setAttribute(INJECTED, "");
    if (slot.expended) li.setAttribute("data-slot-expended", "");

    const controls = document.createElement("div");
    controls.className = "item-controls";

    if (spell) {
        li.innerHTML = `
            <div class="item-name">
                <span class="qol-split-tag"></span>
                <a class="item-image framed" data-qol="chat"><img class="item-icon"><i class="fa-solid fa-message"></i></a>
                <h4 class="name"><a data-qol="open"></a><span data-qol="glyph"></span></h4>
            </div>
            <div class="defense"></div>
            <div class="range"></div>
            <button type="button" class="cast-spell blue"></button>`;
        const tag = li.querySelector(".qol-split-tag");
        tag.textContent = t("SplitSlot.TagSecond");
        tag.dataset.tooltip = t("SplitSlot.TagTooltip");
        li.querySelector("img").src = spell.img;
        li.querySelector("[data-qol=open]").textContent = spell.name;
        li.querySelector("[data-qol=glyph]").innerHTML = actionGlyph(spell);
        li.querySelector(".defense").textContent = spell.defense?.label ?? "";
        li.querySelector(".range").textContent = spell.system.range?.value ?? "";
        const button = li.querySelector("button.cast-spell");
        button.textContent = t("SplitSlot.Cast");

        if (chosen && chosen !== spell.id) {
            li.classList.add("qol-dissipated");
            button.disabled = true;
            button.dataset.tooltip = t("SplitSlot.Dissipated");
        }

        li.querySelector("[data-qol=chat]").addEventListener("click", (event) => {
            event.preventDefault();
            return spell.toMessage(null, { data: { castRank: rank } });
        });
        li.querySelector("[data-qol=open]").addEventListener("click", (event) => {
            event.preventDefault();
            return spell.sheet.render(true);
        });
        button.addEventListener("click", async (event) => {
            event.preventDefault();
            event.stopPropagation();
            try {
                await entry.cast(spell, { rank, slotId: index });
            } catch (error) {
                console.error("PF2e Tweaks | Split Slot cast failed", error);
                ui.notifications.error(String(error?.message ?? error));
            }
        });
        if (editable) controls.append(controlLink("fa-trash", t("SplitSlot.ClearSecond"), () => setSecondSpell(entry, rank, null)));
    } else {
        li.innerHTML = `
            <div class="item-name empty qol-split-empty">
                <span class="qol-split-tag"></span>
                <div class="item-image framed"></div>
                <h4></h4>
            </div>`;
        const tag = li.querySelector(".qol-split-tag");
        tag.textContent = t("SplitSlot.TagSecond");
        tag.dataset.tooltip = t("SplitSlot.TagTooltip");
        li.querySelector("h4").textContent = t("SplitSlot.Empty");
        if (editable) {
            controls.append(
                controlLink("fa-magnifying-glass", t("SplitSlot.Pick"), async () => {
                    const id = await pickSpell(entry, rank, slot);
                    if (id) await setSecondSpell(entry, rank, id);
                }),
            );
        }
    }

    if (editable && chosen) {
        controls.prepend(controlLink("fa-rotate-left", t("SplitSlot.ResetChoice"), () => setChosen(entry, rank, null)));
    }
    li.append(controls);

    if (editable) {
        li.addEventListener("dragover", (event) => {
            event.preventDefault();
            li.classList.add("qol-dragover");
        });
        li.addEventListener("dragleave", () => li.classList.remove("qol-dragover"));
        li.addEventListener("drop", async (event) => {
            event.preventDefault();
            event.stopPropagation();
            li.classList.remove("qol-dragover");
            await onDropSpell(event, { entry, rank, slot, actor });
        });
    }
    return li;
}

/* -------------------------------------------- */
/*  Choosing the second spell                   */
/* -------------------------------------------- */

function isValidSplitSpell(spell, rank) {
    return !spell.isCantrip && !spell.isFocusSpell && !spell.isRitual && spell.baseRank <= rank;
}

async function pickSpell(entry, rank, slot) {
    const options = (entry.spells?.contents ?? [])
        .filter((s) => s.id !== slot.id && isValidSplitSpell(s, rank))
        .sort((a, b) => a.baseRank - b.baseRank || a.name.localeCompare(b.name));
    if (!options.length) {
        ui.notifications.info(t("SplitSlot.NoSpells"));
        return null;
    }
    const optionHtml = options
        .map((s) => `<option value="${s.id}">${escapeHTML(s.name)} (${t("SplitSlot.RankLabel", { rank: s.baseRank })})</option>`)
        .join("");
    const content = `<div class="form-group"><label>${t("SplitSlot.PickLabel")}</label><div class="form-fields"><select name="spell">${optionHtml}</select></div></div>`;
    return foundry.applications.api.DialogV2.prompt({
        window: { title: t("SplitSlot.PickTitle") },
        content,
        ok: {
            label: t("SplitSlot.PickConfirm"),
            callback: (_event, button) => button.form.elements.spell.value,
        },
        rejectClose: false,
        modal: true,
    });
}

async function onDropSpell(event, { entry, rank, slot, actor }) {
    const TextEditorImpl = foundry.applications?.ux?.TextEditor?.implementation ?? globalThis.TextEditor;
    const data = TextEditorImpl.getDragEventData(event);
    if (data?.type !== "Item" || !data.uuid) return;
    const dropped = await fromUuid(data.uuid);
    if (!dropped || dropped.type !== "spell") {
        ui.notifications.warn(t("SplitSlot.InvalidSpell"));
        return;
    }
    if (!isValidSplitSpell(dropped, rank)) {
        const key = dropped.baseRank > rank ? "SplitSlot.InvalidRank" : "SplitSlot.InvalidSpell";
        ui.notifications.warn(t(key, { spell: dropped.name }));
        return;
    }

    let spell = dropped;
    const inThisEntry = dropped.actor === actor && dropped.system.location?.value === entry.id;
    if (!inThisEntry) {
        if (dropped.actor === actor) {
            // From another entry of this character: do not move it away from there
            ui.notifications.warn(t("SplitSlot.InvalidSpell"));
            return;
        }
        spell = await entry.spells.addSpell(dropped, { groupId: rank });
        if (!spell) return;
    }
    if (spell.id === slot.id) return;
    await setSecondSpell(entry, rank, spell.id);
}
