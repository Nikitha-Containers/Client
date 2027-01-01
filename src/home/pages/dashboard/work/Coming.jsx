import { usePlanningData } from "../../../../API/usePlanningData";
import { clock, dayName } from "../planning/schedule";
import {
  factory,
  forecast,
  readStops,
  readWork,
  stateOf,
  teams,
} from "./workLog";
import "./work.css";

// Orders that a department before is working on, and when they arrive here.
export default function Coming({ title }) {
  const { data } = usePlanningData("/design/work/coming");
  if (!data?.orders?.length) return null;
  const stops = readStops(data.stops);
  const rows = data.orders
    .map((design) => {
      const work = readWork(design, design.from);
      const guess = forecast(work, data.at, stops);
      return { design, work, guess, state: stateOf(work, guess) };
    })
    .sort((a, b) => (a.guess?.to ?? 0) - (b.guess?.to ?? 0));
  const today = dayName(factory(data.at));
  return (
    <section className="ss-panel wk-coming" aria-label={"Coming to " + title}>
      <h2>Coming to {title}</h2>
      <ul>
        {rows.map(({ design, work, guess, state }) => (
          <li key={design.unique_id}>
            <span>
              <b>
                SO {design.saleorder_no} / {design.item_line_no}
              </b>
              <small>
                {design.customer_name}, from {teams[design.from].title}
              </small>
            </span>
            <span>
              <b>
                {work.all
                  ? "Ready to be sent"
                  : guess
                    ? `About ${dayName(guess.to) === today ? "" : dayName(guess.to) + ", "}${clock(guess.to)}`
                    : "Started"}
              </b>
              <small className={state.tone === "bad" ? "d7-bad" : ""}>
                {state.text}
              </small>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
