export const MODULE_ID = "pf2e-tweaks";

/** Localize a key under PF2E_TWEAKS, optionally formatting it with data */
export function t(key, data) {
    const full = `PF2E_TWEAKS.${key}`;
    return data ? game.i18n.format(full, data) : game.i18n.localize(full);
}
