/** Builds the HTML of the Resonator window. Pure: everything comes in through `v`, so it can be tested without Foundry. */
import { buildResonator, describeComponent, setPreview } from "./build.js";
import { UPGRADE_COST, upgradeInfo } from "./upgrade.js";
import { COMPONENTS, ROMAN, SETS, SLOTS, SLOT_ICON, componentById, setById } from "./data.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const compName = (c) => componentById(c.cid)?.name ?? c.cid;

/**
 * @param {object} v
 * @param {string} v.actorName
 * @param {number} v.level
 * @param {boolean} v.canEdit  may change components right now
 * @param {boolean} v.unlocked daily preparations are open
 * @param {boolean} v.isGM
 * @param {boolean} v.isOwner
 * @param {{id: string, set: string, slot: string, rank: number}[]} v.pool the party's uninstalled components
 * @param {Record<string, object|null>} v.slots installed components
 * @param {{comp: object, actorId: string, actorName: string}[]} v.equipped components installed in any character's device
 * @param {{kind: "pool"|"slot"|"worn", id?: string, slot?: string}|null} v.selected
 * @param {{set: string, slot: string, rank: number}} v.gm values of the GM's "give" form
 * @param {{target: string, chosen: string[]}|null} v.feed the player is choosing spares to feed into `target`
 * @param {boolean} v.canFeed may raise tiers (owner or GM)
 * @param {number|null} [v.brewsLeft] daily Chemist brews left (null when the ability is not unlocked)
 * @param {(key: string, data?: object) => string} v.t
 */
export function renderDevice(v) {
    const { t } = v;
    const installed = Object.values(v.slots).filter(Boolean);
    const built = buildResonator(installed);
    return `<div class="wm-dev">
        <aside class="wm-dev-bay" data-drop="bay">${bay(v)}</aside>
        <main class="wm-dev-main">
            ${faceplate(v, built)}
            ${detail(v)}
            ${setPanel(v, installed)}
            ${v.isGM ? gmTools(v) : ""}
        </main></div>`;
}

function chipStyle(c) { return `--c:${setById(c.set).color}`; }

/* ---------- the party's component list (left) ---------- */

function bay(v) {
    const { t } = v;
    const entries = [...v.pool.map((comp) => ({ comp, wearer: null })), ...v.equipped.map((e) => ({ comp: e.comp, wearer: e }))];
    const groups = SETS.map((set) => {
        const list = entries.filter((e) => e.comp.set === set.id)
            .sort((a, b) => SLOTS.indexOf(a.comp.slot) - SLOTS.indexOf(b.comp.slot) || !!a.wearer - !!b.wearer || b.comp.rank - a.comp.rank);
        if (!list.length) return "";
        const tiles = list.map((e) => tile(v, set, e)).join("");
        return `<div class="wm-bay-group" style="--c:${set.color}"><h5><i class="${set.icon}"></i> ${esc(set.name)}</h5><ul>${tiles}</ul></div>`;
    }).join("");
    return `<header><i class="fa-solid fa-boxes-stacked"></i> ${t("Bay")} <span class="wm-bay-count" data-tooltip="${esc(t("BayCount"))}">${v.pool.length}</span></header>
        <div class="wm-bay-list">${groups || `<p class="wm-dev-hint">${t("BayEmpty")}</p>`}</div>
        <p class="wm-dev-hint wm-bay-foot"><i class="fa-solid fa-hand-pointer"></i> ${t("BayHint")}</p>`;
}

/** One line of the list. A free component can be dragged; an equipped one names its wearer and stays put. */
function tile(v, set, { comp: c, wearer }) {
    const { t } = v;
    const kind = wearer ? "worn" : "pool";
    const sel = (v.selected?.kind === kind && v.selected.id === c.id)
        || (!!wearer && v.selected?.kind === "slot" && v.slots[v.selected.slot]?.id === c.id);
    const attrs = wearer ? "" : ` draggable="true" data-comp="${esc(c.id)}"`;
    const feedTarget = v.feed ? v.pool.find((x) => x.id === v.feed.target) : null;
    const feedClass = !feedTarget || wearer ? "" : c.id === feedTarget.id ? " feed-target" : c.rank !== feedTarget.rank ? " feed-off" : v.feed.chosen.includes(c.id) ? " feedable chosen" : " feedable";
    const worn = wearer ? `<small class="wm-respart-wearer"><i class="fa-solid fa-user"></i> ${esc(t("EquippedBy", { name: wearer.actorName }))}</small>` : "";
    return `<li class="wm-respart${wearer ? " worn" : ""}${sel ? " sel" : ""}${feedClass}"${attrs} style="${chipStyle(c)}" data-action="resSelect" data-kind="${kind}" data-id="${esc(c.id)}">
        <i class="${set.icon} wm-respart-set"></i>
        <span class="wm-respart-name">${esc(compName(c))}<small>${esc(set.name)} ${esc(cap(c.slot))}</small>${worn}</span>
        <i class="${SLOT_ICON[c.slot]} wm-respart-slot" data-tooltip="${esc(t(`Slot.${c.slot}`))}"></i>
        <span class="wm-rank">${ROMAN[c.rank]}</span></li>`;
}

/* ---------- the device itself ---------- */

function faceplate(v, built) {
    const { t } = v;
    const sockets = SLOTS.map((slot) => socket(v, slot)).join("");
    const links = built.sets.length
        ? built.sets.map((s) => {
            const set = setById(s.id);
            return `<span class="wm-link${s.unlocked ? " on" : ""}" style="--c:${set.color}"><i class="${set.icon}"></i> ${esc(s.name)} <b>${s.pieces}/3</b>${s.unlocked ? ` <em>${esc(s.ability)}</em>` : ""}</span>`;
        }).join("")
        : `<span class="wm-link off">${t("NoLinks")}</span>`;
    const led = v.unlocked
        ? `<span class="wm-led ready"></span> ${t("StatusOpen")}`
        : `<span class="wm-led sealed"></span> ${t("StatusSealed")}`;
    const lock = v.unlocked
        ? (v.isOwner ? `<button type="button" class="wm-btn" data-action="resLock"><i class="fa-solid fa-lock"></i> ${t("Lock")}</button>` : "")
        : (v.isGM ? `<button type="button" class="wm-btn" data-action="resUnlock"><i class="fa-solid fa-lock-open"></i> ${t("UnlockButton")}</button>` : "");
    return `<section class="wm-faceplate${v.canEdit ? "" : " sealed"}">
        <header><div class="wm-plate-title"><img class="wm-plate-icon" src="modules/pf2e-tweaks/assets/resonator.svg" alt=""> ${t("DeviceName")}<small>${esc(v.actorName)}</small></div>
            <div class="wm-status">${led}</div>${lock}</header>
        <div class="wm-runes" aria-hidden="true">ᚠ ᚢ ᚦ ᚨ ᚱ ᚲ ᚷ ᚹ ᚺ ᚾ ᛁ ᛃ ᛇ ᛈ ᛉ ᛊ</div>
        <div class="wm-sockets"><svg class="wm-circuit" viewBox="0 0 300 100" preserveAspectRatio="none" aria-hidden="true"><path d="M20 62H280" /></svg>${sockets}</div>
        <div class="wm-links">${links}</div></section>`;
}

function socket(v, slot) {
    const { t } = v;
    const c = v.slots[slot];
    const sel = v.selected?.kind === "slot" && v.selected.slot === slot;
    const inner = c
        ? `<div class="wm-plug" ${v.canEdit ? 'draggable="true"' : ""} data-from="${slot}" style="${chipStyle(c)}"><i class="${setById(c.set).icon}"></i><b>${esc(compName(c))}</b><small>${esc(setById(c.set).name)}</small><span class="wm-rank">${ROMAN[c.rank]}</span></div>`
        : `<div class="wm-port-empty"><i class="${SLOT_ICON[slot]}"></i><span>${t("Empty")}</span></div>`;
    return `<div class="wm-socket${c ? " filled" : ""}${sel ? " sel" : ""}" data-slot="${slot}" data-drop="${slot}" ${c ? `style="${chipStyle(c)}"` : ""} data-action="resSelect" data-kind="slot" data-id="${slot}">
        <div class="wm-socket-label"><i class="${SLOT_ICON[slot]}"></i> ${t(`Slot.${slot}`)} <small>${t(`Role.${slot}`)}</small></div>
        <div class="wm-port">${inner}</div></div>`;
}

/* ---------- details of the selection ---------- */

function detail(v) {
    const { t } = v;
    let c = null;
    let from = null;
    if (v.selected?.kind === "pool") { c = v.pool.find((x) => x.id === v.selected.id) ?? null; from = "pool"; }
    else if (v.selected?.kind === "slot") { c = v.slots[v.selected.slot] ?? null; from = "slot"; }
    let wearer = null;
    if (v.selected?.kind === "worn") {
        wearer = v.equipped.find((e) => e.comp.id === v.selected.id) ?? null;
        c = wearer?.comp ?? null;
        from = "worn";
    }
    if (!c) return `<section class="wm-detail empty"><p class="wm-dev-hint"><i class="fa-solid fa-circle-info"></i> ${t("DetailHint")}</p></section>`;
    const set = setById(c.set);
    const owned = Object.values(v.slots).filter((s) => s?.set === c.set).length;
    const after = from === "pool" ? Math.min(3, owned - (v.slots[c.slot]?.set === c.set ? 1 : 0) + 1) : owned;
    let unlock = after >= 2 ? `<p class="wm-detail-set"><i class="${set.icon}"></i> ${t("SetNote", { set: set.name, n: after, ability: set.ability.name })}</p>` : `<p class="wm-detail-set dim"><i class="${set.icon}"></i> ${t("SetNone", { set: set.name })}</p>`;
    if (from === "worn") unlock = ""; // the note about this device's set does not apply to someone else's component
    const action = from === "worn"
        ? `<span class="wm-dev-hint"><i class="fa-solid fa-user"></i> ${esc(t("EquippedBy", { name: wearer.actorName }))}</span>`
        : from === "pool"
        ? `<button type="button" class="wm-btn primary" data-action="resInstall" data-comp="${esc(c.id)}"><i class="fa-solid fa-plug-circle-plus"></i> ${t("Install")}</button>`
        : `<button type="button" class="wm-btn" data-action="resRemove" data-slot="${c.slot}"><i class="fa-solid fa-eject"></i> ${t("Remove")}</button>`;
    if (from === "pool" && v.feed?.target === c.id) return feedPanel(v, c, set);
    const upgrade = from === "pool" ? upgradeBlock(v, c) : "";
    const swap = from === "pool" && v.slots[c.slot] ? `<p class="wm-dev-hint">${t("SwapNote", { name: compName(v.slots[c.slot]) })}</p>` : "";
    return `<section class="wm-detail" style="--c:${set.color}">
        <header><i class="${set.icon} wm-detail-icon"></i><div><h4>${esc(compName(c))} <span class="wm-rank">${ROMAN[c.rank]}</span></h4>
            <small><i class="${SLOT_ICON[c.slot]}"></i> ${t(`Slot.${c.slot}`)} · ${t(`Role.${c.slot}`)} · ${t("Rank")} ${ROMAN[c.rank]}</small></div></header>
        <p>${esc(describeComponent(c))}</p>${unlock}${swap}${upgrade}
        <div class="wm-detail-actions">${action}${v.canEdit || from === "worn" ? "" : `<span class="wm-dev-hint"><i class="fa-solid fa-lock"></i> ${t("Refused")}</span>`}</div></section>`;
}

/** "Raise this component's tier": says why it is not possible yet, or offers the button */
function upgradeBlock(v, c) {
    const { t } = v;
    const info = upgradeInfo(c, v.pool, v.level);
    const text = {
        max: t("UpgradeMax"),
        level: t("UpgradeLevel", { next: ROMAN[info.next], level: info.level }),
        spares: t("UpgradeSpares", { n: info.need, tier: ROMAN[c.rank], have: info.have, next: ROMAN[info.next] }),
        ok: t("UpgradeHint", { n: UPGRADE_COST, tier: ROMAN[c.rank], next: ROMAN[info.next] }),
    }[info.status];
    if (!text) return "";
    const button = info.status === "ok" && v.canFeed
        ? ` <button type="button" class="wm-btn" data-action="resFeedStart" data-comp="${esc(c.id)}"><i class="fa-solid fa-arrow-up-right-dots"></i> ${t("Upgrade")}</button>` : "";
    return `<p class="wm-detail-upgrade${info.status === "ok" ? "" : " dim"}"><i class="fa-solid fa-arrow-up-right-dots"></i> ${esc(text)}${button}</p>`;
}

/** While feeding: pick the spares in the list, then confirm */
function feedPanel(v, c, set) {
    const { t } = v;
    const picked = v.feed.chosen.map((id) => v.pool.find((x) => x.id === id)).filter(Boolean);
    const ready = picked.length === UPGRADE_COST;
    return `<section class="wm-detail wm-feed" style="--c:${set.color}">
        <header><i class="fa-solid fa-arrow-up-right-dots wm-detail-icon"></i><div><h4>${esc(compName(c))} <span class="wm-rank">${ROMAN[c.rank]}</span> → <span class="wm-rank">${ROMAN[c.rank + 1]}</span></h4>
            <small>${t("FeedTitle")}</small></div></header>
        <p>${esc(t("FeedPick", { n: UPGRADE_COST, tier: ROMAN[c.rank], chosen: picked.length }))}</p>
        <ul class="wm-feed-list">${picked.map((x) => `<li style="--c:${setById(x.set).color}"><i class="${setById(x.set).icon}"></i> ${esc(compName(x))}</li>`).join("")}</ul>
        <div class="wm-detail-actions">
            <button type="button" class="wm-btn primary" data-action="resFeedConfirm"${ready ? "" : " disabled"}><i class="fa-solid fa-fire"></i> ${t("FeedConfirm")}</button>
            <button type="button" class="wm-btn" data-action="resFeedCancel"><i class="fa-solid fa-xmark"></i> ${t("FeedCancel")}</button></div>
        <p class="wm-dev-hint">${t("FeedWarning")}</p></section>`;
}

/* ---------- set bonuses ---------- */

function setPanel(v, installed) {
    const { t } = v;
    const rows = SETS.map((set) => {
        const mine = installed.filter((c) => c.set === set.id);
        const pieces = Math.min(3, mine.length);
        if (pieces < 2) return ""; // a set bonus is revealed only once it is active
        const tiers = setPreview(set.id).filter((p) => pieces >= p.pieces).map((p) => {
            const name = p.pieces === 2 ? set.ability.name : `${set.ability.name}+`;
            return `<li class="on"><b>${p.pieces} ${t("Pieces")}: ${esc(name)}</b> <span class="wm-cost">${esc(p.cost)}</span><br>${esc(p.body)}</li>`;
        }).join("");
        const pips = [0, 1, 2].map((n) => `<i class="wm-pip${n < pieces ? " on" : ""}"></i>`).join("");
        const brew = set.id === "chemist" && v.isOwner
            ? `<p class="wm-set-action"><button type="button" class="wm-btn" data-action="resBrew"${(v.brewsLeft ?? 0) > 0 ? "" : " disabled"}><i class="fa-solid fa-flask"></i> ${t("Brew")}</button> <span class="wm-dev-hint">${t("BrewLeft", { n: v.brewsLeft ?? 0 })}</span></p>` : "";
        return `<div class="wm-set${pieces >= 2 ? " active" : ""}" style="--c:${set.color}"><h5><i class="${set.icon}"></i> ${esc(set.name)} <span class="wm-pips">${pips}</span></h5><ul>${tiers}</ul>${brew}</div>`;
    }).join("");
    return `<section class="wm-sets"><h4><i class="fa-solid fa-link"></i> ${t("SetBonuses")}</h4>${rows || `<p class="wm-dev-hint">${t("NoSetsYet")}</p>`}</section>`;
}

/* ---------- GM ---------- */

function gmTools(v) {
    const { t } = v;
    const groups = SETS.map((set) => `<optgroup label="${esc(set.name)}">${COMPONENTS.filter((c) => c.set === set.id).map((c) => `<option value="${c.id}"${v.gm.cid === c.id ? " selected" : ""}>${esc(c.name)} (${esc(t(`Slot.${c.slot}`))})</option>`).join("")}</optgroup>`).join("");
    return `<details class="wm-res-gm"><summary><i class="fa-solid fa-screwdriver-wrench"></i> ${t("GmAdd")}</summary><div>
        <select data-gm="cid">${groups}</select>
        <select data-gm="rank">${[1, 2, 3].map((r) => `<option value="${r}"${v.gm.rank === r ? " selected" : ""}>${t("Rank")} ${ROMAN[r]}</option>`).join("")}</select>
        <button type="button" class="wm-btn" data-action="resAdd"><i class="fa-solid fa-plus"></i> ${t("Add")}</button></div></details>`;
}
