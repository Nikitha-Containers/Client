import { useMemo, useState } from "react";
import { Button } from "@mui/material";
import { toast } from "react-toastify";
import { usePlanningData } from "../../../../API/usePlanningData";
import { useArtwork } from "../Artwork";
import { Preview } from "../planning/ArtworkManager";
import { clock, dayName } from "../planning/schedule";
import { named } from "../processes";
import useWorkflow from "../useWorkflow";
import WorkflowNotice from "../WorkflowNotice";
import WorkPanel, { Crew, useClock, useCrew } from "./WorkPanel";
import {
  colours,
  detailsOf,
  factory,
  forecast,
  nextOf,
  readStops,
  readWork,
  stateOf,
} from "./workLog";
import "../planning/soSync.css";
import "../planning/artworkUploads.css";
import "../desigining/designTable.css";
import "./work.css";

const DAY = 1440;
const fmt = (n) => Number(n || 0).toLocaleString("en-IN");

export function useSend(design, team, crew, done) {
  const flow = useWorkflow(design, team);
  const next = nextOf(design, team);
  async function send(status, reason) {
    try {
      const saved = await flow.save({
        unique_id: design.unique_id,
        [team + "_status"]: status,
        [team + "_pending_details"]: { pending_reason: reason || "" },
        [team + "_work_details"]: detailsOf(design, team, crew),
      });
      if (!saved) return;
      toast.success(status === 2 ? "Sent to " + next : "Saved as pending");
      done();
    } catch (error) {
      toast.error(
        error.response?.data?.message || "Could not save the order. Try again.",
      );
    }
  }
  return { flow, send };
}

function Order({ item, team, load, stops, crew, blocked }) {
  const { design, work } = item;
  const artwork = useArtwork(design.unique_id);
  const { flow, send } = useSend(design, team, crew, load.retry);
  const parts = [...new Set(work.steps.map((s) => s.component))];
  const { data } = artwork;
  const finished = design[team + "_status"] === 2;
  return (
    <section className="ss-panel wk-order" aria-label="Order">
      <header>
        <div>
          <p>
            SO {design.saleorder_no} / {design.item_line_no}
          </p>
          <h2>{design.customer_name}</h2>
          <p>{design.item_description}</p>
          <p>
            {parts.join(", ")}. {work.steps.length}{" "}
            {work.steps.length === 1 ? "step" : "steps"}
          </p>
          {design[team + "_status"] === 1 && (
            <p className="d7-short">
              Pending: {design[team + "_pending_details"]?.pending_reason}
            </p>
          )}
        </div>
        {data?.current && (
          <div className="ap-stage">
            <Preview
              key={data.current.src}
              file={data.current}
              onZoom={artwork.view}
              missing="Ask Planning to upload it."
            />
          </div>
        )}
      </header>
      {!finished && <WorkflowNotice flow={flow} />}
      <WorkPanel
        design={design}
        team={team}
        at={load.data.at}
        stops={stops}
        crew={crew}
        ready={item.ready}
        blocked={blocked}
        locked={finished}
        onChanged={load.reload}
      >
        {(all) =>
          all && (
            <Button
              variant="contained"
              disabled={flow.disabled}
              onClick={() => send(2)}
            >
              {flow.busy ? "Saving…" : "Send to " + nextOf(design, team)}
            </Button>
          )
        }
      </WorkPanel>
    </section>
  );
}

// The orders of one machine, in the order they run.
export default function MachineDay({ team }) {
  const load = usePlanningData("/design/work");
  const crew = useCrew(team);
  const store = "machine-" + team;
  const [machine, setMachine] = useState(() => {
    try {
      return localStorage.getItem(store);
    } catch {
      return null;
    }
  });
  const [chosen, setChosen] = useState(null);
  const { data } = load;
  const ms = useClock(data?.at ?? 0, Boolean(data));
  const minute = Math.floor(ms / 30000) * 30000;
  const stops = useMemo(() => readStops(data?.stops), [data]);
  const [names, first] = useMemo(() => {
    const planned = (data?.orders || [])
      .map((d) => readWork(d, team).machine)
      .filter(Boolean);
    const all = [...new Set([...(data?.machines || []), ...planned])];
    // Without a choice, show a machine that has work.
    return [all, planned[0] || all[0]];
  }, [data, team]);
  const current = names.includes(machine) ? machine : first;
  const list = useMemo(() => {
    let ready = 0;
    return (data?.orders || [])
      .map((design) => ({ design, work: readWork(design, team) }))
      .filter((x) => x.work.machine === current)
      .map((x) => ({
        ...x,
        done: x.design[team + "_status"] === 2,
        running: Boolean(x.work.active),
      }))
      .sort((a, b) => a.work.from - b.work.from)
      .map((x) => {
        if (x.done) return { ...x, state: { text: "Finished", tone: "good" } };
        const guess = forecast(x.work, Math.max(minute, data.at), stops, ready);
        const item = { ...x, ready, guess, state: stateOf(x.work, guess) };
        // What comes after waits for this order.
        if (guess) ready = Math.max(ready, guess.to);
        return item;
      });
  }, [data, team, current, minute, stops]);

  if (load.error && !data)
    return (
      <section className="ss-panel wk-none" role="alert">
        Could not load the orders.
        <Button variant="outlined" onClick={load.retry}>
          Retry
        </Button>
      </section>
    );
  if (!data)
    return (
      <section className="ss-panel wk-none" role="status">
        Loading the orders…
      </section>
    );
  if (!names.length)
    return (
      <section className="ss-panel wk-none">
        There are no machines for this department. The Admin adds them in
        Machine config.
      </section>
    );
  const running = list.find((x) => x.running);
  const open = list.filter((x) => !x.done);
  const item =
    list.find((x) => x.design.unique_id === chosen) ||
    running ||
    open.find((x) => x.work.started) ||
    open[0] ||
    list.at(-1);
  const today = Math.floor(factory(ms) / DAY);
  const heading = (x) => {
    const day = Math.floor(x.work.from / DAY) - today;
    return day < 0
      ? "Earlier"
      : day === 0
        ? "Today, " + dayName(x.work.from)
        : day === 1
          ? "Tomorrow, " + dayName(x.work.from)
          : dayName(x.work.from);
  };
  return (
    <>
      <div className="wk-bar">
        <div className="wk-pick">
          <span>Machine</span>
          <span role="group" aria-label="Machine">
            {names.map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={n === current}
                onClick={() => {
                  setMachine(n);
                  setChosen(null);
                  try {
                    localStorage.setItem(store, n);
                  } catch {
                    // It is asked again next time.
                  }
                }}
              >
                {n}
              </button>
            ))}
          </span>
        </div>
        <div className="wk-crew">
          <Crew crew={crew} />
        </div>
      </div>
      {!item ? (
        <section className="ss-panel wk-none">
          No orders are planned on {current} for the next days.
        </section>
      ) : (
        <div className="wk-day">
          <section
            className="ss-panel wk-list"
            aria-label="Orders of the machine"
          >
            {list.map((x, i) => (
              <div key={x.design.unique_id}>
                {(!i || heading(list[i - 1]) !== heading(x)) && (
                  <h2>{heading(x)}</h2>
                )}
                <button
                  type="button"
                  aria-pressed={x === item}
                  onClick={() => setChosen(x.design.unique_id)}
                >
                  <span>
                    <b>
                      {clock(x.work.from)} to {clock(x.work.to)}
                    </b>
                    <em className={x.state.tone}>{x.state.text}</em>
                  </span>
                  <span>
                    SO {x.design.saleorder_no} / {x.design.item_line_no}
                  </span>
                  <small>{x.design.customer_name}</small>
                  <small>
                    {[
                      ...new Set(
                        x.work.steps.flatMap((s) =>
                          colours(s.name).map((c) =>
                            named(c, x.design.components[s.component]),
                          ),
                        ),
                      ),
                    ].join(", ")}
                    , {fmt(Math.max(0, ...x.work.steps.map((s) => s.sheets)))}{" "}
                    sheets
                  </small>
                </button>
              </div>
            ))}
          </section>
          <Order
            key={item.design.unique_id + "/" + item.design.workflowVersion}
            item={item}
            team={team}
            load={load}
            stops={stops}
            crew={crew}
            blocked={
              running && running !== item
                ? `SO ${running.design.saleorder_no} is running on this machine. Finish or stop it first.`
                : ""
            }
          />
        </div>
      )}
    </>
  );
}
