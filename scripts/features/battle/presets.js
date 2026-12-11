/** Ready-made battle effects. DC 0 = standard DC for the party level; damage "auto" = 1d6 per two party levels. */
import { normalize } from "./rules.js";

const out = (failExtra = {}, critExtra = {}) => ({
    failure: failExtra,
    criticalFailure: critExtra,
});

const RAW = [
    { id: "poison-gas", name: "Poison Gas", img: "icons/svg/poison.svg", description: "The room is full of poisonous gas. Hold your breath or breathe it in.",
      when: "turnStart", check: { type: "fortitude" }, damage: "auto", damageType: "poison",
      avoids: [{ label: "Hold breath", rounds: 5, con: true }], outcomes: out({}, { conditions: "sickened 1" }) },
    { id: "collapsing-ceiling", name: "Collapsing Ceiling", img: "icons/svg/falling.svg", description: "Chunks of stone fall from above.",
      when: "roundStart", random: 2, check: { type: "reflex" }, damage: "auto", damageType: "bludgeoning", outcomes: out({}, { conditions: "prone" }) },
    { id: "freezing-wind", name: "Freezing Wind", img: "icons/svg/frozen.svg", description: "A biting wind cuts through armor and cloth.",
      when: "turnStart", check: { type: "fortitude" }, damage: "auto", damageType: "cold", outcomes: out({}, { conditions: "clumsy 1" }) },
    { id: "spreading-flames", name: "Spreading Flames", img: "icons/svg/fire.svg", description: "Fire leaps across the battlefield.",
      when: "turnEnd", check: { type: "reflex" }, damage: "auto", damageType: "fire", outcomes: out({}, { persistent: "1d6" }) },
    { id: "slick-ice", name: "Slick Ice", img: "icons/svg/frozen.svg", description: "The floor is a sheet of ice.",
      when: "turnStart", check: { type: "reflex" }, outcomes: out({ conditions: "off-guard" }, { conditions: "prone" }) },
    { id: "dread", name: "Dreadful Presence", img: "icons/svg/terror.svg", description: "Something here gnaws at your courage.",
      when: "roundStart", every: 2, check: { type: "will" }, outcomes: out({ conditions: "frightened 1" }, { conditions: "frightened 2" }) },
    { id: "healing-ley-line", name: "Healing Ley Line", img: "icons/svg/regen.svg", description: "Life energy wells up from below and knits wounds.",
      when: "turnStart", target: "all", damage: "auto", damageType: "healing" },
    { id: "arcane-ley-line", name: "Arcane Ley Line", img: "icons/svg/aura.svg", description: "Raw magic runs through the ground and sharpens every spell.",
      kind: "passive", bonuses: [{ selector: "spell-attack-roll", type: "status", value: 1 }, { selector: "spell-dc", type: "status", value: 1 }] },
    { id: "sacred-ground", name: "Sacred Ground", img: "icons/svg/angel.svg", description: "An old blessing still protects those who defend this place.",
      kind: "passive", target: "pcs", bonuses: [{ selector: "saving-throw", type: "status", value: 1 }] },
];

export const PRESETS = RAW.map(normalize);
