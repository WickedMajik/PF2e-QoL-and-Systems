/** Pure HTML for the GM's component and mold window */
import { ALLOY_TIERS, ELEMENTS, FAMILIES, SLOT_TYPES, TRAIT_COSTS } from "./data.js";

/** Traits offered in the component editor ("versatile" picks the second damage type by itself) */
export const EDITOR_TRAITS = [...Object.keys(TRAIT_COSTS).filter((v) => !v.startsWith("versatile-")), "volley-30"].sort();
export const SKILLS = ["acrobatics", "arcana", "athletics", "crafting", "deception", "diplomacy", "intimidation", "medicine", "nature", "occultism", "performance", "religion", "society", "stealth", "survival", "thievery", "perception"];

const options = (values, current, label = (v) => v) => values.map((v) => `<option value="${v}" ${String(v) === String(current) ? "selected" : ""}>${label(v)}</option>`).join("");

function editorHtml(def, t, esc) {
    const has = (type) => def.effects.find((e) => e.type === type);
    const alloy = has("alloy") ?? has("split");
    const traits = def.effects.filter((e) => e.type === "trait").map((e) => e.value);
    const check = (name, value, on, label) => `<label><input type="checkbox" name="${name}" value="${value}" ${on ? "checked" : ""}> ${esc(label)}</label>`;
    return `<form class="wm-fgm-editor">
        <div class="wm-fgm-row"><label>${esc(t("Edit.Name"))}<input type="text" name="name" value="${esc(def.name)}"></label>
            <label>${esc(t("Edit.Icon"))}<span class="wm-fgm-icon"><input type="text" name="img" value="${esc(def.img)}"><button type="button" data-action="fgmImage"><i class="fa-solid fa-file-image"></i></button></span></label></div>
        <div class="wm-fgm-row"><label>${esc(t("Edit.Slot"))}<select name="slot">${options(SLOT_TYPES, def.slot, (v) => esc(t(`Slot.${v}`)))}</select></label>
            <label>${esc(t("Edit.Cost"))}<input type="number" name="cost" value="${def.cost}" min="-4" max="6"></label>
            <label>${esc(t("Edit.Chunks"))}<input type="number" name="chunks" value="${def.chunks}" min="0" max="5"></label></div>
        <div class="wm-fgm-row"><label>${esc(t("Edit.Level"))}<input type="number" name="level" value="${def.level ?? 1}" min="1" max="20"></label></div>
        <fieldset><legend>${esc(t("Edit.Fits"))}</legend>${FAMILIES.map((f) => check("groups", f, def.groups.includes(f) || def.groups.includes("*"), f)).join("")}</fieldset>
        <fieldset><legend>${esc(t("Edit.Traits"))}</legend>${EDITOR_TRAITS.map((v) => check("traits", v, traits.includes(v), v)).join("")}</fieldset>
        <div class="wm-fgm-row"><label>${esc(t("Edit.Die"))}<select name="die">${options([-1, 0, 1, 2], has("die")?.value ?? 0, (v) => (v > 0 ? `+${v}` : v))}</select></label>
            <label>${esc(t("Edit.Bulk"))}<select name="bulk">${options([-1, 0, 1], has("bulk")?.value ?? 0, (v) => (v > 0 ? `+${v}` : v))}</select></label>
            <label>${esc(t("Edit.Alloy"))}<select name="alloy">${options(["", ...ELEMENTS], alloy?.value ?? "", (v) => v || "-")}</select></label>
            <label>${esc(t("Edit.AlloyDie"))}<select name="alloySize">${options(ALLOY_TIERS.map((x) => x.size), alloy?.size ?? "d4")}</select></label>
            <label>${esc(t("Edit.Range"))}<input type="number" name="range" value="${has("range")?.value ?? 0}" min="0" step="10"></label></div>
        <div class="wm-fgm-row">${check("two", "1", !!has("hands"), t("Effect.TwoHanded"))}${check("light", "1", !!has("light"), t("Effect.Light"))}
            <label>${esc(t("Edit.Skill"))}<select name="skill">${options(["", ...SKILLS], has("skill")?.skill ?? "", (v) => v || "-")}</select></label></div>
        <fieldset><legend>${esc(t("Edit.Enchant"))}</legend>
            <label>${esc(t("Edit.Cantrip"))} <input type="text" name="cantrip" value="${esc(has("cantrip")?.value ?? "")}" placeholder="${esc(t("Edit.CantripDrop"))}"><input type="hidden" name="cantripName" value="${esc(has("cantrip")?.name ?? "")}"></label>
            <label>${esc(t("Edit.Wave"))} <select name="wave">${options(["", "force", ...ELEMENTS], has("wave")?.value ?? "", (v) => v || "-")}</select></label>
            ${check("back", "1", !!has("return"), t("Return.Name"))}</fieldset>
        <label>${esc(t("Edit.Note"))}<input type="text" name="note" value="${esc(has("note")?.value ?? "")}"></label>
        <div class="wm-fgm-row"><button type="button" data-action="fgmSave">${esc(t("Edit.Save"))}</button><button type="button" data-action="fgmCancel">${esc(t("Edit.Cancel"))}</button></div>
    </form>`;
}

/** Form values -> component definition. `get(name)` returns one value, `all(name)` the ticked ones. */
export function readForm(id, get, all) {
    const effects = [];
    if (get("two")) effects.push({ type: "hands", value: 2 });
    for (const type of ["die", "bulk", "range"]) if (Number(get(type))) effects.push({ type, value: Number(get(type)) });
    for (const value of all("traits")) effects.push({ type: "trait", value });
    if (get("alloy")) effects.push({ type: "alloy", value: get("alloy"), size: get("alloySize") || "d4" });
    if (get("light")) effects.push({ type: "light", value: 20 });
    if (get("cantrip")?.trim()) effects.push({ type: "cantrip", value: get("cantrip").trim(), name: get("cantripName") || "cantrip" });
    if (get("wave")) effects.push({ type: "wave", value: get("wave") });
    if (get("back")) effects.push({ type: "return" });
    if (get("skill")) effects.push({ type: "skill", skill: get("skill"), value: 1 });
    if (get("note")?.trim()) effects.push({ type: "note", value: get("note").trim() });
    return {
        id, name: get("name")?.trim() || "Component", img: get("img") || "icons/svg/item-bag.svg", slot: get("slot"),
        groups: all("groups"), cost: Math.round(Number(get("cost")) || 0), chunks: Math.max(0, Math.round(Number(get("chunks")) || 0)), level: Math.min(20, Math.max(1, Math.round(Number(get("level")) || 1))), effects,
    };
}

export function gmHtml(v, t, esc) {
    if (v.editing) return `<div class="wm-fgm">${editorHtml(v.editing, t, esc)}</div>`;
    const rows = v.components.map((c) => `<li class="wm-fgm-part" data-slot="${esc(c.slot)}" data-groups="${esc(c.groups.join(" "))}" data-custom="${c.custom ? 1 : 0}" data-find="${esc(`${c.name} ${c.text}`.toLowerCase())}"><img src="${esc(c.img)}" alt=""><span class="wm-fg-name">${esc(c.name)}</span>
        <span class="wm-fg-text">${esc(t(`Slot.${c.slot}`))} (${c.cost > 0 ? "+" : ""}${c.cost}): ${esc(c.text)}</span>
        <button type="button" data-action="fgmGive" data-id="${esc(c.id)}">${esc(t("Give"))}</button>
        <button type="button" data-action="fgmEdit" data-id="${esc(c.id)}" title="${esc(c.custom ? t("Edit.Edit") : t("Edit.Copy"))}"><i class="fa-solid ${c.custom ? "fa-pen" : "fa-copy"}"></i></button>
        ${c.custom ? `<button type="button" data-action="fgmDelete" data-id="${esc(c.id)}"><i class="fa-solid fa-trash"></i></button>` : ""}</li>`).join("");
    const molds = v.molds.map((m) => `<li><img src="${esc(m.img)}" alt=""><input type="text" data-mold="${esc(m.id)}" data-key="name" value="${esc(m.name)}">
        <label>${esc(t("Edit.Budget"))} <input type="number" data-mold="${esc(m.id)}" data-key="budget" value="${m.budget}"></label>
        <button type="button" data-action="fgmDeleteMold" data-id="${esc(m.id)}"><i class="fa-solid fa-trash"></i></button></li>`).join("");
    return `<div class="wm-fgm">
        <div class="wm-fgm-top"><label>${esc(t("GiveTo"))}<select data-field="target">${v.targets.map((a) => `<option value="${esc(a.id)}" ${a.id === v.target ? "selected" : ""}>${esc(a.name)}</option>`).join("")}</select></label>
            <button type="button" data-action="fgmNew"><i class="fa-solid fa-plus"></i> ${esc(t("Edit.New"))}</button></div>
        <div class="wm-fgm-filters">
            <input type="text" data-filter="text" value="${esc(v.filter.text)}" placeholder="${esc(t("Filter.Search"))}">
            <select data-filter="slot">${options(["", ...SLOT_TYPES], v.filter.slot, (s) => esc(s ? t(`Slot.${s}`) : t("Filter.AnySlot")))}</select>
            <select data-filter="family">${options(["", ...FAMILIES], v.filter.family, (f) => esc(f || t("Filter.AnyWeapon")))}</select>
            <select data-filter="source">${options(["", "builtin", "custom"], v.filter.source, (s) => esc(t(`Filter.Source.${s || "all"}`)))}</select>
            <span class="wm-fgm-count"></span>
        </div>
        <ul class="wm-fgm-list wm-fgm-parts">${rows}</ul>
        <h3>${esc(t("CustomMolds"))}</h3>
        <div class="wm-fgm-drop">${esc(t("DropWeapon"))}</div>
        <ul class="wm-fgm-list wm-fgm-molds">${molds}</ul>
    </div>`;
}

/** Does a component row match the filters? `row` holds slot, groups (space separated), custom ("1"/"0"), find */
export function matches(row, filter) {
    const words = filter.text.toLowerCase().split(/\s+/).filter(Boolean);
    const groups = row.groups.split(" ");
    return words.every((w) => row.find.includes(w))
        && (!filter.slot || row.slot === filter.slot)
        && (!filter.family || groups.includes(filter.family) || groups.includes("*"))
        && (!filter.source || (filter.source === "custom") === (row.custom === "1"));
}
