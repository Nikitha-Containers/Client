import { useEffect, useRef, useState } from "react";

// Drag the rows of a list with the mouse, a finger or the arrow keys. The rows
// stay where they are until the drop, so that a touch is never cut off.
export default function useDrag(keys, onDrop) {
  const list = useRef(null);
  const stop = useRef(null);
  const [drag, setDrag] = useState(null);
  useEffect(() => () => stop.current?.(), []);

  const shift = (key, to) => {
    const rest = keys.filter((k) => k !== key);
    rest.splice(to, 0, key);
    return rest;
  };
  function drop(key, to) {
    if (to !== keys.indexOf(key)) onDrop(shift(key, to), key);
  }
  function start(key, e) {
    if (e.button) return;
    e.preventDefault();
    stop.current?.();
    const y = e.clientY + window.scrollY;
    const rows = new Map(
      [...list.current.querySelectorAll("[data-step]")].map((n) => {
        const r = n.getBoundingClientRect();
        return [n.dataset.step, r.top + r.height / 2 + window.scrollY];
      }),
    );
    const from = keys.indexOf(key);
    const top = rows.get(keys[0]);
    const bottom = rows.get(keys.at(-1));
    let last = { key, dy: 0, to: from };
    setDrag(last);
    const place = (x) => {
      // The row stays between the first and the last one that can move.
      const middle = Math.min(
        Math.max(rows.get(key) + x.clientY + window.scrollY - y, top),
        bottom,
      );
      const dy = middle - rows.get(key);
      const to = keys.filter(
        (k, i) =>
          k !== key &&
          (i < from ? rows.get(k) < middle : rows.get(k) <= middle + 1),
      ).length;
      last = { key, dy, to };
      setDrag(last);
      // Near the edge of the window the page moves along.
      const edge = x.clientY < 90 ? -12 : x.clientY > innerHeight - 90 ? 12 : 0;
      if (edge) window.scrollBy(0, edge);
    };
    const end = (x) => {
      stop.current?.();
      if (x.type === "pointerup") drop(key, last.to);
    };
    const escape = (x) => x.key === "Escape" && stop.current?.();
    stop.current = () => {
      window.removeEventListener("pointermove", place);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      window.removeEventListener("keydown", escape);
      stop.current = null;
      setDrag(null);
    };
    window.addEventListener("pointermove", place);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    window.addEventListener("keydown", escape);
  }
  const mark = drag && shift(drag.key, drag.to);
  return {
    list,
    grip: (key) => ({
      onPointerDown: (e) => start(key, e),
      onKeyDown: (e) => {
        const by = { ArrowUp: -1, ArrowDown: 1 }[e.key];
        const to = keys.indexOf(key) + by;
        if (!by || to < 0 || to >= keys.length) return;
        e.preventDefault();
        drop(key, to);
      },
    }),
    styleOf: (key) =>
      drag?.key === key ? { transform: `translateY(${drag.dy}px)` } : undefined,
    classOf: (key) => {
      if (!drag) return "";
      if (key === drag.key) return "dragged";
      // A line shows where the row will go.
      const at = mark.indexOf(drag.key);
      if (at === keys.indexOf(drag.key)) return "";
      if (mark[at + 1] === key) return "above";
      return at === mark.length - 1 && mark[at - 1] === key ? "below" : "";
    },
  };
}
