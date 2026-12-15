import { useState } from "react";
import { CirclePlay, Square } from "lucide-react";
import { off, type Outputs, type Panel } from "../../simulation/cell/io";
import { image, nominal, type Settings } from "../../simulation/cell/plant";
import { automatic } from "../../simulation/cell/controller";
import { machine, type RecordFrame } from "../../simulation/cell/machine";
import { pressureFromRaw, regulated } from "../../simulation/cell/equipment";
import { pistonArea, thrust } from "../../simulation/cell/physics";
import { listing, decisions } from "../../content/cell/sequence";
import type { Device } from "../../content/cell/hardware";
import { StructuredText } from "../runtime/Inspector";
import { Scene } from "./Scene";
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

const simulator = machine(automatic);
const standby: Panel = { run: false, manual: false, jog: off };
const jogLabels: Record<keyof Outputs, string> = {
  Infeed: "Infeed belt",
  Outfeed: "Outfeed belt",
  Extend: "Extend pusher",
  Position: "Index servo",
  Inspect: "Expose optics",
  ReleaseStop: "Release stop",
  Divert: "Reject gate",
  Load: "Load if empty",
};
const tabs = ["I/O & trace", "Controller ST", "Physics", "Faults"] as const;
function Watch({
  title,
  values,
}: {
  title: string;
  values: Record<string, number | boolean>;
}) {
  return (
    <table>
      <caption>{title}</caption>
      <tbody>
        {Object.entries(values).map(([k, v]) => (
          <tr key={k}>
            <th scope="row">{k}</th>
            <td>
              {typeof v === "number" ? (
                fmt(v, 5)
              ) : (
                <span className={v ? "vc-true" : ""}>
                  {v ? "TRUE" : "FALSE"}
                </span>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
function Signals({ history }: { history: RecordFrame[] }) {
  const [picked, pick] = useState(0);
  const f = history.find((f) => f.cycle === picked) ?? history.at(-1);
  if (!f)
    return <p>Press Start or advance one scan to latch a process image.</p>;
  const traces = [
    "AtTransfer",
    "Extend",
    "OutLimit",
    "Outfeed",
    "AtCamera",
    "InPosition",
    "Inspect",
    "Defect",
    "Divert",
  ] as const;
  const signals = history.map((h) => ({ ...h.inputs.di, ...h.outputs }));
  const first = history[0].at;
  const span = history.at(-1)!.at + history.at(-1)!.duration - first;
  const x = (t: number) => ((t - first) / span) * 600;
  return (
    <>
      <div className="vc-row">
        <small>
          Last {history.length} scans · {first}–{first + span} ms
        </small>
        <button onClick={() => pick(0)} aria-pressed={picked !== f.cycle}>
          Live
        </button>
      </div>
      <div className="vc-signals">
        {traces.map((name) => (
          <div key={name}>
            <span>{name}</span>
            <svg
              viewBox="0 0 600 18"
              preserveAspectRatio="none"
              aria-label={name + " trace"}
            >
              <path
                stroke="var(--accent)"
                strokeWidth="1.5"
                fill="none"
                d={history
                  .map((h, i) => {
                    return `${i ? "L" : "M"}${x(h.at)} ${signals[i][name] ? 3 : 15}H${x(h.at + h.duration)}`;
                  })
                  .join("")}
              />
              <path
                d={`M${x(f.at)} 0v18`}
                stroke="var(--vc-gold)"
                strokeWidth="2"
              />
            </svg>
          </div>
        ))}
      </div>
      <Scope
        data={history.map((h) => [
          h.outputs.Position ? 0.3 : 0,
          h.inputs.ai.Axis_m,
        ])}
        labels={["Stage request", "Sampled X"]}
        unit="m"
        cursor={history.indexOf(f)}
        select={(i) => pick(history[i]?.cycle ?? 0)}
      />
      <Slider
        label="Inspect scan"
        min={history[0].cycle}
        max={history.at(-1)!.cycle}
        step={1}
        value={f.cycle}
        set={pick}
      />
      <p>
        #{f.cycle} · {f.at} ms · {f.trace.join(" → ")}
      </p>
      <div className="vc-tables">
        <Watch
          title="Digital inputs"
          values={{ ...f.inputs.di, Run: f.panel.run, Manual: f.panel.manual }}
        />
        <Watch title="Outputs" values={f.outputs} />
        <div>
          <Watch
            title="Analogue & feedback"
            values={{
              ...f.inputs.ai,
              Pressure_kPa: pressureFromRaw(f.inputs.ai.PressureRaw) / 1000,
            }}
          />
          <Watch
            title="Controller"
            values={{
              Executed: f.watch.Executed,
              Step: f.watch.Step,
              ET_ms: f.watch.ET_ms,
              Reject: f.watch.Reject,
            }}
          />
        </div>
      </div>
      <p>
        Inputs are sampled at the beginning of a scan. The drawing shows the
        plant after the outputs have acted for that period. Pause to inspect
        older frames before they roll out of the 240-scan buffer.
      </p>
    </>
  );
}
function AirLab({ p, set }: { p: Settings; set: (v: Settings) => void }) {
  const a = p.air;
  const update = (patch: Partial<typeof a>) =>
    set({ ...p, air: { ...a, ...patch } });
  const force = thrust(regulated(a), a.bore),
    area = pistonArea(a.bore);
  return (
    <>
      <p>
        Can a larger bore make a transfer slower? Change only the diameter, then
        compare thrust and stroke time. The shared regulator also feeds the
        reject gate.
      </p>
      <div className="vc-sliders">
        <Slider
          label="Supply"
          value={a.supply / 1000}
          min={0}
          max={800}
          step={10}
          unit="kPa"
          set={(v) => update({ supply: v * 1000 })}
        />
        <Slider
          label="Regulator"
          value={a.setpoint / 1000}
          min={0}
          max={800}
          step={10}
          unit="kPa"
          set={(v) => update({ setpoint: v * 1000 })}
        />
        <Slider
          label="Bore"
          value={a.bore * 1000}
          min={16}
          max={64}
          step={2}
          unit="mm"
          set={(v) => update({ bore: v / 1000 })}
        />
        <Slider
          label="Flow"
          value={a.flow * 1000}
          min={0}
          max={1}
          step={0.05}
          unit="L/s"
          set={(v) => update({ flow: v / 1000 })}
        />
        <Slider
          label="Resistance"
          value={a.resistance}
          min={0}
          max={650}
          step={10}
          unit="N"
          set={(v) => update({ resistance: v })}
        />
        <Slider
          label="VFD frequency"
          value={p.frequency}
          min={0}
          max={60}
          step={1}
          unit="Hz"
          set={(frequency) => set({ ...p, frequency })}
        />
      </div>
      <Metrics
        items={[
          ["Area", fmt(area * 1e6, 1) + " mm²"],
          ["Thrust", fmt(force, 1) + " N"],
          ["Margin", fmt(force - a.resistance, 1) + " N"],
          [
            "Extension",
            fmt(force > a.resistance ? Math.min(0.8, a.flow / area) : 0) +
              " m/s",
          ],
        ]}
      />
      <p>
        A = πD²/4, F = ΔpA. Atmospheric exhaust makes gauge pressure the ideal
        pressure difference. A nonpositive margin stalls extension. Otherwise v
        = Q/A up to 0.8 m/s. Return uses 84% of the bore area and 20 N
        resistance. Gas compressibility and transient filling are omitted.
      </p>
      <p>
        Four-pole motor · v = (f / 2) × 0.96 × 2π × 0.05 / 12. Expected belt
        speed after settling is{" "}
        <b>{fmt(((p.frequency / 2) * 0.96 * 2 * Math.PI * 0.05) / 12)} m/s</b>.
        The belts share frequency and assume constant slip.
      </p>
    </>
  );
}
export function Line({
  active,
  openLesson,
  compare,
}: View & { compare: (frequency: number) => void }) {
  const [state, save] = useState(simulator.initial);
  const [p, set] = useState(nominal);
  const [panel, operate] = useState(standby);
  const [tab, show] = useState<(typeof tabs)[number]>("I/O & trace");
  const [device, select] = useState<Device>("cylinder");
  const clock = useClock(active, (count, duration) =>
    save((s) => {
      for (let i = 0; i < count; i++) s = simulator.step(s, panel, p, duration);
      return s;
    }),
  );
  function control(run: boolean) {
    const next = { ...panel, run };
    operate(next);
    save((s) => simulator.step(s, next, p, clock.ms));
    if (run) clock.play(true);
  }
  function reset(manual: boolean) {
    clock.play(false);
    save(simulator.initial());
    operate({ ...standby, manual });
  }
  const last = state.history.at(-1),
    q = last?.outputs ?? off;
  const s = state.plant;
  const di = image(s, p).di;
  const step = Number(last?.watch.Step ?? 0);
  const alarm = s.axis.fault
    ? "Servo trip · " + s.axis.fault + " · Clear jam and reset the cell."
    : !di.Ready
      ? "Run permission missing"
      : p.beltJam
        ? "Belt blocked"
        : p.blind
          ? "Inspection beam blind"
          : regulated(p.air) === 0
            ? "No air supply"
            : q.Extend &&
                thrust(regulated(p.air), p.air.bore) <= p.air.resistance
              ? "Insufficient thrust"
              : "";
  return (
    <>
      <Toolbar
        clock={clock}
        reset={() => {
          reset(panel.manual);
          set(nominal);
        }}
      >
        <select
          aria-label="Operating mode (resets line)"
          value={panel.manual ? "manual" : "auto"}
          onChange={(e) => reset(e.target.value === "manual")}
        >
          <option value="auto">Automatic</option>
          <option value="manual">Manual</option>
        </select>
        <button
          className="vc-start"
          onClick={() => control(true)}
          disabled={panel.run && clock.playing}
        >
          <CirclePlay />
          Start
        </button>
        <button onClick={() => control(false)} disabled={!panel.run}>
          <Square />
          Stop
        </button>
      </Toolbar>
      <div className="vc-grid">
        <div className="vc-stack">
          <div className="vc-panel vc-line">
            <div className="vc-row">
              <span className="vc-chip">
                {!di.Ready
                  ? "Blocked"
                  : !panel.run
                    ? "Stopped"
                    : clock.playing
                      ? "Running"
                      : "Paused"}
              </span>
              <strong>
                {panel.manual ? "Manual" : `0${step} · ${last?.step ?? "Feed"}`}
              </strong>
              <code>
                #{state.cycle} · {(state.elapsed / 1000).toFixed(3)} s
              </code>
            </div>
            <Scene
              plant={s}
              settings={p}
              q={q}
              device={device}
              select={select}
            />
            <Metrics
              items={[
                ["Belt A", fmt(s.first.speed) + " m/s"],
                ["Pusher", fmt(s.stroke) + " m"],
                ["Belt B", fmt(s.second.speed) + " m/s"],
                ["Misroutes", s.errors],
              ]}
            />
            {alarm && <div className="vc-alert">{alarm}</div>}
            {panel.manual ? (
              <>
                <p>
                  Set individual requests, then Start. The controller copies
                  them each active scan. Changing mode resets the line.
                </p>
                <div className="vc-toggles">
                  {(Object.keys(off) as (keyof Outputs)[]).map((k) => (
                    <Toggle
                      key={k}
                      label={jogLabels[k]}
                      on={panel.jog[k]}
                      set={(v) =>
                        operate({ ...panel, jog: { ...panel.jog, [k]: v } })
                      }
                    />
                  ))}
                </div>
              </>
            ) : (
              <p>{decisions[step]}</p>
            )}
            <p>
              Start sets Run and plays. To step from rest, set Run below and use
              1 scan. Stop clears requests on one scan. The clock keeps running
              until paused. Changing mode resets the line.
            </p>
            <Toggle
              label="Run request · sampled on next scan"
              on={panel.run}
              set={(run) => operate({ ...panel, run })}
            />
          </div>
          <div className="vc-panel">
            <div className="vc-segment">
              {tabs.map((t) => (
                <button
                  key={t}
                  aria-pressed={t === tab}
                  onClick={() => show(t)}
                >
                  {t}
                </button>
              ))}
            </div>
            {tab === "I/O & trace" ? (
              <Signals history={state.history} />
            ) : tab === "Controller ST" ? (
              <>
                <p>
                  Read-only equivalent of the TypeScript controller. A scan
                  executes one CASE arm. The watch records Executed on entry and
                  Step on exit. Dwell is a persistent TON instance.
                </p>
                <div className="editor-panel">
                  <StructuredText
                    code={listing}
                    label="Uncompiled controller ST"
                    activeLine={
                      last?.inputs.di.Ready &&
                      last.panel.run &&
                      !last.panel.manual
                        ? listing
                            .split("\n")
                            .findIndex((l) =>
                              l.trim().startsWith(last.watch.Executed + ":"),
                            )
                        : undefined
                    }
                  />
                </div>
                <p>
                  PLC Ready combines drive health, a simulated supply and a
                  teaching permit. A released stop lets the workpiece leave the
                  inspection position. Every third carrier is defective.
                </p>
              </>
            ) : tab === "Physics" ? (
              <AirLab p={p} set={set} />
            ) : (
              <>
                <p>
                  Block the inspection beam before indexing. Which two bits
                  explain why the carrier stays put while the belt runs? Restore
                  the beam and observe the dwell.
                </p>
                <div className="vc-toggles">
                  <Toggle
                    label="Belt jam"
                    on={p.beltJam}
                    set={(beltJam) => set({ ...p, beltJam })}
                  />
                  <Toggle
                    label="Blind beam"
                    on={p.blind}
                    set={(blind) => set({ ...p, blind })}
                  />
                  <Toggle
                    label="Servo jam"
                    on={p.stageJam}
                    set={(stageJam) => set({ ...p, stageJam })}
                  />
                  <Toggle
                    label="24 V available"
                    on={p.supplyOn}
                    set={(supplyOn) => set({ ...p, supplyOn })}
                  />
                  <Toggle
                    label="Operating permit"
                    on={p.permit}
                    set={(permit) => set({ ...p, permit })}
                  />
                </div>
                <p>
                  Loss of permission inhibits powered commands. The belt coasts
                  and the return valve can still move a cylinder. Restoring
                  permission with Run held resumes the model. This deliberately
                  simplified behavior has no safety rating or restart
                  protection. Reset restores nominal equipment and clears the
                  line.
                </p>
              </>
            )}
          </div>
          <div className="vc-links">
            <button onClick={() => compare(p.frequency)}>
              New comparison · {p.frequency} Hz VFD vs servo ↗
            </button>
            <span>Related lessons</span>
            <button onClick={() => openLesson("image")}>
              Process images ↗
            </button>
            <button onClick={() => openLesson("ax-hardware")}>
              SIMATIC AX hardware ↗
            </button>
            <button onClick={() => openLesson("axopen-cylinder")}>
              AxoCylinder ↗
            </button>
          </div>
        </div>
        <Inspector device={device} select={select} />
      </div>
    </>
  );
}
