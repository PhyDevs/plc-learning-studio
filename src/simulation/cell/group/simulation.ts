import { tickMs } from "../drive/config";
import { channel, fault, type Channel } from "../drive/lifecycle";
import {
  cloneChannel,
  stepChannel,
  type Coordination,
} from "../drive/simulation";
import { plan, sample, type Sample, type Profile } from "../physics";
import { cam, camDemand, beam, correction, gear } from "./coupling";
import {
  checkConfig,
  increment,
  isFeed,
  isRotary,
  type Config,
} from "./config";
import { path, rest, slew } from "./path";
import { stock, web, windingTorque } from "./material";
import { controller, type Commands, type Inputs, type Memory } from "./plc";

interface MemberState {
  a: Channel;
  port: Coordination;
  demand: Sample;
  profile: Profile | null;
}
interface Plant {
  time: number;
  scans: number;
  axes: MemberState[];
  path: ReturnType<typeof path>;
  plc: Memory;
  length: number;
  extension: number;
  web: ReturnType<typeof web>;
  detected: number;
  phase: number;
  product: number;
  acceleration: number;
  masterV: number;
  registered: number;
  lastError: number;
  lastSpeedError: number;
  zeroTime: number;
  liftTime: number;
  force: number;
  image: Inputs;
  speedError: number;
  sync: number;
  deviation: number;
  peak: number;
  maxDeviation: number;
}
function axisSignal({ a, demand, port }: MemberState) {
  const { motor: m, load } = a.station;
  return {
    x: load.x,
    v: load.v,
    ref: m.reference.x,
    speed: m.reference.v,
    ideal: demand.x,
    rate: demand.v,
    measured: m.measured,
    error: m.error,
    torque: m.torque,
    trim: port.trim,
    sat: a.control.saturated,
  };
}
function frame(g: Plant) {
  const axes = g.axes.map(axisSignal);
  return {
    time: g.time,
    axes,
    phase: g.phase,
    deviation: g.deviation,
    sync: g.sync,
    speedError: g.speedError,
    velocity: Math.hypot(...axes.map((a) => a.v)),
    command: Math.hypot(...axes.map((a) => a.speed)),
    tension: g.web.tension,
    diameter: 2 * g.web.reels[1].radius,
    force: g.force,
    product: g.product,
    step: g.plc.step,
  };
}
export type Frame = ReturnType<typeof frame>;
export type Group = Plant & {
  history: Frame[];
  events: string[];
  recording: boolean;
};
export const latest = (g: Group) => frame(g);
export const historyLimit = 1600;
const empty = {
  fault: "",
  settled: false,
  clear: false,
  atHeight: false,
  home: true,
  encoder: 0,
  detected: false,
  position: 0,
  matched: false,
  stockEnd: false,
};

export function start(c: Config): Group {
  checkConfig(c);
  const axes = c.axes.map(({ p, continuous, offset }) => {
    const a = channel(p, p.controls[0]);
    if (a.station.brakeMs < 0)
      a.station.brakeMs = a.brakeUntil = p.brakeRelease;
    a.sensor.previous += offset;
    a.sensor.measured = {
      ...a.sensor.measured,
      x: a.sensor.measured.x + offset,
    };
    return {
      a,
      port: { continuous, offset, trim: 0, torqueBias: 0 },
      demand: rest(),
      profile: null,
    };
  });
  const limits = c.axes.map((b) => b.p.profile);
  const groupPath =
    c.machine === "gantry"
      ? path("line", limits, 0, 0.32, 0.32)
      : path(c.kind, limits, c.angle, c.x, c.y, c.radius);
  const initial: Plant = {
    axes,
    time: 0,
    scans: 0,
    plc: controller.initial(),
    path: groupPath,
    length: 0,
    extension: 0,
    web: web(
      0,
      0,
      c.thickness,
      c.axes.map((b) => b.p.rig.load),
      [0, 0],
    ),
    detected: -1,
    phase: 0,
    product: 0,
    acceleration: 0,
    masterV: 0,
    registered: 0,
    lastError: 0,
    lastSpeedError: 0,
    zeroTime: 0,
    liftTime: 0,
    force: 0,
    image: empty,
    speedError: 0,
    sync: 0,
    deviation: 0,
    peak: 0,
    maxDeviation: 0,
  };
  return { ...initial, history: [frame(initial)], events: [], recording: true };
}
export const closed = (m: Memory) =>
  ["Stopped", "Fault", "Done"].includes(m.step);
const pos = (b: MemberState) => b.a.station.load;
const ref = (b: MemberState) => b.a.station.motor.reference;
const sensed = (b: MemberState) => b.a.sensor.measured.x;
const near = (b: MemberState) =>
  Math.abs(b.a.sensor.speed) < 0.005 && Math.abs(sensed(b) - ref(b).x) < 0.001;

function input(g: Plant, c: Config): Inputs {
  const [a, b, z] = g.axes,
    k = c.machine,
    plc = g.plc;
  const feed = isFeed(k);
  const n = feed ? Math.floor((pos(a).x - 0.06) / c.pitch) : -1;
  const detected = n > g.detected;
  if (detected) g.detected = n;
  const t = (g.time - g.zeroTime) / 1000;
  const complete = c.manual
    ? g.axes.every((b) => !b.profile || t >= b.profile.total)
    : plc.step === "Lower"
      ? !!z.profile && t >= z.profile.total
      : t >= g.path.total;
  const broken = g.axes.findIndex((b) => b.a.station.motor.fault);
  const stopping = plc.step === "Stopping";
  return {
    fault:
      broken < 0
        ? ""
        : c.axes[broken].name + " · " + g.axes[broken].a.station.motor.fault,
    settled: stopping
      ? g.axes.every(
          (b) =>
            !!b.a.station.motor.fault ||
            (Math.abs(pos(b).v) < 0.005 && Math.abs(ref(b).v) < 0.0001),
        )
      : complete && g.axes.every(near),
    clear: !!z && sensed(z) >= c.clearance,
    atHeight: !!z && Math.abs(sensed(z) - 0.14) < 0.001,
    home: Math.abs(sensed(b)) < 0.002 && Math.abs(b.a.sensor.speed) < 0.008,
    encoder: sensed(a),
    detected,
    position: sensed(a) - plc.mark,
    matched:
      Math.abs(sensed(a) - plc.mark + c.offset - sensed(b)) < c.tolerance &&
      Math.abs(a.a.sensor.speed - b.a.sensor.speed) < 0.012,
    stockEnd: k === "web" && g.length >= stock(c.thickness) - 0.1,
  };
}
function scan(g: Group, c: Config, cmd: Commands, ms: number) {
  const old = g.plc;
  const trip =
    cmd.trip >= 0 ? cmd.trip : c.tripAt && g.time >= c.tripAt ? 1 : -1;
  if (trip >= 0) fault(g.axes[trip].a, g.time, "Simulated drive trip");
  g.image = input(g, c);
  g.plc = controller.scan(
    old,
    g.image,
    { ...cmd, time: g.time, config: c },
    ms,
  );
  const state = g.plc.step;
  g.scans++;
  if (old.step !== state || g.image.detected || old.missed !== g.plc.missed) {
    const event =
      state +
      (g.image.detected ? " · registration" : "") +
      (g.plc.action ? " · output pulse" : "") +
      (old.missed !== g.plc.missed ? " · missed" : "");
    g.events = [g.time + " ms · " + event, ...g.events.slice(0, 11)];
  }
  if (g.plc.action) {
    const [feed, carriage] = g.axes.map(pos);
    g.lastError = carriage.x - (feed.x - g.product);
    g.lastSpeedError = carriage.v - feed.v;
    if (
      Math.abs(g.lastError) < c.tolerance &&
      Math.abs(g.lastSpeedError) < 0.012
    )
      g.registered++;
  }
  if (old.step === state) return;
  if (state === "Lift" || state === "Lower") {
    g.liftTime = g.time;
    g.axes[2].profile = plan(
      state === "Lift" ? 0 : 0.14,
      state === "Lift" ? 0.14 : 0,
      c.axes[2].p.profile,
    );
  }
  if (state === "Match") g.product = 0.06 + g.detected * c.pitch;
  if (
    state === "Transfer" ||
    state === "Lower" ||
    state === "Traverse" ||
    state === "Index"
  )
    g.zeroTime = g.time;
  if (state === "Index") {
    const b = c.axes[c.jog];
    g.axes[c.jog].profile = plan(0, increment(c, c.jog), b.p.profile);
  }
}
function target(b: MemberState, v: Sample, limited = v) {
  b.demand = v;
  b.a.station.motor.reference = limited;
}
function track(g: Plant, c: Config, i: number, d: Sample, velocity = false) {
  const b = g.axes[i];
  target(b, d, slew(ref(b), d, c.axes[i].p.profile, velocity));
}
function demand(g: Plant, c: Config) {
  const [a, b, z] = g.axes,
    step = g.plc.step,
    k = c.machine;
  const t = (g.time - g.zeroTime) / 1000;
  for (const s of g.axes) {
    s.port.trim = 0;
    s.port.torqueBias = 0;
  }
  if (step === "Stopping" || step === "Stopped" || step === "Fault") {
    g.axes.forEach((s, i) => {
      if (s.a.station.motor.fault) target(s, rest(pos(s).x));
      else track(g, c, i, rest(ref(s).x), true);
    });
    return;
  }
  if (c.manual) {
    g.axes.forEach((s) => {
      if (s.profile) target(s, sample(s.profile, t));
    });
    return;
  }
  if (step === "Transfer" || step === "Traverse") {
    const [u, v] = g.path.at(t);
    target(a, u);
    target(b, v);
  }
  if (k === "xyz" && z.profile)
    target(z, sample(z.profile, (g.time - g.liftTime) / 1000));
  if (k === "gantry") {
    b.port.trim = correction(sensed(a) - sensed(b), c.correction);
    a.port.trim = -b.port.trim;
  }
  if (isRotary(k) || isFeed(k)) {
    track(g, c, 0, { x: ref(a).x, v: c.masterSpeed, a: 0 }, true);
    a.demand = ref(a);
    const v = a.a.sensor.speed;
    g.acceleration += 0.04 * ((v - g.masterV) * 1000 - g.acceleration);
    g.masterV = v;
    const master = { x: sensed(a), v, a: g.acceleration };
    if (isRotary(k)) {
      const point =
        k === "cam"
          ? cam(c.table, master.x + c.phase, c.smooth, c.periodic)
          : null;
      g.phase = point ? point.phase : master.x;
      const d = point
        ? camDemand(point, master)
        : gear(master, c.ratio, c.phase);
      if (step === "Decoupled") {
        track(g, c, 1, rest(ref(b).x), true);
        b.demand = d;
      } else track(g, c, 1, d, k === "gear" && c.velocityOnly);
    } else {
      const moving = step === "Match";
      track(
        g,
        c,
        1,
        moving ? { ...master, x: master.x - g.plc.mark + c.offset } : rest(),
      );
    }
  } else if (k === "web") {
    const { reels, tension } = g.web;
    const R = reels[1].radius * c.radiusScale;
    const vmax = Math.min(
      ...reels.map(
        ({ radius }, i) => (i === 1 ? R : radius) * c.axes[i].p.profile.speed,
      ),
    );
    const speed = Math.min(c.masterSpeed, vmax);
    g.axes.forEach((s, i) => {
      const v = speed / (i === 1 ? R : reels[i].radius);
      track(g, c, i, { x: ref(s).x, v, a: 0 }, true);
      s.demand = ref(s);
    });
    b.port.torqueBias = windingTorque(
      c.tension,
      Math.max(0, tension + c.tensionBias),
      R,
      c.compensate,
      c.tensionGain,
    );
  }
}

// All loads for a tick are computed from the same pre-step image.
function plant(g: Plant, c: Config, ms: number) {
  const [a, b] = g.axes;
  const k = c.machine;
  const webMode = k === "web";
  if (k === "gantry") g.force = beam(pos(a), pos(b), c.stiffness);
  if (webMode) {
    g.web = web(
      g.length,
      g.extension,
      c.thickness,
      c.axes.map((s) => s.p.rig.load),
      g.axes.map((s) => pos(s).v),
    );
    g.extension += (g.web.slip * tickMs) / 1000;
    g.length += (g.web.surface[0] * tickMs) / 1000;
  }
  for (const [i, s] of g.axes.entries()) {
    const { p, external } = c.axes[i];
    const reel = g.web.reels[i];
    const r = webMode ? { ...p.rig, load: reel.inertia } : p.rig;
    const load =
      external +
      (i === 0 ? 1 : -1) * (webMode ? g.web.tension * reel.radius : g.force);
    const control = p.controls[0];
    // Manual indexing hands ownership back to the position loop. Leaving
    // take-up in torque-biased speed mode would never hold an index.
    const drive =
      c.manual && webMode && i === 1
        ? { ...control, mode: "cascade" as const, kv: 85, ki: 900 }
        : control;
    stepChannel(s.a, p, r, drive, ms, load, false, s.port);
  }
}
function observe(g: Plant, c: Config) {
  const [a, b] = g.axes,
    [u, v] = [pos(a), pos(b)],
    k = c.machine;
  const gearMode = k === "gear";
  g.sync = v.x - b.demand.x;
  g.speedError = v.v - b.demand.v;
  if (k === "gantry") {
    g.sync = u.x - v.x;
    g.speedError = u.v - v.v;
    g.deviation = sensed(a) - sensed(b);
  } else if (k === "xy" || k === "xyz") {
    g.sync = Math.hypot(u.x - ref(a).x, v.x - ref(b).x);
    g.deviation = g.path.deviation(u.x, v.x);
  } else if (k === "web") {
    g.sync = g.web.slip;
    g.deviation = g.web.tension - c.tension;
    g.speedError = g.web.surface[0] - c.masterSpeed;
  } else if (isFeed(k)) {
    // A return stroke has no active registration target. Latch the
    // physical error for the output scan, then blank the inactive signal.
    g.sync = g.plc.action
      ? g.lastError
      : g.plc.step === "Match"
        ? v.x - (u.x - g.product)
        : 0;
    g.speedError = v.v - u.v;
    g.deviation = g.plc.step === "Match" ? b.demand.x - (u.x - g.product) : 0;
  } else {
    const ideal = gearMode
      ? u.x * c.ratio + c.phase
      : cam(c.table, u.x + c.phase, c.smooth, c.periodic).x;
    g.sync = v.x - ideal;
    g.deviation = b.demand.x - ideal;
  }
  if (!isFeed(k) || g.plc.step === "Match")
    g.peak = Math.max(g.peak, Math.abs(g.sync));
  g.maxDeviation = Math.max(g.maxDeviation, Math.abs(g.deviation));
}
export function run(
  previous: Group,
  c: Config,
  count: number,
  period: number,
  cmd: Commands = { stop: false, trip: -1 },
): Group {
  if (
    !Number.isInteger(count) ||
    count < 1 ||
    count > 400 ||
    !Number.isInteger(period) ||
    period < 1 ||
    period > 100 ||
    count * period > 10000
  )
    throw new RangeError("Scan budget");
  checkConfig(c);
  const g = {
    ...previous,
    history: previous.history.slice(),
    axes: previous.axes.map((b) => ({
      ...b,
      a: cloneChannel(b.a),
      port: { ...b.port },
    })),
  };
  for (let n = 0; n < count && !closed(g.plc); n++) {
    scan(g, c, n === 0 ? cmd : { stop: false, trip: -1 }, period);
    for (let j = 0; j < period; j++) {
      demand(g, c);
      for (let ms = g.time; ms < g.time + 1; ms += tickMs) plant(g, c, ms);
      g.time++;
      observe(g, c);
      if (g.recording && g.time % 10 === 0) g.history.push(frame(g));
    }
  }
  if (g.history.length > historyLimit)
    g.history = g.history.slice(-historyLimit);
  return g;
}
