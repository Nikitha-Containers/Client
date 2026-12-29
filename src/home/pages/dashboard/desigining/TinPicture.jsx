import { labelOf, sizeOf } from "../planning/tinShape";

const gold = { paper: "#E3B64B", edge: "#C6932A", ink: "#5A3E08" };
const blank = { paper: "#FFFFFF", edge: "#93A7B8", ink: "#54687C" };
// Not the customer's artwork: each customer keeps one of these colours.
const looks = [
  { paper: "#7A1424", edge: "#E3B64B", ink: "#F7DE9A" },
  { paper: "#F4EDE0", edge: "#C2512E", ink: "#8F3216" },
  { paper: "#4B1D52", edge: "#E3B64B", ink: "#F7DE9A" },
  { paper: "#0F5A54", edge: "#E3B64B", ink: "#FBEBC0" },
  { paper: "#B7372B", edge: "#F6E3B4", ink: "#FFF3D2" },
  { paper: "#1D4E7E", edge: "#E3B64B", ink: "#FBEBC0" },
];
const pick = (name = "") =>
  looks[[...name].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % looks.length];

// A small tin in the order's own proportions. Dashed while it has no artwork.
export default function TinPicture({ item, shape, customer, artwork }) {
  const size = sizeOf(item || "", shape || "");
  const k = Math.min(152 / size.w, 98 / size.h);
  const w = Math.max(44, size.w * k),
    h = Math.max(26, size.h * k);
  const ry = Math.max(4, Math.min(15, w * (size.round || size.oval ? 0.1 : 0.035)));
  const none = artwork === "none" || artwork === "missing";
  const { paper, edge, ink } =
    artwork === "plain" ? gold : none ? blank : pick(customer);
  const x = 90 - w / 2,
    y = 128 - h,
    r = w / 2;
  const lines = artwork === "ready" ? labelOf(customer).slice(0, 3) : [];
  const longest = Math.max(1, ...lines.map((l) => l.length));
  const font = Math.min(14, (w - 12) / (longest * 0.68), (h - 22) / lines.length);
  const middle = y + ry / 2 + 5 + (h - 14) / 2;
  return (
    <svg viewBox="0 0 180 150" aria-hidden="true">
      <ellipse cx="90" cy="134" rx={r + 3} ry="7" fill="#10273D" opacity="0.13" />
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        fill={paper}
        stroke={edge}
        strokeWidth="1.5"
        strokeDasharray={none ? "5 4" : undefined}
      />
      <ellipse cx="90" cy="128" rx={r} ry={ry} fill={paper} />
      <rect x={x} y={y + h - 9} width={w} height="4" fill={edge} />
      <rect x={x - 3} y={y - 4} width={w + 6} height="13" fill={edge} />
      <ellipse cx="90" cy={y} rx={r + 3} ry={ry} fill={edge} />
      <ellipse
        cx="90"
        cy={y - 4}
        rx={r}
        ry={ry}
        fill={paper}
        stroke={edge}
        strokeWidth="2"
      />
      {font >= 5 &&
        lines.map((l, i) => (
          <text
            key={i}
            x="90"
            y={middle + (i - (lines.length - 1) / 2) * font * 1.12 + font * 0.35}
            textAnchor="middle"
            fontFamily="Inter, Arial, sans-serif"
            fontSize={font}
            fontWeight="800"
            fill={ink}
          >
            {l}
          </text>
        ))}
    </svg>
  );
}
