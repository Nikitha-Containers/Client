import ListAlt from "@mui/icons-material/ListAlt";
import PrecisionManufacturingOutlined from "@mui/icons-material/PrecisionManufacturingOutlined";
import Schedule from "@mui/icons-material/Schedule";
import { useMediaQuery } from "@mui/material";
import MachineStops from "./MachineStops";
import "./machineCalendar.css";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { usePlanningData } from "../../../../API/usePlanningData";
import FullCalendar from "@fullcalendar/react";
import resourceTimelinePlugin from "@fullcalendar/resource-timeline";
import interactionPlugin from "@fullcalendar/interaction";
import dayjs from "dayjs";
import server from "../../../../server/server";

const MACHINE_COLOR_PALETTE = [
  "#0ea5e9",
  "#f97316",
  "#ef4444",
  "#6366f1",
  "#10b981",
  "#a855f7",
  "#f59e0b",
  "#14b8a6",
  "#ec4899",
  "#84cc16",
];

const MACHINE_TYPE_ORDER = ["coating", "printing", "varnish"];

const PLAN_SECTIONS = [
  { key: "coating_machine_plan", label: "Coating" },
  { key: "printing_machine_plan", label: "Printing" },
  { key: "varnish_machine_plan", label: "Varnish" },
];

const buildMachineStructures = (apiData = []) => {
  const groupMap = {};
  apiData.forEach(({ machine_name, machine_type }) => {
    const type = machine_type?.toLowerCase() || "other";
    if (!groupMap[type]) groupMap[type] = [];
    groupMap[type].push(machine_name);
  });

  const machineColors = {};
  let colorIdx = 0;
  const orderedTypes = [
    ...MACHINE_TYPE_ORDER.filter((t) => groupMap[t]),
    ...Object.keys(groupMap).filter((t) => !MACHINE_TYPE_ORDER.includes(t)),
  ];

  const machineList = orderedTypes.map((type) => {
    const machines = groupMap[type] || [];
    const children = machines.map((machineName) => {
      const color =
        MACHINE_COLOR_PALETTE[colorIdx % MACHINE_COLOR_PALETTE.length];
      colorIdx++;
      machineColors[machineName] = color;
      return {
        id: machineName,
        title: machineName,
        eventColor: color,
        labelColor: color,
      };
    });

    return {
      id: type,
      title:
        `${type.charAt(0).toUpperCase() + type.slice(1)} Machines`.toUpperCase(),
      children,
    };
  });

  return { machineList, machineColors };
};

const useDynamicMachines = () => {
  const [machineList, setMachineList] = useState([]);
  const [machineColors, setMachineColors] = useState({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchMachines = async () => {
      try {
        const res = await server.get("/machine/all");
        const data = res.data.data || [];
        const { machineList: list, machineColors: colors } =
          buildMachineStructures(data);
        setMachineList(list);
        setMachineColors(colors);
      } catch (err) {
        console.error("Failed to fetch machines for calendar", err);
      } finally {
        setLoading(false);
      }
    };
    fetchMachines();
  }, []);

  return { machineList, machineColors, loading };
};

// Shifts of a week, month or year.
function LongView({ children }) {
  const [range, setRange] = useState(null);
  const datesSet = React.useCallback(({ start, end }) => {
    setRange(
      "/design/calendar?from=" +
        dayjs(start).format("YYYY-MM-DD") +
        "&to=" +
        dayjs(end).format("YYYY-MM-DD"),
    );
  }, []);
  const calendar = usePlanningData(range);
  const designs = calendar.data?.designs;
  const calRef = useRef(null);
  const narrow = useMediaQuery("(max-width:800px)");
  const [tip, setTip] = useState(null);

  const { machineList, machineColors, loading } = useDynamicMachines();

  const events = useMemo(() => {
    if (!designs?.length) return [];

    return designs.flatMap((d) => {
      if (d.planning_status !== 2) return [];

      return PLAN_SECTIONS.flatMap(({ key, label }) => {
        const bookings = d?.planning_work_details?.[key]?.bookings;
        if (!bookings?.length) return [];

        return bookings.map((b, i) => ({
          id: `${d.unique_id}-${label}-${b.component}-${b.process}-${i}`,
          resourceId: b.machine,
          title: d.saleorder_no,
          start: b.shift_from_dt ?? null,
          end: b.shift_to_dt ?? null,
          color: machineColors[b.machine] || "#64748b",
          extendedProps: {
            customer: d.customer_name,
            process: label,
            component: b.component,
            soNumber: d.saleorder_no,
            machine: b.machine,
          },
        }));
      });
    });
  }, [designs, machineColors]);

  const stats = calendar.data?.stats ?? {
    orders: "–",
    machines: "–",
    shifts: "–",
  };

  const onEventEnter = (info) => {
    const { customer, process, component, soNumber, machine } =
      info.event.extendedProps;
    const rect = info.el.getBoundingClientRect();
    setTip({
      soNumber,
      customer,
      process,
      component,
      machine,
      color: machineColors[machine] || "#64748b",
      from: dayjs(info.event.start).format("DD MMM YYYY  HH:mm"),
      to: info.event.end
        ? dayjs(info.event.end).format("DD MMM YYYY  HH:mm")
        : "—",
      x: rect.left + rect.width / 2,
      y: rect.top + window.scrollY,
    });
  };

  const onEventLeave = () => setTip(null);

  const onResourceLabel = (info) => {
    const color = info.resource.extendedProps?.labelColor;
    if (color) info.el.style.color = color;
  };

  return (
    <>
      <div className="mc-root">
        {/* Header */}
        <div className="mc-header">
          {children}
          <div className="mc-legend">
            {Object.entries(machineColors).map(([name, color]) => (
              <span key={name} className="mc-legend-pill">
                <span className="mc-legend-dot" style={{ background: color }} />
                {name}
              </span>
            ))}
          </div>
        </div>

        {/* Stats */}
        <div className="mc-stats">
          {[
            {
              icon: <ListAlt />,
              bg: "#eff6ff",
              num: stats.orders,
              lbl: "Active orders",
            },
            {
              icon: <PrecisionManufacturingOutlined />,
              bg: "#fff7ed",
              num: stats.machines,
              lbl: "Machines in use",
            },
            {
              icon: <Schedule />,
              bg: "#f0fdf4",
              num: stats.shifts,
              lbl: "Planned shifts",
            },
          ].map(({ icon, bg, num, lbl }) => (
            <div key={lbl} className="mc-stat">
              <div className="mc-stat-icon" style={{ background: bg }}>
                {icon}
              </div>
              <div>
                <p className="mc-stat-num">{num}</p>
                <p className="mc-stat-lbl">{lbl}</p>
              </div>
            </div>
          ))}
        </div>

        {calendar.error && (
          <div role="alert">
            Could not load shifts.{" "}
            <button onClick={calendar.retry}>Retry</button>
          </div>
        )}
        {calendar.loading && <span role="status">Loading shifts…</span>}
        {/* Calendar */}
        {loading ? (
          <div className="mc-skeleton">
            <div className="mc-spinner" />
            Loading machine resources…
          </div>
        ) : (
          <div className="mc-cal-shell">
            <FullCalendar
              ref={calRef}
              datesSet={datesSet}
              plugins={[resourceTimelinePlugin, interactionPlugin]}
              schedulerLicenseKey="GPL-My-Project-Is-Open-Source"
              initialView="resourceTimelineMonth"
              views={{
                resourceTimelineDay: { buttonText: "Day" },
                resourceTimelineWeek: { buttonText: "Week" },
                resourceTimelineMonth: { buttonText: "Month" },
                resourceTimelineYear: { buttonText: "Year" },
              }}
              headerToolbar={{
                left: "prev,next today",
                center: "title",
                right:
                  "resourceTimelineDay,resourceTimelineWeek,resourceTimelineMonth,resourceTimelineYear",
              }}
              nowIndicator={true}
              resources={machineList}
              events={events}
              height="auto"
              resourceAreaWidth={narrow ? 125 : 200}
              slotMinWidth={46}
              resourceLabelDidMount={onResourceLabel}
              eventMouseEnter={onEventEnter}
              eventMouseLeave={onEventLeave}
            />
          </div>
        )}
      </div>

      {/* Tooltip */}
      {tip && (
        <div className="mc-tip" style={{ left: tip.x, top: tip.y }}>
          <div className="mc-tip-head">
            <span className="mc-tip-dot" style={{ background: tip.color }} />
            <span className="mc-tip-so">{tip.soNumber}</span>
          </div>
          {[
            { k: "Customer", v: tip.customer, hi: true },
            { k: "Process", v: tip.process, hi: false },
            { k: "Component", v: tip.component, hi: false },
            { k: "Machine", v: tip.machine, hi: false },
            { k: "From", v: tip.from, hi: false },
            { k: "To", v: tip.to, hi: false },
          ].map(({ k, v, hi }) => (
            <div key={k} className="mc-tip-row">
              <span className="mc-tip-k">{k}</span>
              <span className={`mc-tip-v${hi ? " hi" : ""}`}>{v}</span>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

export default function MachineCalendar() {
  const [long, setLong] = useState(false);
  const Page = long ? LongView : MachineStops;
  return (
    <Page>
      <header className="d7-head pb-title">
        <h1>Machine calendar</h1>
        <div className="pb-per">
          <span role="group" aria-label="View">
            {[
              ["Day and stops", false],
              ["Month view", true],
            ].map(([name, value]) => (
              <button
                key={name}
                type="button"
                aria-pressed={long === value}
                onClick={() => setLong(value)}
              >
                {name}
              </button>
            ))}
          </span>
        </div>
      </header>
    </Page>
  );
}
