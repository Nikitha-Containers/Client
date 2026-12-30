import { useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  TextField,
} from "@mui/material";
import { toast } from "react-toastify";
import server from "../../../../server/server";
import useLeaveGuard, { canLeave } from "../../../components/useLeaveGuard";
import { componentNames, sameSheet, sheetHost } from "../components";
import { ArtworkNotice, useArtwork, useDrawing } from "../Artwork";
import OrderTop, { OrderFoot, OrderHead } from "../OrderTop";
import useWorkflow from "../useWorkflow";
import WorkflowNotice from "../WorkflowNotice";
import PrintTable from "./PrintTable";
import { chosen, kinds } from "./options";

const home = "/printingmanager_dashboard";
const sizes = [
  ["length", "Length"],
  ["breadth", "Breadth"],
  ["thickness", "Thickness"],
  ["ups", "Ups", true],
  ["sheets", "Sheets", true],
];
const reasons = [
  "Printer Colors Not Available",
  "Artwork Change",
  "SO Correction",
];
const has = (v) => Number(v) > 0;
const text = (v) => String(v ?? "").trim();
const fmt = (n) => Number(n).toLocaleString("en-IN");
const needed = (ups, quantity) =>
  has(ups) && has(quantity) ? Math.ceil(Number(quantity) / Number(ups)) : 0;
function problems(part) {
  const errors = {};
  for (const [field, label, whole] of sizes)
    if (!has(part[field]))
      errors[field] = text(part[field])
        ? label + " must be above 0"
        : "Enter " + label.toLowerCase();
    else if (whole && !/^\d+$/.test(part[field]))
      errors[field] = "Enter a whole number";
  for (const kind of Object.keys(kinds)) {
    if (
      kinds[kind].groups.some(([g]) => {
        const other = part[kind]?.[g]?.Other;
        return other && !other.name?.trim();
      })
    )
      errors[kind] = "Enter the name for Other";
    else if (!chosen(kind, part[kind]).length)
      errors[kind] = "Choose, or mark as not needed";
  }
  return errors;
}

function initial(design) {
  const saved = design?.components || {};
  return Object.fromEntries(
    componentNames
      .filter((n) => saved[n] && saved[n].selected !== false)
      .map((n) => [n, { ...saved[n] }]),
  );
}

export default function EditPrint() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const { design } = state || {};
  const artwork = useArtwork(design?.unique_id);
  const flow = useWorkflow(design, "printingmanager");
  const drawing = useDrawing(design);
  const [first] = useState(() => initial(design));
  const [draft, setParts] = useState(first);
  const parts = sameSheet(draft);
  const [dirty, setDirty] = useState(false);
  const [checked, setChecked] = useState(false);
  const [picking, setPicking] = useState(null);
  const [pending, setPending] = useState(false);
  const old = design?.printingmanager_pending_details?.pending_reason || "";
  const [reason, setReason] = useState(
    !old ? "" : reasons.includes(old) ? old : "Others",
  );
  const [other, setOther] = useState(reasons.includes(old) ? "" : old);
  const [reasonError, setReasonError] = useState("");
  const locked = flow.disabled;
  useLeaveGuard(dirty && !flow.busy);

  const names = Object.keys(parts);
  const quantity = design?.item_quantity;
  // Lid Inner has the size of the lid, so only the lid shows a wrong size.
  const issues = (n) =>
    Object.fromEntries(
      Object.entries(problems(parts[n])).filter(
        ([field]) => kinds[field] || !sheetHost(n, parts),
      ),
    );
  const open = names.flatMap((n) =>
    Object.keys(kinds).filter((k) => !chosen(k, parts[n][k]).length),
  ).length;
  const edit = (update) => {
    setDirty(true);
    setParts(update);
  };

  async function save(status, next) {
    const components = Object.fromEntries(
      names.map((n) => {
        const p = parts[n];
        return [
          n,
          {
            selected: true,
            ...Object.fromEntries(sizes.map(([f]) => [f, text(p[f])])),
            ...Object.fromEntries(
              Object.keys(kinds).map((k) => [k, tidy(k, p[k])]),
            ),
          },
        ];
      }),
    );
    try {
      const saved = await flow.save({
        unique_id: design.unique_id,
        components,
        printingmanager_status: status,
        printingmanager_pending_details: {
          pending_reason:
            status === 2 ? old : reason === "Others" ? other.trim() : reason,
        },
      });
      if (!saved) return;
      setDirty(false);
      toast.success(status === 1 ? "Saved as pending" : "Sent to Film Plate");
      if (next) return openNext();
      navigate(home, { replace: true });
    } catch (error) {
      toast.error(
        error.response?.data?.message || "Could not save the order. Try again.",
      );
    }
  }
  async function openNext() {
    try {
      const { data } = await server.get(
        "/design/next/" + encodeURIComponent(design.unique_id),
      );
      if (data) {
        navigate("/edit_print", { replace: true, state: data });
        window.scrollTo(0, 0);
        return;
      }
      toast.info("No new orders are left");
    } catch {
      toast.error("Could not open the next order. Choose it from the list.");
    }
    navigate(home, { replace: true });
  }
  function submit(next) {
    if (!names.length) return toast.error("This order has no components");
    setChecked(true);
    for (const n of names) {
      const [field] = Object.keys(issues(n));
      if (!field) continue;
      const size = ["length", "breadth", "thickness"].includes(field);
      if (size) setPicking({ name: n, kind: "size" });
      else if (kinds[field]) setPicking({ name: n, kind: field });
      setTimeout(() => {
        const node = document.getElementById("pm-" + n + "-" + field);
        node?.focus();
        node?.scrollIntoView({ block: "center" });
      });
      return toast.error("Check the details of " + n);
    }
    save(2, next);
  }
  function hold() {
    if (!reason) return setReasonError("Select a reason");
    if (reason === "Others" && !other.trim())
      return setReasonError("Enter the reason");
    setPending(false);
    // A pending order may be incomplete, but a typed 0 cannot be saved.
    for (const n of names)
      for (const [f, label] of sizes)
        if (text(parts[n][f]) && !has(parts[n][f]))
          return toast.error(`${n}: ${label} must be above 0`);
    save(1);
  }

  function setUps(n, v) {
    // New ups need another number of sheets.
    const need = needed(v, quantity);
    edit((p) => ({
      ...p,
      [n]: { ...p[n], ups: v, ...(need && { sheets: String(need) }) },
    }));
  }
  function sheetsOf(n) {
    const need = needed(parts[n].ups, quantity);
    const short = need && has(parts[n].sheets) ? need - parts[n].sheets : 0;
    return {
      short: short > 0,
      hint:
        need &&
        (short > 0
          ? fmt(short) + " short of " + fmt(need)
          : "Needed: " + fmt(need)),
    };
  }
  function copyAll(from) {
    const others = names.filter((n) => n !== from);
    const used = others.filter((n) =>
      Object.keys(kinds).some((k) => chosen(k, parts[n][k]).length),
    );
    if (
      used.length &&
      !window.confirm(
        "Replace the coating, print colour and varnish of " +
          used.join(", ") +
          "?",
      )
    )
      return;
    edit((p) => {
      const next = { ...p };
      for (const n of others)
        for (const k of Object.keys(kinds))
          next[n] = { ...next[n], [k]: p[from][k] || {} };
      return next;
    });
    toast.success("Copied to " + others.join(", "));
  }

  if (!design) return <Navigate to={home} replace />;
  const shared = {
    flow,
    note: !locked && open > 0 ? open + " still to choose" : "",
    onCancel: () => canLeave() && navigate(home, { replace: dirty }),
    onPending: () => {
      setReasonError("");
      setPending(true);
    },
    onSubmit: () => submit(false),
    onNext: locked && !flow.busy ? undefined : () => submit(true),
  };
  return (
    <>
        <div className="ss-page d7 d7-form">
          <OrderHead title="Printing manager" home={home} />
          <WorkflowNotice flow={flow} />
          <ArtworkNotice artwork={artwork} />
          <OrderTop
            order={design}
            status={design.printingmanager_status}
            artwork={artwork}
          />
          <PrintTable
            names={names}
            parts={parts}
            first={first}
            errorsOf={(n) => (checked ? issues(n) : {})}
            locked={locked}
            picked={picking}
            setPicked={setPicking}
            edit={(n, value) =>
              edit((p) => ({ ...p, [n]: { ...p[n], ...value } }))
            }
            setUps={setUps}
            sheetsOf={sheetsOf}
            copyAll={copyAll}
            view={drawing.view}
          />
          <OrderFoot {...shared} />
        </div>
      {drawing.viewer}
      <Dialog
        className="ss-dialog"
        open={pending}
        onClose={() => setPending(false)}
        fullWidth
        maxWidth="xs"
      >
        <DialogTitle>Keep as pending</DialogTitle>
        <DialogContent className="d7-pending">
          <TextField
            select
            label="Reason"
            size="small"
            value={reason}
            error={Boolean(reasonError) && !reason}
            helperText={!reason && reasonError}
            onChange={(e) => {
              setReason(e.target.value);
              setReasonError("");
            }}
          >
            {[...reasons, "Others"].map((r) => (
              <MenuItem key={r} value={r}>
                {r}
              </MenuItem>
            ))}
          </TextField>
          {reason === "Others" && (
            <TextField
              label="Enter the reason"
              size="small"
              multiline
              minRows={2}
              value={other}
              error={Boolean(reasonError)}
              helperText={reasonError}
              inputProps={{ maxLength: 300 }}
              onChange={(e) => {
                setOther(e.target.value);
                setReasonError("");
              }}
            />
          )}
          <p>What you entered so far is saved too.</p>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPending(false)}>Cancel</Button>
          <Button variant="contained" onClick={hold}>
            Save as pending
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}

// Older orders can hold an option with no number. It means nothing was chosen.
function tidy(kind, spec) {
  if (spec?.none) return { none: true };
  const clean = {};
  for (const [key, , options] of kinds[kind].groups) {
    // The same order as on the page, whatever was clicked first.
    const at = ([option]) => options.indexOf(option) + 1 || 99;
    clean[key] = Object.fromEntries(
      Object.entries(spec?.[key] || {})
        .sort((a, b) => at(a) - at(b))
        .flatMap(([option, v]) =>
          option === "Other"
            ? v?.name?.trim()
              ? [[option, { name: v.name.trim(), count: Number(v.count) || 1 }]]
              : []
            : Number(v) >= 1
              ? [[option, Number(v)]]
              : [],
        ),
    );
  }
  const names = Object.entries(spec?.names || {}).filter(([, v]) => v.trim());
  if (names.length)
    clean.names = Object.fromEntries(names.map(([k, v]) => [k, v.trim()]));
  return clean;
}
