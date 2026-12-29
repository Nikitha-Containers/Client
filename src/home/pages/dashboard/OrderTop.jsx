import { Link } from "react-router-dom";
import { Button, LinearProgress } from "@mui/material";
import ArrowBack from "@mui/icons-material/ArrowBack";
import Due, { shortDate } from "./Due";
import { Preview } from "./planning/ArtworkManager";
import "./planning/soSync.css";
import "./planning/artworkUploads.css";
import "./desigining/designTable.css";

const states = [
  ["New", "new"],
  ["Pending", "pending"],
  ["Completed", "completed"],
];

export function OrderHead({ title, home, children }) {
  return (
    <header className="d7-head">
      <Link to={home} aria-label="Back to dashboard">
        <ArrowBack fontSize="small" />
      </Link>
      <h1>{title}</h1>
      {children}
    </header>
  );
}

export function OrderFoot({
  flow,
  disabled,
  onCancel,
  onPending,
  onSubmit,
  onNext,
  note,
}) {
  return (
    <footer className="d7-foot">
      <Button className="d7-cancel" onClick={onCancel}>
        Cancel
      </Button>
      <p>{note}</p>
      <div>
        <Button variant="outlined" disabled={flow.disabled} onClick={onPending}>
          Pending
        </Button>
        {onNext && (
          <Button variant="outlined" disabled={flow.disabled} onClick={onNext}>
            Submit, open next order
          </Button>
        )}
        <Button
          variant="contained"
          disabled={flow.disabled || disabled}
          onClick={onSubmit}
        >
          {flow.busy ? "Saving…" : "Submit"}
        </Button>
      </div>
    </footer>
  );
}

// The customer and order on the left, the artwork on the right.
export default function OrderTop({ order, status, quantity, artwork }) {
  const { data, failed, reload, view } = artwork;
  const [label, tone] = states[status] || states[0];
  const plain =
    data?.plain ?? /^\s*plain\s*$/i.test(order.plain_or_printed || "");
  const art = failed
    ? ["", ""]
    : !data
      ? ["Loading…", ""]
      : data.current
        ? [data.current.name, ""]
        : plain
          ? ["Plain tin", ""]
          : ["No artwork", "d7-bad"];
  const facts = [
    ["SO / line", order.saleorder_no + " / " + order.item_line_no],
    ["SO date", shortDate(order.posting_date)],
    ["Due date", <Due key="due" value={order.due_date} open={status !== 2} />],
    ["Size", order.item_description],
    [
      "Quantity",
      Number(quantity ?? order.item_quantity ?? 0).toLocaleString("en-IN") +
        " tins",
    ],
    ["Material thickness", order.thickness],
    ["Salesperson", order.sales_employee],
    ["Contact number", order.telephone],
    [
      "Status",
      <span key="s" className={"d7-tag " + tone}>
        {label}
      </span>,
    ],
  ].filter(([, v]) => v && v !== "NULL" && v !== "–");
  return (
    <div className="d7-top">
      <section className="ss-panel d7-customer" aria-label="Customer details">
        <p>Customer</p>
        <h2>{order.customer_name || "–"}</h2>
        <dl>
          {facts.map(([name, value]) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section className="ss-panel d7-art" aria-label="Artwork">
        <div className="ap-stage">
          {failed ? (
            <p>
              <b>Could not load the artwork.</b>
              <Button variant="outlined" onClick={reload}>
                Retry
              </Button>
            </p>
          ) : !data ? (
            <LinearProgress aria-label="Loading artwork" />
          ) : data.current ? (
            <Preview
              key={data.current.src}
              file={data.current}
              onZoom={view}
              missing={
                "Ask Planning to upload it, or copy it to the folder with this name: " +
                data.current.name
              }
            />
          ) : (
            <p>
              <b>{plain ? "Plain tin" : "No artwork yet"}</b>
              {plain
                ? "This order has no print."
                : "Planning uploads the artwork. It appears here by itself."}
            </p>
          )}
        </div>
        <div className="d7-artname">
          <span>
            <strong>Artwork</strong>
            <small className={art[1]}>{art[0]}</small>
          </span>
          {data?.current && (
            <Button variant="outlined" onClick={view}>
              Zoom
            </Button>
          )}
        </div>
      </section>
    </div>
  );
}
