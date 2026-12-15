import { clamp, encoder, tau, transmission, type Sample } from "./physics";
import {
  inputDemand,
  integrateLink,
  rotationalSpeed,
  type Link,
} from "./mechanics";

export type Technology =
  | "servo"
  | "induction"
  | "stepper"
  | "linear"
  | "torque";
export type Feedback = "incremental" | "absolute";
export interface Powertrain extends Link {
  technology: Technology;
  feedback: Feedback;
  compensate: boolean;
  torqueLimit: number;
  hz: number;
  baseSpeed?: number;
}
export const feedbackValid = (kind: Feedback, referenced: boolean) =>
  kind === "absolute" || referenced;
export function feedback(p: Powertrain, x: number) {
  return encoder(x, transmission(p).quantum);
}
// Generic speed envelopes, not data for a particular motor.
export function effortLimit(p: Powertrain, speed: number) {
  const w = Math.abs(speed);
  if (p.technology === "stepper")
    return p.torqueLimit / Math.sqrt(1 + (w / (p.baseSpeed ?? 110)) ** 2);
  const base =
    p.baseSpeed ??
    { servo: 310, induction: 157, linear: 1.2, torque: 8 }[p.technology];
  return p.torqueLimit / Math.max(1, w / base);
}
export function drive(p: Powertrain, motor: Sample, ref: Sample, lost: number) {
  const { scale, inertia } = transmission(p);
  // Limit gain scheduling to the inertia the motor can see immediately.
  // High ratios of load to rotor inertia can otherwise destabilize a
  // sampled controller while the motor is crossing a backlash gap.
  const gainMass = p.stiffness ? Math.min(inertia, 3 * p.rotor) : inertia;
  const omega = motor.v / scale;
  const limit = effortLimit(p, omega);
  const demand = inputDemand(p, ref.v, ref.a);
  const measured = feedback(p, motor.x);
  let effort: number,
    frequency = 0;
  if (p.technology === "induction") {
    // Four-pole speed reference without position feedback. Linearize the
    // torque-slip curve near synchronous speed, then cap at rated torque.
    frequency = clamp(ref.v / (rotationalSpeed(1) * scale), -p.hz, p.hz);
    const slip = rotationalSpeed(frequency) - omega;
    effort = (slip * p.torqueLimit) / (0.04 * rotationalSpeed(50));
  } else if (p.technology === "stepper") {
    // Pulse tracking surrogate. Lose whole electrical periods if the rotor
    // falls behind the field. The independent encoder is telemetry only.
    const pitch = (tau * scale) / 200;
    const steps = Math.round(ref.x / pitch);
    const lag = steps - lost - motor.x / pitch;
    if (Math.abs(lag) > 4) lost += 4 * Math.trunc(lag / 4);
    const target = (steps - lost) * pitch;
    const pull = 12544 * (target - motor.x) + 204 * (ref.v - motor.v);
    effort = inputDemand(p, ref.v, ref.a) + (gainMass * pull) / scale;
  } else {
    // Torque/force feedforward and a motor-side PD position loop.
    const correction = 3600 * (ref.x - measured) + 110 * (ref.v - motor.v);
    effort =
      inputDemand(p, ref.v, ref.a, p.compensate) +
      (gainMass * correction) / scale;
  }
  return {
    effort: clamp(effort, -limit, limit),
    demand,
    limit,
    frequency,
    lost,
  };
}

// For a low-inertia rotor, evaluating slip before the speed update can
// alternate full positive/negative torque. Solve linear slip as implicit
// damping, then re-solve at constant effort if the current limit binds.
export function poweredStep(
  p: Powertrain,
  motor: Sample,
  load: Sample,
  ref: Sample,
  lost: number,
) {
  const out = drive(p, motor, ref, lost);
  if (p.technology === "induction") {
    const slope = p.torqueLimit / (0.04 * rotationalSpeed(50));
    const sync = rotationalSpeed(out.frequency);
    const trial = integrateLink(
      { ...p, friction: p.friction + slope },
      motor,
      load,
      slope * sync,
    );
    const effort = slope * (sync - trial.motor.v / transmission(p).scale);
    if (Math.abs(effort) <= out.limit) return { ...out, ...trial, effort };
    out.effort = Math.sign(effort) * out.limit;
  }
  return { ...out, ...integrateLink(p, motor, load, out.effort) };
}
