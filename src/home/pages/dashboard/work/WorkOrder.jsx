import { useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { Button } from "@mui/material";
import { usePlanningData } from "../../../../API/usePlanningData";
import { ArtworkNotice, useArtwork, useDrawing } from "../Artwork";
import { departments } from "../departments";
import OrderTop, { OrderFoot, OrderHead } from "../OrderTop";
import PendingDialog from "../PendingDialog";
import WorkflowNotice from "../WorkflowNotice";
import WorkPanel, { Crew, useCrew } from "./WorkPanel";
import { useSend } from "./MachineDay";
import { readStops, readWork, teams } from "./workLog";
import "./work.css";

const reasons = [
  "Material Not Available",
  "Machine Breakdown - Mechanical",
  "Machine Breakdown - Electrical",
  "No Man Power",
];

function Work({ opened, team, place }) {
  const navigate = useNavigate();
  const load = usePlanningData(
    "/design/work/order/" + encodeURIComponent(opened.unique_id),
  );
  // The order as it is now, with everything the first page showed.
  const design = { ...opened, ...load.data?.order };
  const crew = useCrew(team);
  const artwork = useArtwork(opened.unique_id);
  const drawing = useDrawing(design);
  const [pending, setPending] = useState(false);
  const { flow, send } = useSend(design, team, crew, () =>
    navigate(place.list, { replace: true }),
  );
  const status = design[team + "_status"];
  const work = readWork(design, team);
  const ready = work.all || !work.steps.length;
  const done = work.steps.filter((s) => s.status === "done").length;
  return (
    <div className="ss-page d7 d7-form">
      <OrderHead title={teams[team].title} home={place.list} />
      <WorkflowNotice flow={flow} />
      <ArtworkNotice artwork={artwork} />
      <OrderTop order={design} status={status} artwork={artwork} />
      <section className="ss-panel wk-order" aria-label="Work">
        <header>
          <div>
            <h2>{teams[team].title} work</h2>
            <p>{work.machine || "No machine is planned"}</p>
          </div>
          {status !== 2 && (
            <div className="wk-crew">
              <Crew crew={crew} />
            </div>
          )}
        </header>
        {load.error ? (
          <div className="wk-none" role="alert">
            Could not load the work.
            <Button variant="outlined" onClick={load.retry}>
              Retry
            </Button>
          </div>
        ) : load.data ? (
          <WorkPanel
            design={design}
            team={team}
            at={load.data.at}
            stops={readStops(load.data.stops)}
            crew={crew}
            locked={status === 2}
            onChanged={load.reload}
          />
        ) : (
          <p className="wk-none" role="status">
            Loading the work…
          </p>
        )}
        <div className="wk-files">
          {Object.entries(design.components || {})
            .filter(([, c]) => c?.file && c.selected !== false)
            .map(([n, c]) => (
              <Button key={n} onClick={() => drawing.view(c.file, n)}>
                View file of {n}
              </Button>
            ))}
        </div>
      </section>
      <OrderFoot
        flow={flow}
        disabled={!load.data || !ready}
        note={
          status === 2 ? "" : `${done} of ${work.steps.length} steps finished`
        }
        onCancel={() => navigate(place.list)}
        onPending={() => setPending(true)}
        onSubmit={() => send(2)}
      />
      {drawing.viewer}
      {pending && (
        <PendingDialog
          reasons={
            team === "printingteam"
              ? [...reasons, "Film Plate Damage"]
              : reasons
          }
          value={design[team + "_pending_details"]?.pending_reason || ""}
          onClose={() => setPending(false)}
          onSave={(reason) => {
            setPending(false);
            send(1, reason);
          }}
        />
      )}
    </div>
  );
}

// One order, opened from the list of all orders.
export default function WorkOrder({ team, department }) {
  const { state } = useLocation();
  const place = departments[department];
  if (!state?.design) return <Navigate to={place.list} replace />;
  return <Work opened={state.design} team={team} place={place} />;
}
