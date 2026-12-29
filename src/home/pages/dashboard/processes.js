// What the Printing Manager chose for a component: how much coating, printing
// and varnish it needs. The server has the same rule in processes.js.
const read = {
  coating: (c) => [c?.coating?.insideColor, c?.coating?.outsideColor],
  printingteam: (c) => [
    c?.printingColor?.normalColor,
    c?.printingColor?.splColor,
  ],
  varnish: (c) => [c?.varnish?.varnish],
};
export const hasWork = (component, stage) =>
  read[stage](component).some((group) =>
    Object.values(group || {}).some((v) =>
      v && typeof v === "object" ? Boolean(v.name) : Number(v) >= 1,
    ),
  );
// Nothing to do in this department, neither chosen nor planned.
export const noWork = (design, stage, planned) =>
  !planned.length &&
  !Object.values(design?.components || {}).some((c) => hasWork(c, stage));

// Good sheets from the last department that worked on this component, because
// a department can be skipped.
const before = ["coating", "printingteam", "varnish"];
export function sheetsBefore(design, name, stage) {
  const end = before.indexOf(stage);
  for (const key of before.slice(0, end < 0 ? 3 : end).reverse()) {
    const good =
      design?.[key + "_work_details"]?.components?.[name]?.printed_sheets;
    if (good != null && good !== "") return good;
  }
  return design?.components?.[name]?.sheets ?? "";
}

// Show the name of a special colour next to its number.
export const named = (process, component) =>
  String(process).replace(/\bSP [1-6]\b/, (sp) => {
    const name = component?.printingColor?.names?.[sp];
    return name ? sp + ": " + name : sp;
  });
