import { clamp, pistonArea, thrust } from "./physics";
import { rotationalSpeed } from "./mechanics";

// V/f, constant slip, reduction and a first-order speed response, no motor curve.
export interface Conveyor {
  speed: number;
  distance: number;
}
export const stopped = (): Conveyor => ({ speed: 0, distance: 0 });
export function belt(
  b: Conveyor,
  hz: number,
  dt: number,
  jammed = false,
): Conveyor {
  const synchronous = rotationalSpeed(hz); // rad/s at four poles
  const target = (synchronous * 0.96 * 0.05) / 12;
  const speed = jammed
    ? 0
    : b.speed + (target - b.speed) * (1 - Math.exp(-dt / 0.08));
  return { speed, distance: b.distance + speed * dt };
}
export interface Air {
  supply: number;
  setpoint: number;
  bore: number;
  flow: number;
  resistance: number;
}
export const standardAir: Air = {
  supply: 600000,
  setpoint: 450000,
  bore: 0.032,
  flow: 0.0004,
  resistance: 110,
};
export const regulated = (p: Air) => clamp(p.setpoint, 0, p.supply);
export function doubleActing(x: number, extend: boolean, p: Air, dt: number) {
  const boreArea = pistonArea(p.bore);
  const area = extend ? boreArea : boreArea * 0.84; // rod diameter 40% of bore
  const force = regulated(p) * area;
  // Constant in-chamber flow when the available force exceeds the resistance.
  const speed =
    force > (extend ? p.resistance : 20) ? Math.min(0.8, p.flow / area) : 0;
  return clamp(x + (extend ? 1 : -1) * speed * dt, 0, 0.3);
}
export function singleActing(
  x: number,
  extend: boolean,
  pressure: number,
  dt: number,
) {
  const force = (extend ? thrust(pressure, 0.016) : 0) - 22; // constant spring force
  return clamp(x + clamp(force / 80, -0.25, 0.25) * dt, 0, 0.05);
}
export const proximity = (x: number, target: number, range = 0.001) =>
  Math.abs(x - target) <= range;
export const analogue = (value: number, span: number) =>
  Math.round(clamp(value / span, 0, 1) * 4095);
export const pressureFromRaw = (raw: number) => (raw * 800000) / 4095;
