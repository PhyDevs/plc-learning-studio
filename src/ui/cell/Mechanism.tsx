import { useId } from "react";
import { lessons } from "../../content/cell/systems";
import { clamp, tau } from "../../simulation/cell/physics";
import {
  telemetry,
  type Rig,
  type Station,
} from "../../simulation/cell/systems";
import { fmt } from "./shared";

const amber = "#ffbe72",
  cyan = "#66ece0",
  ink = "#0c1a28",
  steel = "#88a8c4",
  blue = "#3e5e7d",
  paper = "#dbeaf6";
const deg = (angle: number) => (angle * 360) / tau;
function Wheel({
  x,
  y,
  r,
  angle,
  teeth = false,
}: {
  x: number;
  y: number;
  r: number;
  angle: number;
  teeth?: boolean;
}) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${deg(angle)})`}>
      <circle
        r={r}
        fill="#213e57"
        stroke={steel}
        strokeWidth={teeth ? 7 : 3}
        strokeDasharray={
          teeth ? `${(tau * r) / 32} ${(tau * r) / 32}` : undefined
        }
      />
      {[0, 90, 180, 270].map((n) => (
        <path
          key={n}
          d={`M0 0H${r - 3}`}
          transform={`rotate(${n})`}
          stroke={n ? blue : cyan}
          strokeWidth={n ? 4 : 5}
        />
      ))}
      <circle r={r * 0.25} stroke={steel} fill={ink} strokeWidth="2" />
    </g>
  );
}
function Vector({
  x,
  y,
  length,
  vertical = false,
}: {
  x: number;
  y: number;
  length: number;
  vertical?: boolean;
}) {
  if (Math.abs(length) < 1) return null;
  const n = Math.max(9, Math.min(50, Math.abs(length)));
  return (
    <g
      transform={`translate(${x} ${y}) rotate(${vertical ? -90 : 0}) scale(${Math.sign(length)} 1)`}
      fill={amber}
    >
      <path d={`M0 -1.6H${n - 7}v-4l8 5.6 -8 5.6v-4H0Z`} />
    </g>
  );
}
function Carrier({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x="-30" y="-17" width="60" height="43" rx="4" fill="#060f19" />
      <rect
        x="-30"
        y="-20"
        width="60"
        height="40"
        rx="4"
        fill="#b17032"
        stroke={amber}
        strokeWidth="2"
      />
      <rect x="-21" y="-14" width="42" height="26" rx="2" fill={amber} />
      <path
        d="M-12 -7v12m7 -12v12m10 -12v12m7 -12v12"
        stroke="#7d5027"
        strokeWidth="3"
      />
    </g>
  );
}
function Rail({ y }: { y: number }) {
  return (
    <g>
      <path d={`M98 ${y}h412`} stroke="#324960" strokeWidth="12" />
      <path d={`M98 ${y - 4}h412`} stroke="#88adc7" strokeWidth="2" />
      <path
        d={`M100 ${y + 1}h408`}
        stroke={ink}
        strokeWidth="4"
        strokeDasharray="4 20"
      />
    </g>
  );
}

export function Mechanism({
  centered = false,
  rig: p,
  station: s,
}: {
  rig: Rig;
  station: Station;
  centered?: boolean;
}) {
  const id = useId();
  const t = telemetry(s, p);
  const a = s.motor,
    kind = p.system;
  const desc = lessons[kind];
  const feedback =
    p.technology === "induction" || p.technology === "stepper"
      ? "Monitor"
      : "Encoder";
  const x = (m: number) =>
    clamp(centered ? 303 + 336 * m : 149 + 670 * m, 116, 490);
  const y = (m: number) =>
    clamp(centered ? 143 - 115 * m : 196 - 246 * m, 78, 207);
  const load = x(s.load.x),
    target = x(a.reference.x);
  const rotation = t.motorPosition / p.ratio;
  const forceLength = ((s.force * t.scale) / p.torqueLimit) * 65;
  const isConveyor = kind === "conveyor";
  const drumR = clamp(21 + p.diameter * 80, 20, 34);
  const upper = 164 - drumR;
  // Each number terminates on the part it describes, including moving parts.
  const targets: Record<typeof p.system, [number, number][]> = {
    screw: [
      [114, 139],
      [load, 139],
      [load + 16, 96],
    ],
    belt: [
      [130, 164],
      [303, upper],
      [load, upper - 22],
    ],
    rack: [
      [253, 166],
      [346, 131],
      [load, 89],
    ],
    lift: [
      [168, 83],
      [326, 71],
      [326, y(s.load.x)],
    ],
    table: [
      [296, 134],
      [224, 173],
      [355, 99],
    ],
    conveyor: [
      [130, 164],
      [302, upper],
      [load, upper - 30],
    ],
    linear: [
      [141, 141],
      [load, 110],
      [load + 30, 94],
    ],
  };
  return (
    <svg
      className="ms-drawing"
      viewBox="0 0 540 283"
      role="img"
      aria-label={
        desc.title +
        " · " +
        desc.parts.join(", ") +
        ". Cyan demand and amber load."
      }
    >
      <defs>
        <pattern id={id} width="20" height="20" patternUnits="userSpaceOnUse">
          <path d="M20 0H0V20" fill="none" stroke="#162b40" />
        </pattern>
      </defs>
      <rect width="540" height="283" rx="8" fill={ink} />
      <rect width="540" height="283" rx="8" fill={`url(#${id})`} />
      <g fontSize="13" fill={paper} fontWeight="600">
        <path d="M86 25h34m87 0h32" stroke={cyan} strokeWidth="2" />
        <path d="M114 20l7 5 -7 5m118 -10l7 5 -7 5" fill={cyan} />
        <rect x="14" y="12" width="74" height="26" rx="4" fill="#24425b" />
        <text x="51" y="30" textAnchor="middle">
          PLC
        </text>
        <rect x="121" y="12" width="87" height="26" rx="4" fill="#16616c" />
        <text x="164" y="30" textAnchor="middle">
          {p.technology === "induction"
            ? "VFD"
            : p.technology === "stepper"
              ? "Pulses"
              : "Servo"}
        </text>
        <text x="246" y="30" fill={cyan}>
          {p.technology === "linear" ? "Thrust" : "Motor"} · {fmt(a.torque, 2)}{" "}
          {p.technology === "linear" ? "N" : "N·m"}
        </text>
        <text x="522" y="30" textAnchor="end" fill={amber}>
          {p.rotary ? "θ" : "x"} = {fmt(s.load.x, 4)} {p.rotary ? "rad" : "m"}
        </text>
      </g>
      {kind !== "linear" && (
        <g>
          <rect
            x="12"
            y="96"
            width="68"
            height="83"
            rx="9"
            stroke={steel}
            fill="#233e56"
          />
          <path
            d="M21 105h50M21 169h50"
            stroke={steel}
            strokeWidth="6"
            strokeDasharray="4 3"
          />
          <Wheel x={46} y={137} r={23} angle={t.motorPosition} />
          <path d="M80 137h20" stroke={steel} strokeWidth="9" />
          <text x="46" y="80" textAnchor="middle" fill={cyan} fontSize="13">
            Rotor
          </text>
          <text x="46" y="200" textAnchor="middle" fill={steel} fontSize="13">
            {p.ratio === 1 ? "1 ∶ 1" : p.ratio + " ∶ 1"}
          </text>
        </g>
      )}
      {kind === "screw" && (
        <g>
          <Rail y={95} />
          <Rail y={185} />
          <rect x="98" y="124" width="415" height="28" fill="#4a6982" rx="6" />
          <path
            d="M100 138h411"
            stroke="#bed1dc"
            strokeWidth="24"
            strokeDasharray="5 7"
            strokeDashoffset={(-12 * rotation) / tau}
          />
          <path d="M100 130h410" stroke="#fff" opacity=".28" strokeWidth="4" />
          <rect
            x={load - 26}
            y="86"
            width="52"
            height="108"
            rx="5"
            fill="#ad7239"
            stroke={amber}
          />
          <rect
            x={load - 32}
            y="116"
            width="64"
            height="44"
            rx="6"
            fill={amber}
          />
          <path d={`M${load - 20} 126h40v24h-40z`} fill="#774117" />
          <path
            d={`M${load - 17} 138h36`}
            stroke={paper}
            strokeDasharray="4 4"
            strokeWidth="18"
            strokeDashoffset={(-8 * rotation) / tau}
          />
          <Vector x={load} y={76} length={forceLength} />
        </g>
      )}
      {(kind === "belt" || isConveyor) && (
        <g>
          <path
            d={`M130 ${upper}h348a${drumR} ${drumR} 0 1 1 0 ${drumR * 2}H130a${drumR} ${drumR} 0 1 1 0 -${drumR * 2}`}
            stroke={isConveyor ? "#657488" : "#238f96"}
            strokeWidth={isConveyor ? 14 : 7}
            fill="#102336"
          />
          <path
            d={`M130 ${upper}h348m0 ${drumR * 2}h-348`}
            stroke="#b3c9d9"
            strokeWidth={isConveyor ? 11 : 6}
            strokeDasharray={isConveyor ? "3 15" : "5 5"}
            strokeDashoffset={-s.load.x * (centered ? 336 : 670)}
          />
          {[130, 478].map((px) => (
            <Wheel
              key={px}
              x={px}
              y={164}
              r={drumR - 3}
              angle={rotation}
              teeth={!isConveyor}
            />
          ))}
          {isConveyor ? (
            <g>
              <rect
                x={load - 32}
                y={upper - 54}
                width="64"
                height="46"
                fill="#cca565"
                stroke={amber}
                strokeWidth="2"
                rx="3"
              />
              <path
                d={`M${load - 5} ${upper - 54}v46`}
                stroke="#f4d495"
                strokeWidth="11"
              />
              <path
                d={`M${load + 6} ${upper - 28}h17`}
                strokeWidth="13"
                stroke="#52391c"
                strokeDasharray="2 2 4 2"
              />
            </g>
          ) : (
            <>
              <Rail y={93} />
              <Carrier x={load} y={upper - 22} />
            </>
          )}
          <Vector x={load} y={upper - 64} length={forceLength} />
        </g>
      )}
      {kind === "rack" && (
        <g>
          <clipPath id={id + "rack"}>
            <rect x="94" y="55" width="421" height="146" />
          </clipPath>
          <g clipPath={`url(#${id}rack)`}>
            <rect x="93" y="108" width="422" height="24" fill="#4b6c82" />
            <path
              d="M90 134h440"
              stroke="#b4cfe0"
              strokeWidth="12"
              strokeDasharray="6 6"
              strokeDashoffset={-s.load.x * (centered ? 336 : 670)}
            />
            <Carrier x={load} y={87} />
            <Wheel x={253} y={166} r={28} angle={rotation} teeth />
            <path d="M90 167h125" stroke="#496a87" strokeWidth="9" />
          </g>
          <Vector x={load} y={56} length={forceLength} />
          <text x="302" y="178" fontSize="13" fill={paper}>
            Gap · {fmt(p.backlash * 1000)} mm
          </text>
        </g>
      )}
      {kind === "lift" && (
        <g>
          <path
            d="M90 137h70V81h135"
            fill="none"
            stroke={blue}
            strokeWidth="10"
          />
          <Wheel x={168} y={82} r={26} angle={-rotation} />
          <Wheel x={305} y={78} r={21} angle={-rotation} />
          <path
            d={`M168 56H305Q326 56 326 78V${y(s.load.x)}`}
            fill="none"
            stroke={paper}
            strokeWidth="4"
          />
          <path d="M274 70v143M377 70v143" stroke={steel} strokeWidth="7" />
          <Carrier x={326} y={y(s.load.x)} />
          <rect
            x="140"
            y={s.brakeMs ? 106 : 119}
            width="56"
            height="10"
            rx="2"
            fill={s.brakeMs ? "#fc8c76" : cyan}
          />
          <text x="104" y="173" fontSize="14" fill={paper}>
            {s.brakeMs < 0
              ? "Brake held"
              : s.brakeMs > 0
                ? s.brakeMs + " ms left"
                : "Brake open"}
          </text>
          <text x="104" y="194" fontSize="13" fill={steel}>
            {fmt(p.load, 1)} kg · ↑ +x
          </text>
          <Vector x={400} y={y(s.load.x)} length={forceLength} vertical />
          <Vector
            x={449}
            y={y(s.load.x)}
            length={((-p.gravity * p.load * t.scale) / p.torqueLimit) * 65}
            vertical
          />
          <text x="395" y="60" fill={amber} fontSize="13">
            F
          </text>
          <text x="437" y="60" fontSize="13" fill={amber}>
            mg
          </text>
          <path
            d={`M267 ${y(a.reference.x)}h117`}
            stroke={cyan}
            strokeWidth="3"
            strokeDasharray="5 3"
          />
        </g>
      )}
      {kind === "table" && (
        <g>
          <path d="M95 137h116" stroke={blue} strokeWidth="15" />
          <circle
            cx="296"
            cy="135"
            r="85"
            fill="#152e45"
            stroke={steel}
            strokeWidth="3"
          />
          <g transform={`translate(296 135) rotate(${-deg(s.load.x)})`}>
            {Array.from({ length: 8 }, (_, i) => (
              <g key={i} transform={`rotate(${45 * i})`}>
                <rect
                  x="48"
                  y="-11"
                  width="28"
                  height="22"
                  rx="4"
                  fill={i ? blue : amber}
                  stroke={steel}
                />
                <circle cx="62" r="5" fill={ink} />
              </g>
            ))}
            <path d="M0 0H83" stroke={amber} strokeWidth="4" />
            <circle r="26" fill={blue} stroke={steel} strokeWidth="3" />
            <circle r="6" fill={ink} />
          </g>
          <path
            d="M296 135h93"
            transform={`rotate(${-deg(a.reference.x)} 296 135)`}
            stroke={cyan}
            strokeDasharray="5 3"
            strokeWidth="3"
          />
          <text x="406" y="129" fontSize="13" fill={steel}>
            r = 0.1 m
          </text>
          <text x="406" y="153" fontSize="13" fill={amber}>
            {fmt(s.force, 3)} N·m
          </text>
          <Vector x={296} y={93} length={-forceLength} />
        </g>
      )}
      {kind === "linear" && (
        <g>
          <Rail y={178} />
          <rect x="99" y="128" width="407" height="32" fill="#485d75" />
          {Array.from({ length: 18 }, (_, i) => (
            <g key={i} transform={`translate(${102 + i * 22} 131)`}>
              <rect
                width="20"
                height="25"
                fill={i % 2 ? "#31679b" : "#ae535c"}
              />
              <text
                x="10"
                y="17"
                fontSize="12"
                textAnchor="middle"
                fill={paper}
              >
                {i % 2 ? "S" : "N"}
              </text>
            </g>
          ))}
          <rect
            x={load - 41}
            y="93"
            width="82"
            height="31"
            rx="3"
            stroke={amber}
            fill="#66351b"
          />
          <path
            d={`M${load - 37} 109h74`}
            stroke={amber}
            strokeWidth="22"
            strokeDasharray="3 4"
          />
          <Vector x={load} y={80} length={forceLength} />
          <text x="25" y="117" fill={amber} fontSize="14">
            Coils
          </text>
          <text x="25" y="149" fill={paper} fontSize="14">
            Poles
          </text>
        </g>
      )}
      {!p.rotary && kind !== "lift" && (
        <>
          <path
            d={`M${target} 64v145`}
            stroke={cyan}
            strokeWidth="2.5"
            strokeDasharray="5 4"
          />
          <path d={`M${load - 6} 213h12l-6-9z`} fill={amber} />
          <path d="M149 215H484" stroke={steel} />
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <path key={i} d={`M${149 + 67 * i} 215v6`} stroke={steel} />
          ))}
        </>
      )}
      {targets[kind].map(([px, py], i) => {
        const dx = i === 0 ? -15 : i === 1 ? 20 : 18,
          dy = i === 2 ? -24 : 24;
        return (
          <g key={i} transform={`translate(${px} ${py})`}>
            <path d={`M0 0l${dx} ${dy}`} stroke={paper} strokeWidth="1.5" />
            <circle cx={dx} cy={dy} r="10" stroke={cyan} fill="#122d42" />
            <text
              x={dx}
              y={dy + 4}
              textAnchor="middle"
              fill={cyan}
              fontWeight="bold"
              fontSize="12"
            >
              {i + 1}
            </text>
          </g>
        );
      })}
      <g fontSize="13" fill={paper}>
        <rect y="231" width="540" height="52" fill="#11253a" />
        {desc.parts.map((part, i) => (
          <text key={part} x={i * 176 + 14} y="249">
            <tspan fill={cyan}>0{i + 1} </tspan>
            {part}
          </text>
        ))}
        <text x="14" y="271" fill={steel}>
          {feedback} ·{" "}
          {a.homed
            ? fmt(a.measured, 5) + (p.rotary ? " rad" : " m")
            : "unreferenced"}
        </text>
        <text x="521" y="271" fill={amber} textAnchor="end">
          v · {fmt(s.load.v, 4)} {p.rotary ? "rad/s" : "m/s"}
        </text>
      </g>
    </svg>
  );
}
