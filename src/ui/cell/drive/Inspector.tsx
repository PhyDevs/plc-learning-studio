import { useState } from "react";
import {
  blocks,
  commandExample,
  electrical,
} from "../../../content/cell/chain";
import { transmission } from "../../../simulation/cell/physics";
import { effortLimit } from "../../../simulation/cell/technologies";
import { hardwareLimit } from "../../../simulation/cell/motion";
import {
  linearMotor,
  native,
  type Setup,
} from "../../../simulation/cell/drive/config";
import { now, type Trial } from "../../../simulation/cell/drive/simulation";
import { telemetry } from "../../../simulation/cell/systems";
import { technology } from "../../../content/cell/systems";
import { Metrics, fmt } from "../shared";
import { StructuredText } from "../../runtime/Inspector";

export interface PanelProps {
  p: Setup;
  trial: Trial;
  side: 0 | 1;
  period: number;
}
export function Chain({ p, trial, side, period }: PanelProps) {
  const [chosen, pick] = useState(2);
  const r = p.rig,
    c = p.controls[side],
    a = trial.pair[side],
    s = a.station,
    m = s.motor,
    l = a.control,
    f = a.sensor;
  const x = r.rotary ? "rad" : "m",
    e = linearMotor(r) ? "N" : "N·m",
    t = telemetry(s, r);
  const n = (v: number, u = "") => fmt(v, 5) + " " + u;
  const bypass = native(r);
  const values: string[][] = [
    [
      trial.pending?.command ?? trial.order?.command ?? "Ready",
      m.command ?? "None",
      "Scan " + trial.scans,
      period + " ms · link " + p.communication + " ms",
    ],
    [
      m.command ?? "Idle",
      n(m.reference.x, x),
      n(m.reference.v, x + "/s"),
      p.motionMs +
        " ms · " +
        (p.profile.smooth ? "S-curve" : "Trapezoid / triangle"),
    ],
    [
      n(l.error, x),
      n(l.speedDemand, x + "/s"),
      bypass ? "Monitor only" : c.mode,
      c.positionMs + " ms · Kp " + c.kp,
    ],
    [
      n(l.velocityError, x + "/s"),
      n(l.unlimited, e),
      bypass ? "Native drive" : n(l.integral, e) + " integral",
      c.velocityMs + " ms · P " + c.kv + " I " + c.ki + " D " + c.kd,
    ],
    [
      n(l.currentTarget, "A"),
      n(l.current, "A"),
      l.saturated ? "Limited" : "Tracking",
      c.currentMs + " ms · τ " + c.currentTau + " ms",
    ],
    [
      n(l.current, "A"),
      n(m.torque, e),
      n(t.motorSpeed, linearMotor(r) ? "m/s" : "rad/s"),
      n(p.constant, e + "/A"),
    ],
    [
      n(m.x, x),
      n(s.force, r.rotary ? "N·m" : "N"),
      n(m.x - s.load.x, x) + " Δ",
      n(t.scale, "scale"),
    ],
    [
      n(s.force, r.rotary ? "N·m" : "N"),
      n(s.load.x, x),
      n(s.load.v, x + "/s"),
      p.mechanicalMs +
        " ms · " +
        n(
          r.load *
            (trial.loadAt >= 0 && now(trial) >= trial.loadAt
              ? p.loadFactor
              : 1),
          r.rotary ? "kg·m²" : "kg",
        ),
    ],
    [
      f.measured.counts + " counts",
      n(f.measured.x, x),
      c.encoder + " side",
      c.delay + " ms delay",
    ],
    [
      n(f.rawVelocity, x + "/s"),
      n(f.speed, x + "/s"),
      n(f.derivative, x + "/s²"),
      "τ " + c.filter + " ms",
    ],
    [
      n(l.current, "A"),
      n(l.currentTarget - l.current, "A error"),
      n(l.heat * 100, "% thermal"),
      n(c.currentLimit, "A limit"),
    ],
  ];
  const node = (i: number) => (
    <button key={i} aria-pressed={i === chosen} onClick={() => pick(i)}>
      <span>{blocks[i][0]}</span>
      <code>{values[i][1]}</code>
    </button>
  );
  return (
    <div className="vc-panel dc-loop">
      <div className="vc-row">
        <h3>Command and feedback</h3>
        <span>
          Inspect {side ? "B" : "A"} · {now(trial)} ms
        </span>
      </div>
      <div className="dc-path">{[0, 1, 2, 3, 4, 5, 6, 7].map(node)}</div>
      <div className="dc-return">{[8, 9, 10].map(node)}</div>
      <div className="vc-row">
        <h4>{blocks[chosen][0]}</h4>
        <small lang="de">{blocks[chosen][1]}</small>
      </div>
      <Metrics
        items={["Input", "Output", "State", "Setting"].map((label, i) => [
          label,
          values[chosen][i],
        ])}
      />
      <p>{blocks[chosen][2]}</p>
      {bypass && (
        <p>
          The {technology[r.technology].drive} uses its own effort law. The
          position and speed corrections are shown for observation only. The
          encoder does not close these loops.
        </p>
      )}
      <details>
        <summary>Why cascade several loops?</summary>
        <p>
          Fast current regulation makes effort predictable for the speed loop.
          The speed loop handles disturbances before the position loop sees much
          displacement. A single position PID would have to cope with current
          dynamics, inertia and position at once. Each inner loop still needs
          time to respond. Sampling faster alone cannot compensate for delay or
          flexible mechanics.
        </p>
        <p>
          At the same timestamp the model samples a PLC command, delivers due
          messages, updates the trajectory, reads feedback, runs due
          outer-to-inner loops and integrates held effort. Counts since reset
          follow.
        </p>
        <Metrics
          items={Object.entries(a.counts).map(([name, value]) => [name, value])}
        />
      </details>
    </div>
  );
}
export function Motor({ p, trial, side }: PanelProps) {
  const a = trial.pair[side],
    r = p.rig,
    s = a.station,
    l = a.control,
    c = p.controls[side];
  const k = transmission(r).scale,
    omega = s.motor.v / k;
  const base = r.baseSpeed!,
    linear = linearMotor(r),
    u = linear ? "N" : "N·m",
    v = linear ? "m/s" : "rad/s";
  const speed = Math.max(2 * base, Math.abs(omega) * 1.1);
  const x = (w: number) => 52 + (428 * w) / speed,
    y = (q: number) => 192 - (q * 154) / r.torqueLimit;
  const line = (peak: number) =>
    Array.from({ length: 101 }, (_, i) => {
      const w = (speed * i) / 100;
      return x(w) + "," + y(effortLimit({ ...r, torqueLimit: peak }, w));
    }).join(" ");
  const tech = technology[r.technology];
  return (
    <div className="vc-panel">
      <div className="vc-row">
        <h3>{tech.name}</h3>
        <small>{tech.german}</small>
      </div>
      <p>
        {tech.field}{" "}
        {r.technology === "stepper"
          ? "The pulse driver uses an illustrative 200 steps per revolution and reports lost electrical periods."
          : "Ratings are illustrative. Change them in Plant & drive."}
      </p>
      <svg
        viewBox="0 0 510 228"
        className="dc-envelope"
        role="img"
        aria-label="Illustrative magnitude envelope with live effort and speed"
      >
        <path d="M52 28v164h428" fill="none" stroke="var(--muted)" />
        <polygon
          points={"52,192 " + line(r.torqueLimit) + " 480,192"}
          fill="var(--vc-gold)"
          opacity=".15"
        />
        <polygon
          points={"52,192 " + line(p.rated) + " 480,192"}
          fill="var(--vc-ok)"
          opacity=".21"
        />
        <polyline
          points={line(r.torqueLimit)}
          stroke="var(--vc-gold)"
          strokeWidth="2"
          fill="none"
        />
        <polyline
          points={line(p.rated)}
          stroke="var(--vc-ok)"
          strokeWidth="2"
          fill="none"
        />
        <path
          d={`M${x(base)} 31V192`}
          stroke="var(--muted)"
          strokeDasharray="4 3"
        />
        <path
          d={`M52 ${y(Math.min(p.constant * c.currentLimit, r.torqueLimit))}H480`}
          stroke="var(--accent)"
          strokeDasharray="3 5"
        />
        <circle
          cx={x(Math.abs(omega))}
          cy={y(Math.abs(s.motor.torque))}
          r="5"
          fill="var(--accent)"
          stroke="var(--text)"
          strokeWidth="2"
        />
        <g fontSize="12" fill="var(--text)">
          <text x="8" y="19">
            {u}
          </text>
          <text x="4" y="43">
            {fmt(r.torqueLimit)}
          </text>
          <text x="36" y="207">
            0
          </text>
          <text x={x(base)} y="209" textAnchor="middle">
            {fmt(base)} {v}
          </text>
          <text x="480" y="209" textAnchor="end">
            {fmt(speed, 1)} {v}
          </text>
        </g>
      </svg>
      <p>
        Illustrative ratings · {fmt(p.rated)} {u} continuous and{" "}
        {fmt(r.torqueLimit)} {u} peak. Green continuous region, amber
        intermittent region, cyan current ceiling and operating point.{" "}
        {r.technology === "stepper"
          ? "The pulse drive uses a smooth torque roll-off instead of a constant-power transition."
          : "Above base speed the idealized constant-power envelope reduces effort inversely with speed. This illustrates voltage constraints and field weakening without solving flux."}
      </p>
      <Metrics
        items={[
          ["Motor speed", fmt(omega, 2) + " " + v],
          ["Applied", fmt(s.motor.torque) + " " + u],
          ["Power", fmt(s.power, 2) + " W"],
          ["Thermal proxy", fmt(l.heat * 100, 1) + "%"],
          ["Absorbed work", fmt(s.generated, 2) + " J"],
          ["Positive work", fmt(a.energy, 2) + " J"],
          ["Current", fmt(l.current) + " A"],
          ["Effort ceiling", fmt(l.limit) + " " + u],
        ]}
      />
      {r.technology === "induction" && (
        <p>
          Field speed {fmt(s.hz * Math.PI)} rad/s · Slip speed{" "}
          {fmt(s.hz * Math.PI - omega)} rad/s. A linear slip law is used near
          synchronous speed.
        </p>
      )}
      {r.technology === "stepper" && (
        <p>
          Net missed full steps · {s.missed}. The model drops groups of four
          beyond its synchronism window. No microstep accuracy is implied.
        </p>
      )}
      <p>
        Electrical path · conceptual only. Effort is proportional to equivalent
        current. The thermal state follows squared current relative to rated
        current. At 100% the model limits peak effort to the continuous rating.
      </p>
      {electrical.map(([name, body]) => (
        <details key={name}>
          <summary>{name}</summary>
          <p>{body}</p>
        </details>
      ))}
    </div>
  );
}

export function Lifecycle({
  p,
  trial,
  side,
  openLesson,
}: { openLesson: (id: string) => void } & PanelProps) {
  const a = trial.pair[side],
    m = a.station.motor,
    r = p.rig,
    units = r.rotary ? "rad" : "m";
  return (
    <div className="vc-panel">
      <h3>Axis lifecycle · {side ? "B" : "A"}</h3>
      <Metrics
        items={[
          ["Drive", m.enabled ? "Enabled" : "Off"],
          ["Reference", m.homed ? "Valid" : "Unknown"],
          ["Datum search", a.search],
          [
            "Machine position",
            m.homed ? fmt(m.measured + a.offset, 5) + " " + units : "—",
          ],
          ["Home shift", fmt(a.offset, 5) + " " + units],
          [
            "Brake",
            r.system !== "lift"
              ? "—"
              : a.applyUntil
                ? "Closing"
                : a.station.brakeMs
                  ? "Held"
                  : "Open",
          ],
          ["Software ±", p.software + " " + units],
          ["Hardware ±", hardwareLimit(r) + " " + units],
        ]}
      />
      <div className="dc-log">
        {a.events.length ? (
          a.events.map((v, i) => <code key={i}>{v}</code>)
        ) : (
          <p>Queue a command to record axis state changes.</p>
        )}
      </div>
      <p>
        Start powered and referenced. Power off at rest, power on, then home if
        required. The index search captures the first marker beyond the switch.
        Try MC_MoveRelative twice and compare it with two absolute moves. Queue
        MC_Stop during travel. After a fault, remove the condition, issue
        MC_Reset, enable again and recover the datum. Reset restores the virtual
        fixture if travel is exhausted.
      </p>
      <div className="editor-panel">
        <StructuredText code={commandExample} label="Illustrative cyclic ST" />
      </div>
      <p>
        Generic PLCopen-inspired single requests. A real cyclic block has
        vendor-specific execution, ownership and status rules. Compare with the
        pinned AxoDrive example and the hardware mapping lesson.
      </p>
      <div className="vc-links">
        <button onClick={() => openLesson("scan")}>PLC scan ↗</button>
        <button onClick={() => openLesson("ax-hardware")}>
          SIMATIC AX hardware ↗
        </button>
        <button onClick={() => openLesson("axopen-drive")}>
          AXOpen drive ↗
        </button>
      </div>
    </div>
  );
}
