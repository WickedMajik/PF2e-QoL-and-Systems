/**
 * Resonator guide journal: a world journal entry with the overview and every set, rebuilt by the GM when the module's
 * guide text changes. Players can read it (Observer). Edits to the generated pages are replaced on the next update.
 */
import { MODULE_ID } from "../../config.js";
import { GUIDE_VERSION, guidePages } from "./guide-pages.js";

const FLAG = "resonatorGuide";
const find = () => game.journal.find((j) => j.getFlag(MODULE_ID, FLAG));

export async function ensureGuide() {
    if (!game.user.isActiveGM) return;
    const pages = guidePages().map((p, i) => ({ name: p.name, type: "text", sort: (i + 1) * 100, text: { format: 1, content: p.html } }));
    const existing = find();
    if (!existing) {
        await JournalEntry.create({
            name: "Resonator Guide", pages,
            ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER },
            flags: { [MODULE_ID]: { [FLAG]: GUIDE_VERSION } },
        });
        return;
    }
    if ((existing.getFlag(MODULE_ID, FLAG) ?? 0) >= GUIDE_VERSION && existing.pages.size === pages.length) return;
    await existing.deleteEmbeddedDocuments("JournalEntryPage", existing.pages.map((p) => p.id));
    await existing.createEmbeddedDocuments("JournalEntryPage", pages);
    await existing.setFlag(MODULE_ID, FLAG, GUIDE_VERSION);
}
