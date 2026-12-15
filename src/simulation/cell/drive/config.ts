import { geometry } from "../mechanics";
import { hardwareLimit, travelLimit } from "../motion";
import { type Limits, transmission } from "../physics";
import { arcScale, motorsFor, preset, type Rig } from "../systems";
import type { Pair } from "../comparison";
export const tickMs = 0.25;
export interface Controller {
  mode: "cascade" | "velocity" | "open" | "effort";
  kp: number;
  kv: number;
  ki: number;
  kd: number;
  integralLimit: number;
  antiWindup: boolean;
  vff: number;
  aff: number;
  gravity: boolean;
  friction: boolean;
  inertiaScale: number;
  currentLimit: number;
  currentTau: number;
  speedLimit: number;
  manual: number;
  positionMs: number;
  velocityMs: number;
  currentMs: number;
  delay: number;
  filter: number;
  encoder: "motor" | "load";
  singleTurn: boolean;
  noise: number;
  reversed: boolean;
  resolution: number;
  positionScale: number;
  velocityScale: number;
  gearSetting: number;
  following: number;
  brakeWait: number;
}
export interface Setup {
  rig: Rig;
  controls: Pair<Controller>;
  profile: Limits;
  target: number;
  motionMs: number;
  mechanicalMs: number;
  communication: number;
  modelInertia: number;
  rated: number;
  constant: number;
  dry: number;
  external: number;
  pulse: boolean;
  loadFactor: number;
  software: number;
  brakeRelease: number;
  brakeApply: number;
  homing: "switch" | "index" | "absolute";
  direction: 1 | -1;
  searchSpeed: number;
  offset: number;
}
export const native = (r: Rig) =>
  r.technology === "induction" || r.technology === "stepper";
export const linearMotor = (r: Rig) => r.technology === "linear";
export function setup(rig: Rig = preset("screw")): Setup {
  const scale = arcScale(rig),
    linear = linearMotor(rig);
  const c: Controller = {
    mode: "cascade",
    kp: 24,
    kv: 85,
    ki: 900,
    kd: 0,
    integralLimit: 1,
    antiWindup: true,
    vff: 1,
    aff: 1,
    gravity: true,
    friction: true,
    inertiaScale: 1,
    currentLimit: 8,
    currentTau: 0.8,
    speedLimit: 0.45 / scale,
    manual: 0.08,
    positionMs: 2,
    velocityMs: 1,
    currentMs: 0.25,
    delay: 0,
    filter: 2,
    encoder: "motor",
    singleTurn: false,
    noise: 0,
    reversed: false,
    resolution: 1,
    positionScale: 1,
    velocityScale: 1,
    gearSetting: rig.ratio,
    following: 0.065 / scale,
    brakeWait: 80,
  };
  return {
    rig: {
      ...rig,
      baseSpeed:
        rig.baseSpeed ??
        (linear
          ? 1.2
          : rig.technology === "torque"
            ? 8
            : rig.technology === "induction"
              ? 157
              : rig.technology === "stepper"
                ? 110
                : 310),
    },
    controls: [c, { ...c, vff: 0, aff: 0 }],
    profile: {
      speed: 0.25 / scale,
      acceleration: 1 / scale,
      deceleration: 1 / scale,
      jerk: 7 / scale,
      smooth: true,
    },
    target: 0.2 / scale,
    motionMs: 1,
    mechanicalMs: 0.25,
    communication: 2,
    modelInertia: transmission(rig).inertia,
    rated: rig.torqueLimit * 0.55,
    constant: rig.torqueLimit / 5,
    dry: 0,
    external: rig.rotary ? -0.15 : -25,
    pulse: false,
    loadFactor: 1,
    software: travelLimit(rig),
    brakeRelease: 80,
    brakeApply: 50,
    homing: rig.feedback === "absolute" ? "absolute" : "switch",
    direction: 1,
    searchSpeed: 0.07 / scale,
    offset: 0,
  };
}

function range(n: number, min: number, max: number, name: string) {
  if (!(Number.isFinite(n) && n >= min && n <= max))
    throw new RangeError(name + " outside " + min + "…" + max);
}
export function validate(p: Setup) {
  const r = p.rig;
  geometry(r);
  if (!motorsFor(r.system).includes(r.technology))
    throw new RangeError("Motor pairing");
  for (const block of [r, p, p.profile, ...p.controls])
    for (const [name, n] of Object.entries(block))
      if (typeof n === "number" && !Number.isFinite(n))
        throw new RangeError("Non-finite " + name);
  range(r.stiffness, 0, 4000000, "Stiffness");
  range(r.backlash, 0, 0.02, "Clearance");
  range(r.friction, 0, 100, "Friction");
  if (
    (!r.stiffness &&
      (r.gravity || r.backlash || r.efficiency !== 1 || r.ratio !== 1)) ||
    (r.stiffness > 0 && r.stiffness < 50)
  )
    throw new RangeError("Invalid rigid or flexible link");
  range(p.communication, 0, 40, "Communication");
  range(p.brakeApply, 0, 500, "Brake application");
  range(p.brakeRelease, 0, 500, "Brake release");
  range(p.direction ** 2, 1, 1, "Home direction");
  range(p.offset, -1, 1, "Home offset");
  range(r.ratio, 1, 20, "Ratio");
  range(r.rotor, 0.0001, 15, "Rotor");
  range(r.load, 0.005, 160, "Load");
  range(r.lead, 0.005, 0.05, "Lead");
  range(r.diameter, 0.02, 0.16, "Diameter");
  range(r.counts, 128, 500000, "Counts");
  range(r.dampingRatio ?? 0.52, 0, 2, "Damping");
  range(r.torqueLimit, 0.05, 300, "Peak");
  range(r.baseSpeed ?? 0, 0.1, 1000, "Base speed");
  range(r.gravity, 0, 12, "Gravity");
  range(p.constant, 0.001, 100, "Effort constant");
  range(p.rated, 0.001, r.torqueLimit, "Rated");
  range(p.modelInertia, 0.000001, 500, "Model inertia");
  range(p.software, 0.01, hardwareLimit(r), "Soft limit");
  range(p.loadFactor, 0.2, 5, "Payload factor");
  range(p.dry, 0, 300, "Dry friction");
  range(p.external, -500, 500, "External effort");
  range(p.profile.speed, 0.001, 10, "Speed");
  range(p.profile.acceleration, 0.01, 80, "Ramp");
  range(p.profile.deceleration, 0.01, 80, "Deceleration");
  range(p.profile.jerk, 0.1, 1000, "Jerk");
  range(p.searchSpeed, 0.001, 3, "Search speed");
  for (const c of p.controls) {
    for (const n of [
      p.mechanicalMs,
      p.motionMs,
      c.positionMs,
      c.velocityMs,
      c.currentMs,
    ]) {
      range(n, tickMs, 32, "Period");
      if (!Number.isInteger(n / tickMs))
        throw new RangeError("Period must match time grid");
    }
    if (c.currentMs > c.velocityMs || c.velocityMs > c.positionMs)
      throw new RangeError("Inner loop slower than outer loop");
    range(c.brakeWait, 0, 500, "Brake wait");
    range(c.manual, -1, 1, "Manual effort");
    range(c.aff, 0, 2, "Acceleration feedforward");
    range(c.vff, 0, 2, "Velocity feedforward");
    range(c.delay, 0, 50, "Delay");
    range(c.filter, 0, 100, "Filter");
    range(c.noise, 0, 100, "Noise");
    range(c.currentTau, 0.05, 30, "Current pole");
    range(c.currentLimit, 0.01, 100, "Current");
    range(c.kp, 0, 400, "Position gain");
    range(c.kv, 0, 1000, "Velocity gain");
    range(c.ki, 0, 50000, "Integral gain");
    range(c.kd, 0, 1, "Derivative gain");
    range(c.integralLimit, 0, 20, "Integral clamp");
    range(c.speedLimit, 0.001, 20, "Speed limit");
    range(c.gearSetting, 1, 20, "Configured ratio");
    range(c.resolution, 0.001, 4, "Resolution");
    range(c.positionScale, 0.1, 3, "Position scale");
    range(c.velocityScale, 0.1, 3, "Velocity scale");
    range(c.inertiaScale, 0.05, 10, "Estimated inertia");
    range(c.following, 0.00001, 10, "Following error");
  }
}
