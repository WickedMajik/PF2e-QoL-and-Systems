/** The small "Battle Effects" button at the top of the screen and its list */
import * as core from "./core.js";
import { BattleApp } from "./app.js";
import { hudHtml } from "./view.js";

const ID = "pf2e-tweaks-battle-hud";
const KEY = "pf2e-tweaks.battleHud";
let open = false;

const saved = () => {
    try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; }
};

/** Descriptions may hold @UUID links and inline rolls */
export async function enrichDescriptions(root) {
    const enricher = foundry.applications?.ux?.TextEditor?.implementation;
    if (!enricher) return;
    for (const el of root.querySelectorAll(".wm-be-desc")) el.innerHTML = await enricher.enrichHTML(el.innerHTML, {});
}

export function renderHud() {
    const isGM = game.user.isGM;
    const items = core.activeList().filter((a) => isGM || a.def.visibility !== "hidden");
    let el = document.getElementById(ID);
    // players see it when something is active; the GM also during any encounter, to reach the library
    if (!items.length && !(isGM && game.combat)) return el?.remove();
    if (!el) {
        el = document.createElement("div");
        el.id = ID;
        const pos = saved();
        if (pos) Object.assign(el.style, { left: `${Math.min(pos.x, window.innerWidth - 80)}px`, top: `${Math.min(pos.y, window.innerHeight - 40)}px`, transform: "none" });
        el.addEventListener("click", onClick);
        el.addEventListener("pointerdown", onDrag);
        document.body.append(el);
    }
    el.innerHTML = hudHtml({ items, isGM, open }, core.t);
    enrichDescriptions(el);
}

function onClick(event) {
    const target = event.target.closest("[data-hud]");
    const action = target?.dataset.hud;
    if (action === "toggle") {
        open = !open;
        renderHud();
    } else if (action === "manage") BattleApp.open();
    else if (action === "trigger") core.triggerNow(target.dataset.key);
    else if (action === "triggerOn") core.triggerOn(target.dataset.key);
}

function onDrag(event) {
    if (!event.target.closest("[data-hud=grip]")) return;
    event.preventDefault();
    const el = event.currentTarget;
    const rect = el.getBoundingClientRect();
    const dx = event.clientX - rect.left;
    const dy = event.clientY - rect.top;
    const move = (e) => Object.assign(el.style, { left: `${e.clientX - dx}px`, top: `${e.clientY - dy}px`, transform: "none" });
    const up = () => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
        const r = el.getBoundingClientRect();
        try { localStorage.setItem(KEY, JSON.stringify({ x: r.left, y: r.top })); } catch { /* position is only a convenience */ }
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
}
