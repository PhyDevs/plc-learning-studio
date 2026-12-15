import { useEffect, useEffectEvent, useState, type ReactNode } from "react";
import { Pause, Play, RotateCcw, StepForward } from "lucide-react";
import { cycleTimes } from "../../simulation/runtime";
import { clamp } from "../../simulation/cell/physics";

export const fmt = (n: number, d = 3) => Number(n.toFixed(d)).toString();
export function Slider({
  label,
  value,
  min,
  max,
  step,
  set,
  unit = "",
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  set: (v: number) => void;
  unit?: string;
}) {
  return (
    <label className="vc-slider">
      <span>
        {label}{" "}
        <b>
          {fmt(value, 6)} {unit}
        </b>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => set(+e.target.value)}
      />
    </label>
  );
}
export function Toggle({
  label,
  on,
  set,
}: {
  label: string;
  on: boolean;
  set: (v: boolean) => void;
}) {
  return (
    <label className="vc-switch">
      <input
        type="checkbox"
        checked={on}
        onChange={(e) => set(e.target.checked)}
      />
      {label}
    </label>
  );
}
export function Metrics({ items }: { items: [string, ReactNode][] }) {
  return (
    <div className="vc-metrics">
      {items.map(([name, value]) => (
        <div key={name}>
          <span>{name}</span>
          <strong>{value}</strong>
        </div>
      ))}
    </div>
  );
}

// Timer callbacks schedule batches of whole PLC periods. Rendering never
// contributes a dt to either plant. Under load the virtual clock slows down.
export function useClock(
  active: boolean,
  advance: (count: number, duration: number) => void,
) {
  const [playing, play] = useState(false);
  const [ms, period] = useState(20);
  const [speed, rate] = useState(1);
  const tick = useEffectEvent(advance);
  useEffect(() => {
    if (!active || !playing) return;
    let budget = 0;
    const token = setInterval(() => {
      budget += 25 * speed;
      const n = Math.floor(budget / ms);
      budget -= n * ms;
      if (n) tick(n, ms);
    }, 25);
    return () => clearInterval(token);
  }, [active, playing, ms, speed]);
  return {
    playing,
    play,
    ms,
    period,
    speed,
    rate,
    scan: () => {
      play(false);
      advance(1, ms);
    },
  };
}
export function Toolbar({
  clock,
  reset,
  children,
}: {
  clock: ReturnType<typeof useClock>;
  reset: () => void;
  children?: ReactNode;
}) {
  const c = clock;
  return (
    <div className="vc-tools">
      {children}
      <button onClick={() => c.play(!c.playing)}>
        {c.playing ? <Pause /> : <Play />}
        {c.playing ? "Pause" : "Play"}
      </button>
      <button onClick={c.scan}>
        <StepForward />1 scan
      </button>
      <button
        onClick={() => {
          c.play(false);
          reset();
        }}
      >
        <RotateCcw />
        Reset
      </button>
      <label>
        Cycle{" "}
        <select value={c.ms} onChange={(e) => c.period(+e.target.value)}>
          {cycleTimes.map((n) => (
            <option key={n} value={n}>
              {n} ms
            </option>
          ))}
        </select>
      </label>
      <label>
        Speed{" "}
        <select value={c.speed} onChange={(e) => c.rate(+e.target.value)}>
          {[0.25, 0.5, 1, 2, 4].map((n) => (
            <option key={n} value={n}>
              {n}×
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
export interface View {
  active: boolean;
  openLesson: (id: string) => void;
}
export function Scope({
  data,
  labels,
  unit,
  cursor,
  select,
}: {
  data: number[][];
  labels: string[];
  unit: string;
  cursor: number;
  select: (index: number) => void;
}) {
  const values = data.flat();
  const top = Math.max(0, ...values),
    bottom = Math.min(0, ...values),
    range = top - bottom || 1;
  const x = (i: number) => (i * 600) / Math.max(data.length - 1, 1);
  const y = (v: number) => 86 - (76 * (v - bottom)) / range;
  const index = clamp(cursor, 0, data.length - 1);
  return (
    <div className="vc-scope">
      <div>
        {labels.map((label, j) => (
          <span key={j}>
            {label} <strong>{fmt(data[index][j], 5)}</strong>
          </span>
        ))}{" "}
        {unit}
      </div>
      <svg
        viewBox="0 0 600 96"
        preserveAspectRatio="none"
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          select(
            Math.round(
              clamp((e.clientX - r.left) / r.width, 0, 1) * (data.length - 1),
            ),
          );
        }}
        onPointerLeave={() => select(-1)}
        aria-label={labels.join(" / ")}
      >
        {[10, 29, 48, 67, 86].map((k) => (
          <path key={k} d={`M0 ${k}h600`} stroke="var(--line)" />
        ))}
        <path
          d={`M0 ${y(0)}h600`}
          stroke="var(--muted)"
          strokeDasharray="3 5"
        />
        {labels.map((_, j) => (
          <polyline
            key={j}
            stroke={j === 0 ? "var(--accent)" : "var(--vc-gold)"}
            strokeDasharray={labels.length === 2 && !j ? "5 3" : undefined}
            strokeWidth="1.7"
            fill="none"
            points={data.map((v, i) => x(i) + "," + y(v[j])).join(" ")}
          />
        ))}
        <path d={`M${x(index)} 0v96`} stroke="var(--muted)" />
      </svg>
      <div className="vc-scale">
        <span>Max {fmt(top, 5)}</span>
        <span>Min {fmt(bottom, 5)}</span>
      </div>
    </div>
  );
}
