import type { Frame } from "./simulation";

// Finite observation statistics, never a proof of closed-loop stability.
export function response(
  history: Frame[],
  side: "a" | "b",
  started: number,
  goal: number | null,
  pulseAt: number,
  rotary: boolean,
) {
  const rows = history.filter((f) => f.time >= started - 4);
  if (goal === null || rows.length < 2 || rows[0].time > started + 4)
    return null;
  const initial = rows[0][side].x;
  const distance = goal - initial;
  const scale = rotary ? 10 : 1;
  if (Math.abs(distance) < 1e-6) return null;
  const band = Math.max(Math.abs(distance) * 0.02, 0.0001 * scale);
  const last = rows.at(-1)!.time;
  let low: number | null = null,
    high: number | null = null,
    peak = 0,
    departure = started,
    sign = 0,
    crossings = 0,
    peakDisturbance = 0,
    recovered = pulseAt + 250;
  for (const f of rows) {
    const v = f[side],
      ratio = (v.x - initial) / distance,
      err = v.x - goal;
    if (low === null && ratio >= 0.1) low = f.time;
    if (high === null && ratio >= 0.9) high = f.time;
    peak = Math.max(peak, ratio - 1);
    if (Math.abs(err) > band) departure = f.time + 4;
    if (Math.abs(err) > band * 0.1) {
      if (sign && Math.sign(err) !== sign) crossings++;
      sign = Math.sign(err);
    }
    if (pulseAt >= started && f.time >= pulseAt) {
      peakDisturbance = Math.max(peakDisturbance, Math.abs(err));
      if (Math.abs(err) > band) recovered = Math.max(recovered, f.time + 4);
    }
  }
  const tail = rows
    .filter((f) => f.time >= last - 200)
    .map((f) => goal - f[side].x);
  const settled = last - departure >= 200;
  // A finite-window growth indicator, not a pole estimate. Ignore floors
  // near encoder quantization where relative changes are not meaningful.
  const prior = rows
    .filter((f) => f.time >= last - 400 && f.time < last - 200)
    .map((f) => goal - f[side].x);
  const amplitude = Math.max(...tail) - Math.min(...tail);
  const previous = Math.max(...prior) - Math.min(...prior);
  const envelope =
    prior.length >= 50 && previous > 0.00001 * scale
      ? amplitude / previous
      : null;
  return {
    rise: high === null || low === null ? null : high - low,
    overshoot: 100 * peak,
    settling: settled ? departure - started : null,
    bias: settled ? tail.reduce((a, b) => a + b, 0) / tail.length : null,
    oscillation: amplitude,
    envelope,
    crossings,
    peakDisturbance,
    recovery:
      pulseAt >= started && last - recovered >= 200
        ? recovered - pulseAt - 250
        : null,
    status: settled
      ? "In band"
      : crossings >= 3
        ? "Repeated crossings"
        : "Unsettled",
  };
}
