const shadow = { y: 3, blur: 7, color: "#00000030" };
const shell = { background: { light: "#dedbd6", dark: "#595754" }, boxShadow: shadow };
const metal = { light: "#afada9", dark: "#8b8987" };
const dark = { light: "#9b9995", dark: "#696764" };
const edge = { light: "#454442", dark: "#626160" };
const hole = { light: "#454442", dark: "#2b2a28" };
const paper = { light: "#ffffff", dark: "#e2dfda" };

/** What drawings of real things are made of. */
export const materials = { shadow, shell, metal, dark, edge, hole, paper };
