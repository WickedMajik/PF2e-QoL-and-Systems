/** Pure HTML and SVG of the Gilded Skull window. No Foundry globals: everything comes in `v`. */
import { CHANCE_PRESETS } from "./slot-prizes.js";
import { ANY, JOKER, LEAD_MS, OUTCOMES, REEL_STOPS, SPIN_COST, SPIN_MS, SYMBOLS, nextSpin, playerOf, resultKind, spinsLeft, spinsToLucky } from "./slot-rules.js";

const esc = (text) => String(text ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const STEP = 96; // distance between symbols on a reel
const REEL = [20, 28, 36]; // symbols that pass by in each eye
export const REEL_MS = REEL_STOPS;

const SYMBOL_SVG = {
    coin: '<circle r="25" fill="url(#wmsk-g)" stroke="#fff1b0" stroke-width="2"/><circle r="17" fill="none" stroke="#7a5310" stroke-width="2"/><path d="M0-11L8 0 0 11-8 0Z" fill="#7a5310"/>',
    gem: '<path d="M-24-8L-11-23H11L24-8 0 26Z" fill="#e0464f" stroke="#ffc0b8" stroke-width="2"/><path d="M-24-8H24M-11-23L-6-8 0 26 6-8 11-23" fill="none" stroke="#ffc0b8" stroke-width="1.3"/>',
    bone: '<path d="M-15-17a7 7 0 1 0-6 10L7 15a7 7 0 1 0 10 6 7 7 0 1 0 6-10L-5-11a7 7 0 1 0-10-6Z" fill="#b9ad92" stroke="#efe6cf" stroke-width="1.5"/>',
    fang: '<path d="M-17-24C-2-27 14-25 18-20 17-2 9 16-6 27-1 10-4-8-17-24Z" fill="#fff3c4" stroke="#8a621c" stroke-width="2" stroke-linejoin="round"/><path d="M-12-21C-4-15 8-15 15-19" fill="none" stroke="#c99c36" stroke-width="3"/>',
    crown: '<path d="M-25 18L-27-17-12-2 0-24 12-2 27-17 25 18Z" fill="url(#wmsk-g)" stroke="#fff1b0" stroke-width="2" stroke-linejoin="round"/><circle cy="7" r="5" fill="#e0464f"/><circle cx="-14" cy="9" r="3" fill="#2c8c86"/><circle cx="14" cy="9" r="3" fill="#2c8c86"/>',
    hourglass: '<path d="M-14-22C-14-6-4-4-4 0S-14 6-14 22H14C14 6 4 4 4 0S14-6 14-22Z" fill="#bfe8f5" stroke="#eafaff" stroke-width="2"/><path d="M-8-9H8L0-1ZM-11 20C-8 10 8 10 11 20Z" fill="#d9a625"/><path d="M-19-24H19M-19 24H19" stroke="#b8851a" stroke-width="6" stroke-linecap="round"/>',
    eye: '<path d="M-27 0Q0-25 27 0Q0 25-27 0Z" fill="#f4ecd8" stroke="#b66bff" stroke-width="3"/><circle r="11" fill="#7b2fc9"/><ellipse rx="3" ry="9" fill="#12041f"/>',
    flame: '<path d="M2-27C6-12 22-6 20 9 19 21 9 27 0 27S-20 20-20 8C-20-3-11-6-11-15-5-11-4-6-4-3 3-9 4-17 2-27Z" fill="#ff7a1f" stroke="#ffd27a" stroke-width="2"/><path d="M1 0C8 7 11 12 9 17 7 23-7 23-9 16-10 10-2 8 1 0Z" fill="#ffe27a"/>',
    skull: '<path d="M0-26C15-26 25-16 25-3 25 6 20 11 14 13V23H-14V13C-20 11-25 6-25-3-25-16-15-26 0-26Z" fill="#8fd18a" stroke="#d8ffd0" stroke-width="2"/><circle cx="-10" cy="-2" r="7" fill="#0f2410"/><circle cx="10" cy="-2" r="7" fill="#0f2410"/><path d="M-6 23V16M0 23V16M6 23V16M2-26L-3-16 4-11 0-6" fill="none" stroke="#0f2410" stroke-width="2.5"/>',
};
SYMBOL_SVG.joker = '<path d="M-26 16L-22-12-9 6-1-22 8 6 21-12 26 16Z" fill="#7b2fc9" stroke="#e6c8ff" stroke-width="2" stroke-linejoin="round"/><path d="M-26 16H26" stroke="#ffd24a" stroke-width="6" stroke-linecap="round"/><circle cx="-22" cy="-13" r="4.5" fill="#ffd24a"/><circle cx="-1" cy="-23" r="4.5" fill="#ffd24a"/><circle cx="21" cy="-13" r="4.5" fill="#ffd24a"/>';
/** A prize's own icon in a round golden frame. `images` maps "item:<prize id>" to the picture. */
const itemArt = (src) => `<circle r="26" fill="#0b0503" stroke="#ffd24a" stroke-width="3"/><clipPath id="wmsk-ic"><circle r="22"/></clipPath><image href="${esc(src)}" x="-22" y="-22" width="44" height="44" clip-path="url(#wmsk-ic)" preserveAspectRatio="xMidYMid slice"/>`;
const art = (key, images) => (key.startsWith("item:") ? itemArt(images?.[key] ?? "") : SYMBOL_SVG[key] ?? "");
const symbol = (key, x, y, images) => `<g transform="translate(${x},${y})">${art(key, images)}</g>`;

/** One eye: a strip of symbols that slides down and stops on `final` */
function eye(i, x, final, turning, elapsed, images, keys) {
    const y = 272;
    const count = turning ? REEL[i] : 1;
    const strip = Array.from({ length: count + 1 }, (_, n) => symbol(n === 0 ? final : keys[(n + i) % keys.length], x, y - n * STEP, images)).join("");
    const style = turning ? ` style="--from:${count * STEP}px;animation-duration:${REEL_MS[i] - LEAD_MS}ms;animation-delay:${Math.round(LEAD_MS - elapsed)}ms"` : "";
    return `<circle cx="${x}" cy="${y}" r="61" fill="url(#wmsk-g2)" stroke="#4d3305" stroke-width="3"/>
<circle cx="${x}" cy="${y}" r="54" fill="none" stroke="#fbe59a" stroke-width="2" stroke-dasharray="3 9"/>
<circle class="wm-socket-ring" cx="${x}" cy="${y}" r="46" fill="url(#wmsk-socket)" stroke="#2a1a02" stroke-width="5"/>
<clipPath id="wmsk-c${i}"><circle cx="${x}" cy="${y}" r="43"/></clipPath>
<g clip-path="url(#wmsk-c${i})"><g class="wm-reel${turning ? " turning" : ""}"${style}><g class="wm-glow">${strip}</g></g></g>`;
}

function skull(reels, turning, elapsed, images, filler) {
    return `<svg class="wm-skull" viewBox="0 0 600 580">
<defs>
<linearGradient id="wmsk-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe99a"/><stop offset=".45" stop-color="#d9a625"/><stop offset="1" stop-color="#8a5d0e"/></linearGradient>
<linearGradient id="wmsk-g2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f6d56a"/><stop offset=".5" stop-color="#b8851a"/><stop offset="1" stop-color="#6a4608"/></linearGradient>
<linearGradient id="wmsk-bone" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3c4"/><stop offset="1" stop-color="#c99c36"/></linearGradient>
<radialGradient id="wmsk-socket"><stop offset="0" stop-color="#3a1608"/><stop offset=".7" stop-color="#170a04"/><stop offset="1" stop-color="#050201"/></radialGradient>
<radialGradient id="wmsk-aura"><stop offset="0" stop-color="#ffb52e" stop-opacity=".35"/><stop offset="1" stop-color="#ffb52e" stop-opacity="0"/></radialGradient>
<filter id="wmsk-glow" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="0" dy="0" stdDeviation="6" flood-color="#ffcf55"/></filter>
</defs>
<ellipse cx="300" cy="300" rx="300" ry="285" fill="url(#wmsk-aura)"/>
<path d="M180 215C125 215 82 170 80 40C28 90 14 190 52 252C82 300 135 314 190 296Z" fill="url(#wmsk-g2)" stroke="#4d3305" stroke-width="3" stroke-linejoin="round"/>
<path d="M62 85Q74 100 85 95M42 140Q68 168 96 150M45 215Q82 235 118 195M84 272Q122 276 148 222" fill="none" stroke="#6b480b" stroke-width="3" stroke-linecap="round" opacity=".8"/><g transform="translate(600,0) scale(-1,1)"><path d="M180 215C125 215 82 170 80 40C28 90 14 190 52 252C82 300 135 314 190 296Z" fill="url(#wmsk-g2)" stroke="#4d3305" stroke-width="3" stroke-linejoin="round"/>
<path d="M62 85Q74 100 85 95M42 140Q68 168 96 150M45 215Q82 235 118 195M84 272Q122 276 148 222" fill="none" stroke="#6b480b" stroke-width="3" stroke-linecap="round" opacity=".8"/></g>
<path d="M150 330C158 420 188 455 215 482C232 535 262 560 300 560C338 560 368 535 385 482C412 455 442 420 450 330C420 400 390 440 355 462C340 500 322 512 300 512C278 512 260 500 245 462C210 440 180 400 150 330Z" fill="url(#wmsk-g2)" stroke="#4d3305" stroke-width="4" stroke-linejoin="round"/>
<path d="M240 455C250 520 350 520 360 455Z" fill="#1c0d04"/>
<path d="M255 500C257.7 485.0 262.2 476.0 264 470C267.6 479.0 271.2 488.0 273 500Z" fill="url(#wmsk-bone)" stroke="#5a3c07" stroke-width="2" stroke-linejoin="round"/><path d="M279 513C281.7 503.0 286.2 497.0 288 493C291.6 499.0 295.2 505.0 297 513Z" fill="url(#wmsk-bone)" stroke="#5a3c07" stroke-width="2" stroke-linejoin="round"/><path d="M303 513C305.7 503.0 310.2 497.0 312 493C315.6 499.0 319.2 505.0 321 513Z" fill="url(#wmsk-bone)" stroke="#5a3c07" stroke-width="2" stroke-linejoin="round"/><path d="M327 500C329.7 485.0 334.2 476.0 336 470C339.6 479.0 343.2 488.0 345 500Z" fill="url(#wmsk-bone)" stroke="#5a3c07" stroke-width="2" stroke-linejoin="round"/>
<path d="M300 105C390 105 470 140 505 205C522 236 520 285 495 320C480 342 450 345 432 362C405 388 385 420 372 455C355 482 330 470 300 470C270 470 245 482 228 455C215 420 195 388 168 362C150 345 120 342 105 320C80 285 78 236 95 205C130 140 210 105 300 105Z" fill="url(#wmsk-g)" stroke="#4d3305" stroke-width="4" stroke-linejoin="round"/>
<path d="M118 215C145 180 190 180 232 205C262 188 278 190 300 200C322 190 338 188 368 205C410 180 455 180 482 215" fill="none" stroke="#fff0b4" stroke-width="5" stroke-linecap="round" opacity=".65"/>
<path d="M300 112C292 135 308 150 300 188M300 342V372" fill="none" stroke="#7a5310" stroke-width="3" stroke-linecap="round"/>
<path d="M135 325C175 335 215 360 235 400M465 325C425 335 385 360 365 400" fill="none" stroke="#7a5310" stroke-width="3" stroke-linecap="round" opacity=".7"/>
<path d="M290 378C288 405 272 428 258 430C262 448 292 440 296 405ZM310 378C312 405 328 428 342 430C338 448 308 440 304 405Z" fill="#241402"/><path d="M236 458C239.3 486.0 250.8 502.8 253 514C257.4 497.2 255.8 480.4 258 458Z" fill="url(#wmsk-bone)" stroke="#5a3c07" stroke-width="2" stroke-linejoin="round"/><path d="M342 458C345.3 486.0 344.8 502.8 347 514C351.4 497.2 361.8 480.4 364 458Z" fill="url(#wmsk-bone)" stroke="#5a3c07" stroke-width="2" stroke-linejoin="round"/><path d="M261 468C263.7 480.0 268.2 487.2 270 492C273.6 484.8 277.2 477.6 279 468Z" fill="url(#wmsk-bone)" stroke="#5a3c07" stroke-width="2" stroke-linejoin="round"/><path d="M281 468C283.7 478.0 288.2 484.0 290 488C293.6 482.0 297.2 476.0 299 468Z" fill="url(#wmsk-bone)" stroke="#5a3c07" stroke-width="2" stroke-linejoin="round"/><path d="M301 468C303.7 478.0 308.2 484.0 310 488C313.6 482.0 317.2 476.0 319 468Z" fill="url(#wmsk-bone)" stroke="#5a3c07" stroke-width="2" stroke-linejoin="round"/><path d="M321 468C323.7 480.0 328.2 487.2 330 492C333.6 484.8 337.2 477.6 339 468Z" fill="url(#wmsk-bone)" stroke="#5a3c07" stroke-width="2" stroke-linejoin="round"/>
${eye(0, 168, reels[0], turning, elapsed, images, filler)}${eye(1, 300, reels[1], turning, elapsed, images, filler)}${eye(2, 432, reels[2], turning, elapsed, images, filler)}
</svg>`;
}

/** The beast-bone lever beside the skull: pulled down while the eyes wait, then it springs back */
function lever(turning, elapsed, can, label) {
    const style = turning ? ` style="animation-delay:${-Math.round(elapsed)}ms"` : "";
    return `<button type="button" class="wm-lever${turning ? " pulled" : ""}" data-action="slotSpin" aria-label="${esc(label)}"${can ? "" : " disabled"}>
<svg viewBox="0 0 90 260"><defs><linearGradient id="wmlv-g" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8a5d0e"/><stop offset=".5" stop-color="#ffe99a"/><stop offset="1" stop-color="#8a5d0e"/></linearGradient></defs>
<rect x="8" y="120" width="40" height="100" rx="12" fill="url(#wmsk-g2)" stroke="#4d3305" stroke-width="3"/><rect x="18" y="138" width="20" height="64" rx="8" fill="#1c0d04"/>
<g class="wm-lever-arm"${style}><rect x="24" y="30" width="8" height="100" rx="4" fill="url(#wmlv-g)" stroke="#4d3305" stroke-width="2"/><circle cx="28" cy="26" r="20" fill="url(#wmsk-g)" stroke="#4d3305" stroke-width="3"/><circle cx="21" cy="19" r="6" fill="#fff3c4" opacity=".7"/></g>
<circle cx="28" cy="130" r="11" fill="url(#wmsk-g2)" stroke="#4d3305" stroke-width="3"/></svg></button>`;
}

/** A symbol as a small tile for the legend */
function tile(key, images) {
    if (key === ANY) return '<span class="wm-tile any">?</span>';
    return `<span class="wm-tile"><svg viewBox="-30 -30 60 60">${art(key, images)}</svg></span>`;
}

function effectText(line, t) {
    if (line.key === "wild") return t("Effect.wild");
    if (line.key === "jackpot") return t("Effect.jackpot", { n: line.gain });
    if (line.gain) return t("Effect.gain", { n: line.gain });
    if (line.free) return t("Effect.free", { n: line.free });
    if (line.lose) return t("Effect.curse", { n: line.lose });
    return t(`Effect.${line.key}`);
}

/** Particles after a spin. Positions come from the index, so a redraw continues the same picture. */
function effects(kind, since) {
    const look = { small: ["coin", 7], win: ["coin", 18], big: ["coin", 34], jackpot: ["coin", 60], free: ["hourglass", 12], magic: ["spark", 28], curse: ["curse", 16] }[kind];
    if (!look) return "";
    const [type, count] = look;
    const parts = Array.from({ length: count }, (_, i) => {
        const left = (i * 61.8) % 100, delay = ((i * 137) % 900) - since, time = 1100 + ((i * 89) % 600), size = 12 + ((i * 7) % 14);
        const art = type === "coin" || type === "hourglass" ? `<svg viewBox="-30 -30 60 60">${SYMBOL_SVG[type]}</svg>` : "";
        return `<i class="wm-p ${type}" style="left:${left.toFixed(1)}%;width:${size}px;height:${size}px;animation-delay:${Math.round(delay)}ms;animation-duration:${time}ms">${art}</i>`;
    }).join("");
    return `<div class="wm-fx ${kind}" aria-hidden="true"><b class="wm-flash" style="animation-delay:${-Math.round(since)}ms"></b>${parts}</div>`;
}

function legend(t, reelPrizes, images) {
    const row = (tiles, name, effect, extra = "", title = "") => `<li class="${extra}" title="${esc(title)}"><span class="wm-tiles">${tiles.map((k) => tile(k, images)).join("")}</span><b>${esc(name)}</b><span>${esc(effect)}</span></li>`;
    const prizes = reelPrizes.map((p) => row(Array(3).fill(`item:${p.id}`), p.hidden ? t("Mystery") : p.name, t(p.hidden ? "Effect.hidden" : "Effect.prize"), "prize"));
    const lines = OUTCOMES.map((line) => row(line.reels, t(`Outcome.${line.key}`), effectText(line, t), line.lose ? "bad" : "", line.reels.map((s) => (s === ANY ? t("Any") : t(`Symbol.${s}`))).join(", ")));
    const joker = row(["coin", "coin", JOKER], t("Symbol.joker"), t("Effect.joker"), "joker");
    return `<p>${esc(t("LegendHint", { cost: SPIN_COST }))}</p><ul class="wm-legend">${prizes.join("")}${joker}${lines.join("")}</ul>`;
}

function shop(v, pool) {
    const { t } = v;
    const total = v.artifacts.reduce((s, a) => s + a.value * a.quantity, 0);
    const rows = v.artifacts.map((a) => `<li><img src="${esc(a.img)}" alt=""><span>${esc(a.name)}${a.quantity > 1 ? ` ×${a.quantity}` : ""}</span>
        <button type="button" data-action="slotSell" data-id="${esc(a.id)}">${esc(t("Shop.SellOne", { n: a.value }))}</button></li>`).join("");
    const list = rows ? `<ul class="wm-shop">${rows}</ul><button type="button" data-action="slotSellAll">${esc(t("Shop.SellAll", { n: total }))}</button>` : `<p>${esc(t("Shop.Empty"))}</p>`;
    return `<p>${esc(t("Shop.Intro"))}</p>${list}
        <h4>${esc(t("Shop.Exchange"))}</h4><p>${esc(t("Shop.ExchangeHint"))}</p>
        <div class="wm-exchange"><span class="wm-tokens">⬢ ${pool}</span><input type="number" min="1" max="${pool}" step="1" value="${pool || ""}" data-amount>
        <button type="button" data-action="slotExchange"${pool > 0 ? "" : " disabled"}>${esc(t("Shop.ExchangeButton"))}</button></div>`;
}

/**
 * @param {object} v
 * @param {boolean} v.isGM
 * @param {object} v.state slot state
 * @param {boolean} v.turning the latest spin's eyes are still turning on this client
 * @param {number} v.elapsed ms since they started
 * @param {{id: string, name: string, mine: boolean}[]} v.players
 * @param {string|null} v.selected character who spins
 * @param {number} v.perDay
 * @param {number|null} v.partySpins shared daily limit, or null for a limit per character
 * @param {boolean} v.soundOn
 * @param {boolean} v.fx the last spin has just stopped
 * @param {number} v.luckyEvery
 * @param {null|"legend"|"shop"} v.panel
 * @param {{id: string, name: string, img: string, quantity: number, value: number}[]} v.artifacts
 * @param {{id: string, name: string, img: string, hidden: boolean}[]} v.reelPrizes prizes whose icon is on the reels (everybody)
 * @param {object[]} v.prizes jackpot prizes, see slot-prizes.js (GM only)
 * @param {boolean} v.showItems
 * @param {string} v.resultText
 * @param {(key: string, data?: object) => string} v.t localize under PF2E_TWEAKS.Slot
 */
export function renderSlotHtml(v) {
    const { t, state, turning } = v;
    const spin = state.spin;
    // while the eyes turn, the numbers stay as they were, so nothing gives the result away
    const pool = turning ? spin.poolBefore : state.pool;
    const shown = turning
        ? { ...state, pool, gauge: (state.gauge ?? 0) - 1, dayUsed: (state.dayUsed ?? 0) - (spin.type === "paid" ? 1 : 0), players: { ...state.players, [spin.actorId]: spin.before } }
        : state;
    const shared = v.partySpins !== null && v.partySpins !== undefined;
    const rules = { perDay: v.perDay, partySpins: shared ? v.partySpins : null, luckyEvery: v.luckyEvery };

    const chips = v.players.map((p) => {
        const data = playerOf(shown, p.id);
        const spinning = turning && p.id === spin.actorId;
        const info = spinning ? t("Spinning") : [shared ? "" : t("SpinsLeft", { n: spinsLeft(shown, p.id, rules) }), data.free ? t("Free", { n: data.free }) : ""].filter(Boolean).join(" · ");
        const classes = `wm-chip${spinning ? " spinning" : ""}${p.id === v.selected ? " selected" : ""}`;
        const inner = `<b>${esc(p.name)}</b><span>${esc(info)}</span>`;
        return p.mine ? `<button type="button" class="${classes}" data-action="slotSelect" data-actor="${esc(p.id)}">${inner}</button>` : `<div class="${classes}">${inner}</div>`;
    }).join("");

    const images = Object.fromEntries((v.reelPrizes ?? []).map((p) => [`item:${p.id}`, p.img]));
    const filler = [...SYMBOLS, JOKER, ...Object.keys(images)];
    const reels = spin?.reels ?? ["coin", "gem", "crown"];
    const bad = !turning && !!spin && (spin.outcome === "curse" || spin.prize.lost > 0);
    const win = !turning && spin && !bad && spin.outcome !== "nothing" ? ` win${spin.outcome === "jackpot" || spin.outcome.startsWith("item:") ? " jackpot" : ""}` : "";
    const lucky = turning && spin.boosted ? " lucky" : "";
    const message = turning ? t("Turning") : spin ? v.resultText : t("Idle");

    const me = v.players.find((p) => p.id === v.selected);
    let controls = "";
    let canSpin = false;
    if (me) {
        const data = playerOf(shown, me.id);
        const next = nextSpin(shown, me.id, rules);
        const label = next.type === "lucky" ? t("LuckySpin") : next.type === "free" ? t("FreeSpin") : t("Spin", { cost: SPIN_COST });
        const can = !turning && !next.error && (state.open || v.isGM);
        canSpin = can;
        const effects = [data.gaze ? t("Gaze") : "", data.omen ? t("Omen") : ""].filter(Boolean).map((e) => `<em>${esc(e)}</em>`).join("");
        const left = spinsToLucky(shown, v.luckyEvery);
        const filled = v.luckyEvery > 0 ? (shown.gauge ?? 0) % v.luckyEvery : 0;
        const pips = v.luckyEvery > 0 && v.luckyEvery <= 20
            ? `<div class="wm-slot-pips">${Array.from({ length: v.luckyEvery }, (_, i) => `<i class="${i < filled ? "on" : ""}${i === v.luckyEvery - 1 ? " last" : ""}"></i>`).join("")}</div>` : "";
        const luck = v.luckyEvery > 0 ? `<small>${esc(left === 1 ? t("LuckyNow") : t("LuckyIn", { n: left }))}</small>${pips}` : "";
        controls = `<div class="wm-slot-bar"><div><small>${esc(t("Pool"))}</small><span class="wm-tokens">⬢ ${pool}</span>${shared ? `<small>${esc(t("PartyLeft", { n: spinsLeft(shown, me.id, rules), max: v.partySpins }))}</small>` : ""}</div>
            <button type="button" class="wm-spin" data-action="slotSpin"${can ? "" : " disabled"}>${esc(label)}</button><div>${luck}</div></div>
            ${next.error && !turning ? `<p class="wm-slot-note">${esc(t(`Errors.${next.error}`))}</p>` : ""}${effects ? `<p class="wm-effects">${effects}</p>` : ""}`;
    }

    const menu = `<div class="wm-slot-menu"><button type="button" data-action="slotPanel" data-panel="legend">${esc(t("Legend"))}</button>
        <button type="button" data-action="slotPanel" data-panel="shop">${esc(t("Sell"))}</button>
        <button type="button" data-action="slotSound">${esc(t(v.soundOn ? "SoundOn" : "SoundOff"))}</button></div>`;

    let gm = "";
    if (v.isGM) {
        const cards = v.prizes.map((p) => `<li class="wm-prize" data-id="${esc(p.id)}">
            <div class="wm-prize-head"><input type="text" value="${esc(p.title)}" maxlength="60" placeholder="${esc(t(p.items.length > 1 ? "BundleName" : "PrizeName"))}" data-title>
                <label><input type="checkbox" data-once${p.once ? " checked" : ""}> ${esc(t("Once"))}</label>
                <button type="button" data-action="slotRemovePrize" data-id="${esc(p.id)}">${esc(t("Remove"))}</button></div>
            <div class="wm-prize-reel"><label><input type="checkbox" data-reel${p.reel ? " checked" : ""}> ${esc(t("OnReels"))}</label>${p.reel ? `
                <select data-preset>${[...CHANCE_PRESETS.map(([k, n]) => `<option value="${n}"${n === p.chance ? " selected" : ""}>${esc(t(`Preset.${k}`))} ${n}%</option>`), `<option value=""${CHANCE_PRESETS.some(([, n]) => n === p.chance) ? "" : " selected"}>${esc(t("Preset.Custom"))}</option>`].join("")}</select>
                <label><input type="number" min="0.05" max="10" step="0.05" value="${p.chance}" data-chance>%</label>
                <label><input type="checkbox" data-hidden${p.hidden ? " checked" : ""}> ${esc(t("Hidden"))}</label>` : ""}</div>
            ${p.items.map((i) => `<div class="wm-prize-item"><img src="${esc(i.img)}" alt=""><span>${esc(i.name)}</span>
                <label>×<input type="number" min="1" max="999" step="1" value="${i.qty}" data-qty="${esc(i.id)}"></label>
                ${p.items.length > 1 ? `<button type="button" data-action="slotRemoveFromPrize" data-id="${esc(p.id)}" data-item="${esc(i.id)}" aria-label="${esc(t("Remove"))}">✕</button>` : ""}</div>`).join("")}
            <small>${esc(t("BundleDrop"))}</small></li>`).join("");
        const panel = v.showItems ? `<div class="wm-slot-items"><div class="wm-slot-drop">${esc(t("Drop"))}</div>${cards ? `<ul>${cards}</ul>` : `<p>${esc(t("NoItems"))}</p>`}</div>` : "";
        gm = `<div class="wm-slot-gm">
            <button type="button" data-action="slotToggleOpen">${esc(t(state.open ? "Close" : "Open"))}</button>
            <button type="button" data-action="slotNewDay">${esc(t("NewDay"))}</button>
            <button type="button" data-action="slotToggleItems">${esc(t("Items"))} (${v.prizes.length})</button>
            <span data-tooltip="${esc(t("GiveHint"))}"><input type="number" step="1" value="100" data-give><button type="button" data-action="slotGive">${esc(t("Give"))}</button></span>
        </div>${state.open ? "" : `<p class="wm-slot-note">${esc(t("Closed"))}</p>`}${panel}`;
    }

    const overlay = v.panel ? `<div class="wm-panel"><header><h3>${esc(t(v.panel === "shop" ? "Sell" : "Legend"))}</h3>
        <button type="button" data-action="slotPanel" data-panel="">${esc(t("Back"))}</button></header>
        <div class="wm-panel-body">${v.panel === "shop" ? shop(v, pool) : legend(t, v.reelPrizes ?? [], images)}</div></div>` : "";

    const kind = !turning && spin ? resultKind(spin) : "";
    const burst = v.fx && kind ? effects(kind, Math.max(0, v.elapsed - SPIN_MS)) : "";
    const shake = burst && (kind === "jackpot" || kind === "curse" || kind === "big") ? " shake" : "";

    return `<div class="wm-slot${win}${lucky}${bad ? " cursed" : ""}${shake}"><div class="wm-chips">${chips}</div>
        <div class="wm-skull-wrap">${skull(reels, turning, v.elapsed, images, filler)}${lever(turning, v.elapsed, canSpin, t("Lever"))}</div>
        <div class="wm-slot-result" aria-live="polite">${esc(message)}</div>${controls}${menu}${gm}${burst}${overlay}</div>`;
}
