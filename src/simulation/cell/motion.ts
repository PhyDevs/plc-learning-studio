import {
  clamp,
  encoder,
  plan,
  sample,
  transmission,
  type Profile,
  type Limits,
  type Mechanics,
  type Sample,
} from "./physics";

export interface Tuning extends Mechanics, Limits {
  torqueLimit: number;
  errorLimit: number;
  closedLoop: boolean;
}
export function defaults(rotary = false): Tuning {
  const k = rotary ? 10 : 1;
  return {
    rotary,
    ratio: 2,
    lead: 0.02,
    load: rotary ? 0.04 : 25,
    rotor: 0.0002,
    friction: 0.001,
    counts: 4096,
    speed: 0.25 * k,
    acceleration: 1 * k,
    deceleration: 1 * k,
    jerk: 6 * k,
    smooth: true,
    torqueLimit: 0.6,
    errorLimit: 0.035 * k,
    closedLoop: true,
  };
}
export const travelLimit = (p: Tuning) => (p.rotary ? 6 : 0.5);
export const hardwareLimit = (p: Tuning) => (p.rotary ? 6.6 : 0.55);
export const commands = [
  "MC_Power",
  "MC_Home",
  "MC_MoveAbsolute",
  "MC_MoveRelative",
  "MC_MoveVelocity",
  "MC_Stop",
  "MC_Reset",
] as const;
export type Command = (typeof commands)[number];
export type Request = { command: Command; distance: number; reverse: boolean };
export interface Disturbance {
  jam: boolean;
  limit: boolean;
}
export const healthy: Disturbance = { jam: false, limit: false };
export interface Axis extends Sample {
  enabled: boolean;
  homed: boolean;
  command: Command | null;
  phase: "Disabled" | "Ready" | "Busy" | "In velocity" | "Done" | "Error";
  fault: string;
  notice: string;
  torque: number;
  measured: number;
  error: number;
  reference: Sample;
  profile: Profile | null;
  ticks: number;
}
export function initialAxis(x = 0, ready = false): Axis {
  return {
    enabled: ready,
    homed: ready,
    command: null,
    phase: ready ? "Ready" : "Disabled",
    fault: "",
    notice: "",
    torque: 0,
    measured: x,
    error: 0,
    reference: { x, v: 0, a: 0 },
    profile: null,
    ticks: 0,
    x,
    v: 0,
    a: 0,
  };
}
// An ideal holding device arrests the axis on a trip. This is a boundary
// condition of this teaching model, not an electrical stop implementation.
function trip(s: Axis, fault: string): Axis {
  return {
    ...s,
    phase: "Error",
    enabled: false,
    fault,
    profile: null,
    v: 0,
    a: 0,
    torque: 0,
    notice: "",
  };
}
export function request(
  s: Axis,
  r: Request,
  p: Tuning,
  disturbance = healthy,
): Axis {
  const command = r.command;
  const reject = (notice: string): Axis => ({ ...s, notice });
  if (command === "MC_Reset") {
    if (disturbance.limit || disturbance.jam)
      return reject("Clear the injected condition before reset.");
    if (!s.fault) return reject("No fault is latched.");
    return { ...initialAxis(s.x), command };
  }
  if (s.fault) return reject("Clear the cause and issue MC_Reset.");
  if (command === "MC_Power") {
    return { ...initialAxis(s.x, !s.enabled), command, homed: s.homed };
  }
  if (!s.enabled) return reject("Enable the drive first.");
  if (command !== "MC_Stop" && s.profile)
    return reject("Command busy. Finish or stop first.");
  if (command !== "MC_Home" && command !== "MC_Stop" && !s.homed)
    return reject("Reference the axis first.");
  const stop = command === "MC_Stop",
    continuous = command === "MC_MoveVelocity";
  const target =
    stop || continuous
      ? null
      : command === "MC_Home"
        ? 0
        : command === "MC_MoveRelative"
          ? s.measured + r.distance
          : r.distance;
  if (target !== null && Math.abs(target) > travelLimit(p))
    return trip({ ...s, command }, "Target beyond software travel");
  const speed = stop ? 0 : continuous && r.reverse ? -p.speed : p.speed;
  const profile = plan(
    stop ? s.reference.x : s.x,
    target,
    { ...p, speed },
    stop ? s.reference.v : 0,
  );
  return {
    ...s,
    profile,
    command,
    ticks: 0,
    phase: "Busy",
    notice: "",
    homed: command === "MC_Home" ? false : s.homed,
  };
}

// The inner torque loop and velocity measurement are ideal. Position feedback
// uses encoder counts. Integrate in 1 ms slices independently of PLC period.
export function advanceAxis(s: Axis, p: Tuning, ms: number, d = healthy): Axis {
  if (!s.enabled) return s;
  if (d.limit) return trip(s, "Hardware limit input");
  const { scale, inertia, quantum } = transmission(p);
  const a = { ...s };
  for (let i = 0; i < ms; i++) {
    const t = ++a.ticks / 1000;
    // Compare demand and measurement at the same instant, then advance both.
    const ref = a.profile ? sample(a.profile, t - 0.001) : a.reference;
    const correction = p.closedLoop
      ? 3600 * (ref.x - encoder(a.x, quantum)) + 110 * (ref.v - a.v)
      : 0;
    const feedforward = inertia * ref.a + p.friction * ref.v;
    a.torque = clamp(
      (feedforward + inertia * correction) / scale,
      -p.torqueLimit,
      p.torqueLimit,
    );
    const acceleration = (scale * a.torque - p.friction * a.v) / inertia;
    a.a = d.jam ? 0 : acceleration;
    a.v = d.jam ? 0 : a.v + a.a / 1000;
    a.x += a.v / 1000;
    a.reference = a.profile ? sample(a.profile, t) : ref;
    a.measured = encoder(a.x, quantum);
    a.error = a.reference.x - a.measured;
    if (Math.abs(a.x) >= hardwareLimit(p)) {
      a.x = Math.sign(a.x) * hardwareLimit(p);
      a.measured = encoder(a.x, quantum);
      a.error = a.reference.x - a.measured;
      return trip(a, "Hardware travel reached");
    }
    // A stationary drive outside software travel must be able to power up
    // for a reference move back into the operating envelope.
    if (
      a.profile &&
      Math.abs(a.x) > travelLimit(p) + quantum &&
      a.command !== "MC_Home"
    )
      return trip(a, "Software travel exceeded");
    if (Math.abs(a.error) > p.errorLimit) return trip(a, "Following error");
    if (a.profile && t >= a.profile.total) {
      const inBand =
        Math.abs(a.error) <= Math.max(quantum, 0.00015 * (p.rotary ? 10 : 1)) &&
        Math.abs(a.v - a.reference.v) < 0.002 * (p.rotary ? 10 : 1);
      if (inBand && a.command === "MC_MoveVelocity") a.phase = "In velocity";
      else if (inBand) {
        if (a.command === "MC_Home") a.homed = true;
        a.phase = "Done";
        a.profile = null;
      } else if (a.phase === "In velocity") a.phase = "Busy";
    }
  }
  return a;
}
