// The components of a tin, and the single parts each one covers. Every
// department uses this list. The server has the same one in designRules.js.
export const parts = {
  Lid: ["Lid"],
  "Lid Inner": ["Lid Inner"],
  Body: ["Body"],
  Bottom: ["Bottom"],
  "Lid & Body": ["Lid", "Body"],
  "Lid & Bottom": ["Lid", "Bottom"],
  "Body & Bottom": ["Body", "Bottom"],
  "Lid & Body & Bottom": ["Lid", "Body", "Bottom"],
};
export const componentNames = Object.keys(parts);

// Lid Inner is the other side of the sheet the lid is on. Its size, ups and
// sheets are those of the lid. Only its source file and colours are its own.
const shared = ["length", "breadth", "thickness", "ups", "sheets"];
export const sheetHost = (name, components) =>
  name === "Lid Inner" && components[name]
    ? Object.keys(parts).find(
        (n) => components[n] && parts[n].includes("Lid"),
      ) || null
    : null;
export function sameSheet(components) {
  const host = sheetHost("Lid Inner", components);
  if (!host) return components;
  return {
    ...components,
    "Lid Inner": {
      ...components["Lid Inner"],
      ...Object.fromEntries(shared.map((f) => [f, components[host][f]])),
    },
  };
}
