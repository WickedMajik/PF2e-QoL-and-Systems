import * as core from "./core.js";
import * as finds from "./finds.js";
import { renderFindsHtml } from "./finds-html.js";

const { ApplicationV2 } = foundry.applications.api;

/** GM window to manage the pool of finds: what each item is, its chance and whether it can be found only once */
export class FindsApp extends ApplicationV2 {
    static DEFAULT_OPTIONS = {
        id: "pf2e-tweaks-dig-finds",
        classes: ["pf2e-tweaks-dig", "pf2e-tweaks-finds"],
        tag: "div",
        window: { title: "PF2E_TWEAKS.Dig.Finds.Title", icon: "fa-solid fa-boxes-stacked", resizable: true },
        position: { width: 760, height: 620 },
        actions: {
            findsOpen: FindsApp.#onOpen,
            findsRemove: FindsApp.#onRemove,
            findsPack: FindsApp.#onPack,
            findsFolder: FindsApp.#onFolder,
            findsResetFound: FindsApp.#onResetFound,
            findsResetAll: FindsApp.#onResetAll,
            findsToggleSet: FindsApp.#onToggleSet,
        },
    };

    static instance = null;

    static open() {
        const app = FindsApp.instance ?? new FindsApp();
        return app.render({ force: true });
    }

    async _renderHTML() {
        return renderFindsHtml(
            { finds: await finds.loadFinds(), found: finds.getFound(), disabledSets: finds.getDisabledSets(), maxSpecial: game.settings.get("pf2e-tweaks", "digMaxSpecial") },
            core.t,
        );
    }

    _replaceHTML(result, content) {
        content.innerHTML = result;
    }

    _onFirstRender() {
        FindsApp.instance = this;
    }

    _onClose() {
        if (FindsApp.instance === this) FindsApp.instance = null;
    }

    _onRender() {
        const root = this.element;
        for (const el of root.querySelectorAll("[data-field]")) el.addEventListener("change", (event) => this.#onField(event));
        const drop = root.querySelector(".wm-drop");
        for (const target of [drop, root]) {
            target.addEventListener("dragover", (event) => { event.preventDefault(); drop?.classList.add("over"); });
            target.addEventListener("dragleave", () => drop?.classList.remove("over"));
        }
        root.addEventListener("drop", (event) => this.#onDrop(event));
    }

    async #onField(event) {
        const el = event.currentTarget;
        const uuid = el.closest("[data-uuid]")?.dataset.uuid;
        if (!uuid) return;
        const field = el.dataset.field;
        const value = el.type === "checkbox" ? el.checked : el.type === "number" ? Number(el.value) : el.value;
        const patch = { [field]: value };
        if (field === "mode") patch.tier = null; // tiers differ per kind: fall back to the first one
        await finds.setItemConfig(uuid, patch);
        this.render();
    }

    async #onDrop(event) {
        event.preventDefault();
        this.element.querySelector(".wm-drop")?.classList.remove("over");
        const TE = foundry.applications.ux?.TextEditor?.implementation ?? TextEditor;
        const data = TE.getDragEventData(event);
        if (data?.type !== "Item" || !data.uuid) return;
        const result = await finds.addDroppedItem(data.uuid);
        if (result === "exists") ui.notifications.info(core.t("Finds.AlreadyIn"));
        else if (result) ui.notifications.info(core.t("Finds.Added", { name: result.name }));
        this.render();
    }

    static async #onOpen(event, target) {
        (await fromUuid(target.dataset.uuid))?.sheet?.render(true);
    }

    static async #onRemove(event, target) {
        const item = await fromUuid(target.dataset.uuid);
        if (!item || item.pack) return;
        const ok = await foundry.applications.api.DialogV2.confirm({
            window: { title: core.t("Finds.Remove") }, content: `<p>${core.t("Finds.RemoveConfirm", { name: item.name })}</p>`,
        });
        if (!ok) return;
        await item.delete();
        this.render();
    }

    static async #onPack() {
        game.packs.get(finds.PACK_ID)?.render(true);
    }

    static async #onFolder() {
        const folder = await finds.ensureFolder();
        ui.sidebar?.changeTab?.("items", "primary");
        folder.expand?.(true).catch?.(() => {});
        ui.items?.render?.();
    }

    static async #onResetFound(event, target) {
        await finds.resetFound(target.dataset.uuid);
        this.render();
    }

    static async #onToggleSet(event, target) {
        await finds.setSetEnabled(target.dataset.set, target.classList.contains("off"));
        this.render();
    }

    static async #onResetAll() {
        await finds.resetFound();
        this.render();
    }
}
