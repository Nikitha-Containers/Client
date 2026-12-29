import { useState } from "react";
import {
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
} from "@mui/material";
import { named } from "../processes";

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

// Every ticked option as text, so a box can be empty while someone types.
function open(kind, spec) {
  const draft = {};
  for (const [key] of kinds[kind].groups)
    for (const [option, v] of Object.entries(spec?.[key] || {})) {
      const other = option === "Other";
      const count = Number(other ? v?.count : v);
      if (!other && !(count >= 1)) continue;
      draft[key + "/" + option] = {
        count: String(count >= 1 ? count : 1),
        name: (other ? v?.name : spec.names?.[option]) || "",
      };
    }
  return draft;
}

export default function ProcessDialog({
  kind,
  name,
  value,
  others,
  onClose,
  onSave,
}) {
  const { title, groups } = kinds[kind];
  const [none, setNone] = useState(Boolean(value?.none));
  const [draft, setDraft] = useState(() => open(kind, value));
  const [copy, setCopy] = useState([]);
  const [checked, setChecked] = useState(false);
  const change = (id, patch) =>
    setDraft((d) => ({ ...d, [id]: { ...d[id], ...patch } }));
  const problem = (id) => {
    const { count, name: label } = draft[id];
    if (id.endsWith("/Other") && !label.trim()) return "Enter the name";
    return Number(count) >= 1 && Number(count) <= 20
      ? ""
      : "Enter a number from 1 to 20";
  };
  function save() {
    if (none) return onSave({ none: true }, copy);
    setChecked(true);
    if (Object.keys(draft).some(problem)) return;
    const spec = {};
    const names = {};
    for (const [key, , options] of groups) {
      spec[key] = {};
      for (const option of options) {
        const d = draft[key + "/" + option];
        if (!d) continue;
        const label = d.name.trim();
        const count = Number(d.count);
        spec[key][option] = option === "Other" ? { name: label, count } : count;
        if (special.test(option) && label) names[option] = label;
      }
    }
    if (Object.keys(names).length) spec.names = names;
    onSave(spec, copy);
  }
  return (
    <Dialog
      className="ne-dialog"
      open
      onClose={onClose}
      fullWidth
      maxWidth="sm"
    >
      <DialogTitle>
        {title}: {name}
      </DialogTitle>
      <DialogContent dividers>
        <label className="pd-none">
          <Checkbox
            checked={none}
            onChange={(e) => setNone(e.target.checked)}
          />
          No {title.toLowerCase()} needed for {name}
        </label>
        {groups.map(([key, label, options]) => (
          <fieldset key={key} className="pd-group" disabled={none}>
            <legend>{label || "Finish"}</legend>
            <div className="pd-list">
              {options.map((option) => {
                const id = key + "/" + option;
                const d = draft[id];
                const about = (label ? label + " " : "") + option;
                const wrong = d && checked && !none && problem(id);
                return (
                  <div key={option} className="pd-option">
                    <label>
                      <Checkbox
                        checked={Boolean(d) && !none}
                        disabled={none}
                        onChange={(e) =>
                          e.target.checked
                            ? change(id, { count: "1", name: "" })
                            : setDraft(({ [id]: _, ...rest }) => rest)
                        }
                      />
                      {option}
                    </label>
                    {d && !none && (
                      <>
                        {(option === "Other" || special.test(option)) && (
                          <input
                            type="text"
                            aria-label={about + " name"}
                            aria-invalid={Boolean(
                              wrong && option === "Other" && !d.name.trim(),
                            )}
                            placeholder={
                              option === "Other" ? "Name" : "Colour, Pantone"
                            }
                            maxLength={60}
                            value={d.name}
                            onChange={(e) =>
                              change(id, { name: e.target.value })
                            }
                          />
                        )}
                        <input
                          inputMode="numeric"
                          aria-label={about + " times"}
                          aria-invalid={Boolean(wrong)}
                          value={d.count}
                          onChange={(e) =>
                            /^\d{0,2}$/.test(e.target.value) &&
                            change(id, { count: e.target.value })
                          }
                        />
                        {wrong && <p>{wrong}</p>}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </fieldset>
        ))}
        {others.length > 0 && (
          <div className="pd-copy" role="group" aria-label="Copy to">
            <h3>Copy to other components</h3>
            {others.map((other) => (
              <label key={other.name}>
                <Checkbox
                  checked={copy.includes(other.name)}
                  onChange={(e) =>
                    setCopy((c) =>
                      e.target.checked
                        ? [...c, other.name]
                        : c.filter((n) => n !== other.name),
                    )
                  }
                />
                {other.name}
                {other.text && <small>Replaces: {other.text}</small>}
              </label>
            ))}
          </div>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={save}>
          Save
        </Button>
      </DialogActions>
    </Dialog>
  );
}
