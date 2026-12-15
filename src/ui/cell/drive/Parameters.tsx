import {
  type Controller,
  type Setup,
  native,
  linearMotor,
} from "../../../simulation/cell/drive/config";
import { arcScale, type Rig } from "../../../simulation/cell/systems";
import { transmission } from "../../../simulation/cell/physics";
import { Settings } from "../Systems";
import { Slider, Toggle, fmt } from "../shared";

interface Props {
  p: Setup;
  set: (p: Setup) => void;
}
function Period({
  value,
  label,
  values,
  change,
}: {
  value: number;
  label: string;
  values: number[];
  change: (n: number) => void;
}) {
  return (
    <label>
      {label}{" "}
      <select value={value} onChange={(e) => change(+e.target.value)}>
        {values.map((v) => (
          <option key={v} value={v}>
            {v} ms
          </option>
        ))}
      </select>
    </label>
  );
}
export function Tune({ p, set, side }: { side: 0 | 1 } & Props) {
  const c = p.controls[side],
    r = p.rig,
    scale = arcScale(r);
  const update = (patch: Partial<Controller>) => {
    const next = { ...c, ...patch };
    set({
      ...p,
      controls: side === 0 ? [next, p.controls[1]] : [p.controls[0], next],
    });
  };
  const slider = (
    key: keyof Controller,
    label: string,
    min: number,
    max: number,
    step: number,
    unit = "",
  ) => (
    <Slider
      label={label}
      value={Number(c[key])}
      min={min}
      max={max}
      step={step}
      unit={unit}
      set={(v) => update({ [key]: v })}
    />
  );
  const toggle = (key: keyof Controller, label: string) => (
    <Toggle label={label} on={!!c[key]} set={(v) => update({ [key]: v })} />
  );
  const unit = r.rotary ? "rad" : "m";
  const servo = !native(r);
  const controller = c.mode === "cascade" || c.mode === "velocity";
  return (
    <>
      <div className="vc-row">
        <h3>Controller {side ? "B" : "A"}</h3>
        <button onClick={() => set({ ...p, controls: [{ ...c }, { ...c }] })}>
          Copy to {side ? "A" : "B"}
        </button>
      </div>
      {servo ? (
        <div className="vc-segment">
          {(["cascade", "velocity", "open", "effort"] as const).map((id, i) => (
            <button
              key={id}
              aria-pressed={c.mode === id}
              onClick={() => update({ mode: id })}
            >
              {
                [
                  "Cascade",
                  "Velocity PI / PID",
                  "Open feedforward",
                  "Effort request",
                ][i]
              }
            </button>
          ))}
        </div>
      ) : (
        <p>
          {r.technology === "stepper"
            ? "Pulse driver with missed-step surrogate"
            : "Scalar VFD with slip-dependent torque"}
          . Encoder readings monitor this motor. Choose a servo in the mechanism
          selector to tune the position and velocity loops.
        </p>
      )}
      {servo && (
        <div className="dc-fields">
          {c.mode === "effort" ? (
            slider("manual", "Signed peak fraction", -1, 1, 0.01)
          ) : (
            <>
              {c.mode === "cascade" && (
                <>
                  {slider("kp", "Position P", 0, 300, 1, "s⁻¹")}
                  {slider("vff", "Velocity feedforward", 0, 1.5, 0.05)}
                </>
              )}
              {controller && (
                <>
                  {slider("kv", "Velocity P", 0, 400, 1, "s⁻¹")}
                  {slider("ki", "Velocity I", 0, 12000, 50, "s⁻²")}
                  {slider("kd", "D on measured velocity", 0, 0.9, 0.01)}
                  {slider(
                    "integralLimit",
                    "Integral clamp",
                    0,
                    6,
                    0.05,
                    "× peak",
                  )}
                  {toggle("antiWindup", "Conditional anti-windup")}
                </>
              )}
              {slider("aff", "Acceleration feedforward", 0, 1.5, 0.05)}
              {slider(
                "inertiaScale",
                "Inertia estimate",
                0.05,
                5,
                0.05,
                "× nominal",
              )}
              {toggle("friction", "Viscous compensation")}
              {r.system === "lift" && toggle("gravity", "Gravity compensation")}
            </>
          )}
        </div>
      )}
      {servo && (
        <p>
          {c.mode === "effort"
            ? "Applies a signed fraction of peak effort while a move is active. Stop removes the request. Drag, travel and following-error monitors remain active."
            : c.mode === "open"
              ? "The predicted effort acts without position or speed correction. The current loop still regulates effort."
              : "Gains are normalized to the estimated inertia. Zero I and D give proportional velocity control. A derivative on measurements damps changes but amplifies noise."}
        </p>
      )}
      <h4>Drive and timing</h4>
      <div className="dc-fields">
        {slider("currentLimit", "Current ceiling", 0.25, 15, 0.05, "A")}
        {slider("currentTau", "Current time constant", 0.1, 10, 0.1, "ms")}
        {slider(
          "speedLimit",
          "Velocity request limit",
          0.01 / scale,
          0.9 / scale,
          0.01 / scale,
          unit + "/s",
        )}
        {servo &&
          slider(
            "following",
            "Following-error limit",
            0.001 / scale,
            0.4 / scale,
            0.001 / scale,
            unit,
          )}
        {r.system === "lift" &&
          slider("brakeWait", "Delay before trajectory", 0, 500, 5, "ms")}
        {servo && (
          <Period
            label="Position"
            values={[1, 2, 4, 8, 16].filter((n) => n >= c.velocityMs)}
            value={c.positionMs}
            change={(positionMs) => update({ positionMs })}
          />
        )}
        <Period
          label={servo ? "Velocity" : "Drive demand"}
          values={[0.5, 1, 2, 4, 8].filter(
            (n) => n <= c.positionMs && n >= c.currentMs,
          )}
          value={c.velocityMs}
          change={(velocityMs) => update({ velocityMs })}
        />
        <Period
          label="Current"
          values={[0.25, 0.5, 1, 2].filter((n) => n <= c.velocityMs)}
          value={c.currentMs}
          change={(currentMs) => update({ currentMs })}
        />
      </div>
      <p>
        Increase the outer period first to expose slower inner settings.
        Changing a command limit cannot guarantee actual load velocity. The
        separate motor envelope sets available effort.
      </p>
      <h4>Feedback and calibration</h4>
      <div className="dc-fields">
        <label>
          Position sensor{" "}
          <select
            value={c.encoder}
            onChange={(e) =>
              update({
                encoder: e.target.value as Controller["encoder"],
                singleTurn: false,
              })
            }
          >
            <option value="motor">Motor side</option>
            <option value="load">Load side</option>
          </select>
        </label>
        {r.feedback === "absolute" &&
          !linearMotor(r) &&
          c.encoder === "motor" &&
          toggle("singleTurn", "Single-turn absolute")}
        {slider(
          "resolution",
          "Count density",
          0.015625,
          1,
          0.015625,
          "× nominal",
        )}
        {slider("positionScale", "Position scale", 0.5, 1.5, 0.01)}
        {slider("velocityScale", "Velocity scale", 0.5, 1.5, 0.01)}
        {r.stiffness > 0 &&
          c.encoder === "motor" &&
          slider("gearSetting", "Configured reduction", 1, 20, 0.1, "∶ 1")}
        {slider("noise", "Noise amplitude", 0, 30, 0.25, "counts")}
        {slider("filter", "Velocity low-pass τ", 0, 40, 0.5, "ms")}
        {slider("delay", "Feedback delay", 0, 40, 0.25, "ms")}
        {toggle("reversed", "Reverse feedback polarity")}
      </div>
      <p>
        The estimate uses position differences. A downstream linear scale uses
        counts per metre. A shaft or table encoder uses counts per revolution.
        Selecting single-turn absolute loses accumulated turns on power loss.
      </p>
    </>
  );
}

export function PlantSettings({ p, set }: { p: Setup } & Props) {
  const r = p.rig,
    linear = linearMotor(r),
    u = r.rotary ? "rad" : "m",
    e = linear ? "N" : "N·m",
    k = arcScale(r);
  function change(rig: Rig) {
    const ratioChanged = r.ratio !== rig.ratio;
    const adapt = (c: Controller) => ({
      ...c,
      gearSetting: ratioChanged ? rig.ratio : c.gearSetting,
      singleTurn: rig.feedback === "absolute" && c.singleTurn,
    });
    set({
      ...p,
      rig: { ...rig, baseSpeed: r.baseSpeed },
      rated: Math.min(rig.torqueLimit, p.rated),
      controls: [adapt(p.controls[0]), adapt(p.controls[1])],
    });
  }
  const slider = (
    key: keyof Setup,
    label: string,
    min: number,
    max: number,
    step: number,
    unit: string,
  ) => (
    <Slider
      label={label}
      value={Number(p[key])}
      min={min}
      max={max}
      step={step}
      unit={unit}
      set={(v) => set({ ...p, [key]: v })}
    />
  );
  const profile = (
    key: "acceleration" | "deceleration" | "jerk",
    name: string,
    max: number,
    step: number,
    unit: string,
  ) => (
    <Slider
      label={name}
      value={p.profile[key]}
      min={step / k}
      max={max / k}
      step={step / k}
      unit={unit}
      set={(v) => set({ ...p, profile: { ...p.profile, [key]: v } })}
    />
  );
  return (
    <>
      <h3>Shared plant and parameterization</h3>
      <Settings driveLab rig={r} change={change} disabled={false} />
      <p>
        Both sides use this hardware. Changing physical ratio also updates both
        configured ratios. Use Tune to introduce a mismatch on one side. Nominal
        inertia stays fixed as load changes.
      </p>
      <div className="vc-row">
        <span>
          Nominal · {fmt(p.modelInertia, 7)} {linear ? "kg" : "kg·m²"}
        </span>
        <button
          onClick={() => set({ ...p, modelInertia: transmission(r).inertia })}
        >
          Adopt current inertia
        </button>
      </div>
      <div className="dc-fields">
        <Slider
          label={r.technology === "stepper" ? "Roll-off speed" : "Base speed"}
          min={linear ? 0.1 : 1}
          max={linear ? 3 : 600}
          step={linear ? 0.1 : 1}
          value={r.baseSpeed!}
          unit={linear ? "m/s" : "rad/s"}
          set={(baseSpeed) => change({ ...r, baseSpeed })}
        />
        {slider("rated", "Continuous rating", 0.001, r.torqueLimit, 0.001, e)}
        {slider(
          "constant",
          "Effort per ampere",
          linear ? 0.1 : 0.01,
          linear ? 80 : 2,
          linear ? 0.1 : 0.01,
          e + "/A",
        )}
        {slider(
          "dry",
          "Sliding friction",
          0,
          r.rotary ? 1 : 80,
          r.rotary ? 0.01 : 1,
          r.rotary ? "N·m" : "N",
        )}
        {r.stiffness > 0 && (
          <Slider
            label="Mechanical damping ratio"
            value={r.dampingRatio ?? 0.52}
            min={0}
            max={1}
            step={0.005}
            set={(dampingRatio) => change({ ...r, dampingRatio })}
          />
        )}
        {slider("loadFactor", "Load after 500 ms", 0.25, 4, 0.05, "× initial")}
        {slider(
          "external",
          "250 ms external pulse",
          r.rotary ? -2 : -200,
          r.rotary ? 2 : 200,
          r.rotary ? 0.01 : 1,
          r.rotary ? "N·m" : "N",
        )}
        <Toggle
          label="Auto pulse after profile"
          on={p.pulse}
          set={(pulse) => set({ ...p, pulse })}
        />
      </div>
      <h4>Trajectory and scheduler</h4>
      <div className="dc-fields">
        <Toggle
          label="Jerk-limited S-curve"
          on={p.profile.smooth}
          set={(smooth) => set({ ...p, profile: { ...p.profile, smooth } })}
        />
        {profile("acceleration", "Acceleration", 5, 0.1, u + "/s²")}
        {profile("deceleration", "Deceleration", 5, 0.1, u + "/s²")}
        {p.profile.smooth && profile("jerk", "Jerk", 40, 1, u + "/s³")}
        <Period
          label="Trajectory"
          values={[0.5, 1, 2, 4, 8]}
          value={p.motionMs}
          change={(motionMs) => set({ ...p, motionMs })}
        />
        <Period
          label="Mechanics"
          values={[0.25, 0.5, 1]}
          value={p.mechanicalMs}
          change={(mechanicalMs) => set({ ...p, mechanicalMs })}
        />
        {slider("communication", "Communication", 0, 40, 0.5, "ms")}
      </div>
      <p>
        Without jerk limiting, a short stroke gives a triangular velocity
        profile when it cannot reach cruise. During a point move, queue another
        target or speed to decelerate and replan. Acceleration resets at the
        interruption.
      </p>
      <h4>Referencing and supervision</h4>
      <div className="dc-fields">
        {slider(
          "software",
          "Symmetric travel ±",
          0.01 / k,
          r.rotary ? 6 : 0.5,
          0.005 / k,
          u,
        )}
        <label>
          Datum{" "}
          <select
            value={p.homing}
            onChange={(e) =>
              set({ ...p, homing: e.target.value as Setup["homing"] })
            }
          >
            <option value="switch">Reference switch</option>
            <option value="index">Switch then index</option>
            <option value="absolute">Calibrated absolute</option>
          </select>
        </label>
        <label>
          Search{" "}
          <select
            value={p.direction}
            onChange={(e) =>
              set({ ...p, direction: +e.target.value as 1 | -1 })
            }
          >
            <option value={1}>Positive</option>
            <option value={-1}>Negative</option>
          </select>
        </label>
        {slider("offset", "Home offset", -0.1 / k, 0.1 / k, 0.001 / k, u)}
        {slider(
          "searchSpeed",
          "Search speed",
          0.01 / k,
          0.2 / k,
          0.01 / k,
          u + "/s",
        )}
        {r.system === "lift" && (
          <>
            {slider("brakeRelease", "Physical release", 0, 500, 5, "ms")}
            {slider("brakeApply", "Power-off engagement", 0, 200, 5, "ms")}
          </>
        )}
      </div>
      <p>
        A moving search backs off an active switch, approaches the datum,
        optionally waits for the next shaft index, then stops. The offset is
        assigned at capture. An absolute datum requires a calibrated multi-turn
        reading or a linear scale. The fixture uses ideal trips and an
        illustrative brake delay. No safety functions are implemented.
      </p>
    </>
  );
}
