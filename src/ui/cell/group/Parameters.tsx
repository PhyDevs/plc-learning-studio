import { cam } from "../../../simulation/cell/group/coupling";
import {
  isFeed,
  isRotary,
  type Config,
} from "../../../simulation/cell/group/config";
import { tau } from "../../../simulation/cell/physics";
import { teaching } from "../../../content/cell/coordination";
import { Slider, Toggle, fmt, Metrics } from "../shared";

export type Edit = (change: (draft: Config) => void, reset?: boolean) => void;
interface Controls {
  c: Config;
  edit: Edit;
}
const deg = 360 / tau;
export function Parameters({ c, edit }: Controls) {
  const k = c.machine,
    rot = isRotary(k);
  function slider(
    label: string,
    key:
      | "masterSpeed"
      | "ratio"
      | "phase"
      | "angle"
      | "x"
      | "y"
      | "radius"
      | "clearance"
      | "correction"
      | "stiffness"
      | "pitch"
      | "offset"
      | "tension"
      | "thickness"
      | "tensionGain"
      | "tolerance",
    min: number,
    max: number,
    step: number,
    unit = "",
    scale = 1,
    reset = false,
  ) {
    return (
      <Slider
        label={label}
        value={c[key] * scale}
        min={min}
        max={max}
        step={step}
        unit={unit}
        set={(n) =>
          edit((d) => {
            d[key] = n / scale;
          }, reset)
        }
      />
    );
  }
  return (
    <section className="vc-panel">
      <h3>Group commands</h3>
      {k === "xy" && (
        <div className="vc-segment">
          {(["independent", "line", "circle"] as const).map((s) => (
            <button
              key={s}
              aria-pressed={s === c.kind}
              onClick={() =>
                edit((d) => {
                  d.kind = s;
                }, true)
              }
            >
              {s === "independent"
                ? "Independent"
                : s === "line"
                  ? "Line"
                  : "Circle"}
            </button>
          ))}
        </div>
      )}
      {(k === "xy" || k === "xyz") && (
        <>
          {c.kind === "circle" ? (
            slider("Radius", "radius", 50, 150, 5, "mm", 1000, true)
          ) : (
            <>
              {slider("Local X", "x", 50, 380, 10, "mm", 1000, true)}
              {slider("Local Y", "y", 40, 280, 10, "mm", 1000, true)}
            </>
          )}
          {slider("Frame rotation", "angle", -90, 90, 5, "°", deg, true)}
          {k === "xyz" &&
            slider(
              "Transfer clearance",
              "clearance",
              40,
              130,
              5,
              "mm",
              1000,
              true,
            )}
          <small>Changing geometry replans from rest.</small>
        </>
      )}
      {rot && (
        <>
          <Toggle
            label={k === "cam" ? "Cam engaged" : "Gear engaged"}
            on={c.coupled}
            set={(v) =>
              edit((d) => {
                d.coupled = v;
              })
            }
          />
          {slider("Master speed", "masterSpeed", 0, 4, 0.1, "rad/s")}
          {k === "gear" && (
            <>
              {slider("Ratio", "ratio", -3, 3, 0.1)}
              <Toggle
                label="Velocity coupling only"
                on={c.velocityOnly}
                set={(v) =>
                  edit((d) => {
                    d.velocityOnly = v;
                  })
                }
              />
            </>
          )}
          {slider(
            c.velocityOnly ? "Phase monitor" : "Phase offset",
            "phase",
            -180,
            180,
            5,
            "°",
            deg,
          )}
          {k === "cam" && (
            <>
              <Toggle
                label="Quintic transitions"
                on={c.smooth}
                set={(v) =>
                  edit((d) => {
                    d.smooth = v;
                  })
                }
              />
              <Toggle
                label="Periodic cam"
                on={c.periodic}
                set={(v) =>
                  edit((d) => {
                    d.periodic = v;
                  })
                }
              />
            </>
          )}
        </>
      )}
      {k === "gantry" && (
        <>
          {slider("Cross correction", "correction", 0, 55, 1, "s⁻¹")}
          {slider("Beam stiffness", "stiffness", 0, 25000, 500, "N/m")}
        </>
      )}
      {(isFeed(k) || k === "web") &&
        slider("Line speed", "masterSpeed", 0.04, 0.24, 0.01, "m/s")}
      {isFeed(k) && (
        <>
          {slider("Latch correction", "offset", -40, 40, 0.5, "mm", 1000)}
          {slider("Pitch · resets", "pitch", 350, 900, 10, "mm", 1000, true)}
        </>
      )}
      {k === "web" ? (
        <>
          {slider("Tension target", "tension", 1, 10, 0.5, "N")}
          {slider("Feedback gain", "tensionGain", 0, 1, 0.05)}
          <Toggle
            label="Radius compensation"
            on={c.compensate}
            set={(v) =>
              edit((d) => {
                d.compensate = v;
              })
            }
          />
          {slider(
            "Web thickness · resets",
            "thickness",
            0.5,
            6,
            0.5,
            "mm",
            1000,
            true,
          )}
        </>
      ) : (
        slider(
          "Position tolerance",
          "tolerance",
          rot ? 0.005 : 0.1,
          rot ? 0.5 : 10,
          rot ? 0.005 : 0.1,
          rot ? "rad" : "mm",
          rot ? 1 : 1000,
        )
      )}
      <small>
        Live commands apply on the next scan. Tolerance monitors the group and
        gates material operations.
      </small>
    </section>
  );
}

export function Inspector({ c, index, edit }: { index: number } & Controls) {
  const { name, p, offset, external } = c.axes[index],
    r = p.rig,
    l = p.profile,
    d = p.controls[0],
    rot = r.rotary,
    u = rot ? "rad" : "m";
  const change = (fn: (b: Config["axes"][number]) => void) =>
    edit((x) => fn(x.axes[index]), true);
  return (
    <section className="vc-panel">
      <div className="vc-row">
        <h3>
          {name} · {r.system}
        </h3>
        <span>{c.manual ? "cascade" : d.mode} drive</span>
      </div>
      <p>{teaching[c.machine].roles[index]}</p>
      <small>
        Axis setup changes reset the fixture. The inertia used for feedforward
        stays at the nominal value.
      </small>
      <Slider
        label="Travel rate"
        value={l.speed}
        min={rot ? 0.5 : 0.04}
        max={rot ? 5.5 : 0.44}
        step={rot ? 0.1 : 0.01}
        unit={u + "/s"}
        set={(n) => change((a) => (a.p.profile.speed = n))}
      />
      <Slider
        label="Accel / decel"
        value={l.acceleration}
        min={rot ? 1 : 0.2}
        max={rot ? 24 : 3}
        step={rot ? 1 : 0.1}
        unit={u + "/s²"}
        set={(n) =>
          change(
            (a) => (a.p.profile.acceleration = a.p.profile.deceleration = n),
          )
        }
      />
      <Slider
        label="Jerk"
        value={l.jerk}
        min={rot ? 10 : 1}
        max={rot ? 240 : 30}
        step={rot ? 5 : 1}
        unit={u + "/s³"}
        set={(n) => change((a) => (a.p.profile.jerk = n))}
      />
      <Slider
        label={rot ? "Load inertia" : "Load mass"}
        value={r.load}
        min={rot ? 0.005 : 5}
        max={rot ? 0.1 : 65}
        step={rot ? 0.005 : 1}
        unit={rot ? "kg·m²" : "kg"}
        set={(n) => change((a) => (a.p.rig.load = n))}
      />
      <Slider
        label="Rotor inertia"
        value={r.rotor}
        min={rot ? 0.001 : 0.0001}
        max={rot ? 0.03 : 0.002}
        step={rot ? 0.001 : 0.0001}
        unit="kg·m²"
        set={(n) => change((a) => (a.p.rig.rotor = n))}
      />
      {!rot && (
        <Slider
          label="Load force"
          value={external}
          min={-60}
          max={60}
          step={1}
          unit="N"
          set={(n) => change((a) => (a.external = n))}
        />
      )}
      {d.mode === "cascade" && (
        <Slider
          label="Position gain"
          value={d.kp}
          min={1}
          max={60}
          step={1}
          unit="s⁻¹"
          set={(n) => change((a) => (a.p.controls[0].kp = n))}
        />
      )}
      {c.manual && d.mode === "velocity" ? (
        <small>
          Manual web indexing restores the position loop with velocity gain 85
          s⁻¹ and integral gain 900 s⁻².
        </small>
      ) : (
        <Slider
          label="Velocity gain"
          value={d.kv}
          min={5}
          max={140}
          step={1}
          unit="s⁻¹"
          set={(n) => change((a) => (a.p.controls[0].kv = n))}
        />
      )}
      <Slider
        label="Current limit"
        value={d.currentLimit}
        min={0.25}
        max={8}
        step={0.25}
        unit="A"
        set={(n) => change((a) => (a.p.controls[0].currentLimit = n))}
      />
      <small>
        Peak ceiling {fmt(Math.min(r.torqueLimit, d.currentLimit * p.constant))}{" "}
        N·m before speed or thermal derating.
      </small>
      <Slider
        label="Encoder bias"
        value={offset * 1000}
        min={rot ? -100 : -6}
        max={rot ? 100 : 6}
        step={rot ? 5 : 0.25}
        unit={rot ? "mrad" : "mm"}
        set={(n) => change((a) => (a.offset = n / 1000))}
      />
      <Slider
        label="Feedback delay"
        value={d.delay}
        min={0}
        max={15}
        step={1}
        unit="ms"
        set={(n) => change((a) => (a.p.controls[0].delay = n))}
      />
    </section>
  );
}

export function CamEditor({
  c,
  edit,
  phase,
  actual,
}: Controls & { phase: number; actual: number }) {
  const table = c.table;
  const samples = Array.from({ length: 361 }, (_, i) =>
    cam(table, i / deg, c.smooth, false),
  );
  const now = cam(table, phase, c.smooth, false);
  return (
    <section className="vc-panel">
      <div className="vc-row">
        <h3>Cam table</h3>
        <span>Master angle · 0–360°</span>
      </div>
      {(["x", "slope", "curvature"] as const).map((field, i) => {
        const scale =
          30 /
          Math.max(
            0.001,
            ...samples.map((p) => Math.abs(p[field])),
            field === "x" ? Math.abs(actual) : 0,
          );
        return (
          <div key={field} className="ma-curve">
            <small>
              {
                [
                  "Slave angle · rad",
                  "Slope · rad/rad",
                  "Curvature · rad/rad²",
                ][i]
              }{" "}
              · ±{fmt(30 / scale, 2)}
            </small>
            <svg viewBox="0 0 540 74">
              <path d="M0 37H540" stroke="var(--line)" />
              <polyline
                stroke="var(--accent)"
                fill="none"
                strokeWidth={2}
                points={samples
                  .map((p, j) => 1.5 * j + "," + (37 - p[field] * scale))
                  .join(" ")}
              />
              <path
                d={`M${phase * deg * 1.5} 0v74`}
                stroke="var(--muted)"
                strokeDasharray="4 3"
              />
              <circle
                cx={phase * deg * 1.5}
                cy={37 - now[field] * scale}
                r={4}
                fill="var(--accent)"
              />
              {!i && (
                <circle
                  cx={phase * deg * 1.5}
                  cy={37 - actual * scale}
                  r={4}
                  fill="var(--vc-gold)"
                />
              )}
            </svg>
          </div>
        );
      })}
      <Metrics
        items={[
          ["Phase", fmt(phase * deg, 1) + "°"],
          ["Cam", fmt(now.x)],
          ["f′", fmt(now.slope)],
          ["f″", fmt(now.curvature)],
        ]}
      />
      <p>
        Blue shows the table at master phase. Gold marks the actual shaft.
        Linear curvature is zero between knots and undefined at slope jumps.
      </p>
      {c.periodic && table[0].slave !== table[table.length - 1].slave && (
        <div className="vc-alert">
          Open seam · the position jumps every revolution.
        </div>
      )}
      {table.map((p, i) => {
        const end = i === table.length - 1,
          prev = table[i - 1],
          next = table[i + 1];
        return (
          <div key={i} className="ma-knot">
            {i && !end ? (
              <Slider
                label={"θ" + i}
                value={Math.round(p.master * deg)}
                min={Math.round(prev.master * deg) + 1}
                max={Math.round(next.master * deg) - 1}
                step={1}
                unit="°"
                set={(v) => edit((d) => (d.table[i].master = v / deg))}
              />
            ) : (
              <span>
                θ{i} · {end ? 360 : 0}°
              </span>
            )}
            <Slider
              label={"f" + i}
              value={p.slave}
              min={-3}
              max={3}
              step={0.05}
              unit="rad"
              set={(v) => edit((d) => (d.table[i].slave = v))}
            />
            <div>
              {!end && (
                <button
                  disabled={
                    table.length >= 12 || (next.master - p.master) * deg < 2
                  }
                  onClick={() =>
                    edit((d) =>
                      d.table.splice(i + 1, 0, {
                        master:
                          Math.round(((p.master + next.master) * deg) / 2) /
                          deg,
                        slave: Math.round((p.slave + next.slave) * 10) / 20,
                      }),
                    )
                  }
                  aria-label={"Insert after " + i}
                >
                  +
                </button>
              )}
              {!!i && !end && (
                <button
                  onClick={() => edit((d) => d.table.splice(i, 1))}
                  aria-label={"Remove knot " + i}
                >
                  −
                </button>
              )}
            </div>
          </div>
        );
      })}
    </section>
  );
}
