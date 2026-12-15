import { setup, validate } from "../drive/config";
import { preset, type System } from "../systems";
import { tau } from "../physics";
import { type PathKind } from "./path";

export const arrangements = {
  xy: [
    ["X", "belt"],
    ["Y", "screw"],
  ],
  xyz: [
    ["X", "belt"],
    ["Y", "screw"],
    ["Z", "lift"],
  ],
  gantry: [
    ["Left", "belt"],
    ["Right", "belt"],
  ],
  gear: [
    ["Master", "table"],
    ["Slave", "table"],
  ],
  cam: [
    ["Master", "table"],
    ["Follower", "table"],
  ],
  saw: [
    ["Feed", "conveyor"],
    ["Carriage", "belt"],
  ],
  tracking: [
    ["Belt", "conveyor"],
    ["Tracker", "screw"],
  ],
  web: [
    ["Unwind", "table"],
    ["Take-up", "table"],
  ],
} as const;
export type Machine = keyof typeof arrangements;
function axis(name: string, kind: System) {
  const p = setup(kind === "conveyor" ? preset(kind, "servo") : preset(kind));
  const c = p.controls[0];
  if (kind === "belt" || kind === "screw") {
    p.profile = {
      ...p.profile,
      speed: 0.36,
      acceleration: 1.6,
      deceleration: 1.6,
      jerk: 16,
    };
  }
  if (kind === "table") {
    p.profile = {
      ...p.profile,
      speed: 5,
      acceleration: 14,
      deceleration: 14,
      jerk: 130,
    };
    c.speedLimit = 5.5;
  }
  if (kind === "lift") p.rig.load = 16;
  if (kind === "conveyor") c.filter = 5;
  return {
    name,
    p,
    offset: 0,
    external: 0,
    continuous: kind === "table" || kind === "conveyor",
  };
}
export function configuration(machine: Machine) {
  const axes = arrangements[machine].map(([n, k]) => axis(n, k));
  if (machine === "web") {
    const c = axes[1].p.controls[0];
    c.mode = "velocity";
    c.kv = 12;
    c.ki = 0;
  }
  if (machine === "gantry") axes[1].external = -15;
  const rotary = machine === "gear" || machine === "cam";
  return {
    machine,
    axes,
    kind: "line" as PathKind,
    angle: 0,
    x: 0.32,
    y: 0.14,
    radius: 0.105,
    clearance: 0.085,
    masterSpeed: rotary ? 2 : 0.12,
    ratio: 1.5,
    phase: 0,
    velocityOnly: false,
    coupled: true,
    smooth: true,
    periodic: true,
    table: [0, 0.8, 0.8, 0, 0].map((slave, i) => ({
      master: (i * tau) / 4,
      slave,
    })),
    correction: 14,
    stiffness: 8000,
    tolerance: rotary ? 0.04 : 0.002,
    tension: 6,
    compensate: true,
    radiusScale: 1,
    tensionBias: 0,
    tensionGain: 0.3,
    thickness: 0.003,
    pitch: 0.52,
    offset: 0,
    manual: false,
    jog: 0,
    tripAt: 0,
  };
}
export type Config = ReturnType<typeof configuration>;
export type Member = Config["axes"][number];
// Small manual increments limit elastic displacement of a connected span.
export function increment(c: Config, i: number) {
  if (c.machine === "gantry") return 0.002;
  if (c.machine === "web") return 0.05;
  return c.axes[i].p.rig.rotary ? 0.5 : 0.03;
}
export const isFeed = (m: Machine) => m === "tracking" || m === "saw";
export const isRotary = (m: Machine) => m === "gear" || m === "cam";
export function checkConfig(c: Config) {
  const valid = (v: number, lo: number, hi: number) =>
    Number.isFinite(v) && v >= lo && v <= hi;
  if (
    c.axes.length !== arrangements[c.machine].length ||
    !Number.isInteger(c.jog) ||
    !c.axes[c.jog]
  )
    throw new RangeError("Group membership");
  if (
    !valid(c.radius, 0.05, 0.15) ||
    !valid(c.thickness, 0.0001, 0.006) ||
    !valid(c.pitch, 0.35, 1) ||
    !valid(c.masterSpeed, 0, 4) ||
    !valid(c.angle, -Math.PI, Math.PI) ||
    !valid(c.x, 0.05, 0.38) ||
    !valid(c.y, 0.04, 0.28) ||
    !valid(c.ratio, -3, 3) ||
    !valid(c.phase, -Math.PI, Math.PI) ||
    !valid(c.stiffness, 0, 25000) ||
    !valid(c.correction, 0, 55) ||
    !valid(c.radiusScale, 0.5, 1.5) ||
    !valid(c.tensionBias, -20, 20) ||
    !valid(c.tension, 1, 10) ||
    !valid(c.tensionGain, 0, 1) ||
    !valid(c.tolerance, 0.0001, 0.5) ||
    !valid(c.clearance, 0.04, 0.13) ||
    !valid(c.offset, -0.04, 0.04)
  )
    throw new RangeError("Group settings");
  for (const { p, offset, external } of c.axes) {
    validate(p);
    const l = p.profile,
      d = p.controls[0];
    if (
      !valid(l.speed, 0.02, 6) ||
      !valid(l.acceleration, 0.1, 24) ||
      l.deceleration !== l.acceleration ||
      !valid(l.jerk, 1, 250) ||
      !valid(p.rig.load, 0.005, 100) ||
      !valid(p.rig.rotor, 0.00005, 0.05) ||
      !valid(d.delay, 0, 15) ||
      !valid(d.kp, 1, 60) ||
      !valid(d.kv, 1, 140) ||
      !valid(d.currentLimit, 0.1, 9) ||
      !valid(offset, -0.1, 0.1) ||
      !valid(external, -60, 60)
    )
      throw new RangeError("Axis settings");
  }
}
