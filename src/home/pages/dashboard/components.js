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
