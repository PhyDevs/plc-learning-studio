import { useState } from "react";
import { ArrowRight, Play, StepForward } from "lucide-react";
import {
  advance,
  now,
  queue,
  ready,
  windowTicks,
  type Trial,
} from "../../../simulation/cell/drive/simulation";
import {
  setup,
  tickMs,
  type Setup,
} from "../../../simulation/cell/drive/config";
import {
  arcScale,
  motorsFor,
  preset,
  systems,
  type System,
  type Rig,
} from "../../../simulation/cell/systems";
import { commands, type Command } from "../../../simulation/cell/motion";
import type { Technology } from "../../../simulation/cell/technologies";
import { lessons, technology } from "../../../content/cell/systems";
import {
  commandNotes,
  configure,
  experiments,
} from "../../../content/cell/control";
import { Mechanism } from "../Mechanism";
import { fmt, Slider, Toggle, Toolbar, useClock, type View } from "../shared";
import { Chain, Motor, Lifecycle } from "./Inspector";
import { Tune, PlantSettings } from "./Parameters";
import { Traces } from "./Traces";
import "./drive.css";

const tabs = [
  "Signals",
  "Loop inspector",
  "Tune",
  "Plant & drive",
  "Motor & power",
  "Lifecycle",
] as const;
export default function DriveLab({
  active,
  initial,
  openLesson,
}: View & { initial?: Rig }) {
  const [p, config] = useState(() =>
    initial ? setup(initial) : configure(experiments[0]),
  );
  const [s, save] = useState(() => ready(p));
  const [side, inspect] = useState<0 | 1>(0);
  const [tab, show] = useState<(typeof tabs)[number]>("Signals");
  const [example, lesson] = useState(initial ? -1 : 0);
  const [cmd, command] = useState<Command>("MC_MoveAbsolute");
  const [target, aim] = useState(p.target);
  const [speed, rate] = useState(p.profile.speed);
  const [reverse, direction] = useState(false);
  const [pauseAt, until] = useState<number | null>(null);
  const clock = useClock(active, (count, duration) => {
    let ticks = (count * duration) / tickMs;
    if (pauseAt !== null)
      ticks = Math.min(ticks, Math.max(1, pauseAt - s.tick));
    const next = advance(s, p, ticks, duration);
    save(next);
    if (pauseAt !== null && next.tick >= pauseAt) {
      clock.play(false);
      until(null);
    }
  });
  const r = p.rig,
    k = arcScale(r),
    unit = r.rotary ? "rad" : "m";
  const guidance = experiments[example];
  function set(next: Setup) {
    clock.play(false);
    until(null);
    config(next);
    save(ready(next));
  }
  function fixture(next: Setup, i = -1) {
    set(next);
    lesson(i);
    aim(next.target);
    rate(next.profile.speed);
    direction(false);
    command("MC_MoveAbsolute");
  }
  function send(order: Command, start: Trial = s) {
    until(null);
    save(
      queue(start, {
        command: order,
        target,
        speed: order === "MC_MoveVelocity" && reverse ? -speed : speed,
      }),
    );
  }
  function run() {
    send("MC_MoveAbsolute", ready(p));
    const ramp = Math.max(
      speed / p.profile.acceleration,
      speed / p.profile.deceleration,
      Math.sqrt(speed / p.profile.jerk),
    );
    until(
      Math.ceil(((Math.abs(target) / speed + ramp * 2 + 3) * 1000) / tickMs),
    );
    clock.play(true);
  }
  const props = { trial: s, p, side, period: clock.ms };
  return (
    <div className="vc-stack dc">
      <div className="vc-panel">
        <div className="vc-row">
          <h3>Drive Behavior and Control Engineering Lab</h3>
          <span>Educational model · SI</span>
        </div>
        <div className="dc-choices">
          <label>
            Experiment
            <select
              value={example}
              onChange={(e) => {
                const i = +e.target.value;
                fixture(i < 0 ? setup(r) : configure(experiments[i]), i);
              }}
            >
              <option value={-1}>Custom setup</option>
              {experiments.map((x, i) => (
                <option value={i} key={x.name}>
                  {i + 1} · {x.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Mechanism
            <select
              value={r.system}
              onChange={(e) => fixture(setup(preset(e.target.value as System)))}
            >
              {systems.map((id) => (
                <option key={id} value={id}>
                  {lessons[id].title}
                </option>
              ))}
            </select>
          </label>
          <label>
            Motor
            <select
              disabled={motorsFor(r.system).length === 1}
              value={r.technology}
              onChange={(e) =>
                fixture(setup(preset(r.system, e.target.value as Technology)))
              }
            >
              {motorsFor(r.system).map((id) => (
                <option value={id} key={id}>
                  {technology[id].name}
                </option>
              ))}
            </select>
          </label>
        </div>
        {guidance ? (
          <div className="dc-guide">
            <strong>{guidance.problem}</strong>
            <p>
              {guidance.change} {guidance.evidence}
            </p>
            <details>
              <summary>Explain the result</summary>
              <p>{guidance.why}</p>
            </details>
          </div>
        ) : (
          <p>
            The fixtures share mechanics and commands. Compare two
            configurations in Tune. Start with one change, then examine the
            error, current and load traces together.
          </p>
        )}
        <div className="vc-row">
          <button
            onClick={() =>
              fixture(
                guidance
                  ? configure(guidance)
                  : setup(preset(r.system, r.technology)),
                example,
              )
            }
          >
            Restore preset
          </button>
          <code>
            PLC #{s.scans} · {now(s)} ms
          </code>
        </div>
      </div>
      <Toolbar
        clock={clock}
        reset={() => {
          until(null);
          save(ready(p));
        }}
      >
        <button className="vc-start" onClick={run}>
          <Play />
          Run A / B
        </button>
        <button
          onClick={() => {
            clock.play(false);
            save(
              advance(
                s,
                p,
                windowTicks(s, p.controls[side].velocityMs),
                clock.ms,
              ),
            );
          }}
        >
          <StepForward />1 speed update
        </button>
        <button
          onClick={() => {
            send("MC_Stop");
            clock.play(true);
          }}
        >
          Stop motion
        </button>
      </Toolbar>
      <div className="dc-both">
        {([0, 1] as const).map((i) => {
          const a = s.pair[i],
            m = a.station.motor;
          return (
            <div className="vc-panel dc-side" key={i} data-active={side === i}>
              <div className="vc-row">
                <button aria-pressed={side === i} onClick={() => inspect(i)}>
                  Drive {i ? "B" : "A"}
                </button>
                <strong>{m.command ?? "Referenced"}</strong>
                <span className="vc-chip">{m.phase}</span>
              </div>
              <Mechanism rig={r} station={a.station} centered />
              <div className="vc-row">
                <code>
                  Δx {fmt(m.reference.x - a.station.load.x, 5)} {unit}
                </code>
                <span>
                  {fmt(a.control.current)} A ·{" "}
                  {a.control.saturated
                    ? "Limited"
                    : m.enabled
                      ? "Enabled"
                      : "Off"}
                </span>
              </div>
              {(m.fault || m.notice) && (
                <div className="vc-alert">{m.fault || m.notice}</div>
              )}
            </div>
          );
        })}
      </div>
      <div className="vc-panel">
        <div className="vc-row">
          <h4>PLC request</h4>
          <span>
            {s.pending
              ? "Queued · " + s.pending.command
              : s.mail.length
                ? "In transit"
                : "Last delivery · " +
                  (s.lastDelivery < 0 ? "—" : s.lastDelivery + " ms")}
          </span>
        </div>
        <div className="dc-fields">
          <Slider
            label="Position or distance"
            min={-0.55 / k}
            max={0.55 / k}
            step={0.005 / k}
            value={target}
            unit={unit}
            set={aim}
          />
          <Slider
            label="Profile speed"
            min={0.005 / k}
            max={0.7 / k}
            step={0.005 / k}
            value={speed}
            unit={unit + "/s"}
            set={rate}
          />
        </div>
        <div className="vc-toggles">
          <select
            aria-label="Motion request"
            value={cmd}
            onChange={(e) => command(e.target.value as Command)}
          >
            {commands.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          {cmd === "MC_MoveVelocity" && (
            <Toggle label="Reverse" on={reverse} set={direction} />
          )}
          <button onClick={() => send(cmd)}>
            Queue <ArrowRight />
          </button>
          <button onClick={() => save({ ...s, pulseAt: now(s), autoAt: -1 })}>
            Apply pulse
          </button>
          <Toggle
            label="Encoder loss"
            on={s.lost}
            set={(lost) => save({ ...s, lost })}
          />
        </div>
        <p>
          {commandNotes[cmd]} Run A / B resets both fixtures and starts an
          absolute stroke, then pauses for review. Queue replaces the pending
          request for the next PLC scan. Use Play or 1 scan to advance. To
          retarget, change the request and queue it again. Last PLC dispatch ·{" "}
          {s.lastPLC < 0 ? "—" : s.lastPLC + " ms"}.
        </p>
      </div>
      <div className="vc-segment dc-nav">
        {tabs.map((name) => (
          <button
            key={name}
            onClick={() => show(name)}
            aria-pressed={tab === name}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="vc-row">
        <div className="vc-segment">
          {([0, 1] as const).map((i) => (
            <button
              key={i}
              aria-pressed={side === i}
              onClick={() => inspect(i)}
            >
              Drive {i ? "B" : "A"}
            </button>
          ))}
        </div>
        <span>
          {tab === "Plant & drive" || tab === "Tune"
            ? "Parameter changes reset both runs. Run A / B to replay."
            : "Cyan · demand   /   Amber · load"}
        </span>
      </div>
      {tab === "Signals" ? (
        <Traces {...props} />
      ) : tab === "Loop inspector" ? (
        <Chain {...props} />
      ) : tab === "Motor & power" ? (
        <Motor {...props} />
      ) : tab === "Lifecycle" ? (
        <Lifecycle {...props} openLesson={openLesson} />
      ) : (
        <div className="vc-panel">
          {tab === "Tune" ? (
            <Tune p={p} set={set} side={side} />
          ) : (
            <PlantSettings p={p} set={set} />
          )}
        </div>
      )}
      <p>
        Representative architecture · PLCopen-inspired single requests. No
        manufacturer firmware, electromagnetic solver or certified brake
        sequence. Hardware limits and trips impose ideal boundaries. Use the
        models for study only.
      </p>
    </div>
  );
}
