import { useState } from "react";
import {
  example,
  experiments,
  teaching,
} from "../../../content/cell/coordination";
import {
  increment,
  isFeed,
  type Machine,
} from "../../../simulation/cell/group/config";
import {
  closed,
  run,
  start,
  latest,
  type Frame,
} from "../../../simulation/cell/group/simulation";
import { StructuredText } from "../../runtime/Inspector";
import { fmt, Metrics, Toolbar, useClock, type View } from "../shared";
import { Equipment } from "./Equipment";
import { Parameters, Inspector, CamEditor, type Edit } from "./Parameters";
import { AxisWatch, measures, Recorder } from "./Monitor";
import "./group.css";

function fresh(id: number, c = example(id)) {
  return { id, c, g: start(c) };
}
export default function CoordinationLab({ active, openLesson }: View) {
  const [data, save] = useState(() => fresh(0));
  const [index, select] = useState(1);
  const [overlay, hold] = useState<{
    frames: Frame[];
    max: number;
    kind: string;
  }>();
  const { id, c, g } = data,
    k = c.machine,
    p = g.plc,
    guide = teaching[k],
    task = experiments[id];
  const done = closed(p);
  const clock = useClock(active && !done, (count, ms) =>
    save((d) => ({ ...d, g: run(d.g, d.c, count, ms) })),
  );
  function reset(next = id, config = c) {
    clock.play(false);
    hold(undefined);
    save(fresh(next, config));
  }
  function load(next: number) {
    select(1);
    reset(next, example(next));
  }
  const edit: Edit = (change, restart = false) => {
    const draft = structuredClone(c);
    change(draft);
    if (restart || done) reset(id, draft);
    else save((d) => ({ ...d, c: draft }));
  };
  function compare() {
    reset(id, { ...c, kind: c.kind === "line" ? "independent" : "line" });
    hold({ frames: g.history, max: g.maxDeviation, kind: c.kind });
  }
  function command(trip: number) {
    clock.play(false);
    save((d) => ({
      ...d,
      g: run(d.g, d.c, 1, clock.ms, { stop: trip < 0, trip }),
    }));
  }
  const selection = { c, g, index, select };
  const out = Math.abs(g.sync) > c.tolerance;
  const status = c.manual
    ? "Manual index"
    : k === "web"
      ? "Span model"
      : isFeed(k) && p.step !== "Match"
        ? "Outside match"
        : !c.coupled
          ? "Released"
          : out
            ? "Outside tolerance"
            : "Within tolerance";
  return (
    <div className="ma vc-stack">
      <div className="vc-row">
        <h3>Advanced motion control · Multi-axis coordination</h3>
        <select
          aria-label="Motion system"
          value={k}
          onChange={(e) =>
            load(experiments.findIndex((t) => t.machine === e.target.value))
          }
        >
          {(Object.keys(teaching) as Machine[]).map((key) => (
            <option key={key} value={key}>
              {teaching[key].name}
            </option>
          ))}
        </select>
      </div>
      <div className="vc-panel">
        <div className="vc-row">
          <select
            aria-label="Engineering experiment"
            value={id}
            onChange={(e) => load(+e.target.value)}
          >
            {(Object.keys(teaching) as Machine[]).map((m) => (
              <optgroup key={m} label={teaching[m].name}>
                {experiments.map((t, i) =>
                  t.machine === m ? (
                    <option key={i} value={i}>
                      {i + 1} · {t.title}
                    </option>
                  ) : null,
                )}
              </optgroup>
            ))}
          </select>
          <button onClick={() => load(id)}>Restore preset</button>
        </div>
        <p>
          <b>{task.problem}</b> {task.change}
        </p>
        {c.tripAt > 0 && <small>Scheduled drive trip · {c.tripAt} ms</small>}
      </div>
      <Toolbar
        clock={{
          ...clock,
          playing: clock.playing && !done,
          play: (v) => {
            if (v && done) save(fresh(id, c));
            clock.play(v);
          },
          scan: () => {
            if (done) {
              clock.play(false);
              save({ id, c, g: run(start(c), c, 1, clock.ms) });
            } else clock.scan();
          },
        }}
        reset={() => reset()}
      >
        <button
          disabled={done || p.step === "Stopping"}
          onClick={() => command(-1)}
        >
          Stop group
        </button>
        <button
          disabled={done || p.step === "Stopping"}
          onClick={() => command(index)}
        >
          Trip {c.axes[index].name}
        </button>
      </Toolbar>
      {p.fault && (
        <div className="vc-alert">
          {p.fault} · Shared motion canceled. Faulted member held ideally.{" "}
          {done
            ? "Reset to restore power and reference."
            : "Continue scanning to observe peer deceleration."}
        </div>
      )}
      {p.step === "Stopping" && !p.fault && (
        <p>Stop accepted. Use Play or 1 scan to follow the deceleration.</p>
      )}
      {done && (
        <p>
          Cycle ended. Play or 1 scan starts a fresh fixture with these
          settings.
        </p>
      )}
      <div className="vc-grid">
        <div className="vc-stack">
          <section className="vc-panel">
            <div className="vc-row">
              <h3>{guide.name}</h3>
              <code>
                {g.time} ms · scan {g.scans}
              </code>
            </div>
            <div className="vc-row">
              <span className="vc-chip">
                {c.manual ? "Manual · " : "Auto · "}
                {p.step}
              </span>
              <span>{status}</span>
            </div>
            <Equipment {...selection} overlay={overlay?.frames} />
            {k === "xy" && c.kind !== "circle" && !c.manual && (
              <div className="vc-row">
                <button disabled={g.history.length < 2} onClick={compare}>
                  Keep trace &amp; try{" "}
                  {c.kind === "line" ? "independent" : "line"}
                </button>
                {overlay && (
                  <small style={{ color: "var(--violet)" }}>
                    Previous {overlay.kind} · peak {fmt(overlay.max * 1000)} mm
                  </small>
                )}
              </div>
            )}
            <small>
              {k === "web"
                ? "Web tangent and roll size follow the material model."
                : k === "gantry"
                  ? "Gold beam at actual skew · centre bar magnifies skew 20×."
                  : k === "cam"
                    ? "Green phase · dashed target · gold actual angle."
                    : isFeed(k)
                      ? "Green window · dashed carriage demand · gold material registration."
                      : "Dashed target · gold actual motion."}
            </small>
            <Metrics items={measures(g, c)} />
            {isFeed(k) && (
              <div className="vc-toggles">
                <span className="vc-chip">
                  Photoeye {g.image.detected ? "1" : "0"}
                </span>
                <span className="vc-chip">Latch {fmt(p.mark, 4)} m</span>
                <span className="vc-chip">
                  Matched {g.image.matched ? "1" : "0"}
                </span>
                <span className="vc-chip">Output {p.action ? "1" : "0"}</span>
              </div>
            )}
            <AxisWatch {...selection} />
            <div className="ma-log">
              {g.events.map((v, i) => (
                <code key={i}>{v}</code>
              ))}
            </div>
          </section>
          {k === "cam" && (
            <CamEditor
              c={c}
              edit={edit}
              phase={g.phase}
              actual={g.axes[1].a.station.load.x}
            />
          )}
          <section className="vc-panel">
            <h3>Read the result</h3>
            <p>{guide.principle}</p>
            <p>
              <b>Prediction</b> · {task.expected}
            </p>
            <p>
              <b>Measured in this run</b> ·{" "}
              {g.time
                ? measures(g, c)
                    .map(([label, v]) => label + " " + v)
                    .join(" · ")
                : "Play or step one scan to collect evidence."}
            </p>
            <p>
              <b>Production impact</b> · {task.consequence} {task.remedy}
            </p>
            <small>{guide.terms}</small>
          </section>
          <Recorder
            key={id}
            g={g}
            c={c}
            index={index}
            record={(v) =>
              save((d) => ({
                ...d,
                g: {
                  ...d.g,
                  recording: v,
                  history: v ? [latest(d.g)] : d.g.history,
                },
              }))
            }
          />
        </div>
        <div className="vc-stack">
          <section className="vc-panel">
            <h4>Command ownership</h4>
            <div className="vc-segment">
              <button
                aria-pressed={!c.manual}
                onClick={() =>
                  edit((d) => {
                    d.manual = false;
                  }, true)
                }
              >
                Automatic
              </button>
              <button
                aria-pressed={c.manual}
                onClick={() =>
                  edit((d) => {
                    d.manual = true;
                    d.jog = index;
                  }, true)
                }
              >
                Index {c.axes[index].name}
              </button>
            </div>
            <small>
              {c.manual
                ? "Manual index of " +
                  c.axes[c.jog].name +
                  " only. Other references hold. Coupled loads still act."
                : "Automatic sequence owns the group. Manual index resets and moves one drive by " +
                  increment(c, index) +
                  (c.axes[index].p.rig.rotary ? " rad." : " m.")}{" "}
              Stop and trip accept one scan and pause.
            </small>
          </section>
          {!c.manual && <Parameters c={c} edit={edit} />}
          <Inspector c={c} index={index} edit={edit} />
          <section className="vc-panel">
            <h3>PLC integration</h3>
            <p>
              Each axis owns a servo and feedback channel. The equipment module
              arbitrates manual and automatic requests. A common motion clock
              sends setpoints every millisecond. The PLC samples interlocks once
              per scan.
            </p>
            <p>{guide.mistake}</p>
            <div className="editor-panel">
              <StructuredText
                label="Illustrative ST · uncompiled"
                code={guide.code}
              />
            </div>
            <p>
              Generic PLCopen-inspired teaching model executed in TypeScript.
              The snippets show selected decisions. For real AXOpen declarations
              and pinned upstream ST, follow the source walkthroughs.
            </p>
            <div className="vc-links">
              {[
                ["axopen-component", "Component"],
                ["axopen-task", "Task"],
                ["axopen-sequencer", "Sequencer"],
                ["axopen-drive", "Drive"],
              ].map(([key, title]) => (
                <button key={key} onClick={() => openLesson(key)}>
                  {title} ↗
                </button>
              ))}
            </div>
            <p>
              A trip takes priority over motion. Healthy peers ramp to rest
              independently. Reset recreates powered, referenced axes. Confirm
              the machine datum and material registration before any real
              restart. No certified stop or recovery is modeled.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
