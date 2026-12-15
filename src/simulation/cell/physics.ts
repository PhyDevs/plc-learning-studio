// Axis coordinates are metres or radians. All times here are seconds.
export const clamp = (x: number, min: number, max: number) =>
  Math.min(max, Math.max(min, x));
export const tau = 2 * Math.PI;
export const pistonArea = (bore: number) => (Math.PI * bore ** 2) / 4;
export const thrust = (pressure: number, bore: number) =>
  pressure * pistonArea(bore);
export const stoppingDistance = (v: number, deceleration: number) =>
  v ** 2 / (2 * deceleration);
export const energy = (mass: number, speed: number) => (mass * speed ** 2) / 2;

export interface Mechanics {
  rotary: boolean;
  ratio: number; // motor turns per output turn
  lead: number; // metres per output turn
  load: number; // kg or kg m²
  rotor: number; // kg m²
  friction: number; // N m s/rad at the motor
  counts: number;
  // Optional geometry for the systems bench. Legacy axes use lead or angle.
  geometry?: "screw" | "pulley" | "pinion" | "rotary" | "linear";
  diameter?: number;
}
export function transmission(p: Mechanics) {
  const direct = p.geometry === "linear";
  const round = p.geometry === "pulley" || p.geometry === "pinion";
  const perRad = round ? (p.diameter ?? 0) / 2 : p.rotary ? 1 : p.lead / tau;
  const scale = direct ? 1 : perRad / p.ratio;
  if (!(scale > 0 && Number.isFinite(scale) && p.counts > 0))
    throw new RangeError("Invalid transmission scale or encoder resolution");
  const reflected = p.load * scale ** 2;
  return {
    scale,
    reflected,
    inertia: p.rotor + reflected,
    quantum: direct ? 1 / p.counts : (tau * scale) / p.counts,
  };
}
export function encoder(position: number, quantum: number) {
  return Math.round(position / quantum) * quantum;
}

// Exact integral of a symmetric ramp. A trapezoid has zero jerk-ramp time.
// Short S ramps have no constant-acceleration segment.
export interface Limits {
  speed: number;
  acceleration: number;
  deceleration: number;
  jerk: number;
  smooth: boolean;
}
function ramp(dv: number, a: number, limits: Limits) {
  const rise = limits.smooth
    ? Math.min(a / limits.jerk, Math.sqrt(dv / limits.jerk))
    : 0;
  const duration = Math.max(dv / a, rise) + rise;
  return { rise, duration };
}
export interface Sample {
  x: number;
  v: number;
  a: number;
}
interface Segment extends Sample {
  start: number;
  time: number;
  j: number;
}
export interface Profile {
  segments: Segment[];
  total: number;
  end: Sample;
}
function integrate(s: Segment, t: number): Sample {
  return {
    x: s.x + s.v * t + (s.a * t * t) / 2 + (s.j * t ** 3) / 6,
    v: s.v + s.a * t + (s.j * t * t) / 2,
    a: s.a + s.j * t,
  };
}
export function sample(profile: Profile, time: number): Sample {
  const s = profile.segments.find((s) => time < s.start + s.time);
  return s
    ? integrate(s, Math.max(0, time - s.start))
    : {
        ...profile.end,
        x: profile.end.x + profile.end.v * (time - profile.total),
      };
}

// Point moves start at rest. A null destination ramps to velocity and holds.
// Stop begins at the current demand velocity with acceleration reset to zero.
export function plan(
  start: number,
  destination: number | null,
  p: Limits,
  initialVelocity = 0,
): Profile {
  let point: Sample = { x: start, v: initialVelocity, a: 0 };
  const segments: Segment[] = [];
  let total = 0;
  function add(time: number, a: number, j = 0) {
    if (time <= 0) return;
    const s = { ...point, start: total, time, a, j };
    segments.push(s);
    point = integrate(s, time);
    total += time;
  }
  function change(dv: number, a: number) {
    const { rise, duration } = ramp(Math.abs(dv), a, p);
    const sign = Math.sign(dv);
    add(rise, 0, sign * p.jerk);
    add(duration - 2 * rise, sign * (rise ? p.jerk * rise : a));
    add(rise, sign * p.jerk * rise, -sign * p.jerk);
  }
  if (destination === null) {
    change(
      p.speed - initialVelocity,
      Math.abs(p.speed) < Math.abs(initialVelocity)
        ? p.deceleration
        : p.acceleration,
    );
    return { segments, total, end: { x: point.x, v: p.speed, a: 0 } };
  }
  const distance = Math.abs(destination - start);
  const sign = Math.sign(destination - start);
  const travel = (v: number) =>
    (v *
      (ramp(v, p.acceleration, p).duration +
        ramp(v, p.deceleration, p).duration)) /
    2;
  let peak = Math.abs(p.speed);
  if (travel(peak) > distance) {
    let low = 0;
    for (let i = 0; i < 50; i++) {
      const mid = (low + peak) / 2;
      if (travel(mid) > distance) peak = mid;
      else low = mid;
    }
  }
  change(sign * peak, p.acceleration);
  if (peak > 0) add((distance - travel(peak)) / peak, 0);
  change(-sign * peak, p.deceleration);
  return { segments, total, end: { x: destination, v: 0, a: 0 } };
}
