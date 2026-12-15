import { useState } from "react";
import { advance, fresh, type BenchState } from "../../simulation/cell/bench";
import {
  commands,
  defaults,
  hardwareLimit,
  healthy,
  travelLimit,
  type Axis,
  type Command,
  type Tuning,
} from "../../simulation/cell/motion";
import {
  clamp,
  energy,
  stoppingDistance,
  tau,
  transmission,
} from "../../simulation/cell/physics";
import { commandHelp, experiments } from "../../content/cell/motion";
import type { Device } from "../../content/cell/hardware";
import { Inspector } from "./Inspector";
import {
  fmt,
  Metrics,
  Scope,
  Slider,
  Toggle,
  Toolbar,
  useClock,
  type View,
} from "./shared";

function Axes({ a, p }: { a: Axis; p: Tuning }) {
  const k = travelLimit(p);
  const pixel = (x: number) => 350 + 265 * clamp(x / k, -1.1, 1.1);
  const angle = (x: number) => (x * 360) / tau;
  const ticks = Array.from({ length: 21 }, (_, i) => i);
  return (
    <svg
      className="vc-axis"
      viewBox="0 0 700 184"
      role="img"
      aria-label="Axis demand in cyan, actual position in amber"
    >
      <rect width="700" height="184" rx="8" fill="#0b1624" />
      {p.rotary ? (
        <g transform="translate(350 90)">
          <circle r="71" fill="#15293d" stroke="#6684a1" strokeWidth="5" />
          {Array.from({ length: 36 }, (_, i) => (
            <path
              key={i}
              d="M0 -69v7"
              transform={`rotate(${i * 10})`}
              stroke="#8ca4bc"
              strokeWidth="2"
            />
          ))}
          <circle r="47" fill="#273c53" stroke="#446582" strokeWidth="2" />
          <path
            d="M0 0V-63"
            transform={`rotate(${angle(a.reference.x)})`}
            stroke="#5ce5da"
            strokeWidth="5"
            strokeDasharray="5 3"
          />
          <path
            d="M0 0V-54"
            transform={`rotate(${angle(a.x)})`}
            stroke="#ffc278"
            strokeWidth="6"
          />
          <circle r="10" fill="#7396b7" />
          <text x="-305" y="-25" fill="#93b3cc" fontSize="16">
            OUTPUT SHAFT
          </text>
          <text x="-305" y="12" fill="#ffc278" fontSize="24">
            {fmt(a.x)} rad
          </text>
          <text x="114" y="-25" fill="#93b3cc" fontSize="16">
            MOTOR SPEED
          </text>
          <text x="114" y="12" fill="#98eadd" fontSize="22">
            {fmt(a.v * p.ratio)} rad/s
          </text>
        </g>
      ) : (
        <>
          <rect
            x="53"
            y="63"
            width="594"
            height="60"
            rx="7"
            stroke="#526a82"
            fill="#22364c"
          />
          <path d="M60 72h580M60 113h580" stroke="#708da9" strokeWidth="6" />
          <path
            d="M60 93h580"
            stroke="#859aab"
            strokeWidth="18"
            strokeDasharray="4 4"
            strokeDashoffset={(-8 * a.x) / p.lead}
          />
          {ticks.map((i) => (
            <path
              key={i}
              d={`M${85 + i * 26.5} 131v${i % 5 === 0 ? 13 : 6}`}
              stroke="#cedfec"
              strokeWidth="1.5"
            />
          ))}
          {[58.5, 641.5].map((x) => (
            <rect
              key={x}
              x={x - 5}
              y="61"
              width="10"
              height="62"
              fill="#d86366"
            />
          ))}
          {[85, 615].map((x) => (
            <path
              key={x}
              d={`M${x} 49v80`}
              stroke="#ff9685"
              strokeDasharray="4 3"
              strokeWidth="2"
            />
          ))}
          <g transform={`translate(${pixel(a.x)} 93)`}>
            <rect
              x="-24"
              y="-38"
              width="48"
              height="76"
              rx="5"
              fill="#ca8739"
              stroke="#ffd99d"
            />
            <path d="M0 -33v66" stroke="#ffe0a9" strokeWidth="4" />
          </g>
          <path
            d={`M${pixel(a.reference.x)} 40v99`}
            stroke="#5ce5da"
            strokeDasharray="5 3"
            strokeWidth="4"
          />
          <text x="37" y="31" fill="#a5c3dc" fontSize="15">
            X · SCREW AXIS
          </text>
          <text x="454" y="31" fill="#ffb799" fontSize="15">
            Travel ends ±0.55 m
          </text>
          <g fill="#acc6dc" fontSize="16" textAnchor="middle">
            <text x="85" y="165">
              −0.5 m
            </text>
            <text x="350" y="165">
              0
            </text>
            <text x="615" y="165">
              +0.5 m
            </text>
          </g>
        </>
      )}
    </svg>
  );
}

function Charts({ s, unit }: { s: BenchState; unit: string }) {
  const [picked, pick] = useState(-1);
  const data = s.samples;
  const cursor =
    picked < 0 ? data.length - 1 : Math.min(data.length - 1, picked);
  const { ms, axis: a } = data[cursor];
  const plots: [string[], string, (a: Axis) => number[]][] = [
    [["Target x", "Actual x"], unit, (a) => [a.reference.x, a.x]],
    [["Target v", "Actual v"], unit + "/s", (a) => [a.reference.v, a.v]],
    [["Target a", "Actual a"], unit + "/s²", (a) => [a.reference.a, a.a]],
    [["Motor torque"], "N·m", (a) => [a.torque]],
    [["Following error"], unit, (a) => [a.error]],
  ];
  return (
    <div className="vc-panel">
      <div className="vc-row">
        <h3>Motion traces</h3>
        <span>
          {data[0].ms} – {s.ms} ms
        </span>
      </div>
      <p>
        Each new move starts a trace. Stop extends it. Last 1,600 scans,
        horizontal spacing by scan. Hover or use the cursor to compare samples.
      </p>
      <Slider
        label="Trace cursor"
        value={cursor}
        min={0}
        max={data.length - 1}
        step={1}
        set={pick}
      />
      <div className="vc-row">
        <code>
          {ms} ms · {a.phase}
        </code>
        <button onClick={() => pick(-1)}>Latest sample</button>
      </div>
      {plots.map(([labels, u, read]) => (
        <Scope
          key={u}
          labels={labels}
          unit={u}
          data={data.map((r) => read(r.axis))}
          cursor={cursor}
          select={pick}
        />
      ))}
    </div>
  );
}
function Dynamics({ p, a }: { p: Tuning; a: Axis }) {
  const m = transmission(p),
    omega = a.v / m.scale;
  const unit = p.rotary ? "rad" : "m";
  return (
    <div className="vc-panel vc-lessons">
      <h3>From shaft to load</h3>
      <p>
        Let i be motor turns per output turn. The ideal reduction gives ωout =
        ωmotor/i and τout = iτmotor. At a fixed motor speed, greater reduction
        slows the output. For the same commanded table speed it increases
        required motor speed.
      </p>
      <Metrics
        items={[
          ["At 100 rad/s input", fmt(100 * m.scale) + " " + unit + "/s"],
          ["At 1 N·m input", fmt(p.ratio) + " N·m out"],
          ["Feedback quantum", fmt(m.quantum, 7) + " " + unit],
          ["Reflected J", fmt(m.reflected, 7) + " kg·m²"],
        ]}
      />
      <p>
        {p.rotary
          ? "Angle θout = θmotor/i. The reflected inertia is Jload/i²."
          : "With lead L, travel x = θmotor L/(2πi). The scaling k = L/(2πi) gives v = kωmotor and ideal thrust F = τmotor/k. A translating mass m reflects as mk²."}{" "}
        Add motor inertia to get Jtotal.
      </p>
      <p>
        Without net force velocity persists. To accelerate a mass, ΣF = ma. The
        load pushes back on the screw with equal and opposite force. At the
        shaft, Jtotal α = τmotor − bω. The controller adds tracking corrections
        to predicted torque and clamps the result.
      </p>
      <Metrics
        items={[
          ["Shaft ω", fmt(omega, 2) + " rad/s"],
          ["Mechanical P", fmt(a.torque * omega, 2) + " W"],
          ["Kinetic energy", fmt(energy(m.inertia, omega)) + " J"],
          [
            "Ideal stop",
            fmt(stoppingDistance(a.v, p.deceleration), 5) + " " + unit,
          ],
        ]}
      />
      <p>
        P = τω, negative when absorbing energy. E = ½Jtotalω² includes rotor and
        reflected load. The ideal distance v²/(2d) assumes constant deceleration
        d from now, without command delay or jerk limits.
      </p>
      <p>
        Position error = demand − quantized encoder reading. Motion traces show
        continuous plant position and velocity. Velocity sensing is ideal. The
        controller uses 3600 s⁻² position gain and 110 s⁻¹ velocity gain. No
        backlash, current dynamics, gravity, compliance, thermal or motor speed
        envelope is modeled.
      </p>
    </div>
  );
}

export function Bench({
  active,
  openLesson,
  compare,
}: View & { compare: (p: Tuning) => void }) {
  const [p, set] = useState(() => defaults());
  const [s, save] = useState(() => fresh(p));
  const [d, inject] = useState(healthy);
  const [target, aim] = useState(0.3);
  const [reverse, direction] = useState(false);
  const [device, select] = useState<Device>("servo");
  const [single, singleStep] = useState(false);
  const a = s.axis,
    unit = p.rotary ? "rad" : "m",
    scale = p.rotary ? 10 : 1;
  const clock = useClock(active, (count, duration) => {
    let next = s;
    for (let i = 0; i < count; i++) {
      const before = next.axis;
      next = advance(next, p, d, duration);
      if (next.axis.fault || (before.profile && !next.axis.profile)) {
        clock.play(false);
        break;
      }
    }
    save(next);
  });
  function reset(rotary = p.rotary) {
    const tuning = defaults(rotary);
    clock.play(false);
    set(tuning);
    save(fresh(tuning));
    inject(healthy);
    aim(rotary ? 3 : 0.3);
    direction(false);
  }
  function issue(command: Command) {
    const next = advance(s, p, d, clock.ms, {
      command,
      distance: target,
      reverse,
    });
    save(next);
    clock.play(
      !single && !!next.axis.profile && (!next.axis.notice || clock.playing),
    );
  }
  const numeric = (
    key: keyof Tuning,
    label: string,
    min: number,
    max: number,
    step: number,
    u: string,
  ) => (
    <Slider
      label={label}
      min={min}
      max={max}
      step={step}
      unit={u}
      value={Number(p[key])}
      set={(v) => set({ ...p, [key]: v })}
    />
  );
  return (
    <>
      <Toolbar clock={clock} reset={() => reset()}>
        <select
          aria-label="Axis type (resets bench)"
          value={p.rotary ? "rotary" : "linear"}
          onChange={(e) => reset(e.target.value === "rotary")}
        >
          <option value="linear">Linear axis</option>
          <option value="rotary">Rotary axis</option>
        </select>
        <Toggle
          on={single}
          set={(v) => {
            singleStep(v);
            clock.play(false);
          }}
          label="Step commands"
        />
      </Toolbar>
      <div className="vc-grid vc-bench">
        <div className="vc-stack">
          <div className="vc-panel">
            <div className="vc-row">
              <span className="vc-chip">{a.phase}</span>
              <strong>{a.command ?? "Axis A1"}</strong>
              <code>
                #{s.cycle} · {s.ms} ms
              </code>
            </div>
            <Axes a={a} p={p} />
            <button onClick={() => compare(p)}>
              New comparison ·{" "}
              {p.rotary ? "Geared axis vs torque motor" : "This screw vs belt"}{" "}
              ↗
            </button>
            <Metrics
              items={[
                ["Power", a.enabled ? "Enabled" : "Off"],
                ["Reference", a.homed ? "Homed" : "Unknown"],
                ["Demand", fmt(a.reference.x, 5) + " " + unit],
                ["Encoder", fmt(a.measured, 5) + " " + unit],
              ]}
            />
            {(a.fault || a.notice) && (
              <div className="vc-alert">
                {[a.fault, a.notice].filter(Boolean).join(" · ")}
              </div>
            )}
            <p>
              1 · MC_Power to enable. 2 · MC_Home to reference. 3 ·
              MC_MoveAbsolute to position. Each request executes one scan and
              plays to completion unless Step commands is checked.
            </p>
            <div className="vc-commands">
              {commands.map((command) => (
                <button
                  key={command}
                  title={commandHelp[command]}
                  aria-pressed={a.command === command}
                  onClick={() => issue(command)}
                >
                  {command}
                </button>
              ))}
            </div>
            {a.command && <p>{commandHelp[a.command]}</p>}
            <Slider
              label="Absolute target / relative offset"
              value={target}
              min={-hardwareLimit(p)}
              max={hardwareLimit(p)}
              step={scale * 0.005}
              unit={unit}
              set={aim}
            />
            <Toggle
              label="Reverse velocity command"
              on={reverse}
              set={direction}
            />
            <p>
              Software ±{travelLimit(p)} {unit} · Hardware ±{hardwareLimit(p)}{" "}
              {unit}. A trip freezes the model. Remove the disturbance,
              MC_Reset, power and home again. Changing axis type resets the
              bench.
            </p>
          </div>
          <Charts s={s} unit={unit} />
          <Dynamics a={a} p={p} />
          <div className="vc-links">
            <span>Compare with</span>
            <button onClick={() => openLesson("axopen-drive")}>
              AxoDrive · Absolute move ↗
            </button>
            <button onClick={() => openLesson("ax-hardware")}>
              SIMATIC AX hardware ↗
            </button>
          </div>
        </div>
        <div className="vc-stack">
          <div className="vc-panel vc-tune">
            <h3>Profile & mechanics</h3>
            <fieldset disabled={!!a.profile}>
              <legend>Configure before a move</legend>
              <div className="vc-segment">
                {["Trapezoid", "S-curve"].map((name, i) => (
                  <button
                    key={name}
                    aria-pressed={p.smooth === !!i}
                    onClick={() => set({ ...p, smooth: !!i })}
                  >
                    {name}
                  </button>
                ))}
              </div>
              {numeric(
                "speed",
                "Speed",
                0.05 * scale,
                0.6 * scale,
                0.01 * scale,
                unit + "/s",
              )}
              {numeric(
                "acceleration",
                "Acceleration",
                0.2 * scale,
                3 * scale,
                0.1 * scale,
                unit + "/s²",
              )}
              {numeric(
                "deceleration",
                "Deceleration",
                0.2 * scale,
                3 * scale,
                0.1 * scale,
                unit + "/s²",
              )}
              {p.smooth &&
                numeric("jerk", "Jerk", scale, 30 * scale, scale, unit + "/s³")}
              {numeric("ratio", "Reduction i", 1, 10, 1, ": 1")}
              {!p.rotary &&
                numeric("lead", "Screw lead", 0.005, 0.05, 0.001, "m/rev")}
              {numeric("counts", "Encoder", 128, 16384, 128, "counts/rev")}
            </fieldset>
            <small>Live dynamics</small>
            {p.rotary
              ? numeric("load", "Load inertia", 0.005, 0.25, 0.005, "kg·m²")
              : numeric("load", "Load mass", 5, 300, 5, "kg")}
            {numeric("rotor", "Rotor inertia", 0.0001, 0.001, 0.0001, "kg·m²")}
            {numeric("friction", "Viscous drag", 0, 0.004, 0.0001, "N·m·s/rad")}
            {numeric("torqueLimit", "Torque ceiling", 0.05, 2, 0.05, "N·m")}
            {numeric(
              "errorLimit",
              "Error limit",
              0.005 * scale,
              0.1 * scale,
              0.005 * scale,
              unit,
            )}
            <div className="vc-toggles">
              <Toggle
                label="Closed loop"
                on={p.closedLoop}
                set={(closedLoop) => set({ ...p, closedLoop })}
              />
              <Toggle
                label="Jam axis"
                on={d.jam}
                set={(jam) => inject({ ...d, jam })}
              />
              <Toggle
                label="Hardware limit"
                on={d.limit}
                set={(limit) => inject({ ...d, limit })}
              />
            </div>
          </div>
          <div className="vc-panel">
            <h3>Bench experiments</h3>
            {experiments.map(([title, text]) => (
              <details key={title}>
                <summary>{title}</summary>
                <p>{text}</p>
              </details>
            ))}
            <p>
              PLCopen-inspired single requests in TypeScript. No Execute pins,
              buffering, certified function blocks or vendor behavior. Busy
              moves reject other position requests. Compare with AxoDrive, where
              the learner supplies the device feedback.
            </p>
          </div>
          <Inspector device={device} select={select} />
        </div>
      </div>
    </>
  );
}
