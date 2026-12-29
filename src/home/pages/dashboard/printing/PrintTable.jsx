import { useEffect, useRef } from "react";
import { Button, Checkbox, Dialog, useMediaQuery } from "@mui/material";
import { sheetHost } from "../components";
import { chosen, kinds, special } from "./ProcessDialog";
import "./printTable.css";

const dimensions = [
  ["length", "Length"],
  ["breadth", "Breadth"],
  ["thickness", "Thickness"],
];
const text = (v) => String(v ?? "").trim();
const sizeOf = (part) =>
  dimensions.map(([f]) => text(part[f]) || "–").join(" × ");
const decimal = /^\d{0,6}\.?\d{0,4}$/;
const whole = /^\d{0,9}$/;

function NumberBox({
  id,
  label,
  value,
  error,
  hint,
  tone,
  disabled,
  onChange,
}) {
  return (
    <>
      <input
        id={id}
        aria-label={label}
        aria-invalid={Boolean(error)}
        aria-describedby={error || hint ? id + "-hint" : undefined}
        inputMode="decimal"
        autoComplete="off"
        disabled={disabled}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value.trim())}
      />
      {(error || hint) && (
        <small id={id + "-hint"} className={error ? "d7-bad" : tone}>
          {error || hint}
        </small>
      )}
    </>
  );
}

function Row({
  name,
  host,
  part,
  first,
  errors,
  locked,
  active,
  edit,
  setUps,
  sheets,
  open,
  view,
}) {
  const resized = dimensions.some(([f]) => text(part[f]) !== text(first[f]));
  const wrong = dimensions.map(([f]) => errors[f]).find(Boolean);
  return (
    <tr className={active ? "on" : ""}>
      <th scope="row">
        {name}
        <span>{sizeOf(part)}</span>
        {resized && !host && <small>Was {sizeOf(first)}</small>}
        {wrong && <small className="d7-bad">{wrong}</small>}
        <div>
          <button
            type="button"
            className="ss-link"
            aria-label={"View file of " + name}
            onClick={() => view(part.file, name)}
          >
            View file
          </button>
          {!locked && !host && (
            <button
              type="button"
              id={"pm-" + name + "-size"}
              className="ss-link"
              aria-label={"Edit size of " + name}
              onClick={() => open("size")}
            >
              Edit size
            </button>
          )}
        </div>
      </th>
      {host ? (
        <td colSpan={2} className="pt-same">
          Same sheet as {host}
        </td>
      ) : (
        <>
          <td data-label="Ups">
            <NumberBox
              id={"pm-" + name + "-ups"}
              label={name + " Ups"}
              value={part.ups}
              error={errors.ups}
              hint={
                text(part.ups) !== text(first.ups) &&
                "Was " + (text(first.ups) || "empty")
              }
              disabled={locked}
              onChange={(v) => whole.test(v) && setUps(v)}
            />
          </td>
          <td data-label="Sheets">
            <NumberBox
              id={"pm-" + name + "-sheets"}
              label={name + " Sheets"}
              value={part.sheets}
              error={errors.sheets}
              hint={sheets.hint}
              tone={sheets.short ? "d7-short" : ""}
              disabled={locked}
              onChange={(v) => whole.test(v) && edit({ sheets: v })}
            />
          </td>
        </>
      )}
      {Object.entries(kinds).map(([kind, { title }]) => {
        const lines = chosen(kind, part[kind]);
        return (
          <td key={kind} data-label={title}>
            <button
              type="button"
              id={"pm-" + name + "-" + kind}
              className={
                "pt-box" +
                (active === kind ? " here" : "") +
                (lines.length ? "" : " todo") +
                (part[kind]?.none ? " none" : "")
              }
              aria-label={
                title +
                " for " +
                name +
                ": " +
                (lines.map((l) => l.join(" ")).join(", ") || "choose")
              }
              aria-pressed={active === kind}
              disabled={locked}
              onClick={() => open(kind)}
            >
              {lines.length
                ? lines.map(([label, v]) => (
                    <span key={label}>
                      {label && <b>{label}: </b>}
                      {v}
                    </span>
                  ))
                : locked
                  ? "–"
                  : "Choose"}
            </button>
            {errors[kind] && <small className="d7-bad">{errors[kind]}</small>}
          </td>
        );
      })}
    </tr>
  );
}

function Option({ about, option, value, name, set }) {
  const other = option === "Other";
  const count = other
    ? value
      ? Number(value.count) || 1
      : 0
    : Number(value) || 0;
  const on = count >= 1;
  const put = (n, label) =>
    set(option, other ? { name: label ?? value?.name ?? "", count: n } : n);
  return (
    <div className="pt-option">
      <label>
        <Checkbox
          checked={on}
          onChange={(e) => (e.target.checked ? put(1) : set(option, null))}
          inputProps={{ "aria-label": about }}
        />
        {option}
      </label>
      {on && (
        <span className="pt-step">
          <button
            type="button"
            aria-label={"One less " + about}
            disabled={count <= 1}
            onClick={() => put(count - 1)}
          >
            −
          </button>
          <b aria-label={about + " times"}>{count}</b>
          <button
            type="button"
            aria-label={"One more " + about}
            disabled={count >= 20}
            onClick={() => put(count + 1)}
          >
            +
          </button>
        </span>
      )}
      {on && (other || special.test(option)) && (
        <input
          type="text"
          aria-label={about + " name"}
          placeholder={other ? "Enter the name" : "Colour name, Pantone"}
          maxLength={60}
          value={(other ? value.name : name) || ""}
          onChange={(e) =>
            other
              ? put(count, e.target.value)
              : set(option, count, e.target.value)
          }
        />
      )}
    </div>
  );
}

// The choices of one component. Every change goes into the table at once.
function Panel({
  picked,
  setPicked,
  parts,
  first,
  errors,
  edit,
  copyAll,
  onDone,
}) {
  const { name, kind } = picked;
  const part = parts[name];
  const kept = useRef({});
  const head = useRef(null);
  useEffect(() => {
    head.current?.closest(".pt-panel")?.scrollTo(0, 0);
  }, [name, kind]);
  const spec = part[kind] || {};
  const { title, groups } = kinds[kind] || {};
  const put = (value) => edit(name, { [kind]: value });
  const set = (group) => (option, value, label) => {
    const { none: _, names: old, ...rest } = spec;
    const list = { ...rest[group] };
    if (value == null) delete list[option];
    else list[option] = value;
    const names = { ...old };
    if (value == null) delete names[option];
    else if (label !== undefined) names[option] = label;
    put({
      ...rest,
      [group]: list,
      ...(Object.keys(names).length && { names }),
    });
  };
  function none() {
    const key = name + "/" + kind;
    if (spec.none) return put(kept.current[key] || {});
    kept.current[key] = spec;
    put({ none: true });
  }
  return (
    <>
      <div className="pt-head" ref={head}>
        <div className="pt-who">
          <div>
            <p>Component</p>
            <h2>{name}</h2>
          </div>
          {onDone && (
            <Button variant="contained" onClick={onDone}>
              Done
            </Button>
          )}
        </div>
        <div className="pt-tabs" role="group" aria-label="Process">
          {Object.entries(kinds).map(([k, { title: label }]) => (
            <button
              key={k}
              type="button"
              aria-pressed={k === kind}
              onClick={() => setPicked({ name, kind: k })}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {kind === "size" ? (
        <div className="pt-size">
          {dimensions.map(([field, label]) => (
            <label key={field}>
              {label}
              <NumberBox
                id={"pm-" + name + "-" + field}
                label={name + " " + label}
                value={part[field]}
                error={errors[field]}
                hint={
                  text(part[field]) !== text(first[field]) &&
                  "Was " + (text(first[field]) || "empty")
                }
                onChange={(v) => decimal.test(v) && edit(name, { [field]: v })}
              />
            </label>
          ))}
        </div>
      ) : (
        <>
          {groups.map(([group, label, options]) => (
            <fieldset key={group}>
              <legend>{label || "Finish"}</legend>
              {options.map((option) => (
                <Option
                  key={option}
                  about={(label ? label + " " : "") + option}
                  option={option}
                  value={spec[group]?.[option]}
                  name={spec.names?.[option]}
                  set={set(group)}
                />
              ))}
            </fieldset>
          ))}
          {errors[kind] && <p className="d7-bad pt-error">{errors[kind]}</p>}
          <div className="pt-actions">
            <Button
              variant={spec.none ? "contained" : "outlined"}
              onClick={none}
            >
              {spec.none
                ? "Not needed. Undo"
                : "No " + title.toLowerCase() + " needed"}
            </Button>
            {copyAll && (
              <Button variant="outlined" onClick={() => copyAll(name)}>
                Copy all to other parts
              </Button>
            )}
          </div>
        </>
      )}
    </>
  );
}

export default function PrintTable({
  names,
  parts,
  first,
  errorsOf,
  locked,
  picked,
  setPicked,
  edit,
  setUps,
  sheetsOf,
  copyAll,
  view,
}) {
  // No room beside the table: the panel opens over the page.
  const narrow = useMediaQuery("(max-width:1200px)");
  // Making the window smaller must not open the panel over the page by itself.
  useEffect(() => {
    if (narrow) setPicked(null);
  }, [narrow, setPicked]);
  const shown =
    !locked &&
    (picked ||
      (!narrow && names.length && { name: names[0], kind: "coating" }));
  const panel = shown && (
    <Panel
      picked={shown}
      setPicked={setPicked}
      parts={parts}
      first={first}
      errors={errorsOf(shown.name)}
      edit={edit}
      copyAll={names.length > 1 && copyAll}
      onDone={narrow ? () => setPicked(null) : undefined}
    />
  );
  return (
    <div className="pt-wrap">
      <section className="ss-panel" aria-label="Job components">
        <div className="d7-intro">
          <div>
            <h2>Job components</h2>
            <p className="ss-muted">
              {locked
                ? "Coating, print colour and varnish of each component."
                : "Click a box to choose coating, print colour or varnish."}
            </p>
          </div>
        </div>
        {names.length ? (
          <table className="pt-table">
            <thead>
              <tr>
                {[
                  "Component",
                  "Ups",
                  "Sheets",
                  ...Object.values(kinds).map((k) => k.title),
                ].map((h) => (
                  <th key={h} scope="col">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {names.map((n) => (
                <Row
                  key={n}
                  name={n}
                  host={sheetHost(n, parts)}
                  part={parts[n]}
                  first={first[n]}
                  errors={errorsOf(n)}
                  locked={locked}
                  active={shown && shown.name === n && shown.kind}
                  edit={(value) => edit(n, value)}
                  setUps={(v) => setUps(n, v)}
                  sheets={sheetsOf(n)}
                  open={(kind) => setPicked({ name: n, kind })}
                  view={view}
                />
              ))}
            </tbody>
          </table>
        ) : (
          <p className="ne-empty">No components linked to this order.</p>
        )}
      </section>
      {panel && narrow && (
        <Dialog
          open
          onClose={() => setPicked(null)}
          fullWidth
          maxWidth="xs"
          PaperProps={{
            className: "ss-page d7 pt-panel over",
            "aria-label": "Choose",
          }}
        >
          {panel}
        </Dialog>
      )}
      {panel && !narrow && (
        <aside className="ss-panel pt-panel" aria-label="Choose">
          {panel}
        </aside>
      )}
    </div>
  );
}
