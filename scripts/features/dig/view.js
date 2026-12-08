/** Builds the HTML of the Dig window from the state. Pure: everything it needs comes in `v`. */
import { FOCUS_OPTIONS, LOCATION_KEYS } from "./data.js";
import { dcFor } from "./loot.js";

const esc = (text) => String(text ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/**
 * @param {object} state dig state
 * @param {object} v view data
 * @param {boolean} v.isGM
 * @param {(key: string, data?: object) => string} v.t localize under PF2E_TWEAKS.Dig
 * @param {Record<string, {isOwner: boolean, skills: {slug: string, label: string, mod: number}[]}>} v.actors
 * @param {{value: number, max: number}} v.pity
 * @param {{level: number, baseDc: number, location: string}} v.defaults values for the start form
 */
export function renderDigHtml(state, v) {
    // with tokens, "artifacts" are called tokens everywhere in this window
    const tokens = state.phase === "idle" ? !!v.tokenMode : !!state.tokens;
    const base = v.t;
    const t = tokens ? (key, data) => base(key === "Focus.artifact" ? "Focus.tokens" : key, data) : base;
    v = { ...v, t, tokens };
    const parts = [];
    parts.push(header(state, v));
    parts.push(sceneHtml(state));
    if (state.phase === "idle") parts.push(idle(v));
    else if (state.phase === "rolling") parts.push(rolling(state, v));
    else parts.push(results(state, v));
    return parts.join("");
}


/* ---------- dig site scene ---------- */

/** How deep the trench is, 0..1: idle 0, rolling = share of rolls done, results 1 */
export function digDepth(state) {
    if (state.phase === "idle") return 0;
    const players = Object.values(state.participants ?? {});
    if (state.phase === "rolling") return players.length ? players.filter((p) => p.status !== "pending").length / players.length : 0;
    return 1;
}

/** Cross-section of an excavation drawn in SVG; the trench deepens as people roll */
export function sceneHtml(state) {
    const depth = digDepth(state);
    const trench = Math.round(10 + depth * 58);
    const finds = [
        { y: 66, at: 0.2, svg: '<ellipse cx="262" cy="66" rx="9" ry="4" fill="#c9a36a"/><path d="M253 66h18" stroke="#6b4a26" stroke-width="1"/>' },
        { y: 80, at: 0.45, svg: '<path d="M318 80l14-3 6 4-12 3z" fill="#e8dcc0"/><circle cx="318" cy="80" r="2.5" fill="#e8dcc0"/>' },
        { y: 94, at: 0.7, svg: '<circle cx="290" cy="95" r="6" fill="none" stroke="#e0a43a" stroke-width="2.5"/><circle cx="290" cy="89" r="2" fill="#7cf29a"/>' },
        { y: 108, at: 0.95, svg: '<path d="M272 108l8-9 8 9-8 7z" fill="#b66bff" opacity=".85"/>' },
    ].map((f) => `<g class="wm-scene-find${depth >= f.at ? " shown" : ""}">${f.svg}</g>`).join("");
    const bands = ["#9a7648", "#876338", "#74512e", "#614226", "#4f351f"].map((c, i) => `<rect x="0" y="${52 + i * 14}" width="600" height="15" fill="${c}"/>`).join("");
    return `<div class="wm-scene" aria-hidden="true"><svg viewBox="0 0 600 124" preserveAspectRatio="xMidYMid slice">
        <defs><linearGradient id="wmsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b1f3a"/><stop offset=".6" stop-color="#b5651d"/><stop offset="1" stop-color="#f0b45a"/></linearGradient>
        <radialGradient id="wmglow"><stop offset="0" stop-color="#ffd27a" stop-opacity=".9"/><stop offset="1" stop-color="#ffd27a" stop-opacity="0"/></radialGradient></defs>
        <rect width="600" height="52" fill="url(#wmsky)"/><circle cx="470" cy="38" r="16" fill="#ffe3a3" opacity=".9"/>
        <path d="M0 52 L60 30 L120 46 L190 24 L250 52Z" fill="#4a3322" opacity=".55"/><path d="M380 52 L440 34 L520 50 L600 28 L600 52Z" fill="#3b281b" opacity=".6"/>
        ${bands}
        <path d="M0 52h600" stroke="#2a1c12" stroke-width="2"/>
        <g class="wm-scene-spoil"><path d="M385 52q30-30 70 0z" fill="#7a5a38"/><path d="M410 52q22-20 55 0z" fill="#8a6a43"/></g>
        <rect class="wm-scene-trench" x="230" y="52" width="120" height="${trench}" fill="#24170f"/>
        <rect x="224" y="52" width="6" height="${trench}" fill="#5a3f28"/><rect x="350" y="52" width="6" height="${trench}" fill="#5a3f28"/>
        ${finds}
        <g class="wm-scene-ladder" stroke="#c9a36a" stroke-width="2.5"><path d="M338 46v${trench + 4}M350 46v${trench + 4}"/>${Array.from({ length: Math.max(1, Math.floor(trench / 10)) }, (_, i) => `<path d="M338 ${58 + i * 10}h12"/>`).join("")}</g>
        <g class="wm-scene-tent"><path d="M40 52l34-30 34 30z" fill="#d9c79a"/><path d="M74 22l16 30h-16z" fill="#bba777"/><path d="M62 52l12-14 12 14z" fill="#3a2a18"/></g>
        <g class="wm-scene-lantern"><circle cx="136" cy="44" r="20" fill="url(#wmglow)"/><rect x="132" y="38" width="8" height="12" rx="2" fill="#3a2a18"/><rect x="134" y="41" width="4" height="6" fill="#ffd27a"/></g>
        <g class="wm-scene-tools"><path d="M180 52l10-26" stroke="#8a6a43" stroke-width="3"/><path d="M185 26l10 3-6 8z" fill="#9aa0a6"/><path d="M200 52l16-22" stroke="#8a6a43" stroke-width="3"/><path d="M208 30q10-6 14 4l-8 3z" fill="#9aa0a6"/></g>
        </svg></div>`;
}

function header(state, v) {
    const { t } = v;
    const pct = v.pity.max > 0 ? Math.min(100, Math.round((v.pity.value / v.pity.max) * 100)) : 0;
    const full = v.pity.value >= v.pity.max && v.pity.max > 0;
    const boosted = state.phase !== "idle" && state.boosted;
    const info = state.phase === "idle" ? `<div class="wm-dig-title"><i class="fa-solid fa-trowel"></i> ${t("Title")}</div>` : `<div class="wm-dig-info">${state.location.name ? `<b>${esc(state.location.name)}</b> · ` : ""}${t("Level")} ${state.level} · ${t("DC")} ${state.baseDc}${boosted ? ` <span class="wm-boosted"><i class="fa-solid fa-wand-magic-sparkles"></i> ${t("Boosted")}</span>` : ""}</div>`;
    if (v.tokens) return `<header class="wm-dig-header">${info}</header>`;
    const reset = v.isGM && v.pity.value > 0 ? `<a class="wm-pity-reset" data-action="digPityReset" data-tooltip="${esc(t("PityReset"))}"><i class="fa-solid fa-rotate-left"></i></a>` : "";
    const count = v.isGM
        ? `<span class="wm-pity-count wm-pity-edit" data-tooltip="${esc(t("PityEdit"))}"><input type="number" min="0" data-pity="value" value="${v.pity.value}"> / <input type="number" min="0" data-pity="max" value="${v.pity.max}">${full ? ` · ${t("PityFull")}` : ""}</span>`
        : `<span class="wm-pity-count">${v.pity.value} / ${v.pity.max}${full ? ` · ${t("PityFull")}` : ""}</span>`;
    return `<header class="wm-dig-header">${info}
        <div class="wm-pity${full ? " full" : ""}" data-tooltip="${esc(t("PityTooltip"))}">
            <span class="wm-pity-label"><i class="fa-solid fa-clover"></i> ${t("PityLabel")}</span>
            <div class="wm-pity-bar"><div class="wm-pity-fill" style="width:${pct}%"></div></div>
            ${count}${reset}
        </div></header>`;
}

/* ---------- idle ---------- */

function idle(v) {
    const { t } = v;
    if (!v.isGM) return `<section class="wm-dig-body"><p class="wm-dig-note">${t("WaitingForGM")}</p></section>`;
    const mods = LOCATION_KEYS.map(
        (k) => `<label class="wm-mod"><span>${t(`Focus.${k}`)}</span><input type="number" step="0.25" min="0" name="mod-${k}" value="1"></label>`,
    ).join("");
    return `<section class="wm-dig-body">
        <div class="wm-form">
            <label>${t("Form.Location")}<input type="text" name="location" value="${esc(v.defaults.location)}" placeholder="${esc(t("Form.LocationHint"))}"></label>
            <label>${t("Level")}<input type="number" name="level" min="0" max="25" value="${v.defaults.level}"></label>
            <label>${t("DC")}<input type="number" name="baseDc" min="0" max="60" value="${v.defaults.baseDc}"></label>
        </div>
        <details class="wm-mods"><summary>${t("Form.Mods")}</summary><p class="wm-dig-note">${t("Form.ModsHint")}</p><div class="wm-mod-grid">${mods}</div></details>
        <div class="wm-actions"><button type="button" class="wm-secondary" data-action="digManage"><i class="fa-solid fa-gem"></i> ${t("ManageFinds")}</button><button type="button" data-action="digStart"><i class="fa-solid fa-trowel"></i> ${t("Start")}</button></div>
    </section>`;
}

/* ---------- rolling ---------- */

export const RANK_KEYS = ["untrained", "trained", "expert", "master", "legendary"];

/** Skills colour-coded by proficiency rank (0 untrained .. 4 legendary) */
function skillOptions(skills, selected, t) {
    const placeholder = `<option value="">${esc(t("PickSkill"))}</option>`;
    return placeholder + skills.map((s) => {
        const rank = RANK_KEYS[s.rank ?? 0] ?? "untrained";
        return `<option class="wm-skill-${rank}" value="${esc(s.slug)}" data-label="${esc(s.label)}"${s.slug === selected ? " selected" : ""}>${esc(s.label)} (${s.mod >= 0 ? "+" : ""}${s.mod}) · ${esc(t(`Proficiency.${rank}`))}</option>`;
    }).join("");
}

const rankOfSkill = (skills, slug) => RANK_KEYS[skills.find((s) => s.slug === slug)?.rank ?? 0] ?? "untrained";

function focusOptions(selected, t) {
    return FOCUS_OPTIONS.map((f) => `<option value="${f.key}"${f.key === selected ? " selected" : ""}>${esc(t(`Focus.${f.key}`))}</option>`).join("");
}

function degreeCell(p, v, state) {
    const { t } = v;
    const finds = `<span class="wm-fund${p.degree > 0 ? "" : " none"}" data-tooltip="${esc(t("Yield.Hint"))}"><i class="fa-solid fa-gem"></i> ${t(`Yield.${p.degree}`)}</span>`;
    return `<span class="wm-degree d${p.degree}"><i class="fa-solid fa-dice-d20"></i> ${esc(p.skillLabel || p.skill || "")} ${p.total} ${t("VsDC")} ${p.dc ?? ""} · ${t(`Degree.${p.degree}`)}</span>${finds}`;
}

function participantRow(state, p, v) {
    const { t } = v;
    const actor = v.actors[p.id] ?? { isOwner: false, skills: [] };
    const canAct = v.isGM || actor.isOwner;
    const dc = dcFor(state, p);
    let body;
    if (p.status === "rolled") {
        body = `<div class="wm-cell wm-result">${degreeCell(p, v, state)}</div>`;
    } else if (p.status === "skipped") {
        body = `<div class="wm-cell wm-result"><span class="wm-skipped">${t("Skipped")}</span></div>`;
    } else if (canAct) {
        body = `<div class="wm-cell wm-controls">
            <select data-field="skill" data-actor="${p.id}" class="wm-skill-select wm-skill-${p.skill ? rankOfSkill(actor.skills, p.skill) : "none"}">${skillOptions(actor.skills, p.skill, t)}</select>
            <select data-field="focus" data-actor="${p.id}">${focusOptions(p.focus, t)}</select>
            <span class="wm-dc" data-tooltip="${esc(t("DcNote", { bonus: state.focusBonus ?? 2 }))}">${t("DC")} ${dc}</span>
            <button type="button" data-action="digRoll" data-actor="${p.id}"${p.skill ? "" : " disabled"}><i class="fa-solid fa-dice-d20"></i> ${t("Roll")}</button>
            <button type="button" class="wm-secondary" data-action="digSkip" data-actor="${p.id}"><i class="fa-solid fa-forward-step"></i> ${t("Skip")}</button></div>`;
    } else {
        body = `<div class="wm-cell wm-result"><span class="wm-pending">${p.skillLabel ? esc(p.skillLabel) : t("Choosing")}</span></div>`;
    }
    const reset = v.isGM && p.status !== "pending" ? `<a class="wm-reset" data-action="digReset" data-actor="${p.id}" data-tooltip="${esc(t("Reset"))}"><i class="fa-solid fa-rotate-left"></i></a>` : "";
    return `<div class="wm-row ${p.status}${p.status === "rolled" ? ` d${p.degree}` : ""}" data-actor="${p.id}"><img src="${esc(p.img)}" alt=""><div class="wm-name">${esc(p.name)}</div>${body}${reset}</div>`;
}

function rolling(state, v) {
    const { t } = v;
    const players = Object.values(state.participants);
    const rows = players.map((p) => participantRow(state, p, v)).join("");
    const done = players.length > 0 && players.every((p) => p.status !== "pending");
    const gm = v.isGM
        ? `<div class="wm-actions">${done ? `<span class="wm-dig-note">${t("AllRolled")}</span>` : ""}<button type="button"${done ? ' class="wm-ready"' : ""} data-action="digResolve"><i class="fa-solid fa-flag-checkered"></i> ${t("Resolve")}</button>
            <button type="button" class="wm-secondary" data-action="digCancel"><i class="fa-solid fa-xmark"></i> ${t("Cancel")}</button></div>`
        : `<p class="wm-dig-note">${t(done ? "AllRolledWaiting" : "WaitingResolve")}</p>`;
    const help = `<aside class="wm-help"><h4><i class="fa-solid fa-circle-info"></i> ${t("Help.Title")}</h4>
        <p>${t("Help.Normal")}</p>
        <p><b>${t("Help.FocusTitle")}.</b> ${t("FocusHint")}</p>
        <p><b>${t("Help.SkillsTitle")}.</b> ${t("Help.Skills")}</p>
        <div class="wm-rank-legend">${RANK_KEYS.map((k) => `<span class="wm-skill-${k}">${t(`Proficiency.${k}`)}</span>`).join("")}</div>
        ${v.tokens ? `<p><b>${t("Help.TokensTitle")}.</b> ${t("Help.Tokens")}</p>` : `<p><b>${t("Help.PityTitle")}.</b> ${t("Help.Pity")}</p>`}</aside>`;
    return `<section class="wm-dig-body"><div class="wm-rolling"><div class="wm-rolling-main"><div class="wm-rows">${rows}</div>${gm}</div>${help}</div></section>`;
}

/* ---------- review / revealed ---------- */

/** Gacha rank of a find: 0 common, 1 uncommon, 2 rare, 3 epic, 4 legendary, 5 special */
export function rankOf(item) {
    if (item.kind === "special") return 5;
    if (item.kind === "equipment") return { common: 0, uncommon: 1, rare: 2 }[item.rarity] ?? 0;
    return { trinket: 0, relic: 1, treasure: 2, masterpiece: 3, legendary: 4, fragment: 0, scroll: 1, codex: 2, archive: 3 }[item.tier] ?? 0;
}
export const RANK_NAMES = ["common", "uncommon", "rare", "epic", "legendary", "special"];

/** Best finds come last so the reveal builds up */
export function revealOrder(items) {
    return [...items].sort((a, b) => rankOf(a) - rankOf(b) || a.gp * (a.qty ?? 1) - b.gp * (b.qty ?? 1));
}

function card(item, t, index, flipped) {
    const rank = RANK_NAMES[rankOf(item)];
    const isToken = item.kind === "token";
    const value = isToken ? t("TokenCount", { n: item.tokens }) : `${Math.round(item.gp * (item.qty ?? 1) * 100) / 100} gp`;
    const kind = isToken ? t("Kind.token") : item.kind === "equipment" ? `${t("Kind.equipment")} ${item.level ?? ""}`.trim() : item.kind === "special" ? t("Kind.special") : t(`Tier.${item.tier}`);
    const sub = isToken ? item.ownerName ?? "" : item.kind === "document" ? t("Points", { n: item.points }) : item.kind === "equipment" && item.rarity !== "common" ? t(`Rarity.${item.rarity}`) : item.kind === "artifact" ? t("Kind.artifact") : item.kind === "document" ? t("Kind.document") : "";
    const qty = item.qty > 1 ? ` ×${item.qty}` : "";
    return `<li class="wm-card rank-${rank}${flipped ? " flipped" : ""}${item.boost ? " boosted" : ""}" data-index="${index}" data-rank="${rankOf(item)}" style="--n:${index}">
        <div class="wm-card-inner">
            <div class="wm-card-back"><i class="fa-solid fa-question"></i></div>
            <div class="wm-card-front"><span class="wm-card-no">No. ${String(index + 1).padStart(3, "0")}</span><span class="wm-card-rank">${esc(t(`Rank.${rank}`))}</span><img src="${esc(item.img)}" alt=""><span class="wm-card-name">${esc(item.name)}${qty}</span><span class="wm-card-kind">${esc(kind)}</span><span class="wm-card-sub">${esc(sub)}</span><span class="wm-card-gp">${esc(value)}</span>${item.boost ? `<span class="wm-card-boost"><i class="fa-solid fa-wand-magic-sparkles"></i> ${esc(t("Boosted"))}</span>` : ""}</div>
        </div></li>`;
}

function results(state, v) {
    const { t } = v;
    const r = state.results;
    const review = state.phase === "review";
    if (review && !v.isGM) {
        return `<section class="wm-dig-body wm-sifting"><div class="wm-dust"><i class="fa-solid fa-trowel"></i><span></span><span></span><span></span></div><p class="wm-dig-note">${t("Review.Waiting")}</p></section>`;
    }
    const items = revealOrder(r?.items ?? []);
    const delivered = !!r?.delivered;
    const opened = new Set(review ? items.map((_, n) => n) : state.opened ?? []);
    const left = items.filter((_, n) => !opened.has(n)).length;
    const total = Math.round(items.reduce((s, i) => s + i.gp * (i.qty ?? 1), 0) * 100) / 100;
    const tokenTotal = items.reduce((s, i) => s + (i.tokens ?? 0), 0);
    const cards = items.length
        ? `<ul class="wm-cards${v.stage ? " intro" : ""}">${items.map((i, n) => card(i, t, n, opened.has(n))).join("")}</ul>`
        : `<p class="wm-dig-note wm-none">${t("Results.None")}</p>`;
    const budgets = "";
    const leftover = r?.leftoverGp > 0 && left === 0 ? `<div class="wm-dig-note">${t("Results.Leftover", { gp: r.leftoverGp })}</div>` : "";
    let actions;
    if (review) {
        actions = `<div class="wm-actions"><button type="button" data-action="digReveal"><i class="fa-solid fa-wand-magic-sparkles"></i> ${t("Review.Reveal")}</button>
            <button type="button" class="wm-secondary" data-action="digReroll"><i class="fa-solid fa-dice"></i> ${t("Review.Reroll")}</button>
            <button type="button" class="wm-secondary" data-action="digCancel"><i class="fa-solid fa-xmark"></i> ${t("Cancel")}</button></div>`;
    } else if (delivered) {
        actions = v.isGM
            ? `<div class="wm-actions"><button type="button" data-action="digNew"><i class="fa-solid fa-trowel"></i> ${t("Revealed.New")}</button></div>`
            : `<p class="wm-dig-note">${t("Revealed.WaitingNew")}</p>`;
    } else if (v.isGM) {
        actions = `<div class="wm-actions"><button type="button" data-action="digAccept"${left ? ` disabled data-tooltip="${esc(t("Revealed.OpenFirst"))}"` : ""}><i class="fa-solid fa-box-open"></i> ${t("Revealed.Stash")}</button></div>`;
    } else {
        actions = `<p class="wm-dig-note">${t(left ? "Revealed.Hint" : "Revealed.WaitingStash", { n: left })}</p>`;
    }
    const openAll = !review && left > 0 ? `<button type="button" class="wm-skip-reveal" data-action="digRevealAll"><i class="fa-solid fa-forward"></i> ${t("Revealed.All")}</button>` : "";
    const stage = v.stage && !review && opened.size === 0 && items.length ? `<div class="wm-stage"><i class="fa-solid fa-trowel wm-stage-icon"></i><span class="wm-stage-text">${t("Revealed.Digging")}</span></div>` : "";
    const hint = !review && left > 0 && v.isGM ? `<p class="wm-dig-note wm-open-hint">${t("Revealed.Hint", { n: left })}</p>` : "";
    const heading = review ? t("Review.Title") : delivered ? t("Revealed.Delivered") : t("Revealed.Title");
    return `<section class="wm-dig-body wm-results"><h3 class="wm-results-title">${heading}</h3>${stage}${hint}${cards}
        <div class="wm-total${left ? " pending" : ""}">${t("Results.Total", { gp: total })}${tokenTotal ? ` · ${t("TokenCount", { n: tokenTotal })}` : ""}</div>${leftover}${v.isGM ? budgets : ""}<div class="wm-controls-row">${openAll}${actions}</div></section>`;
}

/* ---------- caches ---------- */

/** Every roller's caches: unopened ones are buttons for their owner, opened ones show what they became */
export function cachesPanel(state, v, preview = false) {
    const { t } = v;
    const caches = state.results?.caches ?? {};
    const rows = Object.entries(caches).map(([actorId, list]) => {
        const p = state.participants[actorId];
        if (!p || !list.length) return "";
        const canOpen = !preview && (v.isGM || !!v.actors[actorId]?.isOwner);
        const chips = list.map((c) => {
            if (c.opened) {
                const name = c.item?.name ? esc(c.item.name) : esc(t("Cache.Opening"));
                return `<span class="wm-cache opened tier-${c.tier}">${c.item?.img ? `<img src="${esc(c.item.img)}" alt="">` : ""}<span>${name}</span></span>`;
            }
            return `<button type="button" class="wm-cache tier-${c.tier}" data-action="digOpenCache" data-actor="${esc(actorId)}" data-cache="${esc(c.id)}"${canOpen ? "" : " disabled"}><i class="fa-solid fa-box"></i> <span>${esc(t(`Cache.Tier.${c.tier}`))} ${esc(t(`Cache.Kind.${c.kind}`))}</span></button>`;
        }).join("");
        return `<div class="wm-cache-row"><img src="${esc(p.img)}" alt=""><span class="wm-cache-owner">${esc(p.name)}</span><div class="wm-cache-list">${chips}</div></div>`;
    }).join("");
    if (!rows) return "";
    return `<div class="wm-caches"><h4><i class="fa-solid fa-box-open"></i> ${t("Cache.Title")}</h4><p class="wm-dig-note">${t(preview ? "Cache.Preview" : "Cache.Hint")}</p>${rows}</div>`;
}
