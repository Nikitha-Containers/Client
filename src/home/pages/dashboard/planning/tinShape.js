// The tin size in an item description, and the customer name in short lines.
// "101MMDIA X 75MM (HT)" or "75 MM X 75 MM X 100 MM (HT)"
export function sizeOf(text = "", shape = "") {
  const oval = /oval/i.test(shape + " " + text);
  const n = (text.match(/\d+(?:\.\d+)?(?=\s*MM)/gi) || []).map(Number);
  if (/dia/i.test(text) && n.length >= 2 && !oval)
    return { round: true, w: n[0], d: n[0], h: n[1] };
  if (n.length >= 3) return { round: false, oval, w: n[0], d: n[1], h: n[2] };
  if (oval) return { round: false, oval, w: 90, d: 55, h: 100, guess: true };
  if (/rect|square/i.test(shape))
    return { round: false, w: 90, d: 60, h: 90, guess: true };
  return { round: true, w: 100, d: 100, h: 75, guess: true };
}

// "ARGUS COSMETICS LTD - CHENNAI" becomes ["ARGUS", "COSMETICS"]
export function labelOf(name = "") {
  const words = name
    .split(/\s+[-\u2013]\s+/)[0]
    .replace(/\(.*?\)/g, " ")
    .replace(/\b(pvt|private|ltd|limited|llp|m\/s)\b\.?/gi, " ")
    .toUpperCase()
    .split(/\s+/)
    .filter((w) => /[^\s.,&-]/.test(w) || w === "&");
  if (!words.length) return ["NIKITA", "CONTAINERS"];
  // Two or three lines of similar length.
  const total = words.join(" ").length,
    rows = Math.min(words.length, total > 22 ? 3 : 2);
  const lines = [];
  for (const w of words) {
    const last = lines.length - 1,
      joined = lines[last] + " " + w;
    if (
      last >= 0 &&
      (joined.length <= Math.max(6, total / rows + 2) || lines.length === rows)
    )
      lines[last] = joined;
    else lines.push(w);
  }
  return lines;
}
