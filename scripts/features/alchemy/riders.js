/**
 * Bomb riders (off-guard, dazzled, slowed) as effects: the bomb's damage card gets a button per rider that puts the
 * effect on the target. A player cannot edit a target they do not own, so the active GM client does it over the socket.
 */
import { MODULE_ID } from "../../config.js";
import { effectSource, riderEffect } from "./rules.js";
import { esc, t } from "./core.js";

const SOCKET = `module.${MODULE_ID}`;

/** The riders stored on the bomb that threw this card */
const ridersOf = (message) => {
    const item = message.item;
    return item?.type === "weapon" ? item.flags?.[MODULE_ID]?.alchemy?.riders ?? [] : [];
};

export function onRenderChat(message, html) {
    try {
        if (message.flags?.pf2e?.context?.type !== "damage-roll") return;
        const riders = ridersOf(message);
        if (!riders.length) return;
        const root = html instanceof HTMLElement ? html : html?.[0];
        if (!root || root.querySelector(".wm-al-riders") || !(game.user.isGM || message.author?.id === game.user.id)) return;
        const box = document.createElement("div");
        box.className = "wm-al-riders";
        box.innerHTML = riders.map((r, i) => `<button type="button" data-rider="${i}"><i class="fa-solid fa-droplet"></i> ${esc(t("Apply", { name: t(`Rider.${r.code}`) }))}</button>`).join("");
        box.addEventListener("click", (event) => {
            const index = event.target.closest("[data-rider]")?.dataset.rider;
            if (index !== undefined) apply(message, riders[index]);
        });
        (root.querySelector(".message-content") ?? root).append(box);
    } catch (error) {
        console.error("PF2e WickedMajik | Alchemy riders", error);
    }
}

/** Targeted tokens, or the one the strike was aimed at */
async function targetsOf(message) {
    const targeted = [...game.user.targets].map((token) => token.actor).filter(Boolean);
    if (targeted.length) return targeted;
    const uuid = message.flags?.pf2e?.context?.target?.token;
    const token = uuid ? await fromUuid(uuid) : null;
    return token?.actor ? [token.actor] : [];
}

async function apply(message, rider) {
    const targets = await targetsOf(message);
    if (!targets.length) return ui.notifications.warn(t("NoTarget"));
    for (const actor of targets) {
        const request = { type: "alchemy-rider", userId: game.user.id, actorUuid: actor.uuid, code: rider.code, feet: rider.feet, origin: message.actor?.uuid ?? null };
        if (actor.isOwner) await put(request);
        else if (game.users.activeGM) game.socket.emit(SOCKET, request);
        else return ui.notifications.warn(t("NoGM"));
        ui.notifications.info(t("Applied", { name: t(`Rider.${rider.code}`), target: actor.name }));
    }
}

/** Puts the effect on the actor, replacing the same one from an earlier hit. The effect is rebuilt here from the rider's code, never taken from the message. */
async function put({ actorUuid, code, feet, origin }) {
    const actor = await fromUuid(actorUuid);
    const effect = riderEffect(code, Number(feet) || 5);
    if (!actor?.createEmbeddedDocuments || !effect) return;
    const name = t("EffectName", { name: t(`Rider.${code}`) });
    const old = actor.items.filter((i) => i.type === "effect" && i.name === name).map((i) => i.id);
    if (old.length) await actor.deleteEmbeddedDocuments("Item", old);
    const source = effectSource(effect, { name, description: `<p>${esc(t(`Note.${code}`, { feet }))}</p>` });
    if (origin) source.system.context = { origin: { actor: origin, token: null, item: null, spellcasting: null, rollOptions: [] }, target: null, roll: null };
    await actor.createEmbeddedDocuments("Item", [source]);
}

export function registerSocket() {
    game.socket.on(SOCKET, (msg) => {
        if (msg?.type !== "alchemy-rider" || !game.user.isActiveGM || !game.users.get(msg.userId)) return;
        put(msg).catch((error) => console.error("PF2e WickedMajik | Alchemy rider", error));
    });
}
