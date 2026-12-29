import {
  Component,
  isValidElement,
  lazy,
  Suspense,
  useEffect,
  useState,
} from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  Alert,
  Button,
  LinearProgress,
  MenuItem,
  TextField,
} from "@mui/material";
import ArrowBack from "@mui/icons-material/ArrowBack";
import server from "../../../../server/server";
import FileViewer from "../../../components/FileViewer";
import { ArtworkInfo, artworkFiles, drawingFile } from "../Artwork";
import ArtworkManager from "./ArtworkManager";
import { named } from "../processes";
import "./soSync.css";
import "./orderDetails.css";

const OrderTin = lazy(() => import("./OrderTin"));
// The page must still work when the 3D file cannot be loaded.
class Guard extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onFail();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

const NONE = "–";
const blank = (v) => v == null || v === "" || v === "NULL";
const text = (v) => (blank(v) ? NONE : String(v));
const num = (v) =>
  blank(v) || !Number.isFinite(Number(v))
    ? NONE
    : Number(v).toLocaleString("en-IN");
const when = (v, clock = true) =>
  v && Number.isFinite(+new Date(v))
    ? new Date(v).toLocaleString("en-GB", {
        timeZone: "Asia/Kolkata",
        day: "numeric",
        month: "short",
        year: "numeric",
        ...(clock ? { hour: "numeric", minute: "2-digit", hour12: true } : {}),
      })
    : NONE;
const day = (v) => when(v, false);
// Shift times are saved as local time without a zone. Show them unchanged.
const shiftTime = (v) =>
  typeof v === "string" && v.length >= 16
    ? new Date(v.slice(0, 16) + "Z").toLocaleString("en-GB", {
        timeZone: "UTC",
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      })
    : NONE;
function duration(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return NONE;
  if (seconds === 0) return "None";
  const m = Math.round(seconds / 60),
    h = Math.floor(m / 60),
    d = Math.floor(h / 24);
  if (d) return d + " d " + (h % 24) + " h";
  if (h) return h + " h " + (m % 60) + " min";
  return m ? m + " min" : "Under 1 min";
}
// Saved as { Gold: 2, Other: { name: "Matt", count: 1 } }
const colours = (kind, group, c) =>
  c[kind]?.none
    ? "Not needed"
    : Object.entries(c[kind]?.[group] || {})
        .map(([name, v]) =>
          v && typeof v === "object"
            ? v.name && v.name + (v.count > 1 ? " x " + v.count : "")
            : Number(v) > 0 &&
              named(name, c) + (Number(v) > 1 ? " x " + v : ""),
        )
        .filter(Boolean)
        .join(", ");

const decisions = {
  KEEP: "Kept the design quantity",
  REVISE: "Approved redesign",
  ACKNOWLEDGE: "Acknowledged SAP cancellation",
};
const changes = {
  item_quantity: ["Quantity", num],
  item_price: ["Unit price", num],
  item_line_total: ["Line total", num],
  due_date: ["Due date", day],
  item_code: ["Item code", text],
  artwork: ["Artwork", text],
  sap_cancelled: ["Cancelled in SAP", (v) => (v ? "Yes" : "No")],
};
const departments = [
  ["coating", "Coating"],
  ["printingteam", "Printing"],
  ["varnish", "Varnish"],
  ["fabrication", "Fabrication"],
];
const tabs = [
  "Overview",
  "Components",
  "Production",
  "Item and price",
  "SAP history",
  "Notes and files",
];

// Fields without a value are left out.
function Facts({ items }) {
  const filled = items.filter(
    ([, v]) => isValidElement(v) || (!blank(v) && v !== NONE),
  );
  if (!filled.length) return null;
  return (
    <dl className="od-facts">
      {filled.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{isValidElement(value) ? value : text(value)}</dd>
        </div>
      ))}
    </dl>
  );
}
function Records({ title, heads, rows, empty }) {
  return (
    <div className="od-block">
      {title && <h3>{title}</h3>}
      {rows.length ? (
        <table className="od-table">
          <thead>
            <tr>
              {heads.map((h) => (
                <th key={h} scope="col">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i}>
                {row.map((v, j) => (
                  <td key={heads[j]} data-label={heads[j]}>
                    {isValidElement(v) ? v : text(v)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="ss-muted">{empty}</p>
      )}
    </div>
  );
}
function Fold({ label, children }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="od-block no-print">
      <Button
        variant="outlined"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {open ? "Hide " : "Show "}
        {label}
      </Button>
      {open && <div className="od-fold">{children}</div>}
    </div>
  );
}
function Line({ data, line: r, choose, show, solid, onFail }) {
  const [tab, setTab] = useState(0);
  const [opened, setOpened] = useState(null);
  const [managing, setManaging] = useState(false);
  const t = r.timeline,
    d = r.design || {},
    work = d.work || {},
    plan = work.planning || {};
  const closed = r.summary.closed;
  const person = (id) =>
    blank(id)
      ? NONE
      : data.people?.[id] ||
        t.events.find((e) => e.employee === id)?.name ||
        id;
  const parts = Object.entries(d.components || {}).filter(
    ([, c]) => c && typeof c === "object" && c.selected !== false,
  );
  const status = (name) => t.rows.find((x) => x.name === name)?.status || 0;
  const done = t.rows.filter((x) => x.status === 2 && !x.current).length;

  // Units are typed by Fabrication and Dispatch. Before those stages start the
  // answer is zero. After that a missing number means nobody entered it.
  const units = (n, stage) =>
    !data.canReadWork
      ? "No access"
      : n != null
        ? num(n)
        : status(stage) === 0
          ? "0"
          : "Not entered";
  const left = (n, stage) =>
    !data.canReadWork
      ? "No access"
      : n != null
        ? num(Math.max(0, r.item_quantity - n))
        : status(stage) === 0
          ? num(r.item_quantity)
          : "Not entered";
  const made = work.fabrication?.units,
    sent = work.dispatch?.units;

  const sheets = parts.map(([name, c]) => {
    const need = blank(c.sheets) ? null : Number(c.sheets);
    const have = plan.availableSheets?.[name];
    return {
      name,
      need,
      have,
      short: have != null && need != null ? Math.max(0, need - have) : null,
    };
  });
  const short = sheets.filter((x) => x.short > 0);

  const jobs = ["coating", "printing", "varnish"].flatMap((k) =>
    (plan[k + "_machine_plan"]?.bookings || [])
      .slice()
      .sort((a, b) =>
        String(a.shift_from_dt).localeCompare(String(b.shift_from_dt)),
      )
      .map((b) => [
        k[0].toUpperCase() + k.slice(1),
        b.component,
        b.process,
        b.machine,
        b.shift,
        shiftTime(b.shift_from_dt),
        shiftTime(b.shift_to_dt),
        num(b.planned_sheets),
      ]),
  );
  const crew = departments.flatMap(([k, label]) =>
    Object.entries(work[k]?.operator_map || {}).map(([key, id]) => {
      const cut = key.indexOf("_");
      return [
        label,
        key.slice(0, cut),
        key.slice(cut + 1),
        person(id),
        person(work[k].instructor_name),
      ];
    }),
  );
  const runs = departments.flatMap(([k, label]) =>
    Object.entries(work[k]?.components || {}).flatMap(([part, c]) =>
      Object.entries(c?.[k + "_process"] || {}).map(([step, p]) => [
        label,
        part,
        step,
        when(p?.start_time),
        when(p?.end_time),
        duration(p?.total_time),
        duration(p?.co_time || 0),
      ]),
    ),
  );
  // "Printed sheets" go on to the next department, so they are the good sheets.
  const rejects = (good, bad) => {
    const all = Number(good) + Number(bad);
    return blank(good) || blank(bad) || !(all > 0)
      ? null
      : (100 * Number(bad)) / all;
  };
  const percent = (v) =>
    v == null
      ? NONE
      : v.toLocaleString("en-IN", { maximumFractionDigits: 1 }) + "%";
  const output = departments.flatMap(([k, label]) =>
    Object.entries(work[k]?.components || {}).map(([part, c]) => [
      label,
      part,
      num(c?.printed_sheets),
      num(c?.rejected_sheets),
      percent(rejects(c?.printed_sheets, c?.rejected_sheets)),
    ]),
  );
  const worst = departments
    .map(([k, label]) => {
      const filled = Object.values(work[k]?.components || {}).filter(
        (c) => !blank(c?.printed_sheets) && !blank(c?.rejected_sheets),
      );
      const sum = (f) => filled.reduce((n, c) => n + Number(c[f]), 0);
      const good = sum("printed_sheets"),
        bad = sum("rejected_sheets");
      return { label, bad, all: good + bad, rate: rejects(good, bad) };
    })
    .filter((x) => x.rate != null)
    .sort((x, y) => y.rate - x.rate)[0];

  // The machine plan covers Coating, Printing and Varnish. Fabrication and
  // Dispatch follow it, so ending on the due date is already tight.
  const planEnd = ["coating", "printing", "varnish"]
    .flatMap((k) => plan[k + "_machine_plan"]?.bookings || [])
    .map((b) => b.shift_to_dt)
    .filter((v) => typeof v === "string" && v.length >= 10)
    .sort()
    .at(-1);
  const daysOver =
    planEnd && t.due
      ? Math.round(
          (Date.parse(planEnd.slice(0, 10)) - Date.parse(t.due)) / 86400000,
        )
      : null;
  const days = (n) => n + (n === 1 ? " day" : " days");
  const today = new Date(Date.now() + 19800000).toISOString();
  const waiting = t.rows.find((x) => x.current);
  const finished = closed || r.summary.done;
  const planLate =
    !finished &&
    planEnd &&
    planEnd.slice(0, 16) < today.slice(0, 16) &&
    ["Coating", "Printing", "Varnish"].includes(waiting?.name);
  const stageRows = t.rows.map((x) => [
    x.name,
    closed && x.status !== 2
      ? "Stopped"
      : x.current
        ? t.state
        : x.status === 2
          ? x.skipped
            ? "Not needed"
            : "Completed"
          : x.status === 1
            ? "Pending"
            : "Waiting",
    x.employee ? person(x.employee) : NONE,
    when(x.at),
    x.elapsed == null
      ? NONE
      : duration(x.elapsed / 1000) + (x.status === 2 ? "" : " so far"),
    x.reason,
  ]);
  const history = (r.sap_events || [])
    .slice()
    .reverse()
    .flatMap((e) =>
      e.type === "DECISION"
        ? [
            [
              when(e.at),
              decisions[e.action] || e.action,
              "Design " + num(e.designQty),
              "SAP " + num(e.sapQty),
              person(e.actor),
              e.reason,
            ],
          ]
        : e.type === "LOCAL"
          ? [
              [
                when(e.at),
                e.action === "RESTORE" ? "Restored in app" : "Cancelled in app",
                "",
                "",
                person(e.actor),
                "",
              ],
            ]
          : (e.changes || []).map((c) => {
              const [label, show] = changes[c.field] || [c.field, text];
              return [
                when(e.at),
                label,
                show(c.before),
                show(c.after),
                "SAP",
                "",
              ];
            }),
    );
  const notes = t.events
    .filter((e) => e.reason)
    .map((e) => [when(e.at), e.stage, e.name || e.employee, e.reason]);
  const money = (v) =>
    blank(v)
      ? NONE
      : (r.doc_currency ? r.doc_currency + " " : "") +
        Number(v).toLocaleString("en-IN", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 4,
        });
  const charges = [
    ["Tool and die", r.tool_and_diecost],
    ["Film development", r.film_develop_cost],
    ["Packing and forwarding", r.packing_and_forward],
    ["Freight PM", r.freight_charges_pm],
    ["Freight RM", r.freight_charges_rm],
    ["Other freight", r.other_freight],
    ["Insurance", r.insurance],
    ["Interest", r.interest],
    ["Total expense", r.total_expense],
  ].filter(([, v]) => Number(v));
  // Departments use the file Designing completed until it confirms a new one.
  const art = r.artwork;
  const files = [
    ...artworkFiles(art),
    ...parts
      .filter(([, c]) => typeof c.file === "string" && c.file)
      .map(([name, c]) => drawingFile(c.file, name, r)),
  ].filter(Boolean);
  const last = [r.updatedAt, d.updatedAt].filter(Boolean).sort().at(-1);
  const locked = (
    <p className="ss-muted">
      You need Dashboard access to see department work.
    </p>
  );
  const notDesigned = "Designing has not saved this line yet.";

  const sections = [
    <Facts
      items={[
        ["SO number", r.saleorder_no],
        ["SO date", day(r.posting_date)],
        ["Customer ID", r.card_code],
        ["Customer reference", r.customer_ref_no],
        ["Salesperson", r.sales_employee],
        ["Contact number", r.telephone],
        ["Ship to", r.ship_to_code],
        ["Bill to", r.bill_code],
        ["Delivery terms", r.delivery],
        ["Packing", r.packing_mode],
        ["Warehouse", r.item_warehouse_code],
        ["Design quantity", num(d.quantity)],
        ["Special instructions", r.spl_instruction],
        ["First received", when(r.createdAt)],
        ["Last SAP change", when(r.sap_changed_at || r.sap_sync_time)],
        ["Last saved in app", when(last)],
      ]}
    />,
    !data.canReadWork ? (
      locked
    ) : (
      <>
        <Records
          title="Size and sheets"
          heads={[
            "Component",
            "Length",
            "Breadth",
            "Thickness",
            "Ups",
            "Sheets needed",
            "Sheets available",
            "Shortage",
          ]}
          rows={parts.map(([name, c], i) => [
            name,
            c.length,
            c.breadth,
            c.thickness,
            c.ups,
            num(sheets[i].need),
            sheets[i].have == null ? "Not entered" : num(sheets[i].have),
            sheets[i].short == null ? (
              NONE
            ) : sheets[i].short ? (
              <b className="ss-late">{num(sheets[i].short)}</b>
            ) : (
              "None"
            ),
          ])}
          empty={notDesigned}
        />
        {parts.length > 0 && (
          <Records
            title="Coating, printing and film"
            heads={[
              "Component",
              "Inside coating",
              "Outside coating",
              "Printing colours",
              "Special colours",
              "Varnish",
              "Film",
              "Film plate no.",
            ]}
            rows={parts.map(([name, c]) => [
              name,
              colours("coating", "insideColor", c),
              colours("coating", "outsideColor", c),
              colours("printingColor", "normalColor", c),
              colours("printingColor", "splColor", c),
              colours("varnish", "varnish", c),
              c.filmAvailable === "Yes"
                ? "Available"
                : c.filmAvailable === "No"
                  ? "Not available"
                  : NONE,
              c.filmPlateNo,
            ])}
          />
        )}
      </>
    ),
    !data.canReadWork ? (
      locked
    ) : (
      <>
        <Records
          title="Departments"
          heads={[
            "Department",
            "Status",
            "Saved by",
            "Saved at",
            "Time taken",
            "Pending reason",
          ]}
          rows={stageRows}
        />
        {t.legacy && (
          <p className="ss-muted">
            Some work was saved before tracking started, so its name and time
            are blank.
          </p>
        )}
        <Records
          title="Machine plan"
          heads={[
            "Department",
            "Component",
            "Process",
            "Machine",
            "Shift",
            "From",
            "To",
            "Sheets",
          ]}
          rows={jobs}
          empty="No machine is planned yet."
        />
        <Records
          title="Operators"
          heads={["Department", "Date", "Shift", "Operator", "Instructor"]}
          rows={crew}
          empty="No operators are assigned yet."
        />
        <Records
          title="Process times"
          heads={[
            "Department",
            "Component",
            "Process",
            "Start",
            "End",
            "Working time",
            "Changeover",
          ]}
          rows={runs}
          empty="No process has been run yet."
        />
        <Records
          title="Sheet output"
          heads={[
            "Department",
            "Component",
            "Good sheets",
            "Rejected sheets",
            "Reject rate",
          ]}
          rows={output}
          empty="No output is entered yet."
        />
        <Fold label="activity log">
          <Records
            heads={["Time", "Department", "Activity", "By", "Reason"]}
            rows={t.events.map((e) => [
              when(e.at),
              e.stage,
              e.action || (e.status === 1 ? "Moved to pending" : "Completed"),
              e.name || e.employee,
              e.reason,
            ])}
            empty="No activity yet."
          />
        </Fold>
      </>
    ),
    <>
      <Facts
        items={[
          ["Item code", r.item_code],
          ["Description", r.item_description],
          ["Shape", r.shape_of_tin],
          ["Material", r.typeof_material],
          ["Thickness", r.thickness],
          ["Inside coat", r.inside_coat],
          ["Outside lid or bottom", r.outside_lid_or_bottom],
          ["Plain or printed", r.plain_or_printed],
          ["Window", r.window],
          ["Carton printing", r.carton_printing],
          ["Tolerance", r.tolerance],
          ["Quotation validity", r.quantity_validity],
          ["Unit price", money(r.item_price)],
          ["Line total", money(r.item_line_total)],
        ]}
      />
      <div className="od-block">
        <h3>Extra charges</h3>
        {charges.length ? (
          <Facts items={charges.map(([k, v]) => [k, money(v)])} />
        ) : (
          <p className="ss-muted">No extra charges in SAP.</p>
        )}
      </div>
      <Fold label="more SAP details">
        <Facts
          items={[
            ["Tax code", r.item_tax_code],
            ["Tax date", day(r.tax_date)],
            ["HSN entry", r.hsn_entry],
            ["Account code", r.account_code],
            ["Exchange rate", r.doc_rate],
            ["Series", r.series],
            ["SAP document entry", r.doc_entry],
          ]}
        />
      </Fold>
    </>,
    <Records
      heads={["Time", "Change", "Before", "After", "By", "Reason"]}
      rows={history}
      empty="SAP has not changed this line since it was received."
    />,
    <>
      <Facts
        items={[
          ["Special instructions", r.spl_instruction],
          [
            "Artwork",
            art.current
              ? art.current.name +
                (art.current.source === "UPLOAD"
                  ? " (uploaded by Planning)"
                  : "")
              : "No artwork",
          ],
        ]}
      />
      <Records
        title="Pending reasons"
        heads={["Time", "Department", "By", "Reason"]}
        rows={notes}
        empty="No department has entered a reason."
      />
      <div className="od-block">
        <div className="od-files-head">
          <h3>Artwork and drawings</h3>
          {art.canUpload && (
            <Button
              variant="outlined"
              className="no-print"
              onClick={() => setManaging(true)}
            >
              {art.current ? "Change artwork" : "Upload artwork"}
            </Button>
          )}
        </div>
        {!data.canReadFiles ? (
          <p className="ss-muted">You need Dashboard access to open files.</p>
        ) : files.length ? (
          <div className="od-files" key={r.unique_id}>
            {files.map((f, i) => (
              <Button
                key={f.src}
                variant="outlined"
                onClick={() => setOpened(i)}
              >
                View {f.label}
              </Button>
            ))}
          </div>
        ) : (
          <p className="ss-muted">No files are attached.</p>
        )}
      </div>
    </>,
  ];

  // Short facts beside the 3D tin, one list for each department.
  const join = (list) => list.filter(Boolean).join("; ");
  const each = (read) =>
    join(
      parts.map(([name, c]) => {
        const v = read(c, name);
        return v && (parts.length > 1 ? name + " " + v : v);
      }),
    );
  const sums = (k) => {
    const all = Object.values(work[k]?.components || {});
    const sum = (f) =>
      all.some((c) => !blank(c?.[f]))
        ? num(all.reduce((n, c) => n + Number(c?.[f] || 0), 0))
        : "";
    return [
      [
        "Operator",
        [...new Set(Object.values(work[k]?.operator_map || {}))]
          .map(person)
          .join(", "),
      ],
      ["Good sheets", sum("printed_sheets")],
      ["Rejected sheets", sum("rejected_sheets")],
    ];
  };
  const machine = (k) => {
    const b = plan[k + "_machine_plan"]?.bookings?.[0];
    return b && b.machine + ", " + shiftTime(b.shift_from_dt);
  };
  const facts = [
    [
      [
        "Sheet size",
        each(
          (c) =>
            !blank(c.length) && [c.length, c.breadth, c.thickness].join(" x "),
        ),
      ],
      ["Ups", each((c) => text(c.ups) !== NONE && String(c.ups))],
      ["Sheets needed", each((c) => !blank(c.sheets) && num(c.sheets))],
    ],
    [
      ["Outside coating", each((c) => colours("coating", "outsideColor", c))],
      ["Inside coating", each((c) => colours("coating", "insideColor", c))],
      [
        "Colours",
        each((c) =>
          [
            ...new Set([
              colours("printingColor", "normalColor", c),
              colours("printingColor", "splColor", c),
            ]),
          ]
            .filter(Boolean)
            .join(", "),
        ),
      ],
      ["Varnish", each((c) => colours("varnish", "varnish", c))],
    ],
    [
      [
        "Film",
        each(
          (c) => ({ Yes: "Available", No: "Not available" })[c.filmAvailable],
        ),
      ],
      ["Film plate no.", each((c) => c.filmPlateNo)],
    ],
    [
      [
        "Sheets available",
        join(sheets.map((x) => x.have != null && x.name + " " + num(x.have))),
      ],
      ["Coating", machine("coating")],
      ["Printing", machine("printing")],
      ["Varnish", machine("varnish")],
    ],
    sums("coating"),
    sums("printingteam"),
    sums("varnish"),
    [
      ["Finished units", units(made, "Fabrication")],
      ["Left to finish", left(made, "Fabrication")],
      ...sums("fabrication").slice(1),
    ],
    [
      ["Dispatched units", units(sent, "Dispatch")],
      ["Left to dispatch", left(sent, "Dispatch")],
    ],
  ];
  const departmentsNow = t.rows.map((x, i) => ({
    name: x.name,
    done: x.status === 2 && !x.current,
    current: x.current && !closed,
    status:
      closed && x.status !== 2
        ? "Stopped"
        : x.current
          ? t.state
          : x.status === 2
            ? "Completed"
            : "Waiting",
    facts: [
      ["Saved by", x.employee && person(x.employee)],
      ["Saved at", x.at && when(x.at)],
      ...(data.canReadWork ? facts[i] : []),
      ["Pending reason", x.reason],
    ].filter(([, v]) => !blank(v) && v !== false),
  }));

  return (
    <>
      <FileViewer
        files={opened == null ? null : files}
        start={opened ?? 0}
        onClose={() => setOpened(null)}
      />
      {managing && (
        <ArtworkManager id={r.unique_id} onClose={() => setManaging(false)} />
      )}
      {r.summary.pending && (
        <div className="od-notice">
          <p>
            <b>This line is waiting for a decision.</b>{" "}
            {r.sap_cancelled
              ? "SAP cancelled it."
              : "SAP quantity is " +
                num(r.item_quantity) +
                (blank(d.quantity)
                  ? "."
                  : ", design quantity is " + num(d.quantity) + ".")}
          </p>
          <Button variant="contained" onClick={() => show(r.unique_id)}>
            Review
          </Button>
        </div>
      )}
      <section
        className={"ss-panel od-summary" + (solid ? " solid" : "")}
        aria-labelledby="od-item"
      >
        <div className="od-title">
          <div>
            <h2 id="od-item">{r.item_description || r.item_code}</h2>
            <p className="ss-muted">
              Line {r.item_line_no}, {text(r.item_code)}
            </p>
          </div>
          {data.lines.length > 1 && (
            <TextField
              select
              size="small"
              className="od-select no-print"
              SelectProps={{ inputProps: { "aria-label": "Order line" } }}
              value={r.unique_id}
              onChange={(e) => choose(e.target.value)}
            >
              {data.lines.map((x) => (
                <MenuItem key={x.unique_id} value={x.unique_id}>
                  Line {x.item_line_no}, {x.item_code}, {num(x.item_quantity)}
                </MenuItem>
              ))}
            </TextField>
          )}
        </div>
        {solid && (
          <Guard onFail={onFail}>
            <Suspense
              fallback={
                <div className="ot-loading">
                  <LinearProgress />
                </div>
              }
            >
              <OrderTin
                line={r}
                steps={departmentsNow}
                closed={closed}
                onFail={onFail}
              />
            </Suspense>
          </Guard>
        )}
        {(art.changed || art.sapReplaced) && (
          <Alert
            severity="warning"
            className="od-artwork"
            action={
              art.canUpload && (
                <Button color="inherit" onClick={() => setManaging(true)}>
                  Choose artwork
                </Button>
              )
            }
          >
            {art.sap
              ? "SAP has another artwork. Departments use the current file until Planning changes it."
              : "Artwork was removed in SAP. Departments use the current file until Planning changes it."}
          </Alert>
        )}
        <ArtworkInfo info={art.info} className="od-artwork" />
        <dl className="od-numbers">
          {[
            ["Ordered", num(r.item_quantity)],
            ["Finished", units(made, "Fabrication")],
            ["Left to finish", left(made, "Fabrication")],
            ["Dispatched", units(sent, "Dispatch")],
          ].map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
          <div>
            <dt>Due</dt>
            <dd>
              {day(r.due_date)}
              {!closed && !r.summary.done && t.lateDays > 0 && (
                <small className="ss-late">
                  {t.lateDays} {t.lateDays === 1 ? "day" : "days"} late
                </small>
              )}
            </dd>
          </div>
          {data.canReadWork && !finished && (
            <>
              <div>
                <dt>Machine plan ends</dt>
                <dd>
                  {planEnd ? day(planEnd.slice(0, 10)) : "Not planned"}
                  {planLate ? (
                    <small className="ss-late">
                      Plan has passed, still in {waiting.name}
                    </small>
                  ) : daysOver > 0 ? (
                    <small className="ss-late">
                      {days(daysOver)} after the due date
                    </small>
                  ) : (
                    daysOver != null && (
                      <small>
                        {daysOver
                          ? days(-daysOver) + " before the due date"
                          : "On the due date"}
                      </small>
                    )
                  )}
                </dd>
              </div>
              <div>
                <dt>Waiting in {waiting?.name}</dt>
                <dd>
                  {waiting?.elapsed == null
                    ? "Not known"
                    : duration(waiting.elapsed / 1000)}
                </dd>
              </div>
            </>
          )}
          {data.canReadWork && worst && (
            <div>
              <dt>Highest reject rate</dt>
              <dd>
                {percent(worst.rate)}
                <small>
                  {worst.label}, {num(worst.bad)} of {num(worst.all)} sheets
                </small>
              </dd>
            </div>
          )}
        </dl>
        <div className={"od-stage" + (solid ? " od-flat" : "")}>
          <p>
            <b>{closed ? "Cancelled" : t.active || "Dispatched"}</b>
            {!closed &&
              t.active &&
              ", " + t.state.toLowerCase().replace("sap", "SAP")}
          </p>
          <p className="ss-muted">
            {done} of {t.rows.length} departments completed
          </p>
        </div>
        <ol className={"od-steps" + (solid ? " od-flat" : "")}>
          {t.rows.map((x) => {
            const kind =
              x.current && !closed
                ? "now"
                : x.status === 2 && !x.current
                  ? "done"
                  : "";
            return (
              <li
                key={x.name}
                className={kind}
                aria-current={kind === "now" ? "step" : undefined}
              >
                {x.name}
                <span>
                  {kind === "done" ? "Done" : kind === "now" ? "Now" : ""}
                </span>
              </li>
            );
          })}
        </ol>
        {short.length > 0 && (
          <p className="ss-late od-short">
            Sheets are short for{" "}
            {short.map((x) => x.name + " (" + num(x.short) + ")").join(", ")}.
          </p>
        )}
      </section>
      <section className="ss-panel">
        <div
          className="ss-tabs no-print"
          role="group"
          aria-label="Order details"
        >
          {tabs.map((label, i) => (
            <button
              key={label}
              type="button"
              aria-pressed={tab === i}
              onClick={() => setTab(i)}
            >
              {label}
            </button>
          ))}
        </div>
        {sections.map((section, i) => (
          <div
            key={tabs[i]}
            className={"od-section" + (tab === i ? "" : " od-hidden")}
          >
            <h2 className="od-print">{tabs[i]}</h2>
            {section}
          </div>
        ))}
      </section>
    </>
  );
}

export default function OrderDetails({
  number,
  selected,
  back,
  show,
  refresh,
}) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [solid, setSolid] = useState(() => {
    try {
      return localStorage.getItem("order-view") !== "simple";
    } catch {
      return true;
    }
  });
  const [failed, setFailed] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const change = () => {
    setSolid(!solid);
    try {
      localStorage.setItem("order-view", solid ? "simple" : "3d");
    } catch {
      /* The choice lasts until the page closes. */
    }
  };
  useEffect(() => {
    const c = new AbortController();
    server
      .get("/sap/order/" + encodeURIComponent(number), { signal: c.signal })
      .then((r) => {
        setData(r.data);
        setError("");
      })
      .catch((e) => {
        if (!c.signal.aborted)
          setError(e.response?.data?.message || "Could not load this order.");
      });
    return () => c.abort();
  }, [number, retry, refresh]);
  const line =
    data?.lines.find((x) => x.unique_id === selected) || data?.lines[0];
  const open = data?.lines.filter((x) => !x.summary.closed) || [];
  const choose = (id) =>
    navigate("?so=" + number + "&line=" + encodeURIComponent(id), {
      replace: true,
      state: location.state,
    });
  return (
    <article className="ss-page od-page">
      <header className="ss-head">
        <div>
          <Button
            className="od-back no-print"
            startIcon={<ArrowBack />}
            onClick={back}
          >
            Back to orders
          </Button>
          <h1>SO {number}</h1>
          {line && (
            <p className="od-customer">
              <b>{line.customer_name || "Unnamed customer"}</b>
              <span className="ss-muted">
                {data.lines.length} {data.lines.length === 1 ? "line" : "lines"}
                , {num(open.reduce((n, x) => n + x.item_quantity, 0))} units
                {open.length < data.lines.length &&
                  ", " + (data.lines.length - open.length) + " cancelled"}
              </span>
            </p>
          )}
        </div>
        <div className="ss-buttons no-print">
          {!failed && (
            <Button variant="outlined" onClick={change}>
              {solid ? "Simple view" : "3D view"}
            </Button>
          )}
          <Button
            variant="outlined"
            disabled={!line || !!error}
            onClick={() => window.print()}
          >
            Print or save PDF
          </Button>
        </div>
      </header>
      {error ? (
        <Alert
          severity="error"
          action={<Button onClick={() => setRetry((n) => n + 1)}>Retry</Button>}
        >
          {error}
        </Alert>
      ) : !line ? (
        <LinearProgress />
      ) : (
        <>
          <Line
            key={line.unique_id}
            data={data}
            line={line}
            choose={choose}
            show={show}
            solid={solid && !failed}
            onFail={() => setFailed(true)}
          />
          {data.lines.length > 1 && (
            <section className="ss-panel od-section">
              <h2>All lines in this order</h2>
              <Records
                heads={[
                  "Line",
                  "Item",
                  "Quantity",
                  "Due",
                  "Department",
                  "Status",
                ]}
                rows={data.lines.map((x) => [
                  x.unique_id === line.unique_id ? (
                    <b>{x.item_line_no} (shown)</b>
                  ) : (
                    <button
                      type="button"
                      className="ss-link"
                      aria-label={"Open line " + x.item_line_no}
                      onClick={() => {
                        choose(x.unique_id);
                        window.scrollTo(0, 0);
                      }}
                    >
                      {x.item_line_no}
                    </button>
                  ),
                  <>
                    {x.item_description}
                    <small>{x.item_code}</small>
                  </>,
                  num(x.item_quantity),
                  day(x.due_date),
                  x.summary.stage,
                  x.timeline.state,
                ])}
              />
            </section>
          )}
        </>
      )}
    </article>
  );
}
