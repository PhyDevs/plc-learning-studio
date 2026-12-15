import { useId, useRef, useState, type ReactNode } from "react";
import { Maximize, Minus, Plus } from "lucide-react";
import { hardware, type Device } from "../../content/cell/hardware";
import { clamp } from "../../simulation/cell/physics";
import { image, type Plant, type Settings } from "../../simulation/cell/plant";
import type { Outputs } from "../../simulation/cell/io";

const cyan = "#5ce5da",
  amber = "#ffbe67",
  red = "#ff827e";
function Belt({
  uid,
  x,
  y,
  width,
  distance,
}: {
  uid: string;
  x: number;
  y: number;
  width: number;
  distance: number;
}) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect
        x="-3"
        y="-35"
        width={width + 6}
        height="76"
        rx="9"
        fill="#060f1b"
      />
      <rect
        y="-35"
        width={width}
        height="70"
        rx="7"
        fill={`url(#${uid}-rail)`}
      />
      <rect y="-29" width={width} height="58" fill="#283e54" />
      <path
        d={`M0 0h${width}`}
        stroke="#3a526a"
        strokeWidth="54"
        strokeDasharray="3 15"
        strokeDashoffset={-distance * 310}
      />
      {[12, width - 12].map((tx) => (
        <g key={tx}>
          <rect
            x={tx - 8}
            y="-30"
            width="16"
            height="60"
            rx="4"
            fill={`url(#${uid}-roller)`}
          />
          {[-32, 32].map((ty) => (
            <circle key={ty} cx={tx} cy={ty} r="2" fill="#1c2b43" />
          ))}
        </g>
      ))}
      {[0, 1, 2].map((n) => (
        <path
          key={n}
          d={`M${width / 2 + n * 15 - 21} -9l8 9 -8 9`}
          fill="none"
          stroke="#90b1c9"
          strokeWidth="3"
        />
      ))}
    </g>
  );
}
const lamp = (on: boolean, fault = false) =>
  fault ? red : on ? cyan : "#53667d";
function Marker({
  x,
  y,
  on,
  fault = false,
}: {
  x: number;
  y: number;
  on: boolean;
  fault?: boolean;
}) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path
        d="M0 -34V34"
        stroke={lamp(on, fault)}
        strokeWidth="2"
        strokeDasharray="4 3"
      />
      {[-37, 37].map((c) => (
        <g key={c}>
          <rect
            x="-11"
            y={c - 8}
            width="22"
            height="16"
            rx="3"
            fill="#16293a"
            stroke="#819bb3"
          />
          <circle cy={c} r="4" fill={lamp(on, fault)} />
        </g>
      ))}
    </g>
  );
}
interface Props {
  plant: Plant;
  settings: Settings;
  q: Outputs;
  device: Device;
  select: (d: Device) => void;
}
export function Scene({ plant: s, settings: p, q, device, select }: Props) {
  const uid = useId();
  const [view, setView] = useState({ x: 0, y: 0, k: 1 });
  const drag = useRef<{ x: number; y: number; id?: Device } | null>(null);
  const zoom = (factor: number) =>
    setView((v) => {
      const k = clamp(v.k * factor, 1, 3);
      return {
        k,
        x: clamp(v.x, -450 * (k - 1), 450 * (k - 1)),
        y: clamp(v.y, -220 * (k - 1), 220 * (k - 1)),
      };
    });
  const w = s.part,
    di = image(s, p).di;
  const stroke = s.stroke * 390;
  const axis = 478.5 + 310 * s.axis.x;
  const airKpa = Math.min(p.air.supply, p.air.setpoint) / 1000;
  const frequency = p.beltJam ? "BELT JAM" : `VFD ${p.frequency} Hz`;
  const visible: Partial<Record<Device, string>> = {
    vfd: frequency,
    regulator: `AIR SUPPLY ${airKpa} kPa`,
    part: String(w?.id),
  };
  const component = (id: Device, node: ReactNode) => (
    <g
      role="button"
      className="vc-object"
      data-picked={device === id}
      data-device={id}
      tabIndex={0}
      aria-label={
        visible[id]
          ? visible[id] + " · " + hardware[id].name
          : hardware[id].name
      }
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          select(id);
        }
      }}
    >
      <title>{hardware[id].name}</title>
      {node}
    </g>
  );
  return (
    <div className="vc-scene">
      <svg
        className="vc-layout"
        viewBox="0 0 900 440"
        aria-label="Production cell · top view"
        onPointerDown={(e) => {
          const id = (e.target as Element)
            .closest("[data-device]")
            ?.getAttribute("data-device") as Device | undefined;
          drag.current = { x: e.clientX, y: e.clientY, id };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          const dx = e.clientX - d.x,
            dy = e.clientY - d.y;
          if (d.id && Math.hypot(dx, dy) < 5) return;
          const scale = 900 / e.currentTarget.getBoundingClientRect().width;
          setView((v) => ({
            ...v,
            x: clamp(v.x + dx * scale, -450 * (v.k - 1), 450 * (v.k - 1)),
            y: clamp(v.y + dy * scale, -220 * (v.k - 1), 220 * (v.k - 1)),
          }));
          drag.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={() => {
          if (drag.current?.id) select(drag.current.id);
          drag.current = null;
        }}
        onPointerCancel={() => (drag.current = null)}
      >
        <defs>
          <pattern
            id={uid + "-grid"}
            width="24"
            height="24"
            patternUnits="userSpaceOnUse"
          >
            <path d="M24 0H0V24" fill="none" stroke="#1b3043" />
          </pattern>
          <linearGradient id={uid + "-rail"} x2="0" y2="1">
            <stop stopColor="#92aec6" />
            <stop offset=".45" stopColor="#34475f" />
            <stop offset="1" stopColor="#697e97" />
          </linearGradient>
          <linearGradient id={uid + "-roller"}>
            <stop stopColor="#34475b" />
            <stop offset=".5" stopColor="#9bafbf" />
            <stop offset="1" stopColor="#354759" />
          </linearGradient>
        </defs>
        <rect width="900" height="440" fill="#0b1624" />
        <g
          transform={`translate(${450 + view.x} ${220 + view.y}) scale(${view.k}) translate(-450 -220)`}
        >
          <rect width="900" height="440" fill={`url(#${uid}-grid)`} />
          <g fill="#9ebad2" fontSize="14" fontWeight="600" letterSpacing="1.5">
            <text x="34" y="100">
              01 INFEED
            </text>
            <text x="235" y="35">
              02 TRANSFER
            </text>
            <text x="481" y="125">
              03 INSPECTION
            </text>
            <text x="686" y="190">
              04 SORT
            </text>
          </g>
          {component(
            "plc",
            <g transform="translate(34 23)">
              <rect
                width="151"
                height="48"
                rx="6"
                fill="#22364c"
                stroke="#476078"
              />
              <text x="13" y="29" fill="#dfecfb" fontSize="15">
                PLC
              </text>
              {[
                di.Ready,
                q.Infeed,
                q.Extend,
                q.Outfeed,
                q.Inspect,
                q.Divert,
              ].map((on, i) => (
                <g key={i}>
                  <rect
                    x={56 + 14 * i}
                    y="7"
                    width="11"
                    height="34"
                    fill="#111f31"
                  />
                  <rect
                    x={58 + 14 * i}
                    y="10"
                    width="7"
                    height="8"
                    fill={lamp(on, !i && !on)}
                  />
                  <path d={`M${59 + 14 * i} 26h5m-5 5h5`} stroke="#66839d" />
                </g>
              ))}
            </g>,
          )}
          {component(
            "conveyor",
            <>
              <Belt
                uid={uid}
                x={34}
                y={157}
                width={372}
                distance={s.first.distance}
              />
              <path
                d="M339 189v85h64v-85"
                fill="#344b60"
                stroke="#839db1"
                strokeWidth="4"
              />
              <Belt
                uid={uid}
                x={333}
                y={274}
                width={514}
                distance={s.second.distance}
              />
            </>,
          )}
          {component(
            "motor",
            <g transform="translate(78 215)">
              <rect
                x="-27"
                y="-15"
                width="54"
                height="36"
                rx="6"
                fill="#486886"
                stroke="#81a1b7"
              />
              <path
                d="M-19 1h38"
                stroke="#253a51"
                strokeWidth="23"
                strokeDasharray="3 4"
              />
              <circle r="13" fill="#122338" stroke="#7894aa" />
              <path
                transform={`rotate(${((s.first.distance / 0.05) * 180) / Math.PI})`}
                d="M-9 0H9M0 -9V9"
                stroke={lamp(s.first.speed > 0.001, p.beltJam)}
                strokeWidth="3"
              />
            </g>,
          )}
          {component(
            "vfd",
            <g transform="translate(121 207)">
              <rect
                width="123"
                height="27"
                rx="5"
                fill="#20354c"
                stroke="#54718a"
              />
              <text x="12" y="19" fill={p.beltJam ? red : cyan} fontSize="15">
                {frequency}
              </text>
            </g>,
          )}
          {component(
            "valve52",
            <g>
              <path
                d="M300 75h44m-44 13h44"
                stroke={lamp(q.Extend)}
                strokeWidth="3"
              />
              <rect
                x="239"
                y="58"
                width="68"
                height="45"
                rx="6"
                fill="#203449"
                stroke="#66849a"
              />
              <text
                x="255"
                y="86"
                fill={q.Extend ? cyan : "#bccfe0"}
                fontSize="20"
              >
                5/2
              </text>
            </g>,
          )}
          {component(
            "cylinder",
            <g>
              <rect
                x="363"
                y="95"
                width="14"
                height={28 + stroke}
                fill={`url(#${uid}-roller)`}
              />
              <rect
                x="346"
                y="47"
                width="48"
                height="65"
                rx="4"
                fill={`url(#${uid}-roller)`}
                stroke="#aac4dc"
              />
              <rect
                x="352"
                y="53"
                width="36"
                height={6 + stroke * 0.35}
                fill={q.Extend ? "#168782" : "#2b495d"}
              />
              <rect
                x="342"
                y={121 + stroke}
                width="56"
                height="12"
                rx="3"
                fill="#b9cedd"
              />
            </g>,
          )}
          {component(
            "reed",
            <g>
              <circle cx="401" cy="57" r="6" fill={lamp(di.InLimit)} />
              <circle cx="401" cy="100" r="6" fill={lamp(di.OutLimit)} />
            </g>,
          )}
          {component(
            "inductive",
            <Marker x={399} y={157} on={di.AtTransfer} />,
          )}
          {component(
            "screw",
            <g>
              <rect
                x="450"
                y="165"
                width="193"
                height="40"
                rx="3"
                fill="#2c455d"
                stroke="#9ab4c9"
              />
              <path
                d="M457 185h180"
                stroke="#b4c6d4"
                strokeDasharray="4 3"
                strokeWidth="13"
              />
            </g>,
          )}
          {component(
            "servo",
            <g>
              <rect
                x="627"
                y="159"
                width="50"
                height="52"
                rx="6"
                fill="#213752"
                stroke="#93a8c0"
              />
              <circle
                cx="652"
                cy="185"
                r="18"
                fill="#0f2239"
                stroke={lamp(di.InPosition, di.StageFault)}
                strokeWidth="3"
              />
              <text x="645" y="191" fontSize="19" fill="#cfe2fc">
                M
              </text>
            </g>,
          )}
          {component(
            "inspection",
            <g transform={`translate(${axis} 185)`}>
              <rect
                x="-23"
                y="-24"
                width="46"
                height="54"
                rx="5"
                fill="#147784"
                stroke="#60d9df"
              />
              <rect x="-14" y="28" width="28" height="12" fill="#6ba6b7" />
              <path
                d="M-11 40h22l22 66h-66Z"
                fill={q.Inspect ? "#62f2ce5e" : "#74bfd21c"}
                stroke={q.Inspect ? cyan : "#476384"}
                strokeDasharray="4 3"
              />
              <circle
                r="11"
                fill="#0a1a2e"
                stroke={lamp(q.Inspect, p.blind)}
                strokeWidth="4"
              />
            </g>,
          )}
          {component(
            "photo",
            <Marker x={572} y={274} on={di.AtCamera} fault={p.blind} />,
          )}
          {component(
            "sorting",
            <g>
              <path
                d="M711 274l92 92h49"
                fill="none"
                stroke="#7793a9"
                strokeWidth="64"
                strokeLinejoin="round"
              />
              <path
                d="M711 274l92 92h49"
                fill="none"
                stroke="#2b435a"
                strokeWidth="56"
                strokeLinejoin="round"
              />
              <path
                d="M711 274l92 92h49"
                fill="none"
                stroke="#496179"
                strokeWidth="52"
                strokeDasharray="3 15"
                strokeDashoffset={-s.second.distance * 310}
              />
              <path
                d="M703 243h85"
                stroke={lamp(di.GateOut)}
                transform={`rotate(${s.gate * 900} 703 243)`}
                strokeWidth="7"
                strokeLinecap="round"
              />
              <circle cx="703" cy="243" r="9" fill="#162b40" stroke="#8ca7be" />
            </g>,
          )}
          {component(
            "single",
            <g>
              <path
                d={`M703 366V${344 - s.gate * 600}`}
                stroke="#d2e0e9"
                strokeWidth="10"
              />
              <rect
                x="687"
                y="344"
                width="32"
                height="48"
                rx="5"
                fill={`url(#${uid}-roller)`}
              />
              <circle cx="703" cy="368" r="6" fill={lamp(q.Divert)} />
            </g>,
          )}
          {component(
            "regulator",
            <g transform="translate(34 320)">
              <rect
                width="225"
                height="84"
                rx="8"
                stroke="#36506b"
                fill="#102337"
              />
              <circle
                cx="42"
                cy="42"
                r="26"
                fill="#0b192b"
                stroke="#7f9bb5"
                strokeWidth="4"
              />
              <path
                d="M42 42v-20"
                transform={`rotate(${(Math.min(p.air.supply, p.air.setpoint) / 800000) * 260 - 130} 42 42)`}
                stroke={cyan}
                strokeWidth="3"
              />
              <text x="87" y="33" fontSize="13" fill="#a2bdd4">
                AIR SUPPLY{" "}
              </text>
              <text x="87" y="60" fontSize="21" fill={cyan}>
                {airKpa} kPa
              </text>
            </g>,
          )}
          <g fontSize="15" fontWeight="600">
            <text x="791" y="224" fill={cyan}>
              OK · {s.passed}
            </text>
            <text x="760" y="421" fill={amber}>
              REJECT · {s.rejected}
            </text>
            <text x="334" y="355" fill="#a9c5df">
              OUTFEED →
            </text>
            <text x="467" y="391" fill={di.StageFault ? red : "#bad1e5"}>
              {di.StageFault
                ? "DRIVE FAULT"
                : `X  ${s.axis.measured.toFixed(4)} m`}
            </text>
          </g>
          {w &&
            component(
              "part",
              <g
                transform={`translate(${60 + 310 * w.x} ${157 + 390 * w.y + (w.diverted ? Math.min(92, (w.x - 2.1) * 310) : 0)})`}
              >
                <rect
                  x="-24"
                  y="-21"
                  width="48"
                  height="46"
                  rx="6"
                  fill="#0b1829"
                />
                <rect
                  x="-24"
                  y="-23"
                  width="48"
                  height="44"
                  rx="6"
                  fill={w.bad ? "#fab277" : "#cee3f1"}
                  stroke="#fff"
                />
                <rect
                  x="-18"
                  y="-17"
                  width="36"
                  height="32"
                  rx="3"
                  fill={w.bad ? "#b44835" : "#17627a"}
                />
                <text
                  y="5"
                  textAnchor="middle"
                  fill="#fff"
                  fontSize="16"
                  fontWeight="bold"
                >
                  {w.id}
                </text>
              </g>,
            )}
        </g>
      </svg>
      <div className="vc-map-tools">
        <span>Top view · Select equipment · Drag to pan</span>
        <button aria-label="Zoom out" onClick={() => zoom(0.8)}>
          <Minus />
        </button>
        {Math.round(view.k * 100)}%
        <button aria-label="Zoom in" onClick={() => zoom(1.25)}>
          <Plus />
        </button>
        <button
          aria-label="Fit cell"
          onClick={() => setView({ x: 0, y: 0, k: 1 })}
        >
          <Maximize />
        </button>
      </div>
    </div>
  );
}
