import { clamp, transmission } from "../physics";
import { arcScale, type Rig } from "../systems";
import type { Pair } from "../comparison";
import { type Setup, type Controller, validate, tickMs } from "./config";
import {
  channel,
  fault,
  motion,
  receive,
  record,
  supervise,
  type Channel,
  type Order,
} from "./lifecycle";
import { position, regulate, current, operatingPoint } from "./loops";
import { measure, estimate } from "./feedback";
import { mechanics } from "./plant";

export function snapshot(a: Channel) {
  const s = a.station,
    m = s.motor,
    l = a.control;
  return {
    x: s.load.x,
    v: s.load.v,
    a: s.load.a,
    ref: m.reference.x,
    speed: m.reference.v,
    acc: m.reference.a,
    jerk: a.jerk,
    motor: m.x,
    measured: m.measured,
    velocity: a.sensor.speed,
    raw: a.sensor.rawVelocity,
    following: m.error,
    target: l.speedDemand,
    torque: m.torque,
    request: l.unlimited,
    integral: l.integral,
    current: l.current,
    amps: l.currentTarget,
    power: s.power,
    force: s.force,
    heat: l.heat,
    limit: l.limit,
    slip: l.frequency,
  };
}
export type Signal = ReturnType<typeof snapshot>;
export interface Frame {
  time: number;
  a: Signal;
  b: Signal;
  disturbance: number;
}
export interface Trial {
  tick: number;
  scans: number;
  nextPLC: number;
  pair: Pair<Channel>;
  pending: Order | null;
  mail: { time: number; order: Order }[];
  history: Frame[];
  started: number;
  autoAt: number;
  pulseAt: number;
  lost: boolean;
  loadAt: number;
  lastPLC: number;
  lastDelivery: number;
  order: Order | null;
}
export function ready(p: Setup): Trial {
  validate(p);
  const a = channel(p, p.controls[0]),
    b = channel(p, p.controls[1]);
  return {
    tick: 0,
    scans: 0,
    nextPLC: 0,
    pair: [a, b],
    pending: null,
    mail: [],
    history: [{ time: 0, a: snapshot(a), b: snapshot(b), disturbance: 0 }],
    started: 0,
    autoAt: -1,
    pulseAt: -1,
    lost: false,
    loadAt: -1,
    lastPLC: -1,
    lastDelivery: -1,
    order: null,
  };
}
export const now = (s: Trial) => s.tick * tickMs;
export function queue(s: Trial, order: Order): Trial {
  if (
    !Number.isFinite(order.target) ||
    Math.abs(order.target) > 20 ||
    !Number.isFinite(order.speed) ||
    Math.abs(order.speed) > 10 ||
    Math.abs(order.speed) < 0.001
  )
    throw new RangeError("Invalid motion command");
  return { ...s, pending: { ...order } };
}
function copy(a: Channel): Channel {
  return {
    ...a,
    station: {
      ...a.station,
      load: { ...a.station.load },
      motor: { ...a.station.motor },
    },
    counts: { ...a.counts },
    control: { ...a.control },
    sensor: { ...a.sensor, delay: a.sensor.delay.slice() },
  };
}
function plc(s: Trial, p: Setup, t: number, period: number) {
  if (t >= s.nextPLC) {
    s.scans++;
    s.nextPLC = t + period;
    if (s.pending) {
      s.lastPLC = t;
      s.mail.push({ order: s.pending, time: t + p.communication });
      s.pending = null;
    }
  }
  while (s.mail.length && s.mail[0].time <= t) {
    const order = s.mail.shift()!.order;
    s.lastDelivery = t;
    // A shared enable request is a level, even if only one drive tripped.
    const enable = !s.pair.every((a) => a.station.motor.enabled);
    for (const i of [0, 1] as const) {
      if (
        order.command === "MC_Power" &&
        s.pair[i].station.motor.enabled === enable
      )
        continue;
      receive(s.pair[i], p, p.controls[i], order, t, s.lost);
    }
    if (
      order.command !== "MC_Stop" &&
      s.pair.some((a) => a.station.motor.profile && !a.station.motor.notice)
    ) {
      s.order = order;
      s.started = t;
      s.loadAt = t + 500;
      const duration = s.pair[0].station.motor.profile?.total ?? 0;
      s.autoAt = p.pulse ? t + Math.ceil(duration * 1000) + 350 : -1;
      s.pulseAt = -1;
    } else if (order.command === "MC_Stop") s.autoAt = -1;
  }
}
// Optional group inputs are held between motion updates. Existing drive
// comparisons keep their local trajectory, travel limits and regulator.
export interface Coordination {
  continuous: boolean;
  offset: number;
  trim: number;
  torqueBias: number;
}
export { copy as cloneChannel, cycle as stepChannel };
function cycle(
  a: Channel,
  p: Setup,
  r: Rig,
  c: Controller,
  t: number,
  load: number,
  lost: boolean,
  group?: Coordination,
  disturbance?: {
    reverseMotor: boolean;
    switchMissing: boolean;
    obstruction: boolean;
  },
) {
  const s = a.station,
    m = s.motor,
    l = a.control,
    f = a.sensor;
  if (!m.enabled) l.heat *= Math.exp(-tickMs / 8000);
  if (m.fault) return;
  if (a.applyUntil && t >= a.applyUntil) {
    s.brakeMs = -1;
    a.applyUntil = 0;
    m.v = s.load.v = m.a = s.load.a = 0;
    m.reference = { x: m.x, v: 0, a: 0 };
    record(a, t, "Brake engaged");
  }
  if (!m.enabled && !a.applyUntil) return;
  if (s.brakeMs > 0) {
    s.brakeMs = Math.max(0, a.brakeUntil - t);
    if (!s.brakeMs) record(a, t, "Brake released");
  }
  if (m.enabled) {
    if (lost) return fault(a, t, "Encoder signal lost");
    if (t % p.motionMs === 0) motion(a, p, t, disturbance?.switchMissing);
    measure(f, r, c, m, s.load);
    if (group?.offset)
      f.measured = { ...f.measured, x: f.measured.x + group.offset };
    m.measured = f.measured.x;
    m.error = m.reference.x - m.measured;
    if (t % c.positionMs === 0) {
      position(l, c, m.reference, f);
      if (group?.trim)
        l.speedDemand = clamp(
          l.speedDemand + group.trim,
          -c.speedLimit,
          c.speedLimit,
        );
      a.counts.position++;
    }
    if (t % c.velocityMs === 0) {
      estimate(f, c);
      regulate(
        l,
        c,
        p,
        m.reference,
        f,
        m,
        !!m.profile && m.command !== "MC_Stop" && !a.pathDone && t >= a.startAt,
      );
      a.counts.velocity++;
      if (group) l.unlimited += group.torqueBias;
      supervise(a, p, c, t, group?.continuous);
      if (m.fault) return;
    }
    if (t % c.currentMs === 0) {
      current(l, p, c, m.v / transmission(r).scale);
      a.counts.current++;
    }
    m.torque = l.current * p.constant * (disturbance?.reverseMotor ? -1 : 1);
    s.required = l.unlimited;
    s.available = l.limit;
    s.hz = l.frequency;
    s.missed = l.lost;
    s.peak = Math.max(s.peak, Math.abs(m.torque));
    s.peakDemand = Math.max(s.peakDemand, Math.abs(l.unlimited));
  }
  a.effortSum += m.torque;
  a.elapsedForce++;
  if ((t + tickMs) % p.mechanicalMs !== 0) return;
  a.counts.plant++;
  const effort = a.effortSum / a.elapsedForce;
  const dt = (a.elapsedForce * tickMs) / 1000;
  a.effortSum = 0;
  a.elapsedForce = 0;
  if (s.brakeMs !== 0) {
    s.power = 0;
    return;
  }
  const before = m.v;
  const next = mechanics(r, m, s.load, effort, dt, load, p.dry);
  if (
    ![next.motor.x, next.motor.v, next.load.x, next.load.v, next.force].every(
      Number.isFinite,
    ) ||
    Math.max(Math.abs(next.motor.v), Math.abs(next.load.v)) * arcScale(r) > 25
  )
    return fault(a, t, "Model envelope exceeded · check step and parameters");
  // An ideal external stop absorbs the impact. A compliant transmission
  // can still wind up against it while the load remains at the stop.
  if (disturbance?.obstruction && next.load.x > 0.045) {
    next.load = { x: 0.045, v: 0, a: 0 };
    if (!r.stiffness) next.motor = { ...next.load };
  }
  Object.assign(m, next.motor);
  s.load = next.load;
  s.force = next.force;
  s.power = operatingPoint(r, (before + m.v) / 2, effort).power;
  s.generated += Math.max(0, -s.power) * dt;
  a.energy += Math.max(0, s.power) * dt;
}
export const historyLimit = 2400;
export function advance(
  previous: Trial,
  p: Setup,
  ticks: number,
  period = 20,
): Trial {
  if (
    !Number.isSafeInteger(ticks) ||
    ticks < 1 ||
    ticks > 80000 ||
    !Number.isInteger(period) ||
    period < 1 ||
    period > 100
  )
    throw new RangeError("Invalid time span");
  const s: Trial = {
    ...previous,
    pair: [copy(previous.pair[0]), copy(previous.pair[1])],
    mail: previous.mail.slice(),
    history: previous.history.slice(),
  };
  const heavy = { ...p.rig, load: p.rig.load * p.loadFactor };
  for (let n = 0; n < ticks; n++) {
    const t = now(s);
    plc(s, p, t, period);
    if (s.autoAt >= 0 && t >= s.autoAt) {
      s.pulseAt = t;
      s.autoAt = -1;
    }
    const pulse = s.pulseAt >= 0 && t - s.pulseAt < 250 ? p.external : 0;
    const r = s.loadAt >= 0 && t >= s.loadAt ? heavy : p.rig;
    cycle(s.pair[0], p, r, p.controls[0], t, pulse, s.lost);
    cycle(s.pair[1], p, r, p.controls[1], t, pulse, s.lost);
    s.tick++;
    if (s.tick % 16 === 0)
      s.history.push({
        time: now(s),
        a: snapshot(s.pair[0]),
        b: snapshot(s.pair[1]),
        disturbance: pulse,
      });
  }
  if (s.history.length > historyLimit)
    s.history = s.history.slice(-historyLimit);
  return s;
}
export function windowTicks(s: Trial, interval: number) {
  const remainder = now(s) % interval;
  return Math.round(
    (remainder ? interval - remainder + tickMs : interval) / tickMs,
  );
}
