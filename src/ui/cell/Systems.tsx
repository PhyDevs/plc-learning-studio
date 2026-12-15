import { useState } from "react";
import { ArrowRightLeft, Home, Power, RotateCcw } from "lucide-react";
import { lessons, technology } from "../../content/cell/systems";
import {
  arcScale,
  motorsFor,
  preset,
  running,
  standardStroke,
  systems,
  type System,
  type Station,
  type Rig,
  type Stroke,
} from "../../simulation/cell/systems";
import {
  canMove,
  issue,
  ready,
  tick,
  type Pair,
  type Trial,
} from "../../simulation/cell/comparison";
import type { Command } from "../../simulation/cell/motion";
import type { Feedback, Technology } from "../../simulation/cell/technologies";
import { fmt, Scope, Slider, Toggle, Toolbar, useClock } from "./shared";
import { Mechanism } from "./Mechanism";
import { Readouts, SystemInspector, TechnologyTable } from "./SystemInspector";
import "./systems.css";

export function Settings({
  rig: p,
  driveLab = false,
  change,
  disabled,
}: {
  rig: Rig;
  driveLab?: boolean;
  change: (r: Rig) => void;
  disabled: boolean;
}) {
  const key = (
    name: keyof Rig,
    label: string,
    min: number,
    max: number,
    step: number,
    unit: string,
    scale = 1,
  ) => (
    <Slider
      label={label}
      min={min}
      max={max}
      step={step}
      unit={unit}
      value={Number(p[name]) * scale}
      set={(v) => change({ ...p, [name]: v / scale })}
    />
  );
  const linear = p.technology === "linear";
  return (
    <details>
      <summary>Mechanical & electrical settings</summary>
      <fieldset disabled={disabled}>
        <label>
          Encoder{" "}
          <select
            value={p.feedback}
            onChange={(e) =>
              change({ ...p, feedback: e.target.value as Feedback })
            }
          >
            <option value="absolute">Absolute</option>
            <option value="incremental">Incremental</option>
          </select>
        </label>
        {linear
          ? key("counts", "Linear resolution", 1000, 500000, 1000, "counts/m")
          : key("counts", "Encoder counts", 128, 65536, 128, "/rev")}
        {p.rotary
          ? key("load", "Table inertia", 0.005, 0.25, 0.005, "kg·m²")
          : key("load", "Moving mass", 5, 160, 1, "kg")}
        {linear
          ? key("rotor", "Mover mass", 1, 15, 0.5, "kg")
          : key("rotor", "Motor inertia", 0.0001, 0.02, 0.0001, "kg·m²")}
        {linear
          ? key("torqueLimit", "Force ceiling", 10, 300, 5, "N")
          : key("torqueLimit", "Torque ceiling", 0.1, 5, 0.05, "N·m")}
        {linear
          ? key("friction", "Viscous resistance", 0, 100, 1, "N·s/m")
          : key("friction", "Viscous resistance", 0, 0.03, 0.0001, "N·m·s/rad")}
        {p.stiffness > 0 && (
          <>
            {key("ratio", "Gear reduction", 1, 20, 1, "∶ 1")}
            {p.geometry === "screw" &&
              key("lead", "Screw lead", 5, 50, 1, "mm/rev", 1000)}
            {(p.geometry === "pulley" || p.geometry === "pinion") &&
              key(
                "diameter",
                p.system === "belt"
                  ? "Pulley pitch Ø"
                  : p.system === "rack"
                    ? "Pinion pitch Ø"
                    : "Drum Ø",
                20,
                160,
                2,
                "mm",
                1000,
              )}
            {key("efficiency", "Efficiency", 50, 100, 1, "%", 100)}
            {p.rotary
              ? key("stiffness", "Coupling stiffness", 50, 2000, 10, "N·m/rad")
              : key(
                  "stiffness",
                  "Link stiffness",
                  25000,
                  4000000,
                  25000,
                  "N/m",
                )}
            {key(
              "backlash",
              "Reversal gap",
              0,
              p.rotary ? 20 : 5,
              0.01,
              p.rotary ? "mrad" : "mm",
              1000,
            )}
          </>
        )}
        {p.system === "lift" && (
          <>
            {key("gravity", "Gravity", 0, 12, 0.01, "m/s²")}
            {!driveLab && (
              <Toggle
                label="Gravity compensation"
                on={p.compensate}
                set={(compensate) => change({ ...p, compensate })}
              />
            )}
          </>
        )}
        {p.technology === "induction" &&
          key("hz", "VFD frequency ceiling", 0, 60, 1, "Hz")}
        <button onClick={() => change(preset(p.system, p.technology))}>
          <RotateCcw />
          Restore drive settings
        </button>
      </fieldset>
    </details>
  );
}
type Plot = "Travel" | "Velocity" | "Acceleration" | "Position error" | "Power";
const plots: Record<Plot, [string, (s: Station, p: Rig) => number]> = {
  Travel: ["m", (s, p) => s.load.x * arcScale(p)],
  Velocity: ["m/s", (s, p) => s.load.v * arcScale(p)],
  Acceleration: ["m/s²", (s, p) => s.load.a * arcScale(p)],
  "Position error": [
    "mm",
    (s, p) => (s.motor.reference.x - s.load.x) * arcScale(p) * 1000,
  ],
  Power: ["W", (s) => s.power],
};
const drivePlots = [
  "Travel",
  "Velocity",
  "Acceleration",
  "Effort",
  "Feedback",
] as const;
type DrivePlot = (typeof drivePlots)[number];
function driveCurve(
  name: DrivePlot,
  p: Rig,
): [string, string[], (s: Station) => number[]] {
  const x = p.rotary ? "rad" : "m";
  switch (name) {
    case "Travel":
      return [x, ["Command", "Load"], (s) => [s.motor.reference.x, s.load.x]];
    case "Velocity":
      return [
        x + "/s",
        ["Command", "Load"],
        (s) => [s.motor.reference.v, s.load.v],
      ];
    case "Acceleration":
      return [
        x + "/s²",
        ["Command", "Load"],
        (s) => [s.motor.reference.a, s.load.a],
      ];
    case "Effort":
      return [
        p.technology === "linear" ? "N" : "N·m",
        ["Required", "Applied"],
        (s) => [s.required, s.motor.torque],
      ];
    case "Feedback":
      return [
        p.rotary ? "mrad" : "mm",
        ["Motor error", "Load error"],
        (s) => [1000 * s.motor.error, 1000 * (s.motor.reference.x - s.load.x)],
      ];
  }
}
function ComparePlots({ t, rigs }: { t: Trial; rigs: Pair<Rig> }) {
  const [picked, pick] = useState(-1);
  const [plot, choose] = useState<Plot>("Travel");
  const [drivePlot, setPlot] = useState<DrivePlot>("Effort");
  const [side, inspect] = useState<"Both" | "A" | "B">("Both");
  const index =
    picked < 0 ? t.history.length - 1 : Math.min(t.history.length - 1, picked);
  const [unit, read] = plots[plot];
  const i = side === "A" ? 0 : 1;
  const [driveUnit, labels, individual] = driveCurve(drivePlot, rigs[i]);
  const data = t.history.map(({ stations }) =>
    side === "Both"
      ? [read(stations[0], rigs[0]), read(stations[1], rigs[1])]
      : individual(stations[i]),
  );
  return (
    <div className="vc-panel ms-plots">
      <div className="vc-row">
        <h3>Motion traces</h3>
        <div className="vc-segment">
          {(["Both", "A", "B"] as const).map((x) => (
            <button
              key={x}
              aria-pressed={side === x}
              onClick={() => inspect(x)}
            >
              {x === "Both" ? "Compare loads" : "Drive " + x}
            </button>
          ))}
        </div>
      </div>
      <div className="vc-segment">
        {side === "Both"
          ? (Object.keys(plots) as Plot[]).map((name) => (
              <button
                key={name}
                onClick={() => choose(name)}
                aria-pressed={plot === name}
              >
                {name}
              </button>
            ))
          : drivePlots.map((name) => (
              <button
                key={name}
                onClick={() => setPlot(name)}
                aria-pressed={drivePlot === name}
              >
                {name}
              </button>
            ))}
      </div>
      <Scope
        data={data}
        labels={side === "Both" ? ["A", "B"] : labels}
        unit={side === "Both" ? unit : driveUnit}
        cursor={index}
        select={pick}
      />
      <div className="vc-row">
        <Slider
          label="Inspect scan"
          value={index}
          min={0}
          max={t.history.length - 1}
          step={1}
          set={pick}
        />
        <code>{t.history[index].time} ms</code>
        <button onClick={() => pick(-1)}>Latest</button>
      </div>
      <p>
        {t.history[0].time}–{t.ms} ms · {t.history.length} samples spaced by
        scan. The drawings show the latest state.{" "}
        {side === "Both"
          ? "For comparison the table reports arc travel at a 0.10 m radius."
          : "Individual traces use native axis units. The required effort assumes ideal tracking with gravity compensation."}
      </p>
    </div>
  );
}
export const initialPair = (): Pair<Rig> => [preset("screw"), preset("belt")];
export function Systems({
  investigate,
  active,
  initial,
}: {
  active: boolean;
  initial: Pair<Rig>;
  investigate: (rig: Rig) => void;
}) {
  const [rigs, set] = useState(initial);
  const [trial, save] = useState(() => ready(initial));
  const [stroke, tune] = useState(standardStroke);
  const [focus, select] = useState<0 | 1>(0);
  const [stepMode, byStep] = useState(false);
  const busy = trial.stations.some(running);
  const fault = trial.stations.some((s) => s.motor.fault);
  const powered = trial.stations.every((s) => s.motor.enabled);
  const available = trial.stations.every(canMove);
  const clock = useClock(active, (count, duration) => {
    let next = trial;
    for (let i = 0; i < count; i++) {
      next = tick(next, rigs, duration);
      if (next.settledMs >= 250) {
        clock.play(false);
        break;
      }
    }
    save(next);
  });
  function configure(pair: Pair<Rig>) {
    clock.play(false);
    set(pair);
    save(ready(pair));
  }
  function change(index: 0 | 1, p: Rig) {
    configure(index === 0 ? [p, rigs[1]] : [rigs[0], p]);
    select(index);
  }
  function send(command: Command, target = stroke.target) {
    const queued = issue(trial, rigs, { ...stroke, target }, command);
    const next = tick(queued, rigs, clock.ms);
    save(next);
    clock.play(!stepMode && next.stations.some(running));
  }
  const motion = (
    name: keyof Omit<Stroke, "smooth">,
    label: string,
    min: number,
    max: number,
    step: number,
    unit: string,
  ) => (
    <Slider
      label={label}
      value={stroke[name]}
      min={min}
      max={max}
      step={step}
      unit={unit}
      set={(v) => tune({ ...stroke, [name]: v })}
    />
  );
  return (
    <div className="vc-stack ms">
      <div className="vc-panel ms-prompt">
        <div className="vc-row">
          <h3>Compare motion systems</h3>
          <code>
            #{trial.cycle} · {fmt(trial.ms / 1000)} s
          </code>
        </div>
        <p>
          Both fixtures start powered and referenced. Give them one travel
          request. Can the two motor encoders report completion while the loads
          stop in different places?
        </p>
        <fieldset disabled={busy} className="ms-motion">
          {motion("target", "Travel from zero", 0.01, 0.45, 0.005, "m")}
          {motion("speed", "Speed", 0.05, 0.6, 0.01, "m/s")}
          {motion("acceleration", "Ramp limit", 0.2, 3, 0.1, "m/s²")}
          {stroke.smooth && motion("jerk", "Jerk", 1, 30, 1, "m/s³")}
        </fieldset>
        <div className="vc-toggles">
          <fieldset disabled={busy}>
            <Toggle
              label="S-curve"
              on={stroke.smooth}
              set={(smooth) => tune({ ...stroke, smooth })}
            />
          </fieldset>
          <Toggle
            label="Step commands"
            on={stepMode}
            set={(v) => {
              byStep(v);
              clock.play(false);
            }}
          />
          <span>
            Changing drive settings repositions both at zero. Reset keeps those
            settings.
          </span>
        </div>
      </div>
      <Toolbar clock={clock} reset={() => configure(rigs)}>
        <button
          className="vc-start"
          disabled={!available}
          onClick={() => send("MC_MoveAbsolute")}
        >
          Run stroke
        </button>
        <button
          disabled={!available}
          onClick={() => send("MC_MoveAbsolute", 0)}
        >
          Return
        </button>
        <button disabled={!busy} onClick={() => send("MC_Stop")}>
          Stop
        </button>
        <button disabled={busy || fault} onClick={() => send("MC_Power")}>
          <Power />
          {powered ? "Power off" : "Power on"}
        </button>
        <button
          disabled={!powered || busy || fault}
          onClick={() => send("MC_Home")}
        >
          <Home />
          Home
        </button>
      </Toolbar>
      {fault ? (
        <div className="vc-alert">
          A drive tripped. Reset both fixtures and lower acceleration or
          increase available effort. A trip applies an ideal hold.
        </div>
      ) : (
        !available &&
        !busy && (
          <p>
            {powered
              ? "An incremental sensor has lost its datum. Choose Home to re-reference both axes."
              : "Power is off. Power on and home any incremental axis."}
          </p>
        )
      )}
      <div className="ms-pair">
        {([0, 1] as const).map((i) => {
          const p = rigs[i],
            s = trial.stations[i],
            name = i ? "B" : "A";
          return (
            <div className="vc-panel ms-rig" key={i}>
              <div className="vc-row">
                <b>{name}</b>
                <select
                  aria-label={"System " + name}
                  value={p.system}
                  disabled={busy}
                  onChange={(e) => change(i, preset(e.target.value as System))}
                >
                  {systems.map((id) => (
                    <option key={id} value={id}>
                      {lessons[id].title}
                    </option>
                  ))}
                </select>
                <span className="vc-chip">
                  {s.motor.fault
                    ? "Trip"
                    : !s.motor.enabled
                      ? "Off"
                      : s.brakeMs > 0
                        ? "Releasing"
                        : !s.motor.homed && !running(s)
                          ? "Home needed"
                          : s.motor.phase}
                </span>
              </div>
              <div className="vc-row">
                <select
                  aria-label={"Motor " + name}
                  value={p.technology}
                  disabled={busy || motorsFor(p.system).length === 1}
                  onChange={(e) =>
                    change(i, preset(p.system, e.target.value as Technology))
                  }
                >
                  {motorsFor(p.system).map((id) => (
                    <option key={id} value={id}>
                      {technology[id].name}
                    </option>
                  ))}
                </select>
                <span>{technology[p.technology].drive}</span>
              </div>
              <Mechanism rig={p} station={s} />
              <div className="vc-row ms-key">
                <span>
                  ┄ Demand {fmt(s.motor.reference.x, 4)}{" "}
                  {p.rotary ? "rad" : "m"}
                </span>
                <span>▲ Load · arrow shows effort</span>
              </div>
              {(s.motor.fault || s.motor.notice) && (
                <div className="vc-alert">
                  {s.motor.fault || s.motor.notice}
                </div>
              )}
              <Settings rig={p} change={(r) => change(i, r)} disabled={busy} />
              <Readouts rig={p} station={s} stroke={stroke} />
              <button onClick={() => investigate(p)}>
                New drive experiment · {name} ↗
              </button>
              <div className="vc-row">
                <button
                  disabled={busy}
                  onClick={() => change(i === 0 ? 1 : 0, { ...p })}
                >
                  <ArrowRightLeft />
                  Copy to {i ? "A" : "B"}
                </button>
                <button
                  aria-pressed={focus === i}
                  onClick={() => {
                    select(i);
                    document
                      .getElementById("mechanism-guide")
                      ?.scrollIntoView({ block: "start" });
                  }}
                >
                  Inspect {name}
                </button>
              </div>
            </div>
          );
        })}
      </div>
      <ComparePlots t={trial} rigs={rigs} />
      <div className="vc-row" id="mechanism-guide">
        <h3>System inspector</h3>
        <div className="vc-segment">
          {([0, 1] as const).map((i) => (
            <button
              key={i}
              aria-pressed={focus === i}
              onClick={() => select(i)}
            >
              {i ? "B" : "A"} · {lessons[rigs[i].system].title}
            </button>
          ))}
        </div>
      </div>
      <SystemInspector p={rigs[focus]} />
      <TechnologyTable />
      <p>
        One comparison command is sampled per request. Play and 1 scan advance
        virtual time. Stop replans the motor demand. Automatic playback includes
        250 ms of settling after both requests finish. Done describes the drive
        or pulse train, never an independent load tolerance check. The
        simplified home routine assumes a known datum.
      </p>
    </div>
  );
}
