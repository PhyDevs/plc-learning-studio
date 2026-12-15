import {
  defaults,
  initialAxis,
  request,
  hardwareLimit,
  type Axis,
  type Command,
  type Tuning,
} from "./motion";
import { sample, transmission, type Sample } from "./physics";
import { dt, geometry, gravityLoad, storedEnergy } from "./mechanics";
import {
  poweredStep,
  feedback,
  feedbackValid,
  type Powertrain,
  type Technology,
} from "./technologies";

export const systems = [
  "screw",
  "belt",
  "rack",
  "lift",
  "table",
  "conveyor",
  "linear",
] as const;
export type System = (typeof systems)[number];
export type Rig = Tuning & Powertrain & { system: System; diameter: number };
export function motorsFor(id: System): Technology[] {
  switch (id) {
    case "linear":
      return ["linear"];
    case "table":
      return ["torque", "servo", "stepper"];
    case "lift":
      return ["servo"];
    case "conveyor":
      return ["induction", "servo"];
    default:
      return ["servo", "stepper"];
  }
}
export function preset(
  system: System,
  technology: Technology = motorsFor(system)[0],
): Rig {
  if (!motorsFor(system).includes(technology))
    throw new RangeError("Unsupported drive pairing");
  const base: Rig = {
    ...defaults(system === "table"),
    system,
    technology,
    feedback: "incremental",
    compensate: true,
    geometry: "screw",
    diameter: 0.08,
    efficiency: 0.92,
    backlash: 0.00004,
    stiffness: 3000000,
    gravity: 0,
    hz: 42,
    torqueLimit: technology === "stepper" ? 1.5 : 0.8,
  };
  switch (system) {
    case "screw":
      return base;
    case "belt":
      return {
        ...base,
        geometry: "pulley",
        diameter: 0.064,
        ratio: 4,
        stiffness: 75000,
        backlash: 0.0002,
        efficiency: 0.95,
      };
    case "rack":
      return {
        ...base,
        geometry: "pinion",
        diameter: 0.05,
        ratio: 5,
        stiffness: 650000,
        backlash: 0.0008,
        efficiency: 0.9,
      };
    case "lift":
      return {
        ...base,
        geometry: "pulley",
        ratio: 12,
        feedback: "absolute",
        stiffness: 850000,
        backlash: 0,
        gravity: 9.81,
        efficiency: 0.88,
        torqueLimit: 1.8,
      };
    case "table":
      return technology === "torque"
        ? {
            ...base,
            geometry: "rotary",
            ratio: 1,
            rotor: 0.01,
            friction: 0.015,
            feedback: "absolute",
            counts: 65536,
            stiffness: 0,
            backlash: 0,
            efficiency: 1,
            torqueLimit: 1.2,
          }
        : {
            ...base,
            geometry: "rotary",
            ratio: 6,
            stiffness: 450,
            backlash: 0.003,
          };
    case "conveyor":
      return {
        ...base,
        geometry: "pulley",
        diameter: 0.1,
        ratio: 12,
        rotor: 0.001,
        friction: 0.002,
        stiffness: 90000,
        backlash: 0,
        efficiency: 0.88,
        torqueLimit: 1.6,
      };
    case "linear":
      return {
        ...base,
        geometry: "linear",
        ratio: 1,
        rotor: 3,
        counts: 200000,
        stiffness: 0,
        backlash: 0,
        friction: 15,
        efficiency: 1,
        torqueLimit: 90,
        feedback: "absolute",
      };
  }
}
// Compare the arc swept by a fixture at 100 mm radius with linear stroke.
export const arcScale = (p: Rig) => (p.rotary ? 0.1 : 1);
export interface Stroke {
  target: number;
  speed: number;
  acceleration: number;
  jerk: number;
  smooth: boolean;
}
export const standardStroke: Stroke = {
  target: 0.3,
  speed: 0.25,
  acceleration: 1,
  jerk: 6,
  smooth: true,
};
export interface Station {
  motor: Axis;
  load: Sample;
  brakeMs: number; // -1 applied, >0 release delay, 0 free
  force: number;
  required: number;
  available: number;
  power: number;
  hz: number;
  missed: number;
  peak: number;
  peakDemand: number;
  peakSpeed: number;
  generated: number;
}
export function fixture(p: Rig): Station {
  geometry(p);
  const preload = p.gravity ? gravityLoad(p) / p.stiffness + p.backlash / 2 : 0;
  return {
    motor: initialAxis(0, true),
    load: { x: -preload, v: 0, a: 0 },
    brakeMs: p.system === "lift" ? -1 : 0,
    force: gravityLoad(p),
    required: 0,
    available: p.torqueLimit,
    power: 0,
    hz: 0,
    missed: 0,
    peak: 0,
    peakDemand: 0,
    peakSpeed: 0,
    generated: 0,
  };
}
export function running(s: Station) {
  return !!s.motor.profile || s.brakeMs > 0;
}
export function commandRig(
  s: Station,
  p: Rig,
  stroke: Stroke,
  command: Command,
): Station {
  if (command === "MC_Stop" && s.brakeMs > 0) {
    // No motion demand has been released. Cancel without opening the brake.
    return {
      ...s,
      brakeMs: -1,
      motor: { ...s.motor, command, phase: "Done", profile: null },
    };
  }
  const k = arcScale(p);
  const tuning = {
    ...p,
    speed: stroke.speed / k,
    acceleration: stroke.acceleration / k,
    deceleration: stroke.acceleration / k,
    jerk: stroke.jerk / k,
    smooth: stroke.smooth,
  };
  // A pulse controller plans from its last pulse count even when the
  // physical rotor has fallen behind. Only a datum pass clears that offset.
  const pulse = p.technology === "stepper" && command === "MC_MoveAbsolute";
  const source = pulse ? { ...s.motor, x: s.motor.reference.x } : s.motor;
  const m = request(
    source,
    { command, distance: stroke.target / k, reverse: false },
    tuning,
  );
  if (pulse) m.x = s.motor.x;
  if (m.notice) return { ...s, motor: m };
  if (command === "MC_Power" || command === "MC_Reset") {
    // The encoder reboot is part of this fixture's power cycle. A calibrated
    // absolute reading survives. An incremental count needs a reference pass.
    m.homed = m.enabled && feedbackValid(p.feedback, false);
    m.measured = feedback(p, m.x);
    return {
      ...s,
      motor: m,
      brakeMs: p.system === "lift" ? -1 : 0,
      load: { ...s.load, v: 0, a: 0 },
      power: 0,
      hz: 0,
      missed: 0,
    };
  }
  if (m.fault) return trip(s, m.fault);
  const brakeMs = s.brakeMs < 0 ? 80 : s.brakeMs;
  const next = {
    ...s,
    motor: m,
    brakeMs,
    missed: command === "MC_Home" ? 0 : s.missed,
  };
  return command === "MC_Stop"
    ? next
    : { ...next, peak: 0, peakDemand: 0, generated: 0, peakSpeed: 0 };
}
function trip(s: Station, fault: string): Station {
  return {
    ...s,
    motor: {
      ...s.motor,
      phase: "Error",
      fault,
      enabled: false,
      profile: null,
      v: 0,
      a: 0,
      torque: 0,
    },
    load: { ...s.load, v: 0, a: 0 },
    power: 0,
    hz: 0,
    brakeMs: -1,
  };
}

// Sample drive and mechanics at 1 kHz. A brake release delay precedes the
// first lift trajectory, so its reference clock starts only on release.
export function stepRig(previous: Station, p: Rig, ms: number): Station {
  if (!Number.isSafeInteger(ms) || ms < 1)
    throw new RangeError("Expected whole milliseconds");
  if (!previous.motor.enabled || previous.brakeMs < 0) return previous;
  const s = { ...previous, motor: { ...previous.motor } };
  const m = s.motor;
  const { scale, quantum } = transmission(p);
  const open = p.technology === "induction" || p.technology === "stepper";
  for (let i = 0; i < ms; i++) {
    if (s.brakeMs > 0) {
      s.brakeMs--;
      continue;
    }
    const ref = m.profile ? sample(m.profile, m.ticks / 1000) : m.reference;
    // Homing alone supplies a virtual datum error to the speed drive.
    // Normal VFD strokes receive only the velocity reference.
    const seek = m.command === "MC_Home" && p.technology === "induction";
    const demand = seek ? { ...ref, v: ref.v + 8 * (ref.x - m.x) } : ref;
    const out = poweredStep(p, m, s.load, demand, s.missed);
    const power = (out.effort * (m.v + out.motor.v)) / (2 * scale);
    Object.assign(m, out.motor);
    m.torque = out.effort;
    m.measured = feedback(p, m.x);
    m.ticks++;
    if (m.profile) m.reference = sample(m.profile, m.ticks / 1000);
    m.error = m.reference.x - m.measured;
    s.load = out.load;
    s.force = out.force;
    s.required = out.demand;
    s.available = out.limit;
    s.missed = out.lost;
    s.hz = out.frequency;
    s.power = power;
    s.generated += Math.max(0, -power) * dt;
    s.peak = Math.max(s.peak, Math.abs(m.torque));
    s.peakDemand = Math.max(s.peakDemand, Math.abs(out.demand));
    s.peakSpeed = Math.max(s.peakSpeed, Math.abs(out.load.v));
    if (Math.max(Math.abs(m.x), Math.abs(s.load.x)) >= hardwareLimit(p))
      return trip(s, "Travel limit");
    if (!open && Math.abs(m.error) > p.errorLimit)
      return trip(s, "Following error");
    if (m.profile && m.ticks / 1000 >= m.profile.total) {
      const quiet = Math.abs(m.v) * arcScale(p) < 0.001;
      const settled =
        Math.abs(m.error) < Math.max(quantum, 0.00015 / arcScale(p));
      const homeWindow = Math.abs(m.x) * arcScale(p) < 0.00025;
      if (quiet && (m.command === "MC_Home" ? homeWindow : open || settled)) {
        if (m.command === "MC_Home") m.homed = true;
        m.phase = "Done";
        m.profile = null;
      } else if (m.ticks / 1000 > m.profile.total + 1.5)
        return trip(s, "Settling timeout");
    }
  }
  return s;
}

export function telemetry(s: Station, p: Rig) {
  const t = transmission(p);
  return {
    ...storedEnergy(p, s.motor, s.load),
    ...t,
    ratio: t.reflected / p.rotor,
    motorSpeed: s.motor.v / t.scale,
    motorPosition: s.motor.x / t.scale,
    travelError: s.motor.reference.x - s.load.x,
    holding: (gravityLoad(p) * t.scale) / p.efficiency,
  };
}
