import { useState } from "react";
import { type State } from "../../../simulation/cell/commission/session";
import {
  applicable,
  individual,
  type Asset,
  type Fault,
  type Settings,
} from "../../../simulation/cell/commission/model";
import { teaching } from "../../../content/cell/coordination";
import { lessons } from "../../../content/cell/systems";
import { commandExample } from "../../../content/cell/chain";
import { listing } from "../../../content/cell/sequence";
import { faultNames, workflow } from "../../../content/cell/commissioning";
import { StructuredText } from "../../runtime/Inspector";
import { verify } from "../../../simulation/arena";
import { planSuite, runTests } from "../../../simulation/axunit";
import { Slider, Metrics, type View } from "../shared";
import { show, type Edit } from "./Instruments";
import { off } from "../../../simulation/cell/io";

export const label = (id: Asset) =>
  id === "line"
    ? "Indexed production line"
    : individual(id)
      ? lessons[id].title
      : teaching[id].name;
export function Parameters({
  s,
  edit,
  locked,
}: {
  s: State;
  edit: Edit;
  locked: boolean;
}) {
  const c = s.config,
    p = s.plant;
  const adjustable = (
    key:
      | "network"
      | "after"
      | "on"
      | "every"
      | "speed"
      | "gain"
      | "limit"
      | "air"
      | "flow"
      | "travel",
    title: string,
    min: number,
    max: number,
    step: number,
    unit = "",
  ) => (
    <Slider
      label={title}
      min={min}
      max={max}
      step={step}
      unit={unit}
      value={c[key]}
      set={(v) => edit({ [key]: v })}
    />
  );
  return (
    <>
      <h3>Device setup</h3>
      {p.kind === "line" ? (
        <>
          <label>
            Manual command{" "}
            <select
              value={c.jog}
              onChange={(e) => edit({ jog: e.target.value as Settings["jog"] })}
            >
              {Object.keys(off).map((key) => (
                <option key={key}>{key}</option>
              ))}
            </select>
          </label>
          {adjustable("network", "Remote update", 5, 300, 5, "ms")}
          {adjustable("air", "Pressure regulator", 0, 600000, 10000, "Pa")}
          {adjustable("flow", "Chamber flow", 0.00002, 0.001, 0.00002, "m³/s")}
        </>
      ) : (
        <>
          {p.kind === "group" && (
            <label>
              Manual member{" "}
              <select
                value={c.member}
                disabled={s.mode !== "Idle"}
                onChange={(e) => edit({ member: +e.target.value })}
              >
                {p.c.axes.map((a, i) => (
                  <option key={i} value={i}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {p.kind === "axis" &&
            adjustable(
              "travel",
              "Travel limit",
              0.05,
              0.5,
              0.01,
              "m or table arc at 0.1 m",
            )}
          {(p.kind === "axis" ||
            ["saw", "tracking", "web", "gear", "cam"].includes(s.id)) &&
            adjustable(
              "speed",
              p.kind === "axis" ? "Next move speed" : "Line / master speed",
              0.3,
              1.5,
              0.05,
              "×",
            )}
          {s.id !== "web" &&
            adjustable("gain", "Position gain", 1, 60, 1, "s⁻¹")}
          {adjustable("limit", "Current ceiling", 0.25, 8, 0.25, "A")}
          <small>
            {p.kind === "group"
              ? "Gain and current settings apply to " + p.c.axes[1].name + ". "
              : ""}
            The simulated fault can override these settings. Inspect the
            effective values in Watch.
          </small>
        </>
      )}
      <h4>Fault injection</h4>
      {locked ? (
        <p>
          Condition concealed during the investigation. Collect evidence before
          revealing the case.
        </p>
      ) : (
        <>
          <select
            aria-label="Injected fault"
            value={c.fault ?? ""}
            onChange={(e) =>
              edit({ fault: (e.target.value || null) as Fault | null })
            }
          >
            <option value="">Normal operation</option>
            {applicable(s.id).map((f) => (
              <option key={f} value={f}>
                {faultNames[f]}
              </option>
            ))}
          </select>
          {c.fault && (
            <>
              {adjustable("after", "Start after", 0, 300, 1, "scans")}
              {adjustable("on", "Duration", 0, 100, 1, "scans")}
              {adjustable("every", "Repeat every", 0, 250, 1, "scans")}
              <small>
                Zero duration keeps the disturbance active. Zero repeat gives
                one window. The scan count restarts on fixture reset. Set repeat
                longer than duration for gaps.
              </small>
              <button onClick={() => edit({ fault: null })}>
                Remove test condition
              </button>
            </>
          )}
        </>
      )}
      <small>
        Injection changes the next sampled condition. Existing trips,
        deflections and retained controller states can persist until recovery.
      </small>
    </>
  );
}

export function Paths({ s }: { s: State }) {
  const p = s.plant;
  const [picked, pick] = useState(0);
  const [branch, choose] = useState(0);
  const paths =
    p.kind === "line"
      ? [
          [
            "DC.V",
            "Field.B1",
            "Sensor.V",
            "Terminal.V",
            "Module.DI0",
            "I.AtTransfer",
          ],
          [
            "Q.Extend",
            "Valve.Extend",
            "Chamber.kPa",
            "Piston.N",
            "Stroke.m",
            "I.OutLimit",
          ],
          [
            "Supply.kPa",
            "I.PressureRaw",
            "I.Pressure_kPa",
            "I.Ready",
            "Q.Extend",
          ],
          ["Q.Infeed", "Contact.K1", "Belt.m_s", "Part.x", "Field.B1"],
        ]
      : p.kind === "axis"
        ? [
            [
              "Q.Command",
              "I.Enabled",
              "Current.A",
              "Effort",
              "Motor position",
              "Position",
              "Encoder",
              "Following",
            ],
          ]
        : p.c.axes.map((v) => [
            v.name + ".ref",
            v.name + ".torque",
            v.name + ".x",
            v.name + ".measured",
            v.name + ".error",
            "Group.error",
          ]);
  const row = paths[branch] ?? paths[0],
    key = row[picked] ?? row[0];
  const legend: Record<string, string> = {
    "DC.V":
      "G1 supplies 24 V relative to the virtual M reference at 0 V. All other voltage readings share M.",
    "Field.B1":
      "B1 sees the tray at x = 1 m before the pneumatic handoff. Compare the independent geometry with the electrical state.",
    "Sensor.V":
      "B1 uses a normally open PNP output supplying a positive potential when active. NPN sinks current and requires a compatible sourcing input. NO and NC describe idle logic independently of the transistor type.",
    "Terminal.V":
      "W1 core 1 reaches terminal X1.1. A break separates the sensor output from the pulled-down receiver.",
    "Module.DI0":
      "A1 channel DI0 reads high at 15 V or above in this ideal input model. There is no transistor or impedance simulation.",
    "I.AtTransfer":
      "The PLC reads a sampled copy after channel assignment and communication. A stale copy can disagree with the terminal.",
    "Q.Extend":
      "The application requests the solenoid. Compare its published state with Y1 and pressure.",
    "Valve.Extend":
      "Y1 routes the 5/2 valve. False selects retraction. The simulated spool has no switching transient.",
    "Chamber.kPa":
      "Effective gauge pressure in the driven chamber. Pressure losses are lumped. The opposite chamber vents ideally.",
    "Piston.N":
      "Theoretical force equals gauge pressure times effective area. The return annulus uses 84% of full bore area.",
    "Stroke.m":
      "The flow-limited speed is Q/A once force exceeds resistance. The mechanical endpoint is 0.3 m.",
    "I.PressureRaw":
      "PT1 maps 0–800 kPa onto 0–4095. Use raw counts to check the application scale.",
    "Contact.K1":
      "The simulated contactor routes the infeed request. A welded contact can drive the belt even when the PLC output is low.",
    "I.Ready":
      "Ready combines the sampled supply, permit, local stage status and communication watchdog. Pressure gates extension separately.",
  };
  return (
    <>
      <div className="vc-row">
        <h3>Live signal path</h3>
        <select
          aria-label="Signal path"
          value={branch}
          onChange={(e) => {
            choose(+e.target.value);
            pick(0);
          }}
        >
          {paths.map((_, i) => (
            <option key={i} value={i}>
              {p.kind === "line"
                ? [
                    "B1 · transfer sensor",
                    "Y1 · air circuit",
                    "PT1 · pressure",
                    "K1 · infeed",
                  ][i]
                : p.kind === "group"
                  ? p.c.axes[i].name
                  : "Drive and encoder"}
            </option>
          ))}
        </select>
      </div>
      <div className="ic-path">
        {row.map((n, i) => (
          <button key={n} aria-pressed={key === n} onClick={() => pick(i)}>
            <small>
              {i + 1} · {n}
            </small>
            <strong>{show(s.watch[n])}</strong>
          </button>
        ))}
      </div>
      <p>
        {legend[key] ??
          "Observe " +
            key +
            " against its upstream signal and the independent physical measurement. Step one scan to distinguish an update lag from a persistent discrepancy."}
      </p>
      {p.kind === "line" ? (
        <>
          <h4>Cabinet SC1 · Stromlaufplan</h4>
          <svg
            className="ic-diagram"
            viewBox="0 0 560 154"
            role="img"
            aria-label="Virtual sourcing sensor and terminal strip connected to a sinking input"
          >
            <path
              d="M25 25H535M25 130H535"
              stroke="var(--muted)"
              strokeWidth={2}
            />
            <text x="24" y="16">
              G1 · L+ {show(s.watch["DC.V"])} V
            </text>
            <text x="25" y="147">
              M · 0 V
            </text>
            <path
              d="M85 25V52M85 91V130M460 92V130"
              stroke="var(--muted)"
              fill="none"
            />
            <path
              d="M130 72H247"
              stroke={s.watch["Sensor.V"] ? "var(--vc-ok)" : "var(--muted)"}
              strokeWidth={3}
            />
            <path
              d="M313 72H403"
              stroke={s.watch["Terminal.V"] ? "var(--vc-ok)" : "var(--muted)"}
              strokeWidth={3}
            />
            <text x="166" y="62">
              W1
            </text>
            {[
              [42, 88, "B1"],
              [247, 66, "X1.1"],
              [403, 114, "A1 · DI0"],
            ].map(([x, width, name], i) => (
              <g
                key={name}
                onClick={() => {
                  choose(0);
                  pick(i + 2);
                }}
              >
                <rect
                  x={x}
                  y="52"
                  width={width}
                  height="40"
                  rx="4"
                  stroke="var(--accent)"
                  fill="var(--wash)"
                />
                <text x={Number(x) + 10} y={77}>
                  {name}
                </text>
              </g>
            ))}
          </svg>
          <p>
            The cabinet (Schaltschrank) drawing uses device tags
            (Betriebsmittelkennzeichnung). Follow the cable and terminal block
            (Reihenklemme) to the I/O list. DI0 maps to AtTransfer, the pressure
            word to PT1, and the extension output to Y1. Tags belong to this
            virtual fixture.
          </p>
        </>
      ) : (
        <p>
          The schematic above follows the simulated drive signal chain. Each
          drive updates current every 250 µs, speed every 1 ms and position
          every 2 ms. The outer PLC consumes sampled status on its own schedule.
        </p>
      )}
      <p>
        PROFINET and EtherCAT provide industrial communication with their own
        scheduling and synchronization mechanisms. The teaching link holds the
        last delivered image and models availability, update intervals and
        timeouts only. A faster PLC can repeatedly read the same packet.
      </p>
    </>
  );
}
export function FilePanel({
  s,
  openLesson,
}: {
  s: State;
  openLesson: View["openLesson"];
}) {
  const p = s.plant;
  const [checks, report] = useState<string[]>();
  function test() {
    const arena = verify("arena-feed", "repair");
    const run = runTests(planSuite("unit-regression", 3, false));
    report([
      ...arena.map(
        (r) => "Arena · " + r.name + " · " + (r.passed ? "pass" : "fail"),
      ),
      ...run.results.map(
        (r) =>
          "AxUnit · " +
          r.name +
          " · " +
          (r.failure === undefined ? "pass" : "fail"),
      ),
    ]);
  }
  const doc =
    p.kind === "axis"
      ? lessons[p.p.rig.system]
      : p.kind === "group"
        ? teaching[p.c.machine]
        : null;
  return (
    <>
      <h3>Engineering file</h3>
      <p>
        {doc?.principle ??
          "A tray arrives at B1, transfers 300 mm, retracts and indexes at the camera. The PLC requests at least 300 ms of exposure, selects a route and releases the tray. A 32 mm bore needs pressure × area greater than the 110 N load. In the nominal setup 450 kPa produces approximately 362 N."}
      </p>
      {doc && (
        <small>
          {"equation" in doc ? doc.equation + " · " + doc.de : doc.terms}
        </small>
      )}
      {p.kind === "axis" && (
        <Metrics
          items={[
            ["Motor", p.p.rig.technology],
            ["Encoder", p.p.rig.feedback],
            ["Feedback", p.p.controls[0].encoder],
            ["Drive", p.p.controls[0].mode],
          ]}
        />
      )}
      <div className="editor-panel">
        <StructuredText
          code={
            doc
              ? "code" in doc
                ? doc.code
                : commandExample + "\n\n" + doc.st
              : listing
          }
          label="Illustrative ST · nominal logic"
        />
      </div>
      <p>
        Nominal ST excerpt for comparison. The fault adapters execute in
        TypeScript. The line uses the Runtime Lab scan, AXOpen teaching task and
        two-step coordinator. The task must be serviced and the transfer step
        must open its action gate. Use the pinned lessons for authentic upstream
        source.
      </p>
      <div className="vc-links">
        {[
          ["scan", "Process image"],
          ["arena-ton", "Timer incident"],
          ["arena-order", "Execution order"],
          ["axopen-task", "AxoTask"],
          ["axopen-sequencer", "AxoSequencer"],
          ["axopen-drive", "AxoDrive"],
          ["unit-regression", "AxUnit regression"],
        ].map(([id, name]) => (
          <button key={id} onClick={() => openLesson(id)}>
            {name} ↗
          </button>
        ))}
      </div>
      <button onClick={test}>Run related feeder regression</button>
      <small>
        Reuses the Debugging Arena repair probes and AxUnit browser fixture for
        leaving automatic mode with a tray. These separate software checks do
        not certify this machine.
      </small>
      {checks?.map((v) => (
        <code key={v}>{v}</code>
      ))}
    </>
  );
}
export function Checklist() {
  const [completed, set] = useState<number[]>([]);
  return (
    <>
      <h3>
        Commissioning review · {completed.length} / {workflow.length}
      </h3>
      <p>
        Follow applicable checks in sequence across the training fixtures. Tick
        each after observing evidence. A review mark records your own inspection
        within this session. Acceptance comes from simulated measurements.
      </p>
      {workflow.map(([name, reason], i) => (
        <label className="ic-check" key={name}>
          <input
            type="checkbox"
            checked={completed.includes(i)}
            onChange={() =>
              set(
                completed.includes(i)
                  ? completed.filter((n) => n !== i)
                  : [...completed, i],
              )
            }
          />
          <span>
            <b>
              {i + 1} · {name}
            </b>
            <br />
            {reason}
          </span>
        </label>
      ))}
    </>
  );
}
