import { clamp, tau, type Sample } from "../physics";
export interface Knot {
  master: number;
  slave: number;
}
export const wrap = (x: number, period = tau) =>
  ((x % period) + period) % period;
export function cam(
  table: Knot[],
  angle: number,
  smooth: boolean,
  periodic: boolean,
) {
  if (
    table.length < 2 ||
    table.length > 24 ||
    table[0].master !== 0 ||
    table[table.length - 1].master !== tau ||
    table.some(
      ({ master, slave }, i) =>
        !Number.isFinite(master + slave) ||
        Math.abs(slave) > Math.PI ||
        (i > 0 && master - table[i - 1].master < 0.01),
    )
  )
    throw new RangeError("Invalid cam points");
  const phase = periodic ? wrap(angle) : clamp(angle, 0, tau);
  const i = table.findIndex((k, i) => i > 0 && k.master >= phase);
  const a = table[i - 1],
    b = table[i],
    span = b.master - a.master,
    rise = b.slave - a.slave;
  const u = (phase - a.master) / span;
  const active = periodic || (angle >= 0 && angle < tau);
  const f = smooth ? u ** 3 * (10 + u * (-15 + 6 * u)) : u;
  const d = smooth ? 30 * u * u * (1 - u) ** 2 : 1;
  const dd = smooth ? 60 * u * (1 - u) * (1 - 2 * u) : 0;
  return {
    phase,
    x: a.slave + rise * f,
    slope: active ? (rise * d) / span : 0,
    curvature: active ? (rise * dd) / span ** 2 : 0,
  };
}
export function camDemand(
  point: ReturnType<typeof cam>,
  master: Sample,
): Sample {
  return {
    x: point.x,
    v: point.slope * master.v,
    a: point.curvature * master.v ** 2 + point.slope * master.a,
  };
}
export function gear(m: Sample, r: number, phase: number): Sample {
  return { x: r * m.x + phase, v: r * m.v, a: r * m.a };
}
export function beam(left: Sample, right: Sample, stiffness: number) {
  return stiffness * (right.x - left.x) + 120 * (right.v - left.v);
}
export const correction = (measuredSkew: number, gain: number) =>
  clamp(gain * measuredSkew, -0.07, 0.07);
