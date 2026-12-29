const DAY = 86400000;
const india = (v) => Math.floor((+new Date(v) + 19800000) / DAY);
export const shortDate = (v) =>
  v
    ? new Date(v).toLocaleDateString("en-GB", {
        timeZone: "Asia/Kolkata",
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "–";

// A due date, with how late it is while the work is open.
export default function Due({ value, open = true }) {
  const days = value && open ? india(Date.now()) - india(value) : 0;
  return (
    <>
      {shortDate(value)}
      {days > 0 && (
        <small className="ss-late">
          {days} {days === 1 ? "day" : "days"} late
        </small>
      )}
      {days === 0 && value && open && <small className="ss-wait">Today</small>}
    </>
  );
}
