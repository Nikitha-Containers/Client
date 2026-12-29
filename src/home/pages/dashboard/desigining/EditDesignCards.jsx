import { useRef, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  LinearProgress,
  MenuItem,
  TextField,
} from "@mui/material";
import ArrowBack from "@mui/icons-material/ArrowBack";
import { toast } from "react-toastify";
import useLeaveGuard from "../../../components/useLeaveGuard";
import { ArtworkNotice, useArtwork, useDrawing } from "../Artwork";
import { shortDate } from "../Due";
import { Preview } from "../planning/ArtworkManager";
import useWorkflow from "../useWorkflow";
import { parts } from "../components";
import WorkflowNotice from "../WorkflowNotice";
import "../planning/soSync.css";
import "../planning/artworkUploads.css";
import "./designing.css";

const home = "/designing_dashboard_cards";
const fields = [
  ["length", "Length"],
  ["breadth", "Breadth"],
  ["thickness", "Thickness"],
  ["ups", "Ups"],
];
const files = ".png,.jpg,.jpeg,.webp,.gif,.bmp,.tif,.tiff,.pdf";
const isFile = /\.(png|jpe?g|gif|webp|bmp|tiff?|pdf)$/i;
const reasons = [
  "Waiting for artwork from Planning",
  "Sheets Not Available",
  "SO Correction",
];
const fmt = (n) => Number(n || 0).toLocaleString("en-IN");
const clean = (v) => String(v ?? "").replace(/\s*mm\s*$/i, "").trim();
const has = (v) => Number(v) > 0;
const india = (v) => Math.floor((+new Date(v) + 19800000) / 86400000);

// Sheets follow quantity and ups until someone types another number.
const needed = (part, quantity) =>
  has(part.ups) && has(quantity)
    ? Math.ceil(Number(quantity) / Number(part.ups))
    : "";
const sheetsOf = (part, quantity) => part.sheets ?? needed(part, quantity);

function initial(design, order, quantity) {
  const chosen = {};
  for (const [name, c] of Object.entries(design?.components || {})) {
    if (!parts[name] || c?.selected === false) continue;
    const part = {
      length: clean(c.length),
      breadth: clean(c.breadth),
      thickness: clean(c.thickness || order.thickness),
      ups: clean(c.ups),
      file: c.file || null,
      fresh: null,
    };
    const sheets = clean(c.sheets);
    part.sheets =
      !sheets || Number(sheets) === needed(part, quantity) ? null : sheets;
    chosen[name] = part;
  }
  return chosen;
}

function problems(name, part, quantity) {
  const found = {};
  for (const [field, label] of fields)
    if (!has(part[field]))
      found[field] = part[field]
        ? label + " must be above 0"
        : "Enter " + label.toLowerCase();
  if (!has(sheetsOf(part, quantity))) found.sheets = "Enter sheets";
  if (!part.file && !part.fresh) found.file = "Upload the source file";
  return found;
}

const idOf = (name) => "part-" + name.replace(/\W+/g, "-");

// The chosen ups drawn on one sheet.
function Sheet({ ups }) {
  const n = has(ups) ? Number(ups) : 0;
  const drawn = Math.min(n, 120);
  const columns = Math.ceil(Math.sqrt(drawn)) || 1;
  return (
    <div
      className="db-sheet"
      role="img"
      aria-label={n ? n + " ups on one sheet" : "Empty sheet"}
      style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
    >
      {n ? (
        Array.from({ length: drawn }, (_, i) => (
          <span key={i}>{n <= 48 ? i + 1 : ""}</span>
        ))
      ) : (
        <p>Enter the ups to see the sheet</p>
      )}
    </div>
  );
}

function Part({ name, part, quantity, errors, disabled, change, view }) {
  const input = useRef(null);
  const [drop, setDrop] = useState(false);
  const need = needed(part, quantity);
  const sheets = sheetsOf(part, quantity);
  const short = has(need) && has(sheets) ? need - Number(sheets) : 0;
  const file = part.fresh || part.file;
  const id = idOf(name);
  function pick(f) {
    if (!f || disabled) return;
    if (!isFile.test(f.name) || f.size > 20 * 1024 * 1024 || !f.size)
      return toast.error("Select an image or PDF up to 20 MB.");
    change({ fresh: f });
  }
  const typed = (field, whole) => (e) => {
    const v = e.target.value.trim();
    if (v === "" || (whole ? /^\d{1,9}$/ : /^\d{0,6}\.?\d{0,4}$/).test(v))
      change({ [field]: v });
  };
  const own = (field) => ({
    id: id + "-" + field,
    disabled,
    "aria-invalid": Boolean(errors[field]),
    "aria-describedby": errors[field] ? id + "-" + field + "-error" : undefined,
  });
  const error = (field) =>
    errors[field] && (
      <small className="red" id={id + "-" + field + "-error"}>
        {errors[field]}
      </small>
    );
  const step = (by) =>
    change({ ups: String(Math.max(1, (Number(part.ups) || 0) + by)) });
  return (
    <div className="db-part">
      <div>
        <div className="db-sizes">
          {fields.slice(0, 3).map(([field, label]) => (
            <div key={field}>
              <label htmlFor={id + "-" + field}>{label}</label>
              <input
                {...own(field)}
                inputMode="decimal"
                autoComplete="off"
                value={part[field] ?? ""}
                onChange={typed(field)}
              />
              {error(field)}
            </div>
          ))}
        </div>
        <div className="db-ups">
          <label htmlFor={id + "-ups"}>Ups on one sheet</label>
          <div>
            <button
              type="button"
              aria-label="Fewer ups"
              disabled={disabled || !(Number(part.ups) > 1)}
              onClick={() => step(-1)}
            >
              −
            </button>
            <input
              {...own("ups")}
              inputMode="numeric"
              autoComplete="off"
              value={part.ups ?? ""}
              onChange={typed("ups", true)}
            />
            <button
              type="button"
              aria-label="More ups"
              disabled={disabled}
              onClick={() => step(1)}
            >
              +
            </button>
          </div>
          {error("ups")}
        </div>
        <div
          className={
            "db-drop" + (drop ? " over" : "") + (errors.file ? " wrong" : "")
          }
          onDragOver={(e) => {
            if (disabled) return;
            e.preventDefault();
            setDrop(true);
          }}
          onDragLeave={(e) =>
            !e.currentTarget.contains(e.relatedTarget) && setDrop(false)
          }
          onDrop={(e) => {
            e.preventDefault();
            setDrop(false);
            pick(e.dataTransfer.files[0]);
          }}
        >
          <div>
            <strong>
              {part.fresh
                ? part.fresh.name
                : part.file
                  ? "Source file saved"
                  : disabled
                    ? "No source file"
                    : "Drop the source file here"}
            </strong>
            {error("file") ||
              (!disabled && <span>Image or PDF, up to 20 MB</span>)}
          </div>
          {file && (
            <Button variant="outlined" onClick={() => view(file, name)}>
              View file
            </Button>
          )}
          {!disabled && (
            <Button
              id={id + "-file"}
              variant="outlined"
              onClick={() => input.current.click()}
            >
              {file ? "Change file" : "Choose file"}
            </Button>
          )}
          <input
            ref={input}
            type="file"
            hidden
            accept={files}
            aria-label={name + " source file"}
            onChange={(e) => {
              pick(e.target.files[0]);
              e.target.value = "";
            }}
          />
        </div>
      </div>
      <div>
        <Sheet ups={part.ups} />
        <div className="db-sheets">
          <input
            {...own("sheets")}
            aria-label="Sheets"
            inputMode="numeric"
            autoComplete="off"
            value={sheets}
            onChange={typed("sheets", true)}
            onBlur={() => part.sheets === "" && change({ sheets: null })}
          />
          <strong>sheets for {fmt(quantity)} tins</strong>
        </div>
        {error("sheets") ||
          (short > 0 && (
            <p className="db-short">
              {fmt(short)} short. This order needs {fmt(need)}.{" "}
              {!disabled && (
                <button
                  type="button"
                  className="ss-link"
                  onClick={() => change({ sheets: null })}
                >
                  Use {fmt(need)}
                </button>
              )}
            </p>
          ))}
      </div>
    </div>
  );
}

function EditDesign({ salesOrder: order, design }) {
  const navigate = useNavigate();
  const flow = useWorkflow(design, "design");
  const quantity = flow.quantity ?? order.item_quantity ?? "";
  const plain = /^\s*plain\s*$/i.test(order.plain_or_printed || "");
  const artwork = useArtwork(order.unique_id);
  const drawing = useDrawing(order);
  const [chosen, setChosen] = useState(() =>
    initial(design, order, design?.item_quantity ?? order.item_quantity),
  );
  const [dirty, setDirty] = useState(false);
  const [checked, setChecked] = useState(false);
  const [ask, setAsk] = useState(null);
  const old = design?.design_pending_details?.pending_reason || "";
  const [reason, setReason] = useState(
    !old ? "" : reasons.includes(old) ? old : "Others",
  );
  const [other, setOther] = useState(reasons.includes(old) ? "" : old);
  const [reasonError, setReasonError] = useState("");
  const locked = flow.disabled;
  useLeaveGuard(dirty && !flow.busy);

  const names = Object.keys(parts).filter((n) => chosen[n]);
  const errors = Object.fromEntries(
    names.map((n) => [n, checked ? problems(n, chosen[n], quantity) : {}]),
  );
  const [picked, setActive] = useState("");
  const active = chosen[picked] ? picked : names[0];
  const edit = (update) => {
    setDirty(true);
    setChosen(update);
  };
  const filled = (n) => {
    const p = chosen[n];
    return Boolean(p.length || p.breadth || p.ups || p.file || p.fresh);
  };
  // Choosing "Lid & Body" replaces a separate Lid or Body, and the reverse.
  function toggle(name) {
    if (locked) return;
    const off = chosen[name]
      ? [name]
      : names.filter((n) => parts[n].some((p) => parts[name].includes(p)));
    const lost = off.filter(filled);
    if (
      lost.length &&
      !window.confirm(
        (chosen[name] ? "Remove " : "Replace ") +
          lost.join(" and ") +
          (chosen[name] ? "" : " with " + name) +
          "? The details entered there will be lost.",
      )
    )
      return;
    edit((c) => {
      const next = { ...c };
      for (const n of off) delete next[n];
      if (!c[name])
        next[name] = {
          length: "",
          breadth: "",
          thickness: clean(order.thickness),
          ups: "",
          sheets: null,
          file: null,
          fresh: null,
        };
      return next;
    });
    if (chosen[name]) return;
    setActive(name);
    setTimeout(() => document.getElementById(idOf(name) + "-length")?.focus());
  }
  async function save(status) {
    setAsk(null);
    const body = new FormData();
    const components = {};
    for (const n of names) {
      const { fresh, file, sheets: _, ...rest } = chosen[n];
      components[n] = {
        ...rest,
        selected: true,
        sheets: String(sheetsOf(chosen[n], quantity)),
        ...(file && !fresh && { file }),
      };
      if (fresh) body.append(n, fresh);
    }
    const posted = order.posting_date
      ? new Date(order.posting_date).toISOString().split("T")[0]
      : "";
    const values = {
      unique_id: order.unique_id,
      saleorder_no: order.saleorder_no,
      item_line_no: order.item_line_no,
      posting_date: posted,
      item_quantity: quantity,
      sales_employee: design?.sales_employee || order.sales_employee || "",
      telephone: design?.telephone || order.telephone || "",
      art_work: design?.art_work || order.art_work || "NA",
      item_description: design?.item_description || order.item_description || "",
      customer_name: design?.customer_name || order.customer_name || "",
      due_date: design?.due_date || order.due_date || "",
      file_name: order.file_name || "",
      file_ext: order.file_ext || "",
      thickness: order.thickness || "",
      design_status: status,
      components: JSON.stringify(components),
      design_pending_details: JSON.stringify({
        pending_reason:
          status === 2 ? old : reason === "Others" ? other.trim() : reason,
      }),
    };
    for (const [k, v] of Object.entries(values)) body.append(k, v);
    try {
      if (!(await flow.save(body))) return;
      setDirty(false);
      toast.success(
        status === 1 ? "Saved as pending" : "Design sent to Printing Manager",
      );
      navigate(home, { replace: true });
    } catch (error) {
      toast.error(
        error.response?.data?.message || "Could not save the design. Try again.",
      );
    }
  }
  function submit() {
    if (!names.length) return toast.info("Select at least one part");
    setChecked(true);
    for (const n of names) {
      const [field] = Object.keys(problems(n, chosen[n], quantity));
      if (!field) continue;
      const id = idOf(n) + "-" + field;
      setActive(n);
      setTimeout(() => {
        const node = document.getElementById(id);
        node?.focus();
        node?.scrollIntoView({ block: "center" });
      });
      return toast.error("Check the details of " + n);
    }
    const warnings = names
      .map((n) => {
        const need = needed(chosen[n], quantity);
        const own = Number(sheetsOf(chosen[n], quantity));
        return (
          own < need &&
          `${n}: ${fmt(own)} sheets, but ${fmt(quantity)} tins need ${fmt(need)}.`
        );
      })
      .filter(Boolean);
    if (!plain && artwork.data && !artwork.data.current)
      warnings.push("This printed order has no artwork yet.");
    if (warnings.length) setAsk({ warnings });
    else save(2);
  }
  function pending() {
    if (!reason) return setReasonError("Select a reason");
    if (reason === "Others" && !other.trim())
      return setReasonError("Enter the reason");
    // A pending order may be incomplete, but a typed 0 cannot be saved.
    for (const n of names)
      for (const [f, label] of [...fields, ["sheets", "Sheets"]]) {
        const v = f === "sheets" ? sheetsOf(chosen[n], quantity) : chosen[n][f];
        if (v !== "" && !has(v)) {
          setAsk(null);
          return toast.error(`${n}: ${label} must be above 0`);
        }
      }
    save(1);
  }

  const { data, failed, reload, view } = artwork;
  const late =
    order.due_date && !locked ? india(Date.now()) - india(order.due_date) : 0;
  const more = [
    "SO date " + shortDate(order.posting_date),
    order.sales_employee,
    order.telephone,
  ].filter((v) => v && v !== "NULL");

  return (
    <div className="ss-page db">
      <section className="db-top">
        <div className="db-order">
          <div>
            <Link to={home} aria-label="Back to orders">
              <ArrowBack />
            </Link>
            <div>
              <h1>{order.customer_name || "Design"}</h1>
              <p>
                SO {order.saleorder_no} / {order.item_line_no},{" "}
                {order.item_description}
              </p>
              <p>{more.join(", ")}</p>
            </div>
          </div>
          <div className="db-key">
            <span>{fmt(quantity)} tins</span>
            {order.due_date && <span>Due {shortDate(order.due_date)}</span>}
            {late > 0 && (
              <strong>
                {late} {late === 1 ? "day" : "days"} late
              </strong>
            )}
          </div>
        </div>
        <div className="db-art ap-stage">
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
      </section>
      <WorkflowNotice flow={flow} />
      <ArtworkNotice artwork={artwork} />
      <section className="db-panel db-choose">
        <h2>Parts to design</h2>
        <div role="group" aria-label="Select parts">
          {Object.keys(parts).map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={Boolean(chosen[n])}
              disabled={locked}
              onClick={() => toggle(n)}
            >
              {n}
            </button>
          ))}
        </div>
      </section>
      {active && (
        <section className="db-panel" aria-label="Part details">
          <div className="db-tabs" role="group" aria-label="Part to edit">
            {names.map((n) => {
              const wrong = Object.keys(errors[n]).length > 0;
              return (
                <button
                  key={n}
                  type="button"
                  aria-pressed={n === active}
                  onClick={() => setActive(n)}
                >
                  {n}
                  {wrong && <small className="red"> Incomplete</small>}
                </button>
              );
            })}
          </div>
          <Part
            key={active}
            name={active}
            part={chosen[active]}
            quantity={quantity}
            errors={errors[active]}
            disabled={locked}
            change={(value) =>
              edit((c) => ({ ...c, [active]: { ...c[active], ...value } }))
            }
            view={drawing.view}
          />
        </section>
      )}
      {(!locked || flow.busy) && (
        <footer className="db-foot">
          <Button
            variant="outlined"
            disabled={flow.busy}
            onClick={() => {
              setReasonError("");
              setAsk({ pending: true });
            }}
          >
            Keep pending
          </Button>
          <Button variant="contained" disabled={flow.busy} onClick={submit}>
            {flow.busy ? "Saving…" : "Submit design"}
          </Button>
        </footer>
      )}
      {drawing.viewer}

      <Dialog
        open={Boolean(ask?.warnings)}
        onClose={() => setAsk(null)}
        className="ss-dialog"
        maxWidth="sm"
        fullWidth
        aria-labelledby="de-warn"
      >
        <DialogTitle id="de-warn">Submit with these problems?</DialogTitle>
        <DialogContent>
          <ul className="de-warnings">
            {ask?.warnings?.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
          <p>You cannot edit the design after you submit it.</p>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAsk(null)}>Go back</Button>
          <Button variant="contained" onClick={() => save(2)}>
            Submit anyway
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog
        open={Boolean(ask?.pending)}
        onClose={() => setAsk(null)}
        className="ss-dialog"
        maxWidth="xs"
        fullWidth
        aria-labelledby="de-pending"
      >
        <DialogTitle id="de-pending">Keep this order pending</DialogTitle>
        <DialogContent className="de-pending">
          <TextField
            select
            fullWidth
            size="small"
            label="Reason"
            value={reason}
            error={Boolean(reasonError) && !reason}
            helperText={!reason ? reasonError : ""}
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
              fullWidth
              multiline
              minRows={2}
              size="small"
              label="Enter the reason"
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
          <Button onClick={() => setAsk(null)}>Cancel</Button>
          <Button variant="contained" onClick={pending}>
            Save as pending
          </Button>
        </DialogActions>
      </Dialog>
    </div>
  );
}

// Opening another order from a notification must start with a clean form.
export default function EditDesignPage() {
  const { state, key } = useLocation();
  // Opened without an order, for example from a bookmark.
  if (!state?.salesOrder) return <Navigate to={home} replace />;
  return (
    <EditDesign key={key} salesOrder={state.salesOrder} design={state.design} />
  );
}
