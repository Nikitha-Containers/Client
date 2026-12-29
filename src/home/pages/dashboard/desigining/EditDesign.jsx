import { useEffect, useRef, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import {
  Alert,
  Button,
  Checkbox,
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
import { ArtworkNotice, useArtwork, useDrawing } from "../Artwork";
import { shortDate } from "../Due";
import { parts, sameSheet, sheetHost } from "../components";
import OrderTop, { OrderHead } from "../OrderTop";
import useWorkflow from "../useWorkflow";
import WorkflowNotice from "../WorkflowNotice";

const home = "/designing_dashboard";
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
const clean = (v) =>
  String(v ?? "")
    .replace(/\s*mm\s*$/i, "")
    .trim();
const has = (v) => Number(v) > 0;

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

function problems(part, quantity, host) {
  const found = {};
  if (!host) {
    for (const [field, label] of fields)
      if (!has(part[field]))
        found[field] = part[field]
          ? label + " must be above 0"
          : "Enter " + label.toLowerCase();
    if (!has(sheetsOf(part, quantity))) found.sheets = "Enter sheets";
  }
  if (!part.file && !part.fresh) found.file = "Upload the source file";
  return found;
}

const idOf = (name) => "part-" + name.replace(/\W+/g, "-");

const headers = [
  "Select",
  "Component",
  "Length",
  "Breadth",
  "Thickness",
  "Ups",
  "Sheets",
  "Source file",
];

function Row({
  name,
  part,
  holder,
  host,
  quantity,
  errors,
  locked,
  toggle,
  change,
  view,
}) {
  const input = useRef(null);
  const [drop, setDrop] = useState(false);
  const on = Boolean(part);
  const id = idOf(name);
  const need = on ? needed(part, quantity) : "";
  const sheets = on ? sheetsOf(part, quantity) : "";
  const short = has(need) && has(sheets) ? need - Number(sheets) : 0;
  const file = part?.fresh || part?.file;
  const off = locked || !on;
  function pick(f) {
    if (!f || off) return;
    if (!isFile.test(f.name) || f.size > 20 * 1024 * 1024 || !f.size)
      return toast.error("Select an image or PDF up to 20 MB.");
    change({ fresh: f });
  }
  const box = (field, label, whole, extra) => (
    <td key={field} className={"d7-" + field} data-label={label}>
      <input
        id={id + "-" + field}
        aria-label={name + " " + label}
        aria-invalid={Boolean(errors[field])}
        aria-describedby={errors[field] ? id + field + "-error" : undefined}
        disabled={off}
        inputMode={whole ? "numeric" : "decimal"}
        autoComplete="off"
        value={part?.[field] ?? ""}
        onChange={(e) => {
          const v = e.target.value.trim();
          if (v === "" || (whole ? /^\d{1,9}$/ : /^\d{0,6}\.?\d{0,4}$/).test(v))
            change({ [field]: v });
        }}
        {...extra}
      />
      {errors[field] && (
        <small className="d7-bad" id={id + field + "-error"}>
          {errors[field]}
        </small>
      )}
      {field === "sheets" && !errors.sheets && has(need) && (
        <small className={short > 0 ? "d7-short" : ""}>
          {short > 0
            ? fmt(short) + " short of " + fmt(need)
            : "Needed: " + fmt(need)}
        </small>
      )}
    </td>
  );
  return (
    <tr
      className={(on ? "on" : "") + (drop ? " over" : "")}
      onDragOver={(e) => {
        if (off) return;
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
      <td className="d7-check">
        <Checkbox
          checked={on}
          disabled={locked || Boolean(holder)}
          onChange={toggle}
          inputProps={{ "aria-label": "Select " + name }}
        />
      </td>
      <th scope="row">
        <label
          onClick={() => !locked && !holder && toggle()}
          className={locked || holder ? "" : "d7-pick"}
        >
          {name}
        </label>
        {holder && <small>Covered by {holder}</small>}
      </th>
      {host ? (
        <td colSpan={fields.length + 1} className="d7-same">
          <b>Same sheet as {host}</b>
          <small>Size, ups and sheets are taken from {host}.</small>
        </td>
      ) : (
        <>
          {fields.map(([field, label]) => box(field, label, field === "ups"))}
          {box("sheets", "Sheets", true, {
            value: sheets,
            onBlur: () => part?.sheets === "" && change({ sheets: null }),
          })}
        </>
      )}
      <td className="d7-file" data-label="Source file">
        <div>
          {!locked && (
            <Button
              id={id + "-file"}
              variant="outlined"
              color={errors.file ? "error" : "primary"}
              disabled={off}
              aria-label={(file ? "Change" : "Upload") + " file for " + name}
              onClick={() => input.current.click()}
            >
              {file ? "Change" : "Upload"}
            </Button>
          )}
          {file && (
            <button
              type="button"
              className="ss-link"
              aria-label={"View file of " + name}
              onClick={() => view(file, name)}
            >
              View
            </button>
          )}
        </div>
        {errors.file ? (
          <small className="d7-bad">{errors.file}</small>
        ) : (
          part?.fresh && <small>{part.fresh.name}</small>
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
      </td>
    </tr>
  );
}

function EditDesign({ salesOrder: order, design }) {
  const navigate = useNavigate();
  const flow = useWorkflow(design, "design");
  const quantity = flow.quantity ?? order.item_quantity ?? "";
  const plain = /^\s*plain\s*$/i.test(order.plain_or_printed || "");
  const artwork = useArtwork(order.unique_id);
  const drawing = useDrawing(order);
  const [draft, setChosen] = useState(() =>
    initial(design, order, design?.item_quantity ?? order.item_quantity),
  );
  const chosen = sameSheet(draft);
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
    names.map((n) => [
      n,
      checked ? problems(chosen[n], quantity, sheetHost(n, chosen)) : {},
    ]),
  );
  const holder = (name) =>
    !chosen[name] &&
    names.find((n) => parts[n].some((p) => parts[name].includes(p)));
  // The last design of the same item, offered while the form can be edited.
  const [last, setLast] = useState(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (design?.design_status === 2) return;
    const c = new AbortController();
    server
      .get("/design/last/" + encodeURIComponent(order.unique_id), {
        signal: c.signal,
      })
      .then(({ data }) => setLast(data))
      .catch(() => {}); // Only a shortcut. The form works without it.
    return () => c.abort();
  }, [order.unique_id, design?.design_status]);
  const edit = (update) => {
    setDirty(true);
    setChosen(update);
  };
  const filled = (n) => {
    const p = draft[n];
    return Boolean(p.length || p.breadth || p.ups || p.file || p.fresh);
  };
  function toggle(name) {
    if (locked || holder(name)) return;
    if (chosen[name]) {
      if (
        filled(name) &&
        !window.confirm("Remove " + name + " and the details entered for it?")
      )
        return;
      // Without the lid, Lid Inner keeps the size it had.
      const { [name]: _, ...rest } = chosen;
      return edit(rest);
    }
    edit((c) => ({
      ...c,
      [name]: {
        length: "",
        breadth: "",
        thickness: clean(order.thickness),
        ups: "",
        sheets: null,
        file: null,
        fresh: null,
      },
    }));
    setTimeout(() =>
      (
        document.getElementById(idOf(name) + "-length") ||
        document.getElementById(idOf(name) + "-file")
      )?.focus(),
    );
  }
  function copy() {
    if (
      names.some(filled) &&
      !window.confirm("Replace the details you entered with the last design?")
    )
      return;
    const own = clean(order.thickness);
    const next = {};
    let differs = false;
    for (const [name, c] of Object.entries(last.components)) {
      if (!parts[name]) continue;
      // The material can change between orders, so SAP decides the thickness.
      if (own && Number(own) !== Number(clean(c.thickness))) differs = true;
      next[name] = {
        length: clean(c.length),
        breadth: clean(c.breadth),
        thickness: own || clean(c.thickness),
        ups: clean(c.ups),
        sheets: null,
        file: c.file || null,
        fresh: null,
      };
    }
    edit(next);
    setChecked(false);
    setCopied(differs ? "differs" : "same");
  }
  async function save(status, next) {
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
      item_description:
        design?.item_description || order.item_description || "",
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
      if (next) return openNext();
      navigate(home, { replace: true });
    } catch (error) {
      toast.error(
        error.response?.data?.message ||
          "Could not save the design. Try again.",
      );
    }
  }
  async function openNext() {
    try {
      const { data } = await server.get(
        "/design/next/" + encodeURIComponent(order.unique_id),
      );
      if (data) {
        navigate("/edit_design", { replace: true, state: data });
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
    if (!names.length) return toast.info("Select at least one component");
    setChecked(true);
    for (const n of names) {
      const [field] = Object.keys(
        problems(chosen[n], quantity, sheetHost(n, chosen)),
      );
      if (!field) continue;
      const id = idOf(n) + "-" + field;
      setTimeout(() => {
        const node = document.getElementById(id);
        node?.focus();
        node?.scrollIntoView({ block: "center" });
      });
      return toast.error("Check the details of " + n);
    }
    const warnings = names
      .filter((n) => !sheetHost(n, chosen))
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
    if (warnings.length) setAsk({ warnings, next });
    else save(2, next);
  }
  function pending() {
    if (!reason) return setReasonError("Select a reason");
    if (reason === "Others" && !other.trim())
      return setReasonError("Enter the reason");
    // A pending order may be incomplete, but a typed 0 cannot be saved.
    for (const n of names.filter((name) => !sheetHost(name, chosen)))
      for (const [f, label] of [...fields, ["sheets", "Sheets"]]) {
        const v = f === "sheets" ? sheetsOf(chosen[n], quantity) : chosen[n][f];
        if (v !== "" && !has(v)) {
          setAsk(null);
          return toast.error(`${n}: ${label} must be above 0`);
        }
      }
    save(1);
  }

  // A sheet shared by the lid and its inner side counts once.
  const inner = sheetHost("Lid Inner", chosen);
  const totals = names
    .filter((n) => !sheetHost(n, chosen))
    .map((n) => [n, Number(sheetsOf(chosen[n], quantity)) || 0])
    .filter(([, n]) => n);
  const total = totals.reduce((n, [, v]) => n + v, 0);

  return (
    <div className="ss-page d7 d7-form">
      <OrderHead title="Design" home={home} />
      <WorkflowNotice flow={flow} />
      <ArtworkNotice artwork={artwork} />
      <OrderTop
        order={order}
        status={design?.design_status}
        quantity={quantity}
        artwork={artwork}
      />
      <section className="ss-panel d7-work" aria-label="Job components">
        <div className="d7-intro">
          <div>
            <h2>Job components</h2>
            <p className="ss-muted">
              Select the components to design and upload their source files.
            </p>
          </div>
          {last && !locked && !copied && (
            <div className="d7-last">
              <span>
                Same item: SO {last.so} / {last.line}
                {last.at && ", " + shortDate(last.at)}
              </span>
              <Button variant="outlined" onClick={copy}>
                Copy from last order
              </Button>
            </div>
          )}
        </div>
        {copied && !locked && (
          <Alert severity="info">
            Copied from SO {last.so} / {last.line}. Sheets are calculated for{" "}
            {fmt(quantity)} tins.
            {copied === "differs" &&
              " The thickness is from this order in SAP, and the last order used another one."}{" "}
            Check the details before you submit.
          </Alert>
        )}
        <table>
          <thead>
            <tr>
              {headers.map((h) => (
                <th key={h} scope="col">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Object.keys(parts).map((n) => (
              <Row
                key={n}
                name={n}
                part={chosen[n]}
                holder={holder(n)}
                host={sheetHost(n, chosen)}
                quantity={quantity}
                errors={errors[n] || {}}
                locked={locked}
                toggle={() => toggle(n)}
                change={(value) =>
                  edit((c) => ({ ...c, [n]: { ...c[n], ...value } }))
                }
                view={drawing.view}
              />
            ))}
          </tbody>
        </table>
        <footer className="d7-foot">
          <Button
            className={locked && !flow.busy ? "" : "d7-cancel"}
            onClick={() => canLeave() && navigate(home, { replace: dirty })}
          >
            {locked && !flow.busy ? "Back" : "Cancel"}
          </Button>
          <p>
            {total > 0 && (
              <>
                {(totals.length > 1 || inner) &&
                  totals
                    .map(
                      ([n, v]) =>
                        n + (n === inner ? " with Lid Inner " : " ") + fmt(v),
                    )
                    .join(" + ") + " = "}
                <strong>{fmt(total)} sheets</strong>
              </>
            )}
          </p>
          {(!locked || flow.busy) && (
            <div>
              <Button
                variant="outlined"
                disabled={flow.busy}
                onClick={() => {
                  setReasonError("");
                  setAsk({ pending: true });
                }}
              >
                Pending
              </Button>
              <Button
                variant="outlined"
                disabled={flow.busy}
                onClick={() => submit(true)}
              >
                Submit, open next order
              </Button>
              <Button
                variant="contained"
                disabled={flow.busy}
                onClick={() => submit(false)}
              >
                {flow.busy ? "Saving…" : "Submit"}
              </Button>
            </div>
          )}
        </footer>
      </section>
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
          <ul className="d7-warnings">
            {ask?.warnings?.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
          <p>You cannot edit the design after you submit it.</p>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAsk(null)}>Go back</Button>
          <Button variant="contained" onClick={() => save(2, ask?.next)}>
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
        <DialogContent className="d7-pending">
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
