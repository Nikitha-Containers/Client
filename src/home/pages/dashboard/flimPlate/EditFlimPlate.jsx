import { useEffect, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import server from "../../../../server/server";
import useLeaveGuard, { canLeave } from "../../../components/useLeaveGuard";
import { ArtworkNotice, useArtwork, useDrawing } from "../Artwork";
import { componentNames } from "../components";
import { departments } from "../departments";
import OrderTop, { OrderFoot, OrderHead } from "../OrderTop";
import PendingDialog from "../PendingDialog";
import { hasWork } from "../processes";
import useNextOrder from "../useNextOrder";
import useWorkflow from "../useWorkflow";
import WorkflowNotice from "../WorkflowNotice";
import EditFlimPlateOld from "./EditFlimPlateOld";
import FilmTable from "./FilmTable";

const place = departments["Flim Plate"];
const reasons = ["Film Plate Not Available", "Artwork Change", "SO Correction"];
const text = (v) => String(v ?? "").trim();

function problems(part) {
  if (!hasWork(part, "printingteam")) return {};
  if (!part.filmAvailable) return { film: "Choose Yes or No" };
  if (part.filmAvailable === "No") return { film: "Not ready. Use Pending" };
  return text(part.filmPlateNo) ? {} : { plate: "Enter the plate number" };
}

function FilmPlate({ design }) {
  const navigate = useNavigate();
  const flow = useWorkflow(design, "flim_plate");
  const artwork = useArtwork(design.unique_id);
  const drawing = useDrawing(design);
  const openNext = useNextOrder(place);
  const [parts, setParts] = useState(() => {
    const saved = design.components || {};
    return Object.fromEntries(
      componentNames
        .filter((n) => saved[n] && saved[n].selected !== false)
        .map((n) => [n, { ...saved[n] }]),
    );
  });
  const [last, setLast] = useState({});
  const [dirty, setDirty] = useState(false);
  const [checked, setChecked] = useState(false);
  const [pending, setPending] = useState(false);
  const locked = flow.disabled;
  useLeaveGuard(dirty && !flow.busy);
  useEffect(() => {
    if (design.flim_plate_status === 2) return;
    const c = new AbortController();
    server
      .get("/design/plates/" + encodeURIComponent(design.unique_id), {
        signal: c.signal,
      })
      .then(({ data }) => setLast(data || {}))
      .catch(() => {}); // Only a shortcut. The form works without it.
    return () => c.abort();
  }, [design.unique_id, design.flim_plate_status]);

  const names = Object.keys(parts);
  const printed = names.filter((n) => hasWork(parts[n], "printingteam"));
  const ready = printed.filter((n) => !Object.keys(problems(parts[n])).length);
  const saved = text(design.flimplate_pending_reason?.pending_reason).replace(
    "Flim Plate Not Available", // An older spelling.
    reasons[0],
  );
  const missing = printed.some((n) => parts[n].filmAvailable === "No");

  async function save(status, reason, next) {
    try {
      const done = await flow.save({
        unique_id: design.unique_id,
        components: Object.fromEntries(
          names.map((n) => {
            const print = printed.includes(n);
            return [
              n,
              {
                filmAvailable: (print && parts[n].filmAvailable) || "",
                filmPlateNo: print ? text(parts[n].filmPlateNo) : "",
              },
            ];
          }),
        ),
        flim_plate_status: status,
        flimplate_pending_reason: { pending_reason: reason },
      });
      if (!done) return;
      setDirty(false);
      toast.success(status === 1 ? "Saved as pending" : "Sent to Planning");
      if (next) return openNext(design.unique_id);
      navigate(place.list, { replace: true });
    } catch (error) {
      toast.error(
        error.response?.data?.message || "Could not save the order. Try again.",
      );
    }
  }
  function submit(next) {
    if (!names.length) return toast.error("This order has no components");
    setChecked(true);
    const name = printed.find((n) => !ready.includes(n));
    if (!name) return save(2, saved, next);
    const [field] = Object.keys(problems(parts[name]));
    const node = document.getElementById("fp-" + name + "-" + field);
    node?.focus();
    node?.scrollIntoView({ block: "center" });
    toast.error(
      parts[name].filmAvailable === "No"
        ? "The film of " + name + " is not ready. Save the order as pending."
        : "Check the details of " + name,
    );
  }

  return (
    <div className="ss-page d7 d7-form">
      <OrderHead title="Film plate" home={place.list} />
      <WorkflowNotice flow={flow} />
      <ArtworkNotice artwork={artwork} />
      <OrderTop
        order={design}
        status={design.flim_plate_status}
        artwork={artwork}
      />
      <FilmTable
        names={names}
        parts={parts}
        quantity={design.item_quantity}
        errorsOf={(n) => (checked ? problems(parts[n]) : {})}
        last={last}
        locked={locked}
        edit={(n, value) => {
          setDirty(true);
          setParts((p) => ({ ...p, [n]: { ...p[n], ...value } }));
        }}
        view={drawing.view}
      />
      <OrderFoot
        flow={flow}
        note={
          locked
            ? ""
            : printed.length
              ? ready.length + " of " + printed.length + " ready"
              : "No film or plate needed"
        }
        onCancel={() => canLeave() && navigate(place.list, { replace: dirty })}
        onPending={() => setPending(true)}
        onSubmit={() => submit(false)}
        onNext={locked && !flow.busy ? undefined : () => submit(true)}
      />
      {drawing.viewer}
      {pending && (
        <PendingDialog
          reasons={reasons}
          value={saved || (missing ? reasons[0] : "")}
          onClose={() => setPending(false)}
          onSave={(reason) => {
            setPending(false);
            save(1, reason);
          }}
        />
      )}
    </div>
  );
}

export default function EditFlimPlate() {
  const { state, pathname } = useLocation();
  if (!state?.design) return <Navigate to={place.list} replace />;
  // The earlier design stays available for comparison.
  if (pathname.endsWith("_old")) return <EditFlimPlateOld />;
  return <FilmPlate design={state.design} />;
}
