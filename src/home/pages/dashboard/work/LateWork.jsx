import { clock, dayName } from "../planning/schedule";
import { forecast, readWork, stateOf, teams } from "./workLog";
import "./work.css";

// For Planning: work at the machines that is late or stopped, and the orders
// after it that have to wait.
export default function LateWork({ orders, stops, at }) {
  const work = orders.flatMap((order) =>
    Object.entries(teams).flatMap(([team, { kind, title }]) => {
      const { bookings, log, done, order: own } = order.stages[kind];
      if (done || !bookings.length) return [];
      const w = readWork(
        {
          components: order.components,
          planning_work_details: {
            [kind + "_machine_plan"]: { bookings },
            schedule: order.schedule,
          },
          [team + "_log"]: log,
          [team + "_order"]: own,
        },
        team,
      );
      const guess = w.started ? forecast(w, at, stops) : null;
      return [{ order, title, w, guess, state: stateOf(w, guess) }];
    }),
  );
  const rows = work.filter(
    (x) => x.w.started && !x.w.all && x.state.tone === "bad",
  );
  if (!rows.length) return null;
  return (
    <section className="ss-panel wk-coming" aria-label="Late at the machines">
      <h2>Late at the machines</h2>
      <ul>
        {rows.map(({ order, title, w, guess, state }) => {
          const waiting = work.filter(
            (x) =>
              x.order !== order &&
              !x.w.started &&
              x.w.machine === w.machine &&
              guess &&
              x.w.from >= w.from &&
              x.w.from < guess.to,
          );
          return (
            <li key={order.id + title}>
              <span>
                <b>
                  SO {order.so} / {order.line}, {title}
                </b>
                <small>{w.machine}</small>
                {waiting.length > 0 && (
                  <small>
                    Must wait: SO {waiting.map((x) => x.order.so).join(", ")}
                  </small>
                )}
              </span>
              <span>
                <b>
                  {guess
                    ? `About ${dayName(guess.to)}, ${clock(guess.to)}`
                    : "–"}
                </b>
                <small className="d7-bad">{state.text}</small>
                <small>
                  Plan {dayName(w.to)}, {clock(w.to)}
                </small>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
