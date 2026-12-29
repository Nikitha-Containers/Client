import { chosen, kinds } from "../printing/ProcessDialog";
import { sheetHost } from "../components";
import { hasWork, named } from "../processes";
import "../printing/printTable.css";
import "./filmTable.css";

const inks = {
  "TP White": "#ffffff",
  Cyan: "#00a3da",
  Magenta: "#d6007f",
  Yellow: "#ffe100",
  Black: "#1b1b1b",
};
const text = (v) => String(v ?? "").trim();
const fmt = (n) => Number(n).toLocaleString("en-IN");
const line = (kind, part) =>
  chosen(kind, part[kind])
    .map(([label, v]) => (label ? label + ": " : "") + v)
    .join(". ") || "–";
// Every print colour of a component, in the Printing Manager's order.
const coloursOf = (part) =>
  kinds.printingColor.groups.flatMap(([group, , options]) =>
    options.flatMap((option) => {
      const v = part.printingColor?.[group]?.[option];
      const other = option === "Other";
      const count = Number(other ? v?.count || 1 : v);
      if (other ? !v?.name : !(count >= 1)) return [];
      return [
        {
          key: group + option,
          name:
            (other ? v.name : named(option, part)) +
            (count > 1 ? " × " + count : ""),
          ink: inks[option],
        },
      ];
    }),
  );

function Row({ name, host, part, quantity, errors, last, locked, edit, view }) {
  const id = "fp-" + name;
  const print = hasWork(part, "printingteam");
  const need =
    Number(part.ups) > 0 && Number(quantity) > 0
      ? Math.ceil(quantity / part.ups)
      : 0;
  const short = need - Number(part.sheets || 0);
  const skip = <span className="ft-none">Not needed</span>;
  return (
    <tr>
      <th scope="row">
        {name}
        <span>
          {["length", "breadth", "thickness"]
            .map((f) => text(part[f]) || "–")
            .join(" × ")}
        </span>
        <span>
          {host
            ? "Same sheet as " + host
            : `${fmt(part.sheets || 0)} sheets, ${text(part.ups) || "–"} ups`}
        </span>
        {!host && need > 0 && short > 0 && (
          <small className="d7-short">
            {fmt(short)} short of {fmt(need)}
          </small>
        )}
        <div>
          <button
            type="button"
            className="ss-link"
            aria-label={"View file of " + name}
            onClick={() => view(part.file, name)}
          >
            View file
          </button>
        </div>
      </th>
      <td data-label="Print colour">
        {print ? (
          <ul className="ft-inks">
            {coloursOf(part).map((c) => (
              <li key={c.key}>
                <i
                  className={c.ink ? "" : "spot"}
                  style={c.ink && { background: c.ink }}
                />
                {c.name}
              </li>
            ))}
          </ul>
        ) : (
          <span className="ft-none">No printing</span>
        )}
      </td>
      <td data-label="Coating and varnish" className="ft-other">
        <p>
          <b>Coating</b> {line("coating", part)}
        </p>
        <p>
          <b>Varnish</b> {line("varnish", part)}
        </p>
      </td>
      <td data-label="Film ready?">
        {print ? (
          <>
            <div
              className="ft-yn"
              role="group"
              aria-label={"Film ready for " + name}
            >
              {["Yes", "No"].map((answer) => (
                <button
                  key={answer}
                  id={answer === "Yes" ? id + "-film" : undefined}
                  type="button"
                  className={answer.toLowerCase()}
                  aria-pressed={part.filmAvailable === answer}
                  disabled={locked}
                  onClick={() => edit({ filmAvailable: answer })}
                >
                  {answer}
                </button>
              ))}
            </div>
            {errors.film && <small className="d7-bad">{errors.film}</small>}
          </>
        ) : (
          skip
        )}
      </td>
      <td data-label="Plate number">
        {print ? (
          <>
            <input
              id={id + "-plate"}
              aria-label={"Plate number of " + name}
              aria-invalid={Boolean(errors.plate)}
              autoComplete="off"
              maxLength={60}
              disabled={locked}
              value={part.filmPlateNo || ""}
              onChange={(e) => edit({ filmPlateNo: e.target.value })}
            />
            {errors.plate && <small className="d7-bad">{errors.plate}</small>}
            {last && !locked && last.plate !== text(part.filmPlateNo) && (
              <div className="ft-last">
                <small>
                  Last time {last.plate}, SO {last.so} / {last.line}
                  {!last.sameColours && <b> with other colours</b>}
                </small>
                <button
                  type="button"
                  className="ss-link"
                  aria-label={"Use plate " + last.plate + " for " + name}
                  onClick={() => edit({ filmPlateNo: last.plate })}
                >
                  Use it
                </button>
              </div>
            )}
          </>
        ) : (
          skip
        )}
      </td>
    </tr>
  );
}

export default function FilmTable({
  names,
  parts,
  quantity,
  errorsOf,
  last,
  locked,
  edit,
  view,
}) {
  return (
    <section className="ss-panel" aria-label="Job components">
      <div className="d7-intro">
        <div>
          <h2>Job components</h2>
          <p className="ss-muted">
            Check the film of each component and enter its plate number.
          </p>
        </div>
      </div>
      {names.length ? (
        <table className="pt-table ft-table">
          <thead>
            <tr>
              {[
                "Component",
                "Print colour",
                "Coating and varnish",
                "Film ready?",
                "Plate number",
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
                quantity={quantity}
                errors={errorsOf(n)}
                last={last[n]}
                locked={locked}
                edit={(value) => edit(n, value)}
                view={view}
              />
            ))}
          </tbody>
        </table>
      ) : (
        <p className="ne-empty">No components linked to this order.</p>
      )}
    </section>
  );
}
