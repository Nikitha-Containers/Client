import WorkflowNotice from "./WorkflowNotice";
import { Button } from "@mui/material";
import ArrowBack from "@mui/icons-material/ArrowBack";
import { ArtworkButton, ArtworkNotice, useArtwork } from "./Artwork";
import { Link, Navigate, useLocation } from "react-router-dom";
import OrderTop, { OrderFoot, OrderHead } from "./OrderTop";
import "./orderEditor.css";

const stages = {
  design: [
    "Design",
    "/designing_dashboard",
    "Select the components to design and upload their source files.",
  ],
  print: [
    "Printing manager",
    "/printingmanager_dashboard",
    "Review dimensions and set coating, printing colour and varnish.",
  ],
  film: [
    "Film plate",
    "/flimplate_dashboard",
    "Check film availability and enter the plate number for available films.",
  ],
};

const keys = { design: "design", print: "printingmanager", film: "flim_plate" };

export default function OrderEditor(props) {
  const old = useLocation().pathname.endsWith("_old");
  // Opened without an order, for example from a bookmark.
  if (!props.design) return <Navigate to={stages[props.stage][1]} replace />;
  return old ? <OldEditor {...props} /> : <Editor {...props} />;
}

function Editor({
  stage,
  design,
  headers,
  unique_id,
  onCancel,
  onPending,
  onSubmit,
  onNext,
  note,
  flow,
  children,
}) {
  const [title, dashboard, hint] = stages[stage];
  const artwork = useArtwork(unique_id);
  return (
    <div className={"ss-page d7 d7-form ne-form ne-" + stage}>
      <OrderHead title={title} home={dashboard} />
      <WorkflowNotice flow={flow} />
      <ArtworkNotice artwork={artwork} />
      <OrderTop
        order={design}
        status={design[keys[stage] + "_status"]}
        artwork={artwork}
      />
      <section className="ss-panel d7-work" aria-label="Job components">
        <div className="d7-intro">
          <div>
            <h2>Job components</h2>
            <p className="ss-muted">{hint}</p>
          </div>
        </div>
        <div className="ne-grid ne-head">
          {headers.map((h) => (
            <span key={h}>{h}</span>
          ))}
        </div>
        {children}
        {!children.length && (
          <p className="ne-empty">No components linked to this order.</p>
        )}
        <OrderFoot {...{ flow, onCancel, onPending, onSubmit, onNext, note }} />
      </section>
    </div>
  );
}

// The earlier design, kept for comparison.
function OldEditor({
  stage,
  order,
  headers,
  unique_id,
  onCancel,
  onPending,
  onSubmit,
  flow,
  children,
}) {
  const [title, dashboard, hint] = stages[stage];
  const artwork = useArtwork(unique_id);
  const details = [
    ["Customer", order.customer_name],
    ["SO number", order.saleorder_no],
    ["SO date", order.posting_date?.split("-").reverse().join("-")],
    ["Quantity", order.item_quantity],
    ["Salesperson", order.sales_employee],
    ["Contact number", order.telephone],
  ];
  return (
    <section className={"ne-editor ne-" + stage}>
      <header>
        <Link to={dashboard + "_old"} aria-label="Back to dashboard">
          <ArrowBack fontSize="small" />
        </Link>
        <h1>{title}</h1>
        <time>
          {new Date().toLocaleDateString("en-GB", {
            day: "numeric",
            month: "short",
            year: "numeric",
          })}
        </time>
      </header>
      <WorkflowNotice flow={flow} />
      <ArtworkNotice artwork={artwork} />
      <dl>
        {details.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value || "–"}</dd>
          </div>
        ))}
      </dl>
      <section className="ne-sheet">
        <div className="ne-intro">
          <div>
            <h2>Job components</h2>
            <p>{hint}</p>
          </div>
          <div className="ne-art">
            <ArtworkButton artwork={artwork} size="small" />
          </div>
        </div>
        <div className="ne-grid ne-head">
          {headers.map((h) => (
            <span key={h}>{h}</span>
          ))}
        </div>
        {children}
        {!children.length && (
          <p className="ne-empty">No components linked to this order.</p>
        )}
        <footer>
          <Button color="inherit" onClick={onCancel}>
            Cancel
          </Button>
          <Button
            variant="outlined"
            disabled={flow.disabled}
            onClick={onPending}
          >
            Pending
          </Button>
          <Button
            variant="contained"
            disabled={flow.disabled}
            onClick={onSubmit}
          >
            {flow.busy ? "Saving…" : "Submit"}
          </Button>
        </footer>
      </section>
    </section>
  );
}
