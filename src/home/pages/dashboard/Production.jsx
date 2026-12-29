import WorkflowNotice from "./WorkflowNotice";
import { named } from "./processes";
import { Link, useLocation } from "react-router-dom";
import OrderTop, { OrderFoot, OrderHead } from "./OrderTop";
import {
  Button,
  MenuItem,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
} from "@mui/material";
import ArrowBack from "@mui/icons-material/ArrowBack";
import VisibilityOutlined from "@mui/icons-material/VisibilityOutlined";
import { ArtworkButton, ArtworkNotice, useArtwork } from "./Artwork";
import "./production.css";

function Fact({ label, children }) {
  return (
    <div className="pr-fact">
      <span>{label}</span>
      <strong>{children ?? "–"}</strong>
    </div>
  );
}

export function ProductionPage(props) {
  const old = useLocation().pathname.endsWith("_old");
  return old ? <OldPage {...props} /> : <Page {...props} />;
}

function Page({
  title,
  dashboard,
  design,
  unique_id,
  onCancel,
  onPending,
  onSubmit,
  flow,
  children,
}) {
  const artwork = useArtwork(unique_id);
  const stage = dashboard.slice(1).replace("_dashboard", "");
  return (
    <div className="ss-page d7 d7-form pr-form">
      <OrderHead title={title} home={dashboard} />
      <WorkflowNotice flow={flow} />
      <ArtworkNotice artwork={artwork} />
      <OrderTop
        order={design}
        status={design[stage + "_status"]}
        artwork={artwork}
      />
      {children}
      <OrderFoot {...{ flow, onCancel, onPending, onSubmit }} />
    </div>
  );
}

// The earlier design, kept for comparison.
function OldPage({
  title,
  dashboard,
  order,
  unique_id,
  onCancel,
  onPending,
  onSubmit,
  flow,
  children,
}) {
  const artwork = useArtwork(unique_id);
  return (
    <section className="pr-page">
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
        <ArtworkButton artwork={artwork} />
      </header>
      <WorkflowNotice flow={flow} />
      <ArtworkNotice artwork={artwork} />
      <div className="pr-brief">
        <Fact label="Customer">{order.customer_name || "–"}</Fact>
        <Fact label="SO number">{order.saleorder_no}</Fact>
        <Fact label="SO date">
          {order.posting_date?.split("-").reverse().join("-") || "–"}
        </Fact>
        <Fact label="Quantity">{order.item_quantity}</Fact>
        <Fact label="Salesperson">{order.sales_employee || "–"}</Fact>
        <Fact label="Contact number">{order.telephone || "–"}</Fact>
      </div>
      {children}
      <footer>
        <Button color="inherit" onClick={onCancel}>
          Cancel
        </Button>
        <Button variant="outlined" disabled={flow.disabled} onClick={onPending}>
          Pending
        </Button>
        <Button variant="contained" disabled={flow.disabled} onClick={onSubmit}>
          {flow.busy ? "Saving…" : "Submit"}
        </Button>
      </footer>
    </section>
  );
}

function Person({ label, employees, value, error, onChange }) {
  return (
    <TextField
      size="small"
      select
      label={label}
      value={value || ""}
      onChange={(e) => onChange(e.target.value)}
      error={!!error}
      helperText={error ? "Required" : ""}
    >
      <MenuItem disabled value="">
        Select
      </MenuItem>
      {employees.map((e) => (
        <MenuItem key={e._id} value={e.emp_id}>
          {e.name}
        </MenuItem>
      ))}
    </TextField>
  );
}

export function Crew({
  instructors,
  operators,
  planningData,
  instructorName,
  instructorError,
  setInstructorName,
  setInstructorError,
  operatorMap,
  operatorErrors,
  setOperatorMap,
  setOperatorErrors,
}) {
  return (
    <section className="pr-panel">
      <div className="pr-title">
        <h2>Shift assignments</h2>
        <Person
          label="Instructor"
          employees={instructors}
          value={instructorName}
          error={instructorError}
          onChange={(v) => {
            setInstructorName(v);
            setInstructorError(false);
          }}
        />
      </div>
      {!planningData.length && (
        <p className="pr-empty">No shifts planned for this order.</p>
      )}
      {planningData.map(({ date, shifts }) => (
        <div key={date} className="pr-crew">
          <strong>{date}</strong>
          {["General", "Shift 1", "Shift 2", "Shift 3"]
            .filter((shift) => shifts.includes(shift))
            .map((shift) => {
              const key = date + "_" + shift;
              return (
                <Person
                  key={key}
                  label={shift + " operator"}
                  employees={operators}
                  value={operatorMap[key]}
                  error={operatorErrors[key]}
                  onChange={(v) => {
                    setOperatorMap((prev) => ({ ...prev, [key]: v }));
                    setOperatorErrors((prev) => ({ ...prev, [key]: false }));
                  }}
                />
              );
            })}
        </div>
      ))}
    </section>
  );
}

function Completion({ value, disabled, onChange }) {
  return (
    <div className="pr-fact">
      <span>Completed</span>
      <ToggleButtonGroup
        aria-label="Completed"
        value={value}
        exclusive
        size="small"
        disabled={disabled}
        onChange={(_, val) => onChange(val)}
      >
        <ToggleButton color="success" value="Yes">
          Yes
        </ToggleButton>
        <ToggleButton value="No">No</ToggleButton>
      </ToggleButtonGroup>
    </div>
  );
}

function Part({ name, component, sheets, calculated, onViewFile }) {
  return (
    <div className="pr-part">
      <div>
        <b>{name}</b>
        <small>
          {[component.length, component.breadth, component.thickness]
            .map((v) => v || "–")
            .join(" × ")}
        </small>
      </div>
      <div>
        <b>{sheets === "" ? "–" : sheets} sheets</b>
        <small>Calculated · {calculated || "–"}</small>
      </div>
      <Button
        size="small"
        startIcon={<VisibilityOutlined />}
        onClick={() => onViewFile(name)}
      >
        Source file
      </Button>
    </div>
  );
}

export function Process({
  timer,
  process,
  plan,
  status,
  start,
  stop,
  toggle,
  complete,
  startTime,
  clock,
  end,
  idle,
  total,
  ...part
}) {
  const running = timer.status === "RUNNING";
  return (
    <article className="pr-process" aria-label={part.name + " " + process}>
      <div className="pr-meta">
        <Part {...part} />
        <Fact label="Process">{named(process, part.component)}</Fact>
        <Fact label="Machine">{plan.machine || "Unassigned"}</Fact>
        <Fact label="Plan">{plan.plan || "–"}</Fact>
      </div>
      <div className="pr-time">
        <div className="pr-controls">
          <Button
            size="small"
            variant="contained"
            disabled={timer.status !== "IDLE"}
            onClick={start}
          >
            Start
          </Button>
          <Button
            size="small"
            variant="outlined"
            disabled={!running}
            onClick={toggle}
          >
            {timer.coRunning ? "End CO" : "Start CO"}
          </Button>
          <Button
            size="small"
            variant="outlined"
            color="error"
            disabled={!running}
            onClick={stop}
          >
            Stop
          </Button>
        </div>
        <Fact label="Started">{startTime || "–"}</Fact>
        <Fact label={running ? "Live time" : "Ended"}>
          {(running ? clock : end) || "–"}
        </Fact>
        <Fact label="Idle time (CO)">{idle}</Fact>
        <Fact label="Total time">{total || "–"}</Fact>
        <Completion
          value={status}
          disabled={timer.status !== "STOPPED"}
          onChange={complete}
        />
      </div>
    </article>
  );
}

export function OutputFields({
  name,
  outputMap,
  outputErrors,
  setOutputMap,
  setOutputErrors,
}) {
  return ["printed", "rejected"].map((field) => {
    const key = name + "_" + field;
    const label = field === "printed" ? "Printed sheets" : "Rejected sheets";
    return (
      <TextField
        key={field}
        label={label}
        size="small"
        type="number"
        inputProps={{ "aria-label": name + " " + label }}
        value={outputMap[name]?.[field] ?? ""}
        error={!!outputErrors[key]}
        helperText={outputErrors[key] ? "Required" : ""}
        onChange={(e) => {
          const value = e.target.value;
          setOutputMap((prev) => ({
            ...prev,
            [name]: { ...prev[name], [field]: value },
          }));
          if (value !== "")
            setOutputErrors((prev) => ({ ...prev, [key]: false }));
        }}
      />
    );
  });
}

export function FinishRow({ children, ...part }) {
  return (
    <article className="pr-finish" aria-label={part.name}>
      <Part {...part} />
      {children}
    </article>
  );
}
export { Completion, Fact };
