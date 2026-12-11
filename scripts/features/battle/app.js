import * as core from "./core.js";
import { VALUED, cleanEntry, fromForm, normalize, parseConditions, parseRules } from "./rules.js";
import { chipHtml, windowHtml } from "./view.js";

const { ApplicationV2 } = foundry.applications.api;

/** The GM window: library of effects on the left, running effects or the editor on the right */
export class BattleApp extends ApplicationV2 {
    static DEFAULT_OPTIONS = {
        id: "pf2e-tweaks-battle",
        classes: ["pf2e-tweaks-battle"],
        tag: "div",
        window: { title: "PF2E_TWEAKS.Battle.Title", icon: "fa-solid fa-burst", resizable: true },
        position: { width: 860, height: 680 },
        actions: {
            beActivate: (event, target) => core.activate(target.dataset.id),
            beTrigger: (event, target) => core.triggerNow(target.dataset.key),
            beTriggerOn: (event, target) => core.triggerOn(target.dataset.key),
            beEnd: (event, target) => core.end(target.dataset.key),
            beEndAll: () => core.end(null),
            beRefill: (event, target) => core.refill(target.dataset.key),
            beNew: BattleApp.#onNew,
            beEdit: BattleApp.#onEdit,
            beSave: BattleApp.#onSave,
            beCancel: BattleApp.#onCancel,
            beDelete: BattleApp.#onDelete,
            beImage: BattleApp.#onImage,
        },
    };

    static instance = null;
    editing = null;

    static open() {
        if (!game.user.isGM) return;
        const app = BattleApp.instance ?? new BattleApp();
        return app.render({ force: true });
    }

    /** Redraw after a state change; the editor is left alone so typed text is never lost */
    static refresh() {
        const app = BattleApp.instance;
        if (app && !app.editing) app.render();
    }

    _onFirstRender() {
        BattleApp.instance = this;
    }

    _onClose() {
        if (BattleApp.instance === this) BattleApp.instance = null;
        this.editing = null;
    }

    async _renderHTML() {
        const editing = this.editing ? core.withLinks(this.editing) : null;
        return windowHtml({ library: core.library(), active: core.activeList(), editing }, core.t);
    }

    _replaceHTML(result, content) {
        const scroll = content.querySelector(".wm-be-library")?.scrollTop ?? 0;
        content.innerHTML = result;
        const library = content.querySelector(".wm-be-library");
        if (library) library.scrollTop = scroll;
    }

    _onRender() {
        const form = this.element.querySelector("form.wm-be-editor");
        form?.addEventListener("change", (event) => {
            if (event.target.name === "kind") form.dataset.kind = event.target.value;
            if (event.target.name === "check.type") form.dataset.check = event.target.value;
            if (event.target.name === "when") form.dataset.when = event.target.value;
        });
        for (const zone of form?.querySelectorAll(".wm-be-drop") ?? []) this.#wireDrop(zone);
        form?.addEventListener("submit", (event) => event.preventDefault());
    }

    /** Conditions and effects: drop from anywhere, or pick a condition from the list */
    #wireDrop(zone) {
        const store = zone.querySelector("input[type=hidden]");
        const chips = zone.querySelector(".wm-be-chips");
        const list = () => parseConditions(store.value);
        const write = (entries) => {
            store.value = JSON.stringify(entries);
            chips.innerHTML = entries.map((e) => chipHtml(e, core.t)).join("");
        };
        const add = (entry) => {
            const clean = cleanEntry(entry);
            if (clean) write(parseConditions([...list(), clean]));
        };
        const withLink = (slug) => {
            const item = game.pf2e.ConditionManager.getCondition(slug);
            return { kind: "condition", slug, value: VALUED.has(slug) ? 1 : null, uuid: item?.sourceId ?? item?.uuid ?? "", name: item?.name.replace(/\s+\d+$/, "") ?? "", img: item?.img ?? "" };
        };
        zone.querySelector("[data-add-condition]").addEventListener("change", (event) => {
            if (event.target.value) add(withLink(event.target.value));
            event.target.value = "";
        });
        chips.addEventListener("click", (event) => {
            const chip = event.target.closest("[data-chip-remove]")?.closest(".wm-be-chip");
            if (!chip) return;
            const index = [...chips.children].indexOf(chip);
            write(list().filter((_, i) => i !== index));
        });
        chips.addEventListener("change", (event) => {
            if (!event.target.matches("[data-chip-value]")) return;
            const index = [...chips.children].indexOf(event.target.closest(".wm-be-chip"));
            write(list().map((e, i) => (i === index ? { ...e, value: Number(event.target.value) || 1 } : e)));
        });
        zone.addEventListener("dragover", (event) => event.preventDefault());
        zone.addEventListener("drop", async (event) => {
            event.preventDefault();
            let data;
            try { data = JSON.parse(event.dataTransfer.getData("text/plain")); } catch { return; }
            const item = data?.type === "Item" && data.uuid ? await fromUuid(data.uuid) : null;
            if (!item || !["condition", "effect"].includes(item.type)) return ui.notifications.warn(core.t("OnlyEffects"));
            // keep the compendium original when the dragged item sits on a creature that may be deleted later
            const uuid = (item.parent && item.sourceId) || item.uuid;
            if (item.type === "effect") return add({ kind: "effect", slug: item.slug ?? "", uuid, name: item.name, img: item.img });
            if (item.slug === "persistent-damage") return ui.notifications.warn(core.t("UsePersistent"));
            add({ ...withLink(item.slug), value: item.system.value?.isValued ? item.system.value.value ?? 1 : null });
        });
    }

    static #onNew() {
        this.editing = normalize({ name: core.t("NewName") });
        this.render();
    }

    static #onEdit(event, target) {
        const def = core.library().find((d) => d.id === target.dataset.id);
        if (!def) return;
        const { preset, ...clean } = foundry.utils.deepClone(def);
        // presets are never changed: editing one makes your own copy
        this.editing = preset ? { ...clean, id: "", name: core.t("CopyName", { name: clean.name }) } : clean;
        this.render();
    }

    static async #onSave() {
        const form = this.element.querySelector("form.wm-be-editor");
        const data = {};
        for (const el of form.elements) if (el.name) data[el.name] = el.type === "checkbox" ? el.checked : el.value;
        if (parseRules(data.rules) === null) return ui.notifications.warn(core.t("BadJson"));
        const def = fromForm(data);
        this.editing = null;
        await core.saveEffect(def);
        this.render();
    }

    static #onCancel() {
        this.editing = null;
        this.render();
    }

    static async #onDelete(event, target) {
        const ok = await foundry.applications.api.DialogV2.confirm({ window: { title: core.t("Delete") }, content: `<p>${core.t("DeleteConfirm")}</p>` });
        if (!ok) return;
        this.editing = null;
        await core.deleteEffect(target.dataset.id);
        this.render();
    }

    static #onImage() {
        const input = this.element.querySelector("input[name=img]");
        const Picker = foundry.applications?.apps?.FilePicker?.implementation ?? FilePicker;
        new Picker({ type: "image", current: input.value, callback: (path) => (input.value = path) }).render(true);
    }
}
