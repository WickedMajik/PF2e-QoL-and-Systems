import * as core from "./slot-core.js";
import { partyMembers } from "./core.js";
import { renderSlotHtml } from "./slot-view.js";
import { SPIN_MS } from "./slot-rules.js";

const { ApplicationV2 } = foundry.applications.api;

/** The Gilded Skull window: everybody sees the same spin, each client plays it from the moment it hears of it */
export class SlotApp extends ApplicationV2 {
    static DEFAULT_OPTIONS = {
        id: "pf2e-tweaks-slot",
        classes: ["pf2e-tweaks-slot"],
        tag: "div",
        window: { title: "PF2E_TWEAKS.Slot.Title", icon: "fa-solid fa-skull", resizable: true },
        position: { width: 620, height: "auto" },
        actions: {
            slotSelect: SlotApp.#onSelect,
            slotSpin: SlotApp.#onSpin,
            slotToggleOpen: SlotApp.#onToggleOpen,
            slotToggleItems: SlotApp.#onToggleItems,
            slotGive: SlotApp.#onGive,
            slotRemoveItem: SlotApp.#onRemoveItem,
        },
    };

    static instance = null;

    static open() {
        const app = SlotApp.instance ?? new SlotApp();
        return app.render({ force: true });
    }

    static refresh() {
        SlotApp.instance?.render();
    }

    #selected = null;
    #showItems = false;
    #seen = core.getState().spin?.id ?? null; // a spin made before the window opened is not replayed
    #startedAt = 0;
    #timer = null;

    async _renderHTML() {
        const state = core.getState();
        const spin = state.spin;
        if (spin && spin.id !== this.#seen) {
            this.#seen = spin.id;
            this.#startedAt = Date.now();
            clearTimeout(this.#timer);
            this.#timer = setTimeout(() => this.render(), SPIN_MS + 50);
        }
        const elapsed = Date.now() - this.#startedAt;
        const players = partyMembers().map((a) => ({ id: a.id, name: a.name, mine: a.isOwner, ...core.wallet(a.id) }));
        const mine = players.filter((p) => p.mine);
        if (!mine.some((p) => p.id === this.#selected)) {
            this.#selected = (mine.find((p) => p.id === game.user.character?.id) ?? mine[0])?.id ?? null;
        }
        return renderSlotHtml({
            isGM: game.user.isGM, open: state.open, spin, turning: !!spin && elapsed < SPIN_MS, elapsed, players,
            selected: this.#selected, luckyEvery: core.luckyEvery(), items: game.user.isGM ? core.getItems() : [],
            showItems: this.#showItems, resultText: spin ? core.resultText(spin) : "", t: core.t,
        });
    }

    _replaceHTML(result, content) {
        content.innerHTML = result;
    }

    _onFirstRender() {
        SlotApp.instance = this;
    }

    _onRender() {
        for (const box of this.element.querySelectorAll("input[data-once]")) {
            box.addEventListener("change", () => core.setItemOnce(box.closest("[data-id]").dataset.id, box.checked));
        }
        const drop = this.element.querySelector(".wm-slot-drop");
        if (!drop) return;
        drop.addEventListener("dragover", (event) => event.preventDefault());
        drop.addEventListener("drop", async (event) => {
            event.preventDefault();
            const TE = foundry.applications.ux?.TextEditor?.implementation ?? TextEditor;
            const data = TE.getDragEventData(event);
            if (data?.type === "Item" && data.uuid) await core.addItem(data.uuid);
        });
    }

    _onClose() {
        clearTimeout(this.#timer);
        if (SlotApp.instance === this) SlotApp.instance = null;
    }

    static #onSelect(event, target) {
        this.#selected = target.dataset.actor;
        this.render();
    }

    static async #onSpin(event, target) {
        if (!this.#selected) return;
        target.disabled = true;
        await core.requestSpin(this.#selected);
        setTimeout(() => this.rendered && this.render(), 1500); // brings the button back if the spin was refused
    }

    static async #onToggleOpen() {
        await core.setOpen(!core.getState().open);
    }

    static #onToggleItems() {
        this.#showItems = !this.#showItems;
        this.render();
    }

    static async #onGive() {
        const amount = Math.round(Number(this.element.querySelector("input[data-give]")?.value));
        if (game.user.isGM && this.#selected && Number.isFinite(amount) && amount) await core.grantTokens({ [this.#selected]: amount });
    }

    static async #onRemoveItem(event, target) {
        await core.removeItem(target.dataset.id);
    }
}
