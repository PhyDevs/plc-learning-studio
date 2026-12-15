import { clamp, plan, sample, tau, type Limits, type Sample } from "../physics";

export type PathKind = "independent" | "line" | "circle";
export const rest = (x = 0): Sample => ({ x, v: 0, a: 0 });
export function rotate(x: number, y: number, angle: number) {
  const c = Math.cos(angle),
    s = Math.sin(angle);
  return [x * c - y * s, x * s + y * c];
}

// Parameterize both machine axes by a common arc length. Reserve normal
// acceleration and curvature jerk before allocating tangential authority.
export function path(
  kind: PathKind,
  limits: Limits[],
  angle = 0,
  x = 0.32,
  y = 0.14,
  radius = 0.105,
) {
  const dest = rotate(x, y, angle);
  const circle = kind === "circle";
  const length = circle ? tau * radius : Math.hypot(...dest);
  if (!(radius > 0 && length > 0 && Number.isFinite(length)))
    throw new RangeError("Path geometry");
  const dir = dest.map((v) => v / length);
  function project(key: "speed" | "acceleration" | "deceleration" | "jerk") {
    return Math.min(
      ...limits
        .slice(0, 2)
        .map(
          (p, i) => p[key] / (circle ? 1 : Math.max(1e-10, Math.abs(dir[i]))),
        ),
    );
  }
  const a = Math.min(project("acceleration"), project("deceleration")),
    j = project("jerk");
  const speed = circle
    ? Math.min(
        project("speed"),
        Math.sqrt((a * radius) / 2),
        Math.cbrt((j * radius ** 2) / 4),
      )
    : project("speed");
  const acceleration = circle ? Math.min(a / 2, (j * radius) / (6 * speed)) : a;
  const shared = plan(0, length, {
    speed,
    acceleration,
    deceleration: acceleration,
    jerk: circle ? j / 4 : j,
    smooth: true,
  });
  const solos = dest.map((v, i) => plan(0, v, limits[i]));
  const total =
    kind === "independent"
      ? Math.max(...solos.map((p) => p.total))
      : shared.total;
  const center = rotate(0, radius, angle);
  function at(t: number) {
    if (kind === "independent") return solos.map((p) => sample(p, t));
    const { x: s, v, a } = sample(shared, t);
    if (!circle) return dir.map((d) => ({ x: s * d, v: v * d, a: a * d }));
    const [u, w] = rotate(1, 0, s / radius + angle);
    return [
      { x: center[0] + radius * w, v: u * v, a: u * a - (w * v * v) / radius },
      { x: center[1] - radius * u, v: w * v, a: w * a + (u * v * v) / radius },
    ];
  }
  function deviation(X: number, Y: number) {
    if (circle)
      return Math.abs(Math.hypot(X - center[0], Y - center[1]) - radius);
    const s = clamp(X * dir[0] + Y * dir[1], 0, length);
    return Math.hypot(X - s * dir[0], Y - s * dir[1]);
  }
  return {
    at,
    total,
    deviation,
    center,
    dest,
    radius,
    circle,
    finish: kind === "independent" ? solos.map((s) => s.total) : [total, total],
  };
}

// Online follower. Limit acceleration so it can still ramp back to zero
// before hitting the velocity ceiling. The inner servo sees only this demand.
export function slew(
  p: Sample,
  goal: Sample,
  L: Limits,
  velocityOnly = false,
  h = 0.001,
): Sample {
  const e = goal.x - p.x,
    J = L.jerk,
    A = L.acceleration;
  const catchUp = velocityOnly
    ? 0
    : Math.sign(e) *
      Math.min(
        6 * Math.abs(e),
        Math.sqrt(0.8 * A * Math.abs(e)),
        0.65 * Math.cbrt(J * e * e),
      );
  const v = clamp(goal.v + catchUp, -L.speed, L.speed);
  const safe = (gap: number) =>
    Math.sqrt((J * h) ** 2 + 2 * J * Math.max(0, gap)) - J * h;
  const cap = velocityOnly ? v : L.speed;
  const upper = velocityOnly && v < p.v ? 0 : safe(cap - p.v);
  const lower =
    velocityOnly && v > p.v ? 0 : safe(p.v - (velocityOnly ? v : -L.speed));
  const desired = clamp(
    velocityOnly
      ? (v - p.v) / h
      : p.a + h * 54 * (18 * (v - p.v) + goal.a - p.a),
    -Math.min(A, lower),
    Math.min(A, upper),
  );
  const a = clamp(desired, p.a - J * h, p.a + J * h);
  return { x: p.x + p.v * h + (a * h * h) / 2, v: p.v + a * h, a };
}
