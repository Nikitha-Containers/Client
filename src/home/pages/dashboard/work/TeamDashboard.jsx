import { useState } from "react";
import OrderList from "../OrderList";
import MachineDay from "./MachineDay";
import { teams } from "./workLog";
import "./work.css";

// The work of the machines first. The list has every order of the department.
export default function TeamDashboard({ team, editor, children }) {
  const { title } = teams[team];
  const store = team + "-view";
  const [view, setView] = useState(
    () => sessionStorage.getItem(store) || "machine",
  );
  const tabs = (
    <div className="wk-tabs" role="group" aria-label="View">
      {[
        ["machine", "Machines today"],
        ["orders", "All orders"],
      ].map(([v, label]) => (
        <button
          key={v}
          type="button"
          aria-pressed={view === v}
          onClick={() => {
            sessionStorage.setItem(store, v);
            setView(v);
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );
  if (view === "orders")
    return (
      <OrderList title={title} editor={editor} tabs={tabs}>
        {children}
      </OrderList>
    );
  return (
    <div className="ss-page d7">
      <div className="wk-top">
        <h1>{title}</h1>
        {tabs}
      </div>
      <MachineDay team={team} />
      {children}
    </div>
  );
}
