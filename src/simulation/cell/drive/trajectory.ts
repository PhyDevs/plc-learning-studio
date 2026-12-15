import {
  plan,
  sample,
  type Limits,
  type Profile,
  type Sample,
} from "../physics";

// Finish a bounded stop before a replacement point move. This preserves
// position and velocity. An interruption resets acceleration to zero.
export function replan(
  now: Sample,
  target: number | null,
  limits: Limits,
): Profile {
  if (target === null && now.v * limits.speed >= 0)
    return plan(now.x, null, limits, now.v);
  if (!now.v) return plan(now.x, target, limits);
  const stop = plan(now.x, null, { ...limits, speed: 0 }, now.v);
  const move = plan(stop.end.x, target, limits);
  return {
    segments: [
      ...stop.segments,
      ...move.segments.map((s) => ({ ...s, start: s.start + stop.total })),
    ],
    total: stop.total + move.total,
    end: move.end,
  };
}
export function trajectory(profile: Profile, seconds: number) {
  return {
    ...sample(profile, seconds),
    jerk: profile.segments.find((s) => seconds < s.start + s.time)?.j ?? 0,
  };
}
