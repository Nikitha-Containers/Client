import React, { useState, useEffect } from "react";
import { Alert, Button, LinearProgress } from "@mui/material";
import { useLocation, useNavigate } from "react-router-dom";
import ArrowBack from "@mui/icons-material/ArrowBack";
import Print from "@mui/icons-material/Print";
import server from "../../../../server/server";
import ProtectedImage from "../../../components/ProtectedImage";

const tabs = [
  "Overview",
  "Items",
  "Production",
  "Material",
  "SAP history",
  "Dispatch",
  "Remarks & files",
];
const val = (x) =>
  x == null || x === ""
    ? "—"
    : typeof x === "object"
      ? Object.values(x).map(val).join(" · ")
      : String(x);
const qty = (x) =>
  x == null || x === "" ? "Not recorded" : Number(x).toLocaleString("en-IN");
const stamp = (x, clock = true) =>
  x && Number.isFinite(+new Date(x))
    ? new Date(x).toLocaleString("en-GB", {
        timeZone: "Asia/Kolkata",
        day: "2-digit",
        month: "short",
        year: "numeric",
        ...(clock ? { hour: "2-digit", minute: "2-digit" } : {}),
      })
    : "—";
function Grid({ fields }) {
  return (
    <dl className="detail-grid">
      {Object.entries(fields).map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{val(v)}</dd>
        </div>
      ))}
    </dl>
  );
}
function Table({ heads, rows }) {
  return rows.length ? (
    <div className="detail-table">
      <table>
        <thead>
          <tr>
            {heads.map((x) => (
              <th key={x}>{x}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((x, j) => (
                <td key={j}>{React.isValidElement(x) ? x : val(x)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <p>No records yet.</p>
  );
}
const list = (x) => (Array.isArray(x) ? x : []);
const departments = [
  ["coating", "Coating"],
  ["printingteam", "Printing"],
  ["varnish", "Varnish"],
  ["fabrication", "Fabrication"],
  ["dispatch", "Dispatch"],
];
function Attachment({ file, label }) {
  const [open, set] = useState(false);
  return (
    <div>
      <Button onClick={() => set(!open)}>
        {open ? "Hide" : "View"} {label}
      </Button>
      {open && (
        <ProtectedImage
          src={file}
          alt={label}
          style={{ display: "block", maxWidth: "100%", maxHeight: 460 }}
        />
      )}
    </div>
  );
}
function Content({ data, selected, setSelected, show }) {
  const [tab, setTab] = useState(0);
  const r = data.lines.find((x) => x.unique_id === selected) || data.lines[0];
  const t = r.timeline,
    d = r.design || {},
    w = d.work || {},
    plan = w.planning || {};
  const components = Object.entries(d.components || {}).filter(
    ([, c]) => c && typeof c === "object" && c.selected !== false,
  );
  const materials = components.map(([name, c]) => {
    const available = plan.availableSheets?.[name];
    const required =
      c.sheets == null || c.sheets === "" ? null : Number(c.sheets);
    return [
      name,
      [c.length, c.breadth, c.thickness].map(val).join(" × "),
      c.ups,
      qty(required),
      qty(available),
      available != null && Number.isFinite(required)
        ? Math.max(0, required - available)
        : "Unknown",
    ];
  });
  const shortage = materials.some((x) => x[5] > 0);
  const orders = data.lines.filter((l) => !l.summary.closed);
  const total = orders.reduce((n, x) => n + x.item_quantity, 0);
  const made = w.fabrication?.units,
    shipped = w.dispatch?.units;
  const balance = (n) =>
    n == null ? "Not recorded" : qty(Math.max(0, r.item_quantity - n));
  const completed = t.rows.filter((s) => s.status === 2 && !s.current).length;
  const percent = Math.round((100 * completed) / t.rows.length);
  const jobs = ["coating", "printing", "varnish"].flatMap((k) =>
    list(plan[k + "_machine_plan"]?.bookings).map((b) => [
      k,
      b.component,
      b.process,
      b.machine,
      b.shift,
      b.shift_from_dt?.replace?.("T", " "),
      b.shift_to_dt?.replace?.("T", " "),
      b.planned_sheets,
    ]),
  );
  const events = list(r.sap_events)
    .slice()
    .reverse()
    .flatMap((e) =>
      e.type === "DECISION"
        ? [[stamp(e.at), e.action, e.designQty, e.sapQty, e.actor, e.reason]]
        : e.type === "LOCAL"
          ? [
              [
                stamp(e.at),
                e.action === "RESTORE" ? "Restored in app" : "Cancelled in app",
                "",
                "",
                e.actor,
                "",
              ],
            ]
          : list(e.changes).map((c) => [
            stamp(e.at),
            String(c.field || "Update").replaceAll("_", " "),
            c.field === "due_date" ? stamp(c.before, false) : c.before,
            c.field === "due_date" ? stamp(c.after, false) : c.after,
            "SAP",
            "",
          ]),
    );
  const staff = new Map(
    t.events.filter((e) => e.employee).map((e) => [e.employee, e.name]),
  );
  const stageRows = t.rows.map((s) => [
    s.name,
    s.current
      ? t.state
      : s.status === 2
        ? "Completed"
        : s.status === 1
          ? "Pending"
          : "Waiting",
    staff.get(s.employee),
    s.employee,
    stamp(s.at),
    s.reason,
  ]);
  const outputs = departments.flatMap(([k, label]) =>
    Object.entries(w[k]?.components || {}).map(([part, c]) => [
      label,
      part,
      c?.printed_sheets,
      c?.rejected_sheets,
    ]),
  );
  const timings = departments.flatMap(([k, label]) =>
    Object.entries(w[k]?.components || {}).flatMap(([part, c]) =>
      Object.entries(c?.[k + "_process"] || {}).map(([step, p]) => [
        label,
        part,
        step,
        stamp(p?.start_time),
        stamp(p?.end_time),
      ]),
    ),
  );
  const operators = departments.flatMap(([k, label]) =>
    Object.entries(w[k]?.operator_map || {}).map(([shift, operator]) => [
      label,
      shift,
      operator,
      w[k]?.instructor_name,
    ]),
  );
  const notes = t.events
    .filter((e) => e.reason)
    .map((e) => [stamp(e.at), e.stage, e.name || e.employee, e.reason]);
  const artwork = d.file_name || r.file_name,
    ext = d.file_ext || r.file_ext;
  const late = !r.summary.closed && !r.summary.done && t.lateDays > 0;
  const changed = [r.updatedAt, d.updatedAt].filter(Boolean).sort().at(-1);
  const choose = (x) => {
    setSelected(x);
    setTab(0);
    window.scrollTo(0, 0);
  };
  const sections = [
    <Grid
      fields={{
        "SO number": r.saleorder_no,
        "Customer ID": r.card_code,
        "Customer reference": r.customer_ref_no,
        "SAP order date": stamp(r.posting_date, false),
        "First received": stamp(r.createdAt),
        "Latest SAP data": stamp(r.sap_sync_time),
        "Sales employee": r.sales_employee,
        Phone: r.telephone,
        "Ship to": r.ship_to_code,
        Delivery: r.delivery,
        Warehouse: r.item_warehouse_code,
        "Design quantity": d.quantity,
        "Special instructions": r.spl_instruction,
        "Packing mode": r.packing_mode,
        Machine: d.machine,
        "Last updated": stamp(changed),
      }}
    />,
    <>
      <Table
        heads={[
          "Line",
          "Item",
          "Description",
          "SAP qty",
          "Due",
          "Stage",
          "State",
        ]}
        rows={data.lines.map((x) => [
          <button className="so-link" onClick={() => choose(x.unique_id)}>
            {x.item_line_no}
          </button>,
          x.item_code,
          x.item_description,
          qty(x.item_quantity),
          stamp(x.due_date, false),
          x.summary.stage,
          x.timeline.state,
        ])}
      />
      <h3>Selected line · {r.item_line_no}</h3>
      <Grid
        fields={{
          "Document entry": r.doc_entry,
          Series: r.series,
          Item: r.item_code,
          Description: r.item_description,
          Shape: r.shape_of_tin,
          Material: r.typeof_material,
          Thickness: r.thickness,
          "Inside coat": r.inside_coat,
          "Outside lid / bottom": r.outside_lid_or_bottom,
          Printed: r.plain_or_printed,
          Tolerance: r.tolerance,
          HSN: r.hsn_entry,
          Currency: r.doc_currency,
          "Unit price": r.item_price,
          "Line total": r.item_line_total,
          "Tax code": r.item_tax_code,
          "Carton printing": r.carton_printing,
          Window: r.window,
          Validity: r.quantity_validity,
          "Bill to": r.bill_code,
          "Tax date": stamp(r.tax_date, false),
          "Document rate": r.doc_rate,
          "Freight PM": r.freight_charges_pm,
          "Freight RM": r.freight_charges_rm,
          "Other freight": r.other_freight,
          "Tool and die": r.tool_and_diecost,
          "Film development": r.film_develop_cost,
          "Packing and forwarding": r.packing_and_forward,
          Insurance: r.insurance,
          Interest: r.interest,
          "Total expense": r.total_expense,
        }}
      />
    </>,
    <>
      <Table
        heads={[
          "Stage",
          "Status",
          "Last saved by",
          "Employee",
          "Saved at",
          "Reason",
        ]}
        rows={stageRows}
      />
      <h3>Machine plan · shift times</h3>
      <Table
        heads={[
          "Department",
          "Part",
          "Process",
          "Machine",
          "Shift",
          "From",
          "To",
          "Sheets",
        ]}
        rows={jobs}
      />
      <h3>Operator allocation</h3>
      <Table
        heads={["Stage", "Shift", "Operator", "Instructor"]}
        rows={operators}
      />
      <h3>Actual process times</h3>
      <Table
        heads={["Stage", "Part", "Process", "Start", "End"]}
        rows={timings}
      />
      <h3>Sheet output</h3>
      <Table heads={["Stage", "Part", "Printed", "Rejected"]} rows={outputs} />
      <h3>Workflow history</h3>
      <Table
        heads={["Time", "Stage", "Activity", "By", "Remark"]}
        rows={t.events.map((e) => [
          stamp(e.at),
          e.stage,
          e.action || (e.status === 1 ? "Pending" : "Completed"),
          e.name || e.employee,
          e.reason,
        ])}
      />
    </>,
    <>
      <p>
        Available sheets are entered by Planning for this line. Unrecorded
        allocations are unknown.
      </p>
      <Table
        heads={[
          "Component",
          "L × B × thickness",
          "UPS",
          "Required",
          "Available",
          "Shortage",
        ]}
        rows={materials}
      />
    </>,
    <>
      <Button onClick={() => show(r.unique_id)}>Open SAP review</Button>
      <Table
        heads={[
          "Time",
          "Change / decision",
          "Before / design",
          "After / SAP",
          "By",
          "Reason",
        ]}
        rows={events}
      />
    </>,
    <>
      <Grid
        fields={{
          "Dispatch status":
            t.rows.at(-1)?.status === 2
              ? "Completed"
              : t.rows.at(-1)?.status === 1
                ? "Pending"
                : "Not completed",
          "Dispatch saved": stamp(t.rows.at(-1)?.at),
          "Dispatched units": qty(shipped),
          "Balance to dispatch": balance(shipped),
          "Ship to": r.ship_to_code,
          Packing: r.packing_mode,
        }}
      />
      <Table
        heads={["Stage", "Part", "Printed sheets", "Rejected sheets"]}
        rows={outputs.filter((x) => x[0] === "Dispatch")}
      />
    </>,
    <>
      <Grid fields={{ Instructions: r.spl_instruction, Artwork: d.art_work }} />
      <Table heads={["Time", "Department", "By", "Remark"]} rows={notes} />
      <h3>Artwork & drawings</h3>
      {!data.canReadFiles ? (
        <p>File permission required.</p>
      ) : (
        <>
          {artwork && ext && (
            <Attachment
              key={r.unique_id}
              label="artwork"
              file={
                "/artworkImages/" +
                encodeURIComponent(artwork) +
                "." +
                encodeURIComponent(ext)
              }
            />
          )}
          {components
            .filter(([, c]) => typeof c.file === "string" && c.file)
            .map(([k, c]) => (
              <Attachment
                key={r.unique_id + k}
                label={k}
                file={"/uploads/" + c.file.split("/").at(-1)}
              />
            ))}
          {!(artwork && ext) && !components.some(([, c]) => c.file) && (
            <p>No attachments recorded.</p>
          )}
        </>
      )}
    </>,
  ];
  return (
    <>
      <div className="so-head">
        <div>
          <h1>
            SO {r.saleorder_no} · {r.customer_name}
          </h1>
          <small>
            {data.lines.length} lines · {qty(total)} non-cancelled units · Times
            in IST
          </small>
        </div>
        <label className="no-print">
          Order line{" "}
          <select value={r.unique_id} onChange={(e) => choose(e.target.value)}>
            {data.lines.map((x) => (
              <option key={x.unique_id} value={x.unique_id}>
                {x.item_line_no} · {x.item_code}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="detail-panel">
        <div className="so-head">
          <h2>
            Line {r.item_line_no} · {r.item_description || r.item_code}
          </h2>
          <span
            className={
              "so-tag " +
              (r.summary.closed ? "off" : r.summary.pending ? "review" : "")
            }
          >
            {t.state}
          </span>
        </div>
        <Grid
          fields={{
            Ordered: qty(r.item_quantity),
            Finished: qty(made),
            "To finish": balance(made),
            Dispatched: qty(shipped),
            "Delivery due": stamp(r.due_date, false),
          }}
        />
        {!data.canReadWork && (
          <Alert severity="info">
            Detailed production records require Dashboard or eligible planning
            access.
          </Alert>
        )}
        {late && (
          <Alert severity="error">
            Delivery overdue by {t.lateDays} day(s)
          </Alert>
        )}
        {shortage && (
          <Alert
            severity="warning"
            action={<Button onClick={() => setTab(3)}>Material</Button>}
          >
            Sheet allocation is below requirement.
          </Alert>
        )}
        {r.summary.pending && (
          <Alert
            severity="warning"
            action={<Button onClick={() => show(r.unique_id)}>Review</Button>}
          >
            SAP review required for this line.
          </Alert>
        )}
      </div>
      <div className="detail-panel">
        <div className="so-head">
          <h2>{r.summary.closed ? "Closed" : t.active || "Dispatched"}</h2>
          <b>
            {percent}% · {completed}/{t.rows.length} stages complete
          </b>
        </div>
        <LinearProgress
          variant="determinate"
          value={percent}
          sx={{ my: 2, borderRadius: 2 }}
        />
        <div className="so-track">
          {t.rows.map((x, i) => (
            <button
              key={x.name}
              onClick={() => setTab(2)}
              className={
                x.current && !r.summary.closed
                  ? "now"
                  : x.status === 2
                    ? "done"
                    : ""
              }
            >
              <span>{x.status === 2 && !x.current ? "✓" : i + 1}</span>
              {x.name}
            </button>
          ))}
        </div>
      </div>
      <nav className="order-tabs no-print" aria-label="Order details">
        {tabs.map((x, i) => (
          <button key={x} aria-pressed={tab === i} onClick={() => setTab(i)}>
            {x}
          </button>
        ))}
      </nav>
      {sections.map((section, i) => (
        <section
          key={tabs[i]}
          className={"detail-panel section360 " + (tab === i ? "selected" : "")}
        >
          <h2>{tabs[i]}</h2>
          {section}
        </section>
      ))}
    </>
  );
}
export default function Order360({ number, initial, back, show, refresh }) {
  const [data, setData] = useState(null),
    [error, setError] = useState(""),
    [retry, setRetry] = useState(0);
  const navigate = useNavigate(),
    location = useLocation(),
    selected = initial;
  const setSelected = (id) =>
    navigate("?so=" + number + "&line=" + encodeURIComponent(id), {
      replace: true,
      state: location.state,
    });
  useEffect(() => {
    const controller = new AbortController();
    server
      .get("/sap/order/" + encodeURIComponent(number), {
        signal: controller.signal,
      })
      .then(({ data }) => {
        if (!controller.signal.aborted) {
          setData(data);
          setError("");
        }
      })
      .catch((e) => {
        if (!controller.signal.aborted)
          setError(e.response?.data?.message || "Could not load sales order");
      });
    return () => controller.abort();
  }, [number, retry, refresh]);
  return (
    <article className="so360">
      <div className="so-head no-print" style={{ marginBottom: 14 }}>
        <Button startIcon={<ArrowBack />} onClick={back}>
          Back to orders
        </Button>
        <Button
          variant="outlined"
          startIcon={<Print />}
          disabled={!data || !!error}
          onClick={() => window.print()}
        >
          Print / Save PDF
        </Button>
      </div>
      {error ? (
        <Alert
          severity="error"
          action={<Button onClick={() => setRetry((n) => n + 1)}>Retry</Button>}
        >
          {error}
        </Alert>
      ) : !data ? (
        <LinearProgress />
      ) : (
        <Content {...{ data, selected, setSelected, show }} />
      )}
    </article>
  );
}
