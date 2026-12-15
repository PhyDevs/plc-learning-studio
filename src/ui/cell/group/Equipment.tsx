import type { ReactNode } from "react";
import { isFeed, type Config } from "../../../simulation/cell/group/config";
import { wrap } from "../../../simulation/cell/group/coupling";
import {
  windowStart,
  windowEnd,
} from "../../../simulation/cell/group/material";
import {
  latest,
  type Group,
  type Frame,
} from "../../../simulation/cell/group/simulation";
import { tau } from "../../../simulation/cell/physics";
import { fmt } from "../shared";

export interface Selection {
  c: Config;
  g: Group;
  index: number;
  select: (i: number) => void;
}
const accent = "var(--accent)",
  gold = "var(--vc-gold)",
  steel = "var(--muted)",
  surface = "var(--vc-surface)",
  ok = "var(--vc-ok)";
export function Equipment({
  c,
  g,
  index,
  select,
  overlay,
}: Selection & { overlay?: Frame[] }) {
  const k = c.machine,
    f = latest(g),
    [a, b, z] = f.axes;
  function part(i: number, children: ReactNode) {
    return (
      <g
        className="ma-part"
        key={i}
        onClick={() => select(i)}
        stroke={index === i ? accent : steel}
        fill={index === i ? "var(--wash)" : surface}
        strokeWidth={2}
      >
        {children}
      </g>
    );
  }
  function wheel(
    i: number,
    x: number,
    y: number,
    r: number,
    angle: number,
    goal?: number,
  ) {
    const R = (angle * 360) / tau;
    return part(
      i,
      <g transform={`translate(${x} ${y})`}>
        <circle r={r} />
        <circle r={r - 7} fill="none" strokeDasharray="2 6" />
        {Array.from({ length: 6 }, (_, j) => (
          <path
            key={j}
            d={`M0 0 H${r - 14}`}
            transform={`rotate(${R + 60 * j})`}
            strokeWidth={5}
            opacity={0.45}
          />
        ))}
        <circle r={12} fill={surface} />
        {goal !== undefined && (
          <path
            d={`M0 0H${r + 12}`}
            strokeDasharray="5 3"
            transform={`rotate(${(goal * 360) / tau})`}
            stroke={accent}
            strokeWidth={3}
          />
        )}
        <path
          d={`M0 0H${r - 5}`}
          transform={`rotate(${R})`}
          stroke={gold}
          strokeWidth={4}
        />
      </g>,
    );
  }
  function xy() {
    const { dest, center, circle, radius: r } = g.path;
    const bounds = (i: number) =>
      circle
        ? [center[i] - r, center[i] + r]
        : [Math.min(0, dest[i]), Math.max(0, dest[i])];
    const [[xmin, xmax], [ymin, ymax]] = [bounds(0), bounds(1)];
    const scale = Math.min(
      410 / (xmax - xmin + 0.04),
      182 / (ymax - ymin + 0.04),
    );
    const X = (x: number) => 300 + scale * (x - (xmax + xmin) / 2);
    const Y = (y: number) => 162 - scale * (y - (ymax + ymin) / 2);
    const x = X(a.x),
      y = Y(b.x),
      pick = k === "xyz",
      height = pick ? z.x * 430 : 0;
    const held = g.plc.grip,
      placed = !!g.plc.success;
    return (
      <>
        <rect
          x={46}
          y={38}
          width={508}
          height={252}
          rx={8}
          fill="none"
          stroke={steel}
        />
        {part(
          0,
          <>
            {[52, 272].map((h) => (
              <g key={h}>
                <rect x={56} y={h - 6} width={488} height={12} rx={4} />
                <rect x={x - 19} y={h - 10} width={38} height={20} rx={3} />
              </g>
            ))}
          </>,
        )}
        {part(
          1,
          <>
            <rect
              x={x - 10}
              y={62}
              width={20}
              height={200}
              rx={3}
              opacity={0.8}
            />
            <rect x={x - 18} y={y - 13} width={36} height={26} rx={3} />
          </>,
        )}
        {circle ? (
          <circle
            cx={X(center[0])}
            cy={Y(center[1])}
            r={r * scale}
            stroke={accent}
            fill="none"
            strokeWidth={2}
            strokeDasharray="6 4"
          />
        ) : (
          <line
            x1={X(0)}
            y1={Y(0)}
            x2={X(dest[0])}
            y2={Y(dest[1])}
            stroke={accent}
            strokeWidth={2}
            strokeDasharray="6 4"
          />
        )}
        {overlay && (
          <polyline
            stroke="var(--violet)"
            fill="none"
            strokeWidth={2}
            points={overlay
              .map((t) => X(t.axes[0].x) + "," + Y(t.axes[1].x))
              .join(" ")}
          />
        )}
        <polyline
          stroke={gold}
          fill="none"
          strokeWidth={2.5}
          points={g.history
            .map((t) => X(t.axes[0].x) + "," + Y(t.axes[1].x))
            .join(" ")}
        />
        <circle
          cx={X(a.ref)}
          cy={Y(b.ref)}
          r={11}
          stroke={accent}
          strokeDasharray="3 2"
          fill="none"
        />
        <circle cx={x} cy={y} r={6} fill={gold} />
        <text x={60} y={83}>
          Y ↑
        </text>
        <text x={472} y={252}>
          X →
        </text>
        {pick && (
          <>
            <rect
              x={(held ? x : X(placed ? dest[0] : 0)) - 12}
              y={(held ? y - height : Y(placed ? dest[1] : 0)) - 7}
              width={24}
              height={14}
              fill={gold}
              rx={2}
            />
            {part(
              2,
              <g transform={`translate(${x} ${y - height})`}>
                <path d={`M0 ${height}V-18`} strokeWidth={6} />
                <path
                  d={`M-${held ? 14 : 22} 7V-13H${held ? 14 : 22}V7`}
                  strokeWidth={4}
                  fill="none"
                />
              </g>,
            )}
            <text x={360} y={24}>
              Z {fmt(z.x * 1000, 1)} mm · {held ? "CLOSED" : "OPEN"}
            </text>
          </>
        )}
        <text x={48} y={24}>
          θ {fmt((c.angle * 360) / tau, 1)}° · work frame
        </text>
      </>
    );
  }
  function gantry() {
    const X = (x: number) => 90 + 1150 * x;
    return (
      <>
        {[a, b].map((s, i) =>
          part(
            i,
            <g transform={`translate(0 ${i ? 242 : 76})`}>
              <rect x={40} width={520} y={-13} height={26} rx={8} />
              <path d="M56 0H545" strokeDasharray="4 5" />
              <rect x={X(s.x) - 23} y={-23} height={46} width={46} rx={6} />
              <path
                d={`M${X(s.ref)} -31v62`}
                stroke={accent}
                strokeDasharray="4 3"
              />
            </g>,
          ),
        )}
        <line
          x1={X(a.x)}
          x2={X(b.x)}
          y1={76}
          y2={242}
          stroke={gold}
          strokeWidth={10}
          opacity={0.85}
        />
        <text x={40} y={30}>
          L · {fmt(a.x * 1000, 2)} mm
        </text>
        <text x={40} y={300}>
          R · {fmt(b.x * 1000, 2)} mm
        </text>
        <text x={36} y={152}>
          Δ × 20
        </text>
        <path d="M40 172h510" stroke={steel} />
        <line
          x1={295}
          y1={172}
          x2={295 + 23000 * g.sync}
          y2={172}
          strokeWidth={9}
          stroke={gold}
        />
        <text x={38} y={198}>
          {fmt(g.sync * 1000, 3)} mm
        </text>
      </>
    );
  }
  function reel() {
    const [u, w] = g.web.reels.map((p) => p.radius * 850);
    const rise = Math.asin((w - u) / 320);
    return (
      <>
        <path
          d={`M${140 - u * Math.sin(rise)} ${164 - u * Math.cos(rise)}L${460 - w * Math.sin(rise)} ${164 - w * Math.cos(rise)}`}
          stroke={ok}
          strokeWidth={5}
        />
        {wheel(0, 140, 164, u, a.x)}
        {wheel(1, 460, 164, w, b.x)}
        {[140, 460].map((x, i) => (
          <g key={x}>
            <circle
              cx={x}
              cy={164}
              r={38.25}
              stroke={steel}
              strokeDasharray="3 5"
              fill="none"
            />
            <text x={x} y={277} textAnchor="middle">
              {c.axes[i].name} · Ø{fmt(g.web.reels[i].radius * 2000, 1)} mm
            </text>
          </g>
        ))}
        <text x={300} y={46} textAnchor="middle">
          → {fmt(g.web.surface[0], 3)} m/s
        </text>
        <text x={300} y={171} textAnchor="middle">
          {fmt(g.web.tension, 2)} N
        </text>
      </>
    );
  }
  function feed() {
    const x = (s: number) => 105 + 1250 * s;
    const t = k === "tracking",
      start = windowStart(t),
      end = windowEnd(t);
    const item = wrap(a.x, c.pitch) - 0.06;
    return (
      <>
        <rect
          x={x(start)}
          width={1250 * (end - start)}
          y={53}
          height={201}
          rx={6}
          fill={ok}
          opacity={0.14}
        />
        <text x={x(start)} y={40}>
          SYNC ZONE
        </text>
        {part(
          0,
          <>
            <rect x={22} y={178} width={556} height={73} rx={34} />
            <path
              d="M54 193H546"
              strokeDasharray="10 10"
              strokeDashoffset={-a.x * 1250}
              strokeWidth={8}
            />
            {[56, 544].map((cx) => (
              <g key={cx}>
                <circle cx={cx} cy={215} r={23} />
                <path
                  d="M-19 0H19"
                  transform={`translate(${cx} 215)rotate(${(((a.x * 1250) / 23) * 360) / tau})`}
                />
              </g>
            ))}
          </>,
        )}
        {!t && <rect x={23} y={153} width={554} height={23} fill={steel} />}
        {[item, item + c.pitch, item - c.pitch]
          .filter((n) => n > -0.06 && n < 0.36)
          .map((n, i) => (
            <rect
              key={i}
              x={x(n) - (t ? 22 : 3)}
              width={t ? 44 : 6}
              y={t ? 138 : 149}
              height={t ? 38 : 29}
              rx={2}
              fill={gold}
            />
          ))}
        <path d="M105 128V259" stroke={ok} strokeDasharray="4 4" />
        <text x={54} y={278}>
          Registration
        </text>
        {part(
          1,
          <>
            <rect x={32} width={539} y={82} height={16} rx={3} />
            <g transform={`translate(${x(b.x)} 90)`}>
              <rect x={-34} y={-20} width={68} height={43} rx={5} />
              <path d="M0 23V52" strokeWidth={6} />
              <circle cy={52} r={8} fill={g.plc.action ? ok : surface} />
            </g>
          </>,
        )}
        <line
          x1={x(b.ideal)}
          x2={x(b.ideal)}
          y1={60}
          y2={177}
          strokeDasharray="5 4"
          stroke={accent}
        />
        <text x={323} y={278}>
          {t ? "Intercept" : "Cut"} · {g.plc.success} pulses
        </text>
      </>
    );
  }
  return (
    <svg
      className="ma-scene"
      viewBox="0 0 600 320"
      aria-label="Simulated machine. Select an axis here or in the monitor."
    >
      {k === "xy" || k === "xyz" ? (
        xy()
      ) : k === "gantry" ? (
        gantry()
      ) : k === "web" ? (
        reel()
      ) : isFeed(k) ? (
        feed()
      ) : (
        <>
          {wheel(0, 144, 157, 94, a.x, a.ref)}
          {wheel(1, 456, 157, k === "cam" ? 75 : 94, b.x, b.ideal)}
          <path
            d="M250 157H350m-10 -6 10 6 -10 6"
            stroke={c.coupled ? accent : steel}
            strokeDasharray={c.coupled ? "" : "4 4"}
            fill="none"
          />
          <text x={300} y={130} textAnchor="middle">
            {c.coupled ? (k === "gear" ? fmt(c.ratio) + " ×" : "f(θ)") : "FREE"}
          </text>
          <text x={144} y={286} textAnchor="middle">
            Master · {fmt(a.x)} rad
          </text>
          <text x={456} y={286} textAnchor="middle">
            {c.axes[1].name} · {fmt(b.x)} rad
          </text>
          {k === "cam" && (
            <path
              d="M144 157h102"
              stroke={ok}
              strokeWidth={3}
              transform={`rotate(${(g.phase * 360) / tau} 144 157)`}
            />
          )}
        </>
      )}
    </svg>
  );
}
