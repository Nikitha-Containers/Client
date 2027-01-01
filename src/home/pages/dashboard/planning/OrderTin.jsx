import { useEffect, useRef, useState } from "react";
import { Button } from "@mui/material";
import { mountTin, sizeOf } from "./tin3d";
import "./orderTin.css";

// Time for the full run from Designing to Dispatch, the pause on the finished
// tins, and the return to the current department. In milliseconds.
const TOUR = 13000;
const PAUSE = 1200;
const RETURN = 2200;
// Windows can turn animations off, and remote desktop often does. Then nothing
// plays by itself, but the Play button still works.
const quiet = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
// Every order uses this one design. Only the customer name, shape and size change.
const standard = {
  coat: "#c9a24a",
  inside: "#c9a24a",
  inks: ["#0b6fae", "#b3202c", "#14202c"],
};
// The first four departments prepare the job, so the view rests on their step.
// From Coating on, it rests halfway: that work is still being done.
const rest = (i) => (i < 0 ? 8 : i < 4 ? i : i - 0.5);
const stepAt = (p) => (p <= 3 ? Math.round(p) : Math.ceil(p - 0.001));

export default function OrderTin({ line, steps, closed, onFail }) {
  const canvas = useRef(null);
  const tin = useRef(null);
  const last = useRef(null);
  const [picked, setPicked] = useState(null);
  const [moving, setMoving] = useState(null);
  const [news, setNews] = useState("");
  const [touring, setTouring] = useState(true);
  const tour = useRef(true);
  const pause = useRef(0);
  const size = sizeOf(line.item_description || "", line.shape_of_tin || "");

  const firstOpen = steps.findIndex((s) => !s.done);
  const now = rest(firstOpen);
  const active = firstOpen < 0 ? 8 : firstOpen;
  const label = line.customer_name || "";
  const key = JSON.stringify([size, label]);
  const target = useRef(now);
  target.current = picked == null ? now : picked;

  const endTour = () => {
    clearTimeout(pause.current);
    tour.current = false;
    setTouring(false);
  };
  // Play every department once, then come back to where the order really is.
  const startTour = (asked) => {
    clearTimeout(pause.current);
    if (quiet() && !asked) {
      endTour();
      tin.current?.go(target.current, true);
      return;
    }
    tour.current = true;
    setTouring(true);
    tin.current?.go(0, true);
    tin.current?.go(8, false, TOUR);
  };

  // Build the scene. If the size changes later, continue from the same place.
  useEffect(() => {
    let scene;
    try {
      scene = mountTin(canvas.current, {
        ...standard,
        size,
        label,
        onMove: (p) => {
          last.current = p;
          setMoving(p === target.current && !tour.current ? null : stepAt(p));
          if (p === 8 && tour.current) {
            clearTimeout(pause.current);
            pause.current = setTimeout(() => {
              endTour();
              if (target.current === 8) setMoving(null);
              else tin.current?.go(target.current, false, RETURN);
            }, PAUSE);
          }
        },
        onLost: onFail,
      });
    } catch {
      onFail();
      return;
    }
    tin.current = scene;
    scene.go(last.current ?? 0, true);
    const timer = setTimeout(
      () => (tour.current ? startTour() : scene.go(target.current)),
      500,
    );
    return () => {
      clearTimeout(timer);
      clearTimeout(pause.current);
      tin.current = null;
      scene.dispose();
    };
  }, [key]);

  // A department saved its work: leave any older step and follow the order.
  const before = useRef({ now, active });
  useEffect(() => {
    const old = before.current;
    if (old.now === now) return;
    before.current = { now, active };
    setPicked(null);
    target.current = now;
    // The full run ends at the new department by itself.
    if (!tour.current) tin.current?.go(now);
    setNews(
      now > old.now
        ? firstOpen < 0
          ? "Dispatch is completed. This line is finished."
          : steps[active - 1].name +
            " is completed. Now in " +
            steps[active].name +
            "."
        : "This line moved back to " + steps[active].name + ".",
    );
  }, [now]);
  useEffect(() => {
    if (!news) return;
    const timer = setTimeout(() => setNews(""), 12000);
    return () => clearTimeout(timer);
  }, [news]);

  const go = (i) => {
    const next = i === active ? null : i;
    endTour();
    setPicked(next);
    target.current = next == null ? now : i;
    tin.current?.go(target.current);
  };
  const replay = () => {
    setPicked(null);
    target.current = now;
    startTour(true);
  };
  const lit = moving ?? picked ?? active;
  const at = touring ? lit : (picked ?? active);
  const shown = steps[at];
  const hints = [
    "Standard design, not the customer's artwork.",
    quiet()
      ? "Animations are off in Windows. Press Play to see the process."
      : "",
    size.guess
      ? "The tin size is not in the item name, so the shape is approximate."
      : "",
  ].filter(Boolean);

  return (
    <div className="ot no-print">
      <div className="ot-view">
        <div className="ot-scene">
          {/* A released 3D canvas cannot be used again, so each size gets a new one. */}
          <canvas
            key={key}
            ref={canvas}
            role="img"
            aria-label={
              "3D view of the tin at " + shown.name + ". " + shown.status
            }
          />
          <span className="ot-tag">
            {touring
              ? "Showing the full process"
              : picked != null
                ? "Showing " + shown.name
                : firstOpen < 0
                  ? "Order line finished"
                  : (closed ? "Stopped at " : "Now in ") + shown.name}
          </span>
          {hints.length > 0 && <p>{hints.join(" ")}</p>}
        </div>
        <div className="ot-info">
          <p className="ss-muted">
            Department {at + 1} of {steps.length}
          </p>
          <h3>{shown.name}</h3>
          <p
            className={
              "ot-status" + (shown.done ? " done" : closed ? " stopped" : "")
            }
          >
            {shown.status}
          </p>
          <dl className={touring ? "ot-hold" : ""}>
            {steps[picked ?? active].facts.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <p className="ot-news" role="status">
            {news}
          </p>
          <div className="ss-buttons">
            {touring ? (
              <Button variant="outlined" onClick={() => go(active)}>
                Skip to current
              </Button>
            ) : (
              <Button variant="outlined" onClick={replay}>
                {quiet() ? "Play" : "Play again"}
              </Button>
            )}
            {picked != null && (
              <Button variant="outlined" onClick={() => go(active)}>
                Go to current
              </Button>
            )}
          </div>
        </div>
      </div>
      <div className="ot-steps" role="group" aria-label="Departments">
        {steps.map((s, i) => (
          <button
            key={s.name}
            type="button"
            className={s.done ? "done" : s.current ? "now" : ""}
            aria-pressed={lit === i}
            onClick={() => go(i)}
          >
            {s.name}
            <span>
              {s.done
                ? "Done"
                : s.current
                  ? "Now"
                  : closed
                    ? "Stopped"
                    : "Waiting"}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
