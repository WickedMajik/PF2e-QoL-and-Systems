/**
 * Pure HTML for the settings sub-menus (no Foundry globals, so it can be tested with node).
 * A row is { key, label, hint, kind: "checkbox" | "number" | "range", value, min, max, step, disabled }.
 * A section is { title, rows }.
 */
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function inputHtml(row) {
    const common = `name="${esc(row.key)}" data-key="${esc(row.key)}"${row.disabled ? " disabled" : ""}`;
    if (row.kind === "checkbox") return `<input type="checkbox" ${common}${row.value ? " checked" : ""}>`;
    if (row.kind === "range") {
        return `<input type="range" ${common} min="${row.min}" max="${row.max}" step="${row.step}" value="${esc(row.value)}">`
            + `<span class="range-value">${esc(row.value)}</span>`;
    }
    const bounds = [row.min != null ? ` min="${row.min}"` : "", row.max != null ? ` max="${row.max}"` : "", row.step != null ? ` step="${row.step}"` : ""].join("");
    return `<input type="number" ${common}${bounds} value="${esc(row.value)}">`;
}

export function rowHtml(row) {
    return `<div class="form-group wm-set-row${row.disabled ? " disabled" : ""}" data-row="${esc(row.key)}">
  <label>${esc(row.label)}${row.scopeNote ? ` <span class="wm-set-note">${esc(row.scopeNote)}</span>` : ""}</label>
  <div class="form-fields">${inputHtml(row)}</div>
  ${row.hint ? `<p class="hint">${esc(row.hint)}</p>` : ""}
</div>`;
}

export function renderMenuHtml({ intro, sections, saveLabel, resetLabel }) {
    const body = sections.map((s) => `<section class="wm-set-section">
  <h3>${esc(s.title)}</h3>
  ${s.rows.map(rowHtml).join("\n")}
</section>`).join("\n");
    return `<div class="wm-settings-menu">
  ${intro ? `<p class="wm-set-intro">${esc(intro)}</p>` : ""}
  ${body}
  <footer class="form-footer">
    <button type="button" data-action="settingsReset"><i class="fa-solid fa-rotate-left"></i> ${esc(resetLabel)}</button>
    <button type="submit"><i class="fa-solid fa-floppy-disk"></i> ${esc(saveLabel)}</button>
  </footer>
</div>`;
}

/** The part of a setting name before the first ": " names the feature ("Dig: chime"); inside that feature's own menu it is noise */
export function shortName(name) {
    const i = String(name).indexOf(": ");
    const s = i > 0 && i < 20 ? String(name).slice(i + 2) : String(name);
    return s.charAt(0).toUpperCase() + s.slice(1);
}
