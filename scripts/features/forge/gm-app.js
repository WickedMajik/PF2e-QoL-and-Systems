import { MODULE_ID } from "../../config.js";
import * as core from "./core.js";
import { moldFromWeapon } from "./rules.js";
import { gmHtml, matches, readForm } from "./gm-view.js";

const { ApplicationV2, DialogV2 } = foundry.applications.api;

/** GM window: hand out components, make your own, and turn any weapon into a mold */
export class ForgeGMApp extends ApplicationV2 {
    static DEFAULT_OPTIONS = {
        id: "pf2e-tweaks-forge-gm",
        classes: ["pf2e-tweaks-forge"],
        tag: "div",
        window: { title: "PF2E_TWEAKS.Forge.GMTitle", icon: "fa-solid fa-screwdriver-wrench", resizable: true },
        position: { width: 760, height: 680 },
        actions: {
            fgmGive: ForgeGMApp.#onGive, fgmNew: ForgeGMApp.#onNew, fgmEdit: ForgeGMApp.#onEdit, fgmDelete: ForgeGMApp.#onDelete,
            fgmSave: ForgeGMApp.#onSave, fgmCancel: ForgeGMApp.#onCancel, fgmImage: ForgeGMApp.#onImage, fgmDeleteMold: ForgeGMApp.#onDeleteMold,
        },
    };

    #editing = null;
    #target = null;
    #filter = { text: "", slot: "", family: "", source: "" };

    static open() {
        if (!game.user.isGM) return;
        return (foundry.applications.instances.get("pf2e-tweaks-forge-gm") ?? new ForgeGMApp()).render({ force: true });
    }

    _onClose() { this.#editing = null; }

    #targets() {
        const list = game.actors.filter((a) => a.type === "character" && a.hasPlayerOwner);
        const rest = game.actors.filter((a) => a.type === "character" && !a.hasPlayerOwner);
        return [...list, ...(game.actors.party ? [game.actors.party] : []), ...rest];
    }

    async _renderHTML() {
        const targets = this.#targets();
        if (!targets.some((a) => a.id === this.#target)) this.#target = targets[0]?.id ?? null;
        const custom = new Set(core.customComponents().map((c) => c.id));
        return gmHtml({
            editing: this.#editing, filter: this.#filter, targets, target: this.#target, molds: core.customMolds(),
            components: core.allComponents().map((c) => ({ ...c, custom: custom.has(c.id), text: core.effectText(c) }))
                .sort((a, b) => b.custom - a.custom || a.name.localeCompare(b.name)),
        }, core.t, core.esc);
    }

    _replaceHTML(result, content) {
        const scroll = content.querySelector(".wm-fgm")?.scrollTop ?? 0;
        content.innerHTML = result;
        const root = content.querySelector(".wm-fgm");
        // filtering only hides rows, so the search box keeps its cursor
        const apply = () => {
            const rows = [...root.querySelectorAll(".wm-fgm-part")];
            let shown = 0;
            for (const row of rows) {
                row.hidden = !matches(row.dataset, this.#filter);
                if (!row.hidden) shown++;
            }
            const count = root.querySelector(".wm-fgm-count");
            if (count) count.textContent = `${shown} / ${rows.length}`;
        };
        root.querySelectorAll("[data-filter]").forEach((el) => el.addEventListener("input", () => {
            this.#filter[el.dataset.filter] = el.value;
            apply();
        }));
        apply();
        root.scrollTop = scroll;
        root.querySelector("form")?.addEventListener("submit", (e) => e.preventDefault());
        root.querySelector("[data-field=target]")?.addEventListener("change", (e) => { this.#target = e.currentTarget.value; });
        root.querySelectorAll("[data-mold]").forEach((el) => el.addEventListener("change", async () => {
            const { mold, key } = el.dataset;
            const value = key === "budget" ? Math.round(Number(el.value) || 0) : el.value.trim();
            await game.settings.set(MODULE_ID, core.S.molds, core.customMolds().map((m) => (m.id === mold ? { ...m, [key]: value || (key === "budget" ? 0 : m.name) } : m)));
        }));
        const cantrip = root.querySelector("input[name=cantrip]");
        cantrip?.addEventListener("dragover", (e) => e.preventDefault());
        cantrip?.addEventListener("drop", async (e) => {
            e.preventDefault();
            const data = foundry.applications.ux.TextEditor.implementation.getDragEventData(e);
            const spell = data?.uuid ? await fromUuid(data.uuid) : null;
            if (spell?.type !== "spell" || !spell.system.traits.value.includes("cantrip")) return ui.notifications.warn(core.t("NotCantrip"));
            cantrip.value = data.uuid;
            root.querySelector("input[name=cantripName]").value = spell.name;
        });
        const drop = root.querySelector(".wm-fgm-drop");
        drop?.addEventListener("dragover", (e) => e.preventDefault());
        drop?.addEventListener("drop", (e) => this.#onDropWeapon(e));
    }

    async #onDropWeapon(event) {
        event.preventDefault();
        const data = foundry.applications.ux.TextEditor.implementation.getDragEventData(event);
        const item = data?.type === "Item" ? await Item.implementation.fromDropData(data) : null;
        const mold = item && moldFromWeapon(item.toObject(), foundry.utils.randomID());
        if (!mold) return ui.notifications.warn(core.t("BadWeapon"));
        await game.settings.set(MODULE_ID, core.S.molds, [...core.customMolds(), mold]);
        this.render();
    }

    static async #onGive(event, target) {
        const actor = game.actors.get(this.#target);
        const def = core.allComponents().find((c) => c.id === target.dataset.id);
        if (actor && def) await core.giveComponent(actor, def);
    }

    static #onNew() {
        this.#editing = { id: foundry.utils.randomID(), name: "", img: "icons/svg/item-bag.svg", slot: "extra", groups: [], cost: 1, chunks: 0, effects: [] };
        this.render();
    }

    /** Editing a built-in component makes a copy of it */
    static #onEdit(event, target) {
        const id = target.dataset.id;
        const own = core.customComponents().find((c) => c.id === id);
        const def = foundry.utils.deepClone(own ?? core.allComponents().find((c) => c.id === id));
        if (!own) def.id = foundry.utils.randomID();
        this.#editing = def;
        this.render();
    }

    static async #onSave() {
        const data = new FormData(this.element.querySelector("form.wm-fgm-editor"));
        const def = readForm(this.#editing.id, (n) => data.get(n), (n) => data.getAll(n));
        if (!def.groups.length) return ui.notifications.warn(core.t("NeedFit"));
        const list = core.customComponents();
        const at = list.findIndex((c) => c.id === def.id);
        await game.settings.set(MODULE_ID, core.S.components, at < 0 ? [...list, def] : list.map((c, i) => (i === at ? def : c)));
        this.#editing = null;
        this.render();
    }

    static #onCancel() { this.#editing = null; this.render(); }

    static #onImage() {
        const input = this.element.querySelector("input[name=img]");
        new foundry.applications.apps.FilePicker.implementation({ type: "image", current: input.value, callback: (path) => { input.value = path; } }).render(true);
    }

    static async #onDelete(event, target) {
        if (!(await DialogV2.confirm({ window: { title: core.t("Edit.Delete") }, content: `<p>${core.t("Edit.DeleteAsk")}</p>`, rejectClose: false }))) return;
        await game.settings.set(MODULE_ID, core.S.components, core.customComponents().filter((c) => c.id !== target.dataset.id));
        this.render();
    }

    static async #onDeleteMold(event, target) {
        await game.settings.set(MODULE_ID, core.S.molds, core.customMolds().filter((m) => m.id !== target.dataset.id));
        this.render();
    }
}
