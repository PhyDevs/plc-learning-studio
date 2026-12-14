import {
  Activity,
  ArrowDownToLine,
  ArrowUpFromLine,
  ChevronLeft,
  ChevronRight,
  Cpu,
  GanttChart,
} from "lucide-react";
import type { Frame, Program, Values } from "../../simulation/runtime";

function display(tags: Values) {
  return Object.entries(tags)
    .map(([name, value]) => `${name} = ${Number(value)}`)
    .join(" · ");
}

function signal(frame: Frame, key: string) {
  return Number(frame.inputs[key] ?? frame.values[key]);
}

interface TraceProps {
  history: readonly Frame[];
  program: Program;
  signals: string[];
  selected: Frame | undefined;
  inspect: (cycle: number) => void;
  sampleLabel?: string;
}

function Waveform({
  history,
  signals,
  selected,
  inspect,
}: Omit<TraceProps, "program" | "selected"> & { selected: Frame }) {
  const first = history[0].at;
  const last = history[history.length - 1];
  const span = last.at + last.duration - first;
  const x = (frame: Frame) => (100 * (frame.at - first)) / span;
  // Position samples by elapsed time, including scans of unequal lengths.
  const labels = new Set<number>();
  let nextLabel = 0;
  for (const frame of history) {
    if (x(frame) >= nextLabel && x(frame) < 92) {
      labels.add(frame.cycle);
      nextLabel = x(frame) + 15;
    }
  }
  return (
    <div className="scope-view">
      <div className="scope-names">
        {signals.map((key, i) => (
          <div key={key} className={`trace-${i}`}>
            {key}
            <output>{signal(selected, key)}</output>
          </div>
        ))}
        <div>Time (ms)</div>
      </div>
      <div className="plot">
        {signals.map((key, i) => {
          const readings = history.map((f) => signal(f, key));
          const max = Math.max(1, ...readings);
          const y = (n: number) => 28 - (20 * n) / max;
          const line =
            readings
              .map((n, j) =>
                j === 0 ? `M0 ${y(n)}` : `H${x(history[j])} V${y(n)}`,
              )
              .join(" ") + " H100";
          return (
            <svg
              key={key}
              className={`trace-${i}`}
              viewBox="0 0 100 36"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <path d={line + " V28 H0 Z"} fill="currentColor" opacity=".09" />
              <path
                d={line}
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          );
        })}
        <div className="scan-columns">
          {history.map((f) => {
            const title = `Scan ${f.cycle} at ${f.at} ms${f.restart ? " · warm restart" : ""}`;
            return (
              <button
                key={f.cycle}
                title={
                  title +
                  " · " +
                  signals.map((key) => key + " = " + signal(f, key)).join(", ")
                }
                aria-label={title}
                aria-pressed={selected === f}
                className={f.restart ? "restart-marker" : ""}
                style={{ width: (100 * f.duration) / span + "%" }}
                onClick={() => inspect(f.cycle)}
              >
                {labels.has(f.cycle) && <span>{f.at}</span>}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function Trace(props: TraceProps) {
  const { selected: f, program, history, inspect } = props;
  const last = history.at(-1);
  const outputs: Record<string, number | boolean> = {};
  if (f) for (const key of program.outputs) outputs[key] = f.values[key];
  return (
    <div className="lab-panel trace-panel">
      <div className="panel-title">
        <GanttChart />
        Execution timeline
        {f && (
          <div className="trace-nav">
            <span>
              {f.restart ? "Warm restart · " : ""}Scan {f.cycle} · start {f.at}{" "}
              ms
            </span>
            <button
              aria-label="Previous scan"
              onClick={() => inspect(f.cycle - 1)}
              disabled={f === history[0]}
            >
              <ChevronLeft />
            </button>
            <button
              aria-label="Next scan"
              onClick={() => inspect(f.cycle + 1)}
              disabled={f === last}
            >
              <ChevronRight />
            </button>
            <button disabled={f === last} onClick={() => inspect(last!.cycle)}>
              Latest
            </button>
          </div>
        )}
      </div>
      {f ? (
        <>
          <div className="phases">
            <div>
              <strong>
                <ArrowDownToLine />
                Sample inputs
              </strong>
              <code>{props.sampleLabel ?? display(f.inputs)}</code>
            </div>
            <ChevronRight />
            <div>
              <strong>
                <Cpu />
                Execute
              </strong>
              <code>{f.steps.join(" → ")}</code>
            </div>
            <ChevronRight />
            <div>
              <strong>
                <ArrowUpFromLine />
                Publish results
              </strong>
              <code>{display(outputs)}</code>
            </div>
          </div>
          <div className="panel-title scope-heading">
            <Activity />
            Timing diagram <span>Select a scan to inspect</span>
          </div>
          <Waveform {...props} selected={f} />
        </>
      ) : (
        <p className="empty-trace">
          Step through a cycle or press Play to record the first sample.
        </p>
      )}
    </div>
  );
}
