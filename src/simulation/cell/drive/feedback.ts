import { encoder, tau, transmission, type Sample } from "../physics";
import type { Rig } from "../systems";
import { tickMs, type Controller } from "./config";

export interface Reading {
  x: number;
  single: number;
  turns: number;
  counts: number;
}
export interface Sensor {
  measured: Reading;
  delay: Reading[];
  index: number;
  previous: number;
  rawVelocity: number;
  speed: number;
  derivative: number;
  seed: number;
}
export function read(
  r: Rig,
  c: Controller,
  motor: Sample,
  load: Sample,
  noise = 0,
): Reading {
  const side = c.encoder === "motor";
  const { scale, quantum } = transmission(r);
  const pitch = side ? quantum : r.rotary ? tau / r.counts : 1 / r.counts;
  const q = pitch / c.resolution;
  const raw = encoder((side ? motor.x : load.x) + noise * q, q);
  const turns =
    side && r.geometry !== "linear"
      ? raw / (scale * tau)
      : r.rotary
        ? raw / tau
        : raw;
  const whole = Math.floor(turns);
  return {
    x:
      raw *
      c.positionScale *
      (side && r.stiffness ? r.ratio / c.gearSetting : 1) *
      (c.reversed ? -1 : 1),
    single: turns - whole,
    turns: whole,
    counts: Math.round(raw / q),
  };
}
export function sensor(
  r: Rig,
  c: Controller,
  motor: Sample,
  load: Sample,
): Sensor {
  const initial = read(r, c, motor, load);
  return {
    measured: initial,
    delay: Array(Math.round(c.delay / tickMs) + 1).fill(initial),
    index: 0,
    previous: initial.x,
    rawVelocity: 0,
    speed: 0,
    derivative: 0,
    seed: 123456,
  };
}
// Online single-turn devices use a volatile turn accumulator. The fixture
// knows the turn initially and loses that datum on a power cycle.
export function measure(
  s: Sensor,
  r: Rig,
  c: Controller,
  motor: Sample,
  load: Sample,
) {
  s.seed = (Math.imul(s.seed, 1664525) + 1013904223) >>> 0;
  s.delay[s.index] = read(
    r,
    c,
    motor,
    load,
    (s.seed / 2147483648 - 1) * c.noise,
  );
  s.index = (s.index + 1) % s.delay.length;
  s.measured = s.delay[s.index];
}
export function estimate(s: Sensor, c: Controller) {
  const before = s.speed;
  s.rawVelocity =
    (((s.measured.x - s.previous) * 1000) / c.velocityMs) * c.velocityScale;
  s.previous = s.measured.x;
  s.speed +=
    (s.rawVelocity - before) *
    (c.filter ? 1 - Math.exp(-c.velocityMs / c.filter) : 1);
  s.derivative = ((s.speed - before) * 1000) / c.velocityMs;
}
