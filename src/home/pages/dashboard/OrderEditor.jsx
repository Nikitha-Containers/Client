import WorkflowNotice from "./WorkflowNotice";
import { Button } from "@mui/material";
import ArrowBack from "@mui/icons-material/ArrowBack";
import VisibilityOutlined from "@mui/icons-material/VisibilityOutlined";
import { Link } from "react-router-dom";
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

export default function OrderEditor({
  stage,
  order,
  headers,
  onArtwork,
  onCancel,
  onPending,
  onSubmit,
  flow,
  children,
}) {
  const [title, dashboard, hint] = stages[stage];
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
        <Link to={dashboard} aria-label="Back to dashboard">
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
            <span>Artwork · {order.art_work || "NA"}</span>
            <Button
              variant="outlined"
              size="small"
              startIcon={<VisibilityOutlined />}
              onClick={onArtwork}
            >
              View artwork
            </Button>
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
