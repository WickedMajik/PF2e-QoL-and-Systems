/** Small builders shared by the Resonator content files. Pure data helpers, no Foundry globals. */

/** Three tier texts or numbers in one place: by(tier I, tier II, tier III) */
export const by = (a, b, c) => [a, b, c];

/** An item bonus equal to the tier (+1/+2/+3) as a rule element builder: `rules: bonus(selector, predicate, label)` */
export const bonus = (selector, predicate, label) => (tier) => [{ key: "FlatModifier", selector, type: "item", value: tier, predicate, label, fromEquipment: false }];

/** An inline healing roll */
export const heal = (formula) => `@Damage[${formula}[healing]]`;

/** "Half your level (minimum 1)", "your level", "1½ times your level": the three usual level-scaled amounts, as words and as a formula */
export const LEVEL_SCALE = {
    words: by("half your level (minimum 1)", "your level", "your level plus half your level"),
    formula: by("max(1,floor(@actor.level/2))", "@actor.level", "floor(@actor.level*1.5)"),
};
