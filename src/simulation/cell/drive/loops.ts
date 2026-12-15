import { clamp, transmission, type Sample } from "../physics";
import { drive, effortLimit } from "../technologies";
import { gravityLoad, lossFactor } from "../mechanics";
import { native, type Setup, type Controller } from "./config";
import type { Sensor } from "./feedback";
import type { Rig } from "../systems";

export function loops() {
  return {
    speedDemand: 0,
    error: 0,
    velocityError: 0,
    integral: 0,
    unlimited: 0,
    effort: 0,
    currentTarget: 0,
    current: 0,
    limit: 0,
    heat: 0,
    saturated: false,
    frequency: 0,
    lost: 0,
    correction: 0,
    ff: 0,
  };
}
export type Loops = ReturnType<typeof loops>;
export function ceiling(p: Setup, c: Controller, w: number, heat: number) {
  const max = heat >= 1 ? p.rated : p.rig.torqueLimit;
  return Math.min(
    c.currentLimit * p.constant,
    effortLimit({ ...p.rig, torqueLimit: max }, w),
  );
}
export function position(l: Loops, c: Controller, ref: Sample, s: Sensor) {
  l.error = ref.x - s.measured.x;
  l.speedDemand = clamp(
    c.mode === "cascade" ? c.kp * l.error + c.vff * ref.v : ref.v,
    -c.speedLimit,
    c.speedLimit,
  );
}
export function regulate(
  l: Loops,
  c: Controller,
  p: Setup,
  ref: Sample,
  s: Sensor,
  motor: Sample,
  manualActive = true,
) {
  const r = p.rig;
  const k = transmission(r).scale;
  const gain = (p.modelInertia * c.inertiaScale) / k;
  l.velocityError = l.speedDemand - s.speed;
  const closed = c.mode === "cascade" || c.mode === "velocity";
  const dynamic = c.aff * gain * ref.a;
  const weight = c.gravity ? gravityLoad(r) * k * lossFactor(r, ref.v) : 0;
  l.ff = dynamic + weight + (c.friction ? (r.friction * ref.v) / k : 0);
  l.correction = closed
    ? gain * (c.kv * l.velocityError - c.kd * s.derivative)
    : 0;
  const bound = c.integralLimit * r.torqueLimit;
  const proposed = closed
    ? clamp(
        l.integral + (gain * c.ki * l.velocityError * c.velocityMs) / 1000,
        -bound,
        bound,
      )
    : 0;
  const max = ceiling(p, c, motor.v / k, l.heat);
  const sum = l.correction + l.ff + proposed;
  // Conditional integration: allow the integrator to unwind against a limit.
  if (
    !closed ||
    !c.antiWindup ||
    Math.abs(sum) <= max ||
    sum * l.velocityError <= 0
  )
    l.integral = proposed;
  l.unlimited =
    c.mode === "effort"
      ? manualActive
        ? c.manual * r.torqueLimit
        : 0
      : l.correction + l.ff + l.integral;
  if (native(r)) {
    const out = drive(
      r,
      motor,
      { ...ref, v: clamp(ref.v, -c.speedLimit, c.speedLimit) },
      l.lost,
    );
    l.frequency = out.frequency;
    l.lost = out.lost;
    l.unlimited = out.effort;
    l.integral = 0;
  }
  l.effort = clamp(l.unlimited, -max, max);
}
export function current(l: Loops, p: Setup, c: Controller, speed: number) {
  l.limit = ceiling(p, c, speed, l.heat);
  l.effort = clamp(l.unlimited, -l.limit, l.limit);
  l.saturated = Math.abs(l.unlimited) > l.limit + 1e-10;
  l.currentTarget = l.effort / p.constant;
  // Exact zero-order-hold response of a first-order current regulator.
  l.current +=
    (l.currentTarget - l.current) * (1 - Math.exp(-c.currentMs / c.currentTau));
  l.current = clamp(l.current, -l.limit / p.constant, l.limit / p.constant);
  const relative = (l.current * p.constant) / p.rated;
  l.heat += (relative ** 2 - l.heat) * (1 - Math.exp(-c.currentMs / 8000));
}
export function operatingPoint(r: Rig, speed: number, effort: number) {
  return {
    speed: speed / transmission(r).scale,
    power: (speed * effort) / transmission(r).scale,
  };
}
