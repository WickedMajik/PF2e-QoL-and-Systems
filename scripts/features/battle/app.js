import * as core from "./core.js";
import { fromForm, normalize, parseRules } from "./rules.js";
import { windowHtml } from "./view.js";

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
        return windowHtml({ library: core.library(), active: core.activeList(), editing: this.editing }, core.t);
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
        });
        form?.addEventListener("submit", (event) => event.preventDefault());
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
