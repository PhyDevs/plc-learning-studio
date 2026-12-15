import { clamp } from "../physics";

export const core = 0.045,
  full = 0.095;
export const stock = (thickness: number) =>
  (Math.PI * (full ** 2 - core ** 2)) / thickness;
// Length wound at bulk density 800 kg/m³, 100 mm wide. No radial compression.
export function roll(length: number, thickness: number, hub: number) {
  const radius = Math.sqrt(
    core ** 2 + (Math.max(0, length) * thickness) / Math.PI,
  );
  return { radius, inertia: hub + 40 * Math.PI * (radius ** 4 - core ** 4) };
}
export function web(
  length: number,
  extension: number,
  thickness: number,
  hubs: number[],
  speeds: number[],
) {
  const remaining = stock(thickness);
  const moved = clamp(length, 0, remaining);
  const reels = [
    roll(remaining - moved, thickness, hubs[0]),
    roll(moved, thickness, hubs[1]),
  ];
  const surface = reels.map(({ radius }, i) => radius * speeds[i]);
  const slip = surface[1] - surface[0];
  const tension = Math.max(0, 1200 * extension + 8 * slip);
  return { reels, surface, slip, tension };
}
export const windingTorque = (
  target: number,
  tension: number,
  radius: number,
  compensate: boolean,
  gain: number,
) => (compensate ? radius : core) * (target + gain * (target - tension));
export const windowStart = (tracking: boolean) => (tracking ? 0.19 : 0.125);
export const windowEnd = (tracking: boolean) => (tracking ? 0.27 : 0.22);
