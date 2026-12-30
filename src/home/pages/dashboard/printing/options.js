import { named } from "../processes";

// What the Printing Manager can choose for a component.
export const kinds = {
  coating: {
    title: "Coating",
    groups: [
      ["insideColor", "Inside", ["Gold Lacquer", "Clear Lacquer", "Other"]],
      [
        "outsideColor",
        "Outside",
        [
          "Gold Lacquer",
          "Clear Lacquer",
          "Vinyl Sizing",
          "Bombay White",
          "Mixing White",
          "Untoned White",
          "Other",
        ],
      ],
    ],
  },
  printingColor: {
    title: "Print colour",
    groups: [
      [
        "normalColor",
        "Normal",
        ["TP White", "Cyan", "Magenta", "Yellow", "Black", "Other"],
      ],
      [
        "splColor",
        "Special",
        ["SP 1", "SP 2", "SP 3", "SP 4", "SP 5", "SP 6", "Other"],
      ],
    ],
  },
  varnish: {
    title: "Varnish",
    groups: [["varnish", "", ["Glossy Finish", "Matte Finish", "Other"]]],
  },
};

export const special = /^SP \d$/;
const times = (n) => (n > 1 ? " × " + n : "");
// What is chosen, one line for each group: ["Inside", "Gold Lacquer × 2"].
export function chosen(kind, spec) {
  if (spec?.none) return [["", "Not needed"]];
  return kinds[kind].groups
    .map(([key, label]) => [
      label,
      Object.entries(spec?.[key] || {})
        .map(([option, v]) =>
          option === "Other"
            ? v?.name && v.name + times(v.count)
            : Number(v) >= 1 &&
              named(option, { printingColor: spec }) + times(v),
        )
        .filter(Boolean)
        .join(", "),
    ])
    .filter(([, text]) => text);
}
