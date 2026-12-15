import { useState } from "react";
import { response } from "../../../simulation/cell/drive/metrics";
import { now, type Signal } from "../../../simulation/cell/drive/simulation";
import { linearMotor } from "../../../simulation/cell/drive/config";
import { transmission } from "../../../simulation/cell/physics";
import { fmt, Metrics, Scope, Slider } from "../shared";
import type { PanelProps } from "./Inspector";

export function Traces({ p, trial: s, side }: PanelProps) {
  const [cursor, pick] = useState(-1);
  const [both, pair] = useState(false);
  const [topic, choose] = useState(0);
  const index =
    cursor < 0 ? s.history.length - 1 : Math.min(cursor, s.history.length - 1);
  const r = p.rig,
    x = r.rotary ? "rad" : "m",
    unit = linearMotor(r) ? "N" : "N·m";
  const field = side ? "b" : "a",
    channel = s.pair[side],
    frame = s.history[index],
    a = channel.station;
  const rows: [string, keyof Signal, keyof Signal | null, string][] = [
    ["Position", "x", "ref", x],
    ["Velocity", "v", "speed", x + "/s"],
    ["Acceleration", "a", "acc", x + "/s²"],
    ["Jerk", "jerk", null, x + "/s³"],
    ["Effort", "torque", "request", unit],
    ["Following", "following", null, x],
    ["Current", "current", "amps", "A"],
    ["Encoder", "measured", "motor", x],
    ["Speed estimate", "velocity", "raw", x + "/s"],
    ["Integral", "integral", null, unit],
    ["Compliance", "x", "motor", x],
    ["Power", "power", null, "W"],
    ["Velocity loop", "velocity", "target", x + "/s"],
    ["Force", "force", null, r.rotary ? "N·m" : "N"],
    ["Thermal", "heat", null, "× rated"],
  ];
  const [, key, ref, u] = rows[topic];
  const data = s.history.map((f) =>
    both
      ? [f.a[key], f.b[key]]
      : ref
        ? [f[field][ref], f[field][key]]
        : [f[field][key]],
  );
  const load =
    r.load * (s.loadAt >= 0 && now(s) >= s.loadAt ? p.loadFactor : 1);
  const link = transmission({ ...r, load });
  const l = channel.control,
    fb = channel.sensor,
    m = a.motor;
  return (
    <div className="vc-panel">
      <div className="vc-row">
        <h3>Response recorder</h3>
        <div className="vc-segment">
          <button aria-pressed={!both} onClick={() => pair(false)}>
            Trace {side ? "B" : "A"}
          </button>
          <button aria-pressed={both} onClick={() => pair(true)}>
            Overlay A / B
          </button>
        </div>
      </div>
      <div className="vc-segment">
        {rows.map(([name], i) => (
          <button key={i} aria-pressed={i === topic} onClick={() => choose(i)}>
            {name}
          </button>
        ))}
      </div>
      <Scope
        data={data}
        labels={both ? ["A · " + key, "B · " + key] : ref ? [ref, key] : [key]}
        unit={u}
        cursor={index}
        select={pick}
      />
      <div className="vc-row">
        <Slider
          label="Recorded time"
          value={index}
          min={0}
          max={s.history.length - 1}
          step={1}
          set={pick}
        />
        <code>{frame.time} ms</code>
        <button onClick={() => pick(-1)}>Latest</button>
      </div>
      <p>
        {s.history[0].time}–{s.history.at(-1)!.time} ms · Every 4 ms. A fast
        inner-loop transient may fall between samples. Jerk is the analytical
        profile value. Trapezoidal acceleration jumps are discontinuities.
      </p>
      <div className="dc-both">
        {(["a", "b"] as const).map((id, i) => {
          const ch = s.pair[i],
            stats = response(
              s.history,
              id,
              s.started,
              ch.goal,
              s.pulseAt,
              r.rotary,
            );
          const ms = (v: number | null) => (v === null ? "—" : v + " ms");
          return (
            <div key={id}>
              <h4>
                {id.toUpperCase()} ·{" "}
                {ch.station.motor.fault
                  ? "Tripped"
                  : (stats?.status ?? "Awaiting stroke")}
              </h4>
              {stats && (
                <Metrics
                  items={[
                    ["Rise 10–90%", ms(stats.rise)],
                    ["Overshoot", fmt(stats.overshoot, 2) + "%"],
                    ["Settling", ms(stats.settling)],
                    [
                      "Mean error",
                      stats.bias === null ? "—" : fmt(stats.bias, 6) + " " + x,
                    ],
                    ["Ripple p-p", fmt(stats.oscillation, 6) + " " + x],
                    ["Crossings", stats.crossings],
                    [
                      "Ripple ratio",
                      stats.envelope === null
                        ? "—"
                        : fmt(stats.envelope, 3) + "×",
                    ],
                    [
                      "Pulse peak error",
                      s.pulseAt >= s.started
                        ? fmt(stats.peakDisturbance, 5) + " " + x
                        : "—",
                    ],
                    ["Recovery", ms(stats.recovery)],
                  ]}
                />
              )}
            </div>
          );
        })}
      </div>
      <p>
        Computed from actual load travel since the most recent point request.
        Settling requires 200 ms inside ±2% of travel with a small absolute
        floor. Bias and peak-to-peak ripple use the last 200 ms. Recovery is
        measured from pulse removal. Dashes indicate missing evidence. A ripple
        ratio above 1 means a larger range than in the preceding 200 ms. Check
        this after the ramp. A transient or a new disturbance can also increase
        it. These observations cannot prove stability.
      </p>
      <h4>
        Live monitor · {side ? "B" : "A"} · {now(s)} ms
      </h4>
      <Metrics
        items={[
          ["Load", fmt(a.load.x, 6) + " " + x],
          ["Motor equivalent", fmt(m.x, 6) + " " + x],
          ["Measured", fmt(m.measured, 6) + " " + x],
          ["Following error", fmt(m.error, 6) + " " + x],
          ["Speed demand", fmt(l.speedDemand, 4)],
          ["Estimated speed", fmt(fb.speed, 4)],
          ["Count", fb.measured.counts],
          [
            "Shaft turns",
            linearMotor(r) || (p.controls[side].encoder === "load" && !r.rotary)
              ? "—"
              : (p.controls[side].singleTurn ? "" : fb.measured.turns + " + ") +
                fmt(fb.measured.single, 5),
          ],
          ["Demand", fmt(l.unlimited) + " " + unit],
          ["Applied", fmt(m.torque) + " " + unit],
          ["Current", fmt(l.current) + " A"],
          ["Saturation", l.saturated ? "Active" : "Clear"],
          [
            linearMotor(r) ? "Load mass" : "Reflected J",
            fmt(link.reflected, 7) + (linearMotor(r) ? " kg" : " kg·m²"),
          ],
          ["Load / rotor", fmt(link.reflected / r.rotor, 3) + "×"],
          [
            "Contact mode",
            r.stiffness
              ? fmt(
                  Math.sqrt(
                    r.stiffness * (1 / load + link.scale ** 2 / r.rotor),
                  ) /
                    (2 * Math.PI),
                  2,
                ) + " Hz"
              : "Rigid",
          ],
          [
            "External",
            fmt(s.history.at(-1)!.disturbance, 3) + (r.rotary ? " N·m" : " N"),
          ],
        ]}
      />
      <p>
        Count density determines the staircase. The motor signal is converted to
        output units. The contact frequency assumes an engaged lossless two-body
        spring. Backlash, damping and the servo alter the observed spectrum.{" "}
        {linearMotor(r)
          ? "The scale reports linear distance."
          : "One physical motor turn gives " +
            fmt(transmission(r).scale * Math.PI * 2, 6) +
            " " +
            x +
            " at the ideal output."}
      </p>
    </div>
  );
}
