import {
  clamp,
  energy,
  transmission,
  tau,
  type Mechanics,
  type Sample,
} from "./physics";

// A coordinate on the motor side is expressed in equivalent load units
// u = k θ. Load coordinate x is independently integrated. The direct linear
// drive uses u in metres and input effort in N instead of N·m.
export interface Link extends Mechanics {
  dampingRatio?: number;
  efficiency: number;
  stiffness: number; // N/m or N·m/rad. Zero denotes a rigid direct connection.
  backlash: number; // total lost travel between the two flanks, m or rad
  gravity: number; // m/s², positive opposing travel
}
export const dt = 0.001;
export const rotationalSpeed = (hz: number, poles = 4) =>
  (tau * 2 * hz) / poles;
export const gravityLoad = (p: Link) => p.load * p.gravity;
export function lossFactor(p: Link, power: number) {
  return power < 0 ? p.efficiency : 1 / p.efficiency;
}
export function inputDemand(p: Link, v: number, a: number, compensate = true) {
  const k = transmission(p).scale;
  const loadEffort = p.load * (a + (compensate ? p.gravity : 0));
  return (
    (p.rotor * a + p.friction * v) / k +
    k * loadEffort * lossFactor(p, loadEffort * v)
  );
}
export function outputCapacity(p: Link, motorEffort: number) {
  return (motorEffort * p.efficiency) / transmission(p).scale;
}
export function storedEnergy(p: Link, motor: Sample, load: Sample) {
  const t = transmission(p);
  return {
    kinetic: energy(p.rotor, motor.v / t.scale) + energy(p.load, load.v),
    potential: gravityLoad(p) * load.x,
    elastic: energy(
      p.stiffness,
      Math.max(0, Math.abs(motor.x - load.x) - p.backlash / 2),
    ),
  };
}
export function geometry(p: Link) {
  const t = transmission(p);
  if (
    !(
      p.rotor > 0 &&
      p.load > 0 &&
      p.efficiency > 0 &&
      p.efficiency <= 1 &&
      p.friction >= 0 &&
      p.stiffness >= 0 &&
      p.backlash >= 0
    )
  )
    throw new RangeError("Invalid link parameters");
  const motorMass = p.rotor / t.scale ** 2;
  const reducedMass = (motorMass * p.load) / (motorMass + p.load);
  return {
    ...t,
    motorMass,
    drag: p.friction / t.scale ** 2,
    damping:
      2 * (p.dampingRatio ?? 0.52) * Math.sqrt(reducedMass * p.stiffness),
  };
}

function move(s: Sample, v: number, dt: number): Sample {
  return { x: s.x + dt * v, v, a: (v - s.v) / dt };
}
// Backward Euler solves the spring and both inertias together. The dashpot
// only acts in contact. A tooth flank can push, but cannot pull across a gap.
export function integrateLink(
  p: Link,
  motor: Sample,
  load: Sample,
  effort: number,
  dt = 0.001,
) {
  const { motorMass, drag, damping, scale } = geometry(p);
  const applied = effort / scale;
  const mass = motorMass + dt * drag;
  if (!p.stiffness) {
    const v =
      (motorMass * motor.v +
        p.load * load.v +
        dt * (applied - gravityLoad(p))) /
      (mass + p.load);
    const next = move(load, v, dt);
    return { motor: next, load: next, force: p.load * (next.a + p.gravity) };
  }
  const freeMotor = (motorMass * motor.v + dt * applied) / mass;
  const freeLoad = load.v - dt * p.gravity;
  const relative = freeMotor - freeLoad;
  const freeGap = motor.x - load.x + dt * relative;
  const half = p.backlash / 2;
  const penetration = freeGap - clamp(freeGap, -half, half);
  function contact(factor: number) {
    const mobility = dt * (factor / mass + 1 / p.load);
    const force =
      (p.stiffness * penetration + damping * relative) /
      (1 + (p.stiffness * dt + damping) * mobility);
    if (!half) return force;
    return force * penetration > 0 ? force : 0;
  }
  // Opposite efficiency conventions for motoring and back-driving.
  // Choose the branch by final power. At zero speed the admissible
  // reaction lies between the two, including a static hold under gravity.
  let factor = 1 / p.efficiency;
  let force = contact(factor);
  let speed = freeMotor - (dt * factor * force) / mass;
  if (speed * force < 0) {
    factor = p.efficiency;
    force = contact(factor);
    speed = freeMotor - (dt * factor * force) / mass;
    if (speed * force > 0) {
      speed = 0;
      const compression = motor.x - load.x - dt * freeLoad;
      const extension = compression - clamp(compression, -half, half);
      const reaction =
        (p.stiffness * extension - damping * freeLoad) /
        (1 + ((p.stiffness * dt + damping) * dt) / p.load);
      force = !half || reaction * extension > 0 ? reaction : 0;
    }
  }
  return {
    motor: move(motor, speed, dt),
    load: move(load, freeLoad + (dt * force) / p.load, dt),
    force,
  };
}
