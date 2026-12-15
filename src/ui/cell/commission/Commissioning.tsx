import "../group/group.css";
import "../systems.css";
import { useState } from "react";
import { cases, type Case } from "../../../content/cell/commissioning";
import {
  assets,
  type Asset,
  type Settings,
} from "../../../simulation/cell/commission/model";
import {
  apply,
  assessment,
  current,
  forward,
  nextScan,
  seek,
  session,
  terminal,
  type Action,
  type Session,
  type State,
} from "../../../simulation/cell/commission/session";
import { useClock, Toolbar, Metrics, Toggle, type View } from "../shared";
import { Scene } from "../Scene";
import { Mechanism } from "../Mechanism";
import { Equipment } from "../group/Equipment";
import { Inspector } from "../Inspector";
import type { Device } from "../../../content/cell/hardware";
import { defaults, show, Timeline, Traces, Watch } from "./Instruments";
import { Checklist, FilePanel, label, Parameters, Paths } from "./Field";
import "./commission.css";

const tabs = [
  "Watch",
  "Signal path",
  "Recorder",
  "Events",
  "Machine file",
  "Checklist",
] as const;
function begin(id: Asset, incident?: Case) {
  const h = session(id, incident?.fault);
  return {
    h,
    incident,
    independent: false,
    replaying: false,
    cfg: defaults(current(h)),
    evidence: "",
    hint: 0,
    revealed: false,
    saved: [] as State[],
  };
}
function display(s: State) {
  const p = s.plant;
  const keys =
    p.kind === "line"
      ? [
          "I.Ready",
          "Q.Extend",
          "Valve.Extend",
          "Stroke.m",
          "I.OutLimit",
          "Chamber.kPa",
          "Piston.N",
          "Stroke.Time_ms",
        ]
      : p.kind === "axis"
        ? [
            "I.Enabled",
            "I.Referenced",
            "Reference",
            "Position",
            "Encoder",
            "Following",
            "Current.A",
            "Saturated",
          ]
        : p.c.axes
            .flatMap((b) => [b.name + ".ref", b.name + ".x"])
            .concat("Group.error", "Group.peak");
  return keys.map((k): [string, string] => [k, show(s.watch[k])]);
}
function tick(h: Session, n: number, ms: number, replaying: boolean) {
  for (let i = 0; i < n; i++) {
    if (replaying) {
      if (h.cursor === h.entries.length - 1) break;
      h = forward(h);
    } else {
      if (terminal(current(h))) break;
      h = apply(h, { type: "Scan", ms });
    }
  }
  return h;
}
export default function Commissioning({ active, openLesson }: View) {
  const [lab, save] = useState(() => begin("line", cases[0]));
  const [tab, panel] = useState<(typeof tabs)[number]>("Watch");
  const [device, inspect] = useState<Device>("cylinder");
  const [index, select] = useState(0);
  const {
      h,
      incident,
      cfg,
      independent,
      revealed,
      evidence,
      saved,
      replaying,
    } = lab,
    s = current(h),
    p = s.plant;
  const locked = !!incident && !revealed;
  const ended = replaying ? h.cursor === h.entries.length - 1 : terminal(s);
  const clock = useClock(active && !ended, (n, ms) =>
    save((d) => ({ ...d, h: tick(d.h, n, ms, d.replaying) })),
  );
  function load(id: Asset, incident?: Case, blind = independent) {
    clock.play(false);
    save({ ...begin(id, incident), independent: blind });
    inspect(
      id === "line"
        ? "cylinder"
        : id === "screw"
          ? "screw"
          : id === "lift"
            ? "brake"
            : id === "conveyor" || id === "tracking"
              ? "conveyor"
              : "drive",
    );
    select(0);
    panel("Watch");
  }
  function dispatch(a: Action, play = false) {
    clock.play(play);
    save((d) => ({ ...d, replaying: false, h: apply(d.h, a) }));
  }
  const edit = (changes: Partial<Settings>) =>
    dispatch({ type: "Configure", changes });
  function go(i: number) {
    clock.play(false);
    save((d) => ({ ...d, h: seek(d.h, i), replaying: false }));
  }
  function replay() {
    save((d) => ({ ...d, h: seek(d.h, 0), replaying: true }));
    clock.play(true);
  }
  const tools = {
    session: h,
    cfg,
    change: (v: typeof cfg) => save((d) => ({ ...d, cfg: v })),
  };
  const ready = s.mode === "Idle";
  const alarms = Object.entries(s.alarms);
  function saveTrace() {
    const records = h.entries.slice(0, h.cursor + 1).map((e) => e.state);
    let reset = records.length - 1;
    while (reset > 0 && records[reset].cycle !== 0) reset--;
    const trace = records
      .slice(Math.max(0, reset))
      .filter((r) => r.cycle > 0 && r.runningMs > 0);
    save((d) => ({ ...d, saved: trace.length ? trace : [s] }));
  }
  const baseline = saved.at(-1);
  const note = s.events.filter((v) => v.type === "Operator").at(-1)?.text;
  return (
    <div className="ic vc-stack">
      <div className="vc-row">
        <h3>Industrial commissioning &amp; troubleshooting</h3>
        <Toggle
          label="Independent investigation"
          on={independent}
          set={(v) => load(s.id, incident, v)}
        />
      </div>
      <div className="vc-panel">
        <div className="vc-row">
          <select
            aria-label="Commissioning fixture"
            value={s.id}
            onChange={(e) => load(e.target.value as Asset)}
          >
            {assets.map((id) => (
              <option key={id} value={id}>
                {label(id)}
              </option>
            ))}
          </select>
          <select
            aria-label="Troubleshooting case"
            value={incident ? cases.indexOf(incident) : -1}
            onChange={(e) => {
              const item = cases[+e.target.value];
              load(item?.id ?? s.id, item);
            }}
          >
            <option value={-1}>Free commissioning · no preset fault</option>
            {cases.map((item, i) => (
              <option key={i} value={i}>
                {i + 1} · {item.title}
              </option>
            ))}
          </select>
        </div>
        <p>
          {incident ? (
            <>
              <strong>{incident.title}</strong> · {incident.symptom}
            </>
          ) : (
            "Select a fixture, step through the checklist and use the setup panel to inject a disturbance."
          )}{" "}
          {p.kind === "line"
            ? "Start with a tray on the infeed, cylinder retracted and outputs off."
            : p.kind === "axis"
              ? "The drive starts disabled. Automatic startup enables and references before positioning."
              : "The group starts referenced at rest. Each member retains its own drive and load."}
        </p>
        <small>
          Virtual equipment only. No live electrical work, certified interlocks
          or real restart instructions. Switching fixture, case or investigation
          mode starts a fresh session.
        </small>
      </div>
      <div className="ic-console vc-stack">
        <div className="vc-row">
          <div className="ic-controls">
            <button
              className="vc-start"
              disabled={!ready}
              onClick={() =>
                dispatch({ type: "Scan", request: "Start", ms: clock.ms }, true)
              }
            >
              Start automatic
            </button>
            <button
              disabled={!ready}
              onClick={() =>
                dispatch(
                  { type: "Scan", request: "Manual", ms: clock.ms },
                  true,
                )
              }
            >
              Manual
            </button>
            {p.kind === "axis" && (
              <>
                <button
                  disabled={!ready || p.a.station.motor.enabled}
                  onClick={() =>
                    dispatch({ type: "Scan", request: "Enable", ms: clock.ms })
                  }
                >
                  Enable
                </button>
                <button
                  disabled={!ready || !p.a.station.motor.enabled}
                  onClick={() =>
                    dispatch(
                      { type: "Scan", request: "Home", ms: clock.ms },
                      true,
                    )
                  }
                >
                  Home
                </button>
              </>
            )}
            {p.kind === "line" && (
              <button
                disabled={terminal(s)}
                onClick={() =>
                  dispatch({
                    type: "Scan",
                    request: "Warm start",
                    ms: clock.ms,
                  })
                }
              >
                Warm start
              </button>
            )}
            <button
              disabled={ready || terminal(s)}
              onClick={() =>
                dispatch({ type: "Scan", request: "Stop", ms: clock.ms }, true)
              }
            >
              Controlled stop
            </button>
            <button
              disabled={!alarms.length}
              onClick={() => dispatch({ type: "Acknowledge" })}
            >
              Acknowledge
            </button>
          </div>
          <code>
            {s.time} ms · {s.cycle} scans
          </code>
        </div>
        <Toolbar
          clock={{
            ...clock,
            playing: !ended && clock.playing,
            play: (v) => {
              if (ended && v) {
                replay();
                return;
              }
              clock.play(v);
            },
            scan: () => {
              clock.play(false);
              save((d) => ({
                ...d,
                replaying: false,
                h: nextScan(d.h, clock.ms),
              }));
            },
          }}
          reset={() => dispatch({ type: "Reset" })}
        >
          <span className="vc-chip">
            {replaying ? "Replay · " : ""}
            {s.mode} · {show(s.watch.State)}
          </span>
        </Toolbar>
        <div className="ic-replay">
          <button disabled={!h.cursor} onClick={() => go(h.cursor - 1)}>
            ← Back
          </button>
          <input
            aria-label="Restore simulation state"
            type="range"
            min={0}
            max={h.entries.length - 1}
            value={h.cursor}
            onChange={(e) => go(+e.target.value)}
          />
          <button
            disabled={h.cursor === h.entries.length - 1}
            onClick={() => {
              clock.play(false);
              save((d) => ({ ...d, h: forward(d.h), replaying: false }));
            }}
          >
            Next →
          </button>
          <button disabled={h.entries.length === 1} onClick={replay}>
            Replay
          </button>
          <button disabled={!s.cycle} onClick={saveTrace}>
            Save comparison
          </button>
        </div>
        <small>
          Play advances the clock. At the end it replays the recording. Back and
          Next step through actions and scans. Edits from the past replace later
          actions. {h.entries.length} / 1,200 entries retained.
        </small>
        {note && <code role="status">{note}</code>}
        {s.mode === "Stopping" && (
          <small>
            Stop in progress. Observe the actual velocities before restoring the
            fixture.
          </small>
        )}
        {!!Object.keys(s.config.force).length && (
          <div className="vc-alert">
            FORCED ·{" "}
            {Object.entries(s.config.force)
              .map(([k, v]) => k + " = " + v)
              .join(" · ")}
          </div>
        )}
        {alarms.length > 0 && (
          <div className="vc-alert">
            {alarms.map(([text, a]) => (
              <div key={text}>
                {a.at} ms · {text} ·{" "}
                {a.acknowledged ? "Acknowledged" : "Active"}
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="vc-grid">
        <div className="vc-stack">
          <div className="vc-panel">
            <div className="vc-row">
              <h3>{label(s.id)}</h3>
              <span>
                {p.kind === "line"
                  ? "24 V DC · 5/2"
                  : p.kind === "axis"
                    ? (p.p.rig.rotary ? "rad" : "m") +
                      (p.p.rig.system === "linear" ? " · N" : " · N·m")
                    : "Group · independent feedback"}
              </span>
            </div>
            {p.kind === "line" ? (
              <Scene
                plant={p.cell}
                settings={p.settings}
                q={p.physical}
                device={device}
                select={inspect}
              />
            ) : p.kind === "axis" ? (
              <Mechanism rig={p.p.rig} station={p.a.station} />
            ) : (
              <Equipment g={p.g} c={p.c} index={index} select={select} />
            )}
            {p.kind === "group" && (
              <div className="vc-row">
                {p.c.axes.map((b, i) => (
                  <button
                    key={i}
                    aria-pressed={i === index}
                    onClick={() => select(i)}
                  >
                    {b.name}
                  </button>
                ))}
                <small>
                  {p.c.axes[index].p.rig.system} ·{" "}
                  {p.g.axes[index].a.station.motor.enabled ? "Enabled" : "Off"}{" "}
                  · {show(p.g.axes[index].a.station.motor.torque)} N·m
                </small>
              </div>
            )}
            <Metrics items={display(s)} />
            {p.kind === "group" && (s.id === "tracking" || s.id === "saw") && (
              <>
                <Metrics
                  items={[
                    ["PLC pulses", p.g.plc.success],
                    ["Registered", p.g.registered],
                    [
                      "Pulse Δx",
                      p.g.plc.success
                        ? show(s.watch["Pulse.error_mm"]) + " mm"
                        : "—",
                    ],
                    [
                      "Pulse Δv",
                      p.g.plc.success
                        ? show(s.watch["Pulse.speed_m_s"]) + " m/s"
                        : "—",
                    ],
                  ]}
                />
                <p>
                  Compare the PLC pulse with the independent workpiece gauge. At
                  0.12 m/s the belt travels 3 mm in a 25 ms scan. A late sensor
                  latch alone can exceed the 2 mm tolerance. Repeat at 5 ms
                  before changing the drive gains.
                </p>
              </>
            )}
            {p.kind === "group" && (
              <small>
                Axis positions use {p.c.axes[0].p.rig.rotary ? "rad" : "m"}.
                Group error uses{" "}
                {s.id === "web"
                  ? "N of tension deviation"
                  : s.id === "gear" || s.id === "cam"
                    ? "rad of phase deviation"
                    : s.id === "tracking" || s.id === "saw"
                      ? "m of registration deviation during matching and at the pulse, then zero"
                      : "m of contour or skew deviation"}
                .
              </small>
            )}
          </div>
          <div className="vc-panel">
            <div className="vc-segment">
              {tabs.map((v) => (
                <button
                  key={v}
                  aria-pressed={v === tab}
                  onClick={() => panel(v)}
                >
                  {v}
                </button>
              ))}
            </div>
            <div className="vc-stack" hidden={tab !== "Watch"}>
              <Watch {...tools} edit={edit} baseline={baseline} />
            </div>
            {tab === "Signal path" && <Paths s={s} />}
            {tab === "Recorder" && <Traces {...tools} baseline={saved} />}
            {tab === "Events" && <Timeline session={h} go={go} />}
            {tab === "Machine file" && (
              <FilePanel s={s} openLesson={openLesson} />
            )}
            <div className="vc-stack" hidden={tab !== "Checklist"}>
              <Checklist />
            </div>
          </div>
        </div>
        <div className="vc-stack">
          <div className="vc-panel">
            <h3>Acceptance</h3>
            <small>
              {p.kind === "axis"
                ? "For manual travel, enable and home before indexing."
                : p.kind === "line"
                  ? "Start a tray cycle or select one output below for manual operation."
                  : "Select the manual member below before indexing."}
            </small>
            {assessment(s).map(([title, ok]) => (
              <div key={title} className="ic-rule">
                <span>{terminal(s) ? (ok ? "✓" : "×") : "·"}</span>
                {title}
              </div>
            ))}
            <strong className={s.passed ? "vc-true" : ""}>{s.result}</strong>
            {baseline && (
              <small>
                Saved at {baseline.time} ms · {baseline.result}. Compare values
                in Watch or open Recorder.
              </small>
            )}
            {s.recovery && p.kind === "axis" && (
              <p>Enable the drive and home it before the next start.</p>
            )}
          </div>
          {incident && (
            <div className="vc-panel">
              <h3>Investigation</h3>
              <p>
                Reproduce the symptom. Pause at the first discrepancy and record
                a signal or timing observation. Compare with the machine file.
              </p>
              {!independent && (
                <>
                  {lab.hint > 0 && <p>{incident.probe}</p>}
                  {lab.hint > 1 && <p>{incident.hint}</p>}
                  {lab.hint < 2 && (
                    <button
                      onClick={() => save((d) => ({ ...d, hint: d.hint + 1 }))}
                    >
                      Next hint · {lab.hint} / 2
                    </button>
                  )}
                </>
              )}
              <label>
                Evidence and hypothesis
                <textarea
                  rows={3}
                  value={evidence}
                  onChange={(e) => {
                    const value = e.target.value;
                    save((d) => ({ ...d, evidence: value }));
                  }}
                  placeholder="Which field value diverged first?"
                />
              </label>
              {!revealed ? (
                <button
                  disabled={
                    !s.cycle ||
                    (independent &&
                      (!s.runningMs || evidence.trim().length < 5))
                  }
                  onClick={() => {
                    clock.play(false);
                    saveTrace();
                    save((d) => ({ ...d, revealed: true }));
                  }}
                >
                  Reveal cause &amp; save trace
                </button>
              ) : (
                <>
                  <p>
                    <b>Cause</b> · {incident.cause}
                  </p>
                  <p>
                    <b>Correction</b> · {incident.fix}
                  </p>
                  <button
                    disabled={!s.config.fault}
                    onClick={() => edit({ fault: null })}
                  >
                    Apply simulated correction
                  </button>
                  <p>
                    <b>Verify</b> · {incident.verify} Acknowledge any trip,
                    reset the fixture and repeat the automatic cycle. Compare
                    against the saved evidence.
                  </p>
                </>
              )}
            </div>
          )}
          <div className="vc-panel">
            <Parameters s={s} locked={locked} edit={edit} />
          </div>
          <Inspector device={device} select={inspect} />
        </div>
      </div>
    </div>
  );
}
