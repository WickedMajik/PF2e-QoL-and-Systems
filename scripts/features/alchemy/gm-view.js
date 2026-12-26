/** Pure HTML for the GM's ingredient window: reward ingredients to characters */
import { CATEGORIES } from "./data.js";

const options = (values, current, label = (v) => v) => values.map((v) => `<option value="${v}" ${String(v) === String(current) ? "selected" : ""}>${label(v)}</option>`).join("");

/** A row is shown when it matches the search text and the category filter */
export function matches(row, filter) {
    const text = (filter.text ?? "").trim().toLowerCase();
    if (filter.category && row.category !== filter.category) return false;
    return !text || row.search.includes(text);
}

export function gmHtml(v, t, esc) {
    const targets = v.targets.map((a) => `<option value="${a.id}" ${a.id === v.target ? "selected" : ""}>${esc(a.name)}</option>`).join("");
    const tiers = [1, 2, 3, 4];
    const tierOptions = (current) => options(tiers, current, (n) => esc(t(`Tier.${n}`)));
    const rows = v.ingredients.map((i) => `<div class="wm-alm-row" data-category="${i.def.category}" data-search="${esc(i.search)}">
        <img src="${esc(i.def.img)}" alt="">
        <span class="wm-alm-name"><b>${esc(i.def.name)}</b> <small>${esc(t(`Category.${i.def.category}`))}</small><span class="wm-alm-text">${esc(i.text)}</span></span>
        <span class="wm-alm-tags">${i.def.tags.map((tag) => `<i>${esc(tag)}</i>`).join("")}</span>
        <button type="button" data-action="almGive" data-id="${esc(i.def.id)}" title="${esc(t("GM.Give"))}"><i class="fa-solid fa-gift"></i></button>
    </div>`).join("");
    return `<div class="wm-alm">
        <form class="wm-alm-bar">
            <label>${esc(t("GM.To"))}<select name="target" data-field="target">${targets}</select></label>
            <label>${esc(t("GM.Tier"))}<select name="tier" data-field="tier">${tierOptions(v.tier)}</select></label>
            <label>${esc(t("GM.Amount"))}<input type="number" name="amount" data-field="amount" value="${v.amount}" min="1" max="99"></label>
        </form>
        <form class="wm-alm-random">
            <strong>${esc(t("GM.Random"))}</strong>
            <select name="randomCategory" data-field="randomCategory">${options(CATEGORIES, v.randomCategory, (c) => esc(t(`Category.${c}`)))}</select>
            <button type="button" data-action="almRandom"><i class="fa-solid fa-dice"></i> ${esc(t("GM.RandomGo"))}</button>
        </form>
        <form class="wm-alm-filters">
            <input type="search" data-filter="text" placeholder="${esc(t("GM.Search"))}" value="${esc(v.filter.text)}">
            <select data-filter="category"><option value="">${esc(t("GM.AllCategories"))}</option>${options(CATEGORIES, v.filter.category, (c) => esc(t(`Category.${c}`)))}</select>
            <span class="wm-alm-count"></span>
        </form>
        <div class="wm-alm-list">${rows}</div>
    </div>`;
}
