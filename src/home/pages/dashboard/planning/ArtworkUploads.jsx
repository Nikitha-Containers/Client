import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Alert,
  Button,
  LinearProgress,
  TablePagination,
  TextField,
} from "@mui/material";
import { toast } from "react-toastify";
import server from "../../../../server/server";
import useOrderPage from "../../../../API/useOrderPage";
import FileViewer from "../../../components/FileViewer";
import ArtworkManager, { ArtworkPanel } from "./ArtworkManager";
import "./soSync.css";
import "./artworkUploads.css";

const fmt = (n) => Number(n || 0).toLocaleString("en-IN");
const views = [
  ["none", "No artwork"],
  ["ready", "Has artwork"],
  ["missing", "File not found"],
  ["sap", "Changed in SAP"],
  ["uploaded", "Uploaded"],
  ["plain", "Plain tins"],
  ["all", "All"],
];
const empty = {
  none: "Every open printed order has artwork.",
  ready: "No open order has an artwork image yet.",
  missing: "No files are missing from the artwork folder.",
  sap: "SAP has not changed any artwork that is in use.",
  uploaded: "No artwork has been uploaded yet.",
  plain: "There are no open plain tins without artwork.",
  all: "There are no open orders.",
};
const start = { view: "none" };
const DAY = 86400000;
const india = (v) => Math.floor((+new Date(v) + 19800000) / DAY);

function Due({ value }) {
  if (!value) return "–";
  const late = india(Date.now()) - india(value);
  return (
    <>
      {new Date(value).toLocaleDateString("en-GB", {
        timeZone: "Asia/Kolkata",
        day: "numeric",
        month: "short",
        year: "numeric",
      })}
      {late > 0 && (
        <small className="ss-late">
          {late} {late === 1 ? "day" : "days"} late
        </small>
      )}
    </>
  );
}
function state(r) {
  if (r.plain) return ["Plain tin, not needed", ""];
  if (r.none) return ["No artwork", "ss-late"];
  if (r.unsupported) return ["The app cannot open this file type", "ss-late"];
  if (r.missing) return ["Not in the artwork folder", "ss-late"];
  if (r.sap) return ["SAP has another file", "ss-wait"];
  return [r.uploaded ? "Uploaded by " + r.artwork.by : "From SAP", ""];
}

function Table({ rows, setFiles, setManaging }) {
  return (
    <table className="ss-lines aq-lines">
      <thead>
        <tr>
          <th scope="col">SO / line</th>
          <th scope="col">Customer</th>
          <th scope="col">Item</th>
          <th scope="col">Due</th>
          <th scope="col">Department</th>
          <th scope="col">Artwork</th>
          <th scope="col">Action</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => {
          const name = "SO " + r.so + " line " + r.line;
          const [text, tone] = state(r);
          return (
            <tr key={r.id}>
              <th scope="row" className="c-so">
                {r.so} / {r.line}
              </th>
              <td className="c-customer">{r.customer || "–"}</td>
              <td className="c-item">
                {r.item || "–"}
                <small>{r.item_code}</small>
              </td>
              <td className="c-due">
                <Due value={r.due} />
              </td>
              <td className="c-stage">{r.stage}</td>
              <td className="c-art">
                {r.artwork && <span>{r.artwork.name}</span>}
                <small className={tone}>{text}</small>
              </td>
              <td className="c-action">
                {r.artwork && !r.missing && (
                  <button
                    type="button"
                    className="ss-link"
                    aria-label={"View artwork of " + name}
                    onClick={() =>
                      setFiles([{ ...r.artwork, label: name }])
                    }
                  >
                    View
                  </button>
                )}
                <button
                  type="button"
                  className="ss-link"
                  aria-label={
                    (r.artwork ? "Change" : "Upload") +
                    " artwork of " +
                    name
                  }
                  onClick={() => setManaging(r.id)}
                >
                  {r.artwork ? "Change" : "Upload"}
                </button>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
function Orders({ rows, selected, pick }) {
  return (
    <ul className="ad-orders">
      {rows.map((r) => {
        const [text, tone] = state(r);
        return (
          <li key={r.id}>
            <button
              type="button"
              aria-pressed={r.id === selected}
              onClick={() => pick(r.id)}
            >
              <span>
                <b>{r.customer || "–"}</b>
                <small>
                  {r.so} / {r.line}, {r.item}
                </small>
                <small className={tone}>{text}</small>
              </span>
              <span>
                <Due value={r.due} />
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export default function ArtworkUploads() {
  const board = useOrderPage("/artwork/list", start);
  const { query, stats, snapshot, loading, error } = board;
  const [params, setParams] = useSearchParams();
  const [table, setTable] = useState(() => {
    try {
      return localStorage.getItem("artwork-view") === "table";
    } catch {
      return false;
    }
  });
  const [managing, setManaging] = useState(null);
  const [files, setFiles] = useState(null);
  const dirty = useRef(false);
  const mark = useCallback((value) => {
    dirty.current = value;
  }, []);
  const rows = snapshot.data;
  const picked = params.get("order");
  // On a wide screen the first order opens by itself and stays open after its
  // upload, when it leaves the list.
  const [first, setFirst] = useState(null);
  const before = useRef(null);
  useEffect(() => {
    // After a filter change, wait for its own list before choosing an order.
    if (!first && rows.length && snapshot !== before.current)
      setFirst(rows[0].id);
  }, [first, rows, snapshot]);
  const selected = picked || first;

  const free = () =>
    !dirty.current || window.confirm("Discard the artwork you have not saved?");
  const open = (id, replace) => setParams(id ? { order: id } : {}, { replace });
  const pick = (id) => id !== selected && free() && open(id, !!picked);
  const filter = (view) => {
    if (!free()) return;
    before.current = snapshot;
    setFirst(null);
    if (picked) open(null, true);
    board.update({ view });
  };
  const toggle = () => {
    if (!free()) return;
    setTable(!table);
    try {
      localStorage.setItem("artwork-view", table ? "preview" : "table");
    } catch {
      /* The choice lasts until the page closes. */
    }
  };
  async function next() {
    try {
      const { data } = await server.get(
        "/artwork/next/" + encodeURIComponent(selected),
      );
      if (data.id) open(data.id, true);
      else toast.info("No other order needs artwork");
    } catch {
      toast.error("Could not find the next order. Try again.");
    }
  }
  const pages = (
      <TablePagination
        component="div"
        labelRowsPerPage="Lines"
        count={snapshot.count}
        page={Math.min(
          query.page - 1,
          Math.max(0, Math.ceil(snapshot.count / query.size) - 1),
        )}
        rowsPerPage={query.size}
        rowsPerPageOptions={[10, 25, 50, 100]}
        onPageChange={(_, n) => board.setPage(n + 1)}
        onRowsPerPageChange={(e) => board.setSize(Number(e.target.value))}
      />
  );

  return (
    <div className="ss-page aq">
      <header className="ss-head">
        <h1>Artwork</h1>
        <div className="aq-tools">
          <TextField
            className="ss-search"
            size="small"
            type="search"
            placeholder="SO, customer or item"
            value={board.search}
            onChange={(e) => board.setSearch(e.target.value)}
            inputProps={{ maxLength: 120, "aria-label": "Search orders" }}
          />
          <Button variant="outlined" onClick={toggle}>
            {table ? "Preview view" : "Table view"}
          </Button>
        </div>
      </header>
      {snapshot.folderError && (
        <Alert severity="warning">
          The server cannot read the artwork folder, so missing files are not
          listed. Check ARTWORK_PATH on the server.
        </Alert>
      )}
      <section className="ss-panel" aria-label="Orders">
        <div className="ss-tabs" role="group" aria-label="Filter orders">
          {views.map(([v, label]) => (
            <button
              key={v}
              type="button"
              aria-pressed={query.view === v}
              onClick={() => filter(v)}
            >
              {label} <b>{stats[v] == null ? "" : fmt(stats[v])}</b>
            </button>
          ))}
        </div>
        <div className="ss-loading">{loading && <LinearProgress />}</div>
        <div className={(table ? "" : "ad") + (picked ? " picked" : "")}>
          <div className={table ? "" : "ad-list"}>
            {error ? (
              <Alert
                severity="error"
                action={<Button onClick={board.refetch}>Retry</Button>}
              >
                {error}
              </Alert>
            ) : rows.length ? (
              table ? (
                <Table
                  rows={rows}
                  setFiles={setFiles}
                  setManaging={setManaging}
                />
              ) : (
                <Orders rows={rows} selected={selected} pick={pick} />
              )
            ) : (
              !loading && (
                <div className="ss-none">
                  <p>
                    {query.q
                      ? "No orders match your search."
                      : empty[query.view]}
                  </p>
                  {query.q && (
                    <Button
                      variant="outlined"
                      onClick={() => {
                        board.setSearch("");
                        board.update({ q: "" });
                      }}
                    >
                      Clear search
                    </Button>
                  )}
                </div>
              )
            )}
            {!error && rows.length > 0 && (
              <footer className="ss-foot">{pages}</footer>
            )}
          </div>
          {!table && selected && (
            <ArtworkPanel
              key={selected}
              id={selected}
              onDirty={mark}
              onSaved={board.refetch}
              onNext={next}
              onBack={() => free() && open(null, true)}
            />
          )}
        </div>
      </section>
      <FileViewer files={files} onClose={() => setFiles(null)} />
      {table && (managing || picked) && (
        <ArtworkManager
          key={managing || picked}
          id={managing || picked}
          onClose={() => {
            setManaging(null);
            if (picked) open(null, true);
            board.refetch();
          }}
        />
      )}
    </div>
  );
}
