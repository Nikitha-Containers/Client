import WorkflowNotice from "./WorkflowNotice";
import OrderTop, { OrderFoot, OrderHead } from "./OrderTop";
import {
  Button,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
} from "@mui/material";
import VisibilityOutlined from "@mui/icons-material/VisibilityOutlined";
import { ArtworkNotice, useArtwork } from "./Artwork";
import "./production.css";

function Fact({ label, children }) {
  return (
    <div className="pr-fact">
      <span>{label}</span>
      <strong>{children ?? "–"}</strong>
    </div>
  );
}

export function ProductionPage({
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
