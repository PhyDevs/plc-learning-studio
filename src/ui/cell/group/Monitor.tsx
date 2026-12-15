import { useState } from "react";
import {
  isFeed,
  isRotary,
  type Config,
} from "../../../simulation/cell/group/config";
import {
  latest,
  type Frame,
  type Group,
} from "../../../simulation/cell/group/simulation";
import { fmt, Scope, Toggle } from "../shared";
import type { Selection } from "./Equipment";
type Pair = [string, string];
export function AxisWatch({ c, g, index, select }: Selection) {
  const f = latest(g),
    unit = c.axes[0].p.rig.rotary ? "rad" : "m";
  return (
    <>
      <div className="vc-row">
        <h4>Axis monitor</h4>
        <small>
          {unit} · {unit}/s · N·m
        </small>
      </div>
      <div className="ma-scroll">
        <table>
          <thead>
            <tr>
              {[
                "Inspect",
                "Demand",
                "Limited",
                "Encoder",
                "Actual",
                "Speed",
                "Torque",
              ].map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {f.axes.map((a, i) => (
              <tr key={i}>
                <td>
                  <button aria-pressed={index === i} onClick={() => select(i)}>
                    {c.axes[i].name}
                  </button>
                </td>
                {[a.ideal, a.ref, a.measured, a.x, a.v, a.torque].map(
                  (n, j) => (
                    <td key={j} className={a.sat && j === 5 ? "ma-limit" : ""}>
                      {n.toFixed(4)}
                    </td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <small>
        Select a row or mechanism to inspect its drive. Demand precedes
        trajectory limits. Red torque indicates saturation.
      </small>
    </>
  );
}
export function measures(g: Group, c: Config): Pair[] {
  const k = c.machine,
    p = g.plc,
    u = isRotary(k) ? " rad" : " m";
  const fmtPos = (n: number) => fmt(n, 5) + u;
  if (k === "web")
    return [
      ...g.web.reels.map(
        (r, i): Pair => [
          c.axes[i].name + " radius",
          fmt(r.radius * 1000, 2) + " mm",
        ],
      ),
      ...g.web.reels.map(
        (r, i): Pair => [c.axes[i].name + " J", fmt(r.inertia, 5) + " kg·m²"],
      ),
      ["Tension", fmt(g.web.tension) + " N"],
      ["Torque bias", fmt(g.axes[1].port.torqueBias) + " N·m"],
      ["Surface Δv", fmt(g.sync, 5) + " m/s"],
      ["Transferred", fmt(g.length) + " m"],
    ];
  if (isFeed(k))
    return [
      ["Belt estimate", fmt(g.axes[0].a.sensor.speed) + " m/s"],
      ["Δ speed", fmt(g.speedError, 4) + " m/s"],
      ["Qualified", p.dwell + " ms"],
      ["Last true error", p.success ? fmtPos(g.lastError) : "—"],
      ["Pulses", String(p.success)],
      ["In tolerance", String(g.registered)],
      ["Missed", String(p.missed)],
      ["Peak mismatch", fmtPos(g.peak)],
    ];
  if (k === "gantry")
    return [
      ["Actual skew", fmtPos(g.sync)],
      ["Readhead Δ", fmtPos(g.deviation)],
      ["Beam reaction", fmt(g.force, 1) + " N"],
      ["Right trim", fmt(g.axes[1].port.trim, 5) + " m/s"],
      ["Peak skew", fmtPos(g.peak)],
      ["Peak measured", fmtPos(g.maxDeviation)],
    ];
  if (isRotary(k))
    return [
      ["Phase error", fmtPos(g.sync)],
      ["Speed error", fmt(g.speedError, 4) + " rad/s"],
      ["Peak phase Δ", fmtPos(g.peak)],
      ["Request α", fmt(g.axes[1].demand.a, 2) + " rad/s²"],
    ];
  return [
    ["X plan", fmt(g.path.finish[0]) + " s"],
    ["Y plan", fmt(g.path.finish[1]) + " s"],
    ["Path speed", fmt(latest(g).velocity) + " m/s"],
    ["Peak contour Δ", fmt(g.maxDeviation * 1000, 3) + " mm"],
    ["Point error", fmtPos(g.sync)],
    ["Contour Δ", fmtPos(g.deviation)],
    ...(k === "xyz"
      ? ([
          ["Grip", p.grip ? "Closed" : "Open"],
          ["Cycle", p.lastCycle ? p.lastCycle + " ms" : "In progress"],
        ] as Pair[])
      : []),
  ];
}
export function Recorder({
  g,
  c,
  index,
  record,
}: {
  g: Group;
  c: Config;
  index: number;
  record: (value: boolean) => void;
}) {
  const [cursor, set] = useState(-1);
  const k = c.machine,
    rows = g.history,
    unit = c.axes[index].p.rig.rotary ? "rad" : "m",
    name = c.axes[index].name;
  const i = cursor < 0 ? rows.length - 1 : Math.min(cursor, rows.length - 1);
  function plot(labels: string[], u: string, read: (f: Frame) => number[]) {
    return (
      <Scope
        labels={labels}
        unit={u}
        data={rows.map(read)}
        cursor={i}
        select={set}
      />
    );
  }
  return (
    <section className="vc-panel">
      <div className="vc-row">
        <h3>Signal recorder</h3>
        <Toggle label="Record" on={g.recording} set={record} />
      </div>
      <div className="vc-row">
        <small>10 ms samples · last 16 s</small>
        <code>
          {rows[i].time} ms · {rows[i].step}
        </code>
      </div>
      {plot(["Setpoint", name + " actual"], unit, (f) => [
        f.axes[index].ref,
        f.axes[index].x,
      ])}
      {plot(["Set speed", name + " velocity"], unit + "/s", (f) => [
        f.axes[index].speed,
        f.axes[index].v,
      ])}
      {plot([name + " following error"], unit, (f) => [f.axes[index].error])}
      {k === "xy" || k === "xyz" ? (
        <>
          {plot(["Path rate", "Actual rate"], "m/s", (f) => [
            f.command,
            f.velocity,
          ])}
          {plot(["Point error", "Contour error"], "mm", (f) => [
            1000 * f.sync,
            1000 * f.deviation,
          ])}
        </>
      ) : k === "web" ? (
        <>
          {plot(["Tension"], "N", (f) => [f.tension])}
          {plot(["Surface mismatch"], "m/s", (f) => [f.sync])}
          {plot(["Take-up diameter"], "mm", (f) => [1000 * f.diameter])}
        </>
      ) : k === "gantry" ? (
        <>
          {plot(["Measured skew", "True skew"], "mm", (f) => [
            f.deviation * 1000,
            f.sync * 1000,
          ])}
          {plot(["Left trim", "Right trim"], "m/s", (f) =>
            f.axes.map((a) => a.trim),
          )}
        </>
      ) : (
        <>
          {plot(["Raw demand", c.axes[1].name + " actual"], unit, (f) => [
            f.axes[1].ideal,
            f.axes[1].x,
          ])}
          {plot(["Sync error"], unit, (f) => [f.sync])}
          {plot(["Velocity mismatch"], unit + "/s", (f) => [f.speedError])}
        </>
      )}
      {plot(
        [c.axes[0].name + " torque", c.axes[1].name + " torque"],
        "N·m",
        (f) => f.axes.slice(0, 2).map((s) => s.torque),
      )}
      <small>
        Hover to inspect one instant. Following error compares the limited
        reference to encoder feedback.{" "}
        {k === "web"
          ? "Take-up is torque biased with velocity trim. Its angle drift is diagnostic only."
          : isFeed(k)
            ? "Sync error uses the physical workpiece during Match and holds the pulse error for one scan. Outside that window it plots zero. Read the carriage position for return travel."
            : "Sync measurements compare physical load coordinates."}
      </small>
    </section>
  );
}
