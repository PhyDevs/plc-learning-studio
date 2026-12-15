import { describe, it, expect } from "vitest";
import { preset, systems, arcScale } from "../systems";
import { sample, plan, transmission } from "../physics";
import { storedEnergy } from "../mechanics";
import type { Command } from "../motion";
import { configure, experiments } from "../../../content/cell/control";
import { setup, tickMs, type Setup } from "./config";
import { read, sensor, measure, estimate } from "./feedback";
import { loops, position, current, regulate, ceiling } from "./loops";
import { mechanics } from "./plant";
import { replan, trajectory } from "./trajectory";
import {
  advance,
  ready,
  queue,
  windowTicks,
  historyLimit,
} from "./simulation";
import { response } from "./metrics";

const still = { x: 0, v: 0, a: 0 };
function run(
  p: Setup,
  ms: number,
  command: Command = "MC_MoveAbsolute",
  prev = ready(p),
  target = p.target,
  speed = p.profile.speed,
) {
  return advance(queue(prev, { command, target, speed }), p, ms / tickMs);
}
function experiment(title: string) {
  const e = experiments.find((e) => e.name === title)!;
  return configure(e);
}
describe("independent deterministic clocks", () => {
  it("counts independent trajectory, feedback, current and integration periods", () => {
    const p = setup();
    p.motionMs = 4;
    p.mechanicalMs = 0.5;
    Object.assign(p.controls[1], {
      positionMs: 8,
      velocityMs: 2,
      currentMs: 1,
    });
    const s = advance(ready(p), p, 400, 20);
    expect(s.scans).toBe(5);
    expect(s.pair[0].counts).toEqual({
      motion: 25,
      position: 50,
      velocity: 100,
      current: 400,
      plant: 200,
    });
    expect(s.pair[1].counts).toEqual({
      motion: 25,
      position: 13,
      velocity: 50,
      current: 100,
      plant: 200,
    });
    const t = advance(s, p, 1);
    const one = advance(t, p, windowTicks(t, 2));
    expect(one.pair[1].counts.velocity - t.pair[1].counts.velocity).toBe(1);
  });
  it("latches a request on the next PLC scan and delays delivery", () => {
    const p = setup();
    p.communication = 5;
    const a = advance(ready(p), p, 7);
    const b = queue(a, { command: "MC_MoveAbsolute", target: 0.1, speed: 0.2 });
    const c = advance(b, p, 93);
    expect(c.lastPLC).toBe(20);
    expect(c.lastDelivery).toBe(-1);
    expect(c.pair[0].station.motor.phase).toBe("Ready");
    const d = advance(c, p, 1);
    expect(d.lastDelivery).toBe(25);
    expect(d.pair[0].station.motor.phase).toBe("Busy");
  });
  it("is batch-independent including seeded noise, contact and delay", () => {
    const p = experiment("Noise and filtering");
    p.controls[0].delay = 2.25;
    const s = run(p, 10);
    const copy = structuredClone(s);
    const whole = advance(s, p, 3141);
    const split = advance(advance(s, p, 714), p, 2427);
    expect(whole).toEqual(split);
    expect(s).toEqual(copy);
  });
  it("bounds storage and prevents configuration-driven invalid arithmetic", () => {
    const p = setup();
    const s = advance(run(p, 20, "MC_Power"), p, 42000);
    expect(s.history).toHaveLength(historyLimit);
    for (const n of [NaN, 0, -1, 0.3, Infinity])
      expect(() => ready({ ...p, mechanicalMs: n })).toThrow();
    expect(() => ready({ ...p, rig: { ...p.rig, load: -1 } })).toThrow();
    expect(() => ready({ ...p, rig: { ...p.rig, stiffness: 0 } })).toThrow();
    expect(() => advance(s, p, 500000)).toThrow();
    expect(() =>
      queue(s, { command: "MC_Home", target: 0, speed: NaN }),
    ).toThrow();
  });
  it("validates every guided setup and makes the expected teaching configurations distinct", () => {
    for (const e of experiments) {
      const p = configure(e);
      expect(p.controls[0]).not.toEqual(p.controls[1]);
      expect(ready(p).tick).toBe(0);
    }
  });
});
describe("sampled feedback and cascaded regulation", () => {
  it("quantizes an encoder, applies scaling and tracks single-turn rollover", () => {
    const p = setup(),
      c = p.controls[0],
      k = transmission(p.rig);
    expect(read(p.rig, c, { ...still, x: k.quantum * 2.7 }, still).counts).toBe(
      3,
    );
    const signal = read(
      p.rig,
      { ...c, gearSetting: 4 },
      { ...still, x: 0.0125 },
      still,
    );
    expect(signal.x).toBeCloseTo(0.00625, 6);
    expect(signal.turns).toBe(1);
    expect(signal.single).toBeCloseTo(0.25, 4);
    expect(
      read(p.rig, { ...c, encoder: "load" }, { ...still, x: 1 }, still).x,
    ).toBe(0);
  });
  it("delays exactly two base samples and filters derived velocity", () => {
    const p = setup();
    const c = { ...p.controls[0], delay: 0.5, filter: 1 };
    const f = sensor(p.rig, c, still, still);
    for (let i = 0; i < 2; i++)
      measure(f, p.rig, c, { ...still, x: 0.01 }, still);
    expect(f.measured.x).toBe(0);
    measure(f, p.rig, c, { ...still, x: 0.01 }, still);
    estimate(f, c);
    expect(f.rawVelocity).toBeCloseTo(10);
    expect(f.speed).toBeCloseTo(10 * (1 - Math.exp(-1)));
  });
  it("applies P velocity saturation and PID derivative on measurement", () => {
    const p = setup(),
      c = { ...p.controls[0], kd: 0.25, ki: 0 },
      s = sensor(p.rig, c, still, still),
      l = loops();
    position(l, c, { ...still, x: 2 }, s);
    expect(l.speedDemand).toBe(c.speedLimit);
    l.speedDemand = 0;
    s.derivative = 2;
    regulate(l, c, p, still, s, still);
    expect(l.correction).toBeCloseTo(
      (-0.5 * p.modelInertia) / transmission(p.rig).scale,
    );
  });
  it("implements an exact first order current response, peak and field-weakening limits", () => {
    const p = setup(),
      c = p.controls[0],
      l = loops();
    l.unlimited = 10;
    current(l, p, c, 0);
    expect(l.current).toBeCloseTo(5 * (1 - Math.exp(-0.25 / 0.8)));
    expect(l.saturated).toBe(true);
    expect(ceiling(p, c, 620, 0)).toBeCloseTo(0.4);
    expect(ceiling(p, c, 0, 1.1)).toBeCloseTo(p.rated);
    expect(ceiling(p, { ...c, currentLimit: 1 }, 0, 0)).toBeCloseTo(p.constant);
  });
  it("unwinds against a limit and prevents accumulation into it", () => {
    const p = setup(),
      c = { ...p.controls[0], currentLimit: 0.25 },
      f = sensor(p.rig, c, still, still),
      l = loops();
    l.speedDemand = 0.3;
    regulate(l, c, p, still, f, still);
    expect(l.integral).toBe(0);
    c.antiWindup = false;
    regulate(l, c, p, still, f, still);
    expect(l.integral).toBeGreaterThan(0);
    c.antiWindup = true;
    l.integral = 0.3;
    l.speedDemand = -0.001;
    regulate(l, c, p, still, f, still);
    expect(l.integral).toBeLessThan(0.3);
  });
  it("shows a real overshoot difference from a paired saturated stroke", () => {
    const p = experiment("Windup and recovery"),
      s = run(p, 2450);
    const result = (id: "a" | "b") =>
      response(s.history, id, s.started, p.target, -1, false)!;
    expect(result("a").overshoot).toBeLessThan(result("b").overshoot);
    expect(result("a").rise).toBeGreaterThan(0);
    expect(result("a").settling).not.toBeNull();
    expect(result("a").bias).toBeCloseTo(0, 3);
  });
  it("removes a manual effort request on stop", () => {
    const p = setup();
    p.controls[0].mode = "effort";
    const a = advance(ready(p), p, 40);
    expect(a.pair[0].station.motor.torque).toBe(0);
    const b = run(p, 60, "MC_MoveAbsolute", a);
    expect(b.pair[0].station.motor.torque).toBeGreaterThan(0);
    expect(run(p, 20, "MC_Stop", b).pair[0].station.motor.torque).toBeCloseTo(
      0,
      5,
    );
  });
});
describe("profile and physical response", () => {
  it("integrates short triangular and cruising trapezoidal strokes", () => {
    const p = { ...setup().profile, smooth: false };
    const short = plan(0, 0.01, p);
    expect(short.total).toBeCloseTo(0.2);
    expect(sample(short, 0.1).v).toBeCloseTo(0.1);
    const long = plan(0, 0.4, p);
    expect(sample(long, 0.7)).toMatchObject({ a: 0, v: 0.25 });
    expect(long.total).toBeCloseTo(1.85);
  });
  it("reverses and changes speed without a position or speed jump", () => {
    const p = setup().profile;
    const at = { x: 0.12, v: 0.2, a: 0 };
    const back = replan(at, -0.05, p);
    expect(trajectory(back, 0).x).toBe(at.x);
    expect(trajectory(back, 0).v).toBe(at.v);
    expect(back.end).toEqual({ x: -0.05, v: 0, a: 0 });
    for (let i = 0; i < back.total; i += 0.002)
      expect(Math.abs(trajectory(back, i).jerk)).toBeLessThanOrEqual(p.jerk);
    expect(replan(at, null, { ...p, speed: 0.05 }).end.v).toBeCloseTo(0.05);
  });
  it("accepts a new absolute destination mid-flight and records interruption", () => {
    const p = setup();
    const a = run(p, 500),
      b = run(p, 2000, "MC_MoveAbsolute", a, -0.08);
    expect(b.pair[0].events.some((v) => v.includes("interrupted"))).toBe(true);
    expect(b.pair[0].station.load.x).toBeCloseTo(-0.08, 3);
  });
  it("balances stiction and opposes sliding without reversing velocity", () => {
    const r = preset("linear");
    expect(mechanics(r, still, still, 4, 0.001, 0, 5).load.v).toBeCloseTo(0, 7);
    expect(mechanics(r, still, still, 10, 0.001, 0, 5).load.v).toBeGreaterThan(
      0,
    );
    expect(mechanics(r, still, still, 0, 0.001, -10, 5).load.v).toBeLessThan(0);
  });
  it("resolves a passive elastic mode and converges as the integration period decreases", () => {
    const r = {
      ...preset("belt"),
      dampingRatio: 0.01,
      friction: 0,
      backlash: 0,
      efficiency: 1,
    };
    function oscillate(h: number) {
      let load = still,
        motor = { ...still, x: 0.002 };
      let prev = 1,
        changes = 0;
      const initial = storedEnergy(r, motor, load).elastic;
      for (let i = 0; i < 0.24 / h; i++) {
        const n = mechanics(r, motor, load, 0, h, 0, 0);
        motor = n.motor;
        load = n.load;
        const energy = storedEnergy(r, motor, load);
        expect(energy.kinetic + energy.elastic).toBeLessThanOrEqual(
          initial + 1e-8,
        );
        const sign = Math.sign(motor.x - load.x);
        if (sign !== prev) changes++;
        prev = sign;
      }
      return changes;
    }
    expect(oscillate(0.00025)).toBeGreaterThan(6);
    expect(
      Math.abs(oscillate(0.0005) - oscillate(0.00025)),
    ).toBeLessThanOrEqual(1);
  });
  it("compares disturbance recovery and loading with identical conditions", () => {
    const p = experiment("Load disturbance rejection"),
      s = run(p, 3000);
    expect(s.pair[0].station.load.x).toBeCloseTo(0.2, 3);
    expect(s.pair[1].station.motor.fault).toMatch(/Following/);
    expect(
      response(s.history, "a", s.started, p.target, s.pulseAt, false)?.recovery,
    ).not.toBeNull();
  });
  it.each(systems)(
    "drives the %s plant through its real feedback path",
    (id) => {
      const p = setup(preset(id));
      const a = run(p, 1950).pair[0];
      expect(a.station.motor.fault).toBe("");
      expect(a.station.motor.phase).toBe("Done");
      expect(a.station.load.x * arcScale(p.rig)).toBeCloseTo(0.2, 2);
      expect(a.station.peak).toBeGreaterThan(0);
      expect(a.station.peak).toBeLessThanOrEqual(p.rig.torqueLimit);
      expect(a.energy).toBeGreaterThan(0);
    },
  );
});
describe("axis lifecycle and parameter faults", () => {
  it("trips on missing feedback, locks out reset until restored and requires a fresh datum", () => {
    const p = setup();
    const a = advance({ ...run(p, 80), lost: true }, p, 8);
    expect(a.pair[0].station.motor.fault).toMatch(/Encoder/);
    const rejected = run(p, 40, "MC_Reset", a);
    expect(rejected.pair[0].station.motor.fault).toMatch(/Encoder/);
    const cleared = run(p, 40, "MC_Reset", { ...rejected, lost: false });
    expect(cleared.pair[0].station.motor.enabled).toBe(false);
    const powered = run(p, 40, "MC_Power", cleared);
    const blocked = run(p, 40, "MC_MoveAbsolute", powered);
    expect(blocked.pair[0].station.motor.notice).toMatch(/Home/);
    const home = run(p, 1500, "MC_Home", blocked);
    expect(home.pair[0].station.motor.homed).toBe(true);
    expect(home.pair[0].station.motor.phase).toBe("Done");
  });
  it.each([1, -1] as const)(
    "captures the switch and then the index in direction %i",
    (direction) => {
      const p = setup();
      p.direction = direction;
      p.homing = "index";
      p.offset = 0.005;
      const a = run(p, 1500, "MC_Home").pair[0];
      expect(a.events.some((e) => e.includes("wait for index"))).toBe(true);
      expect(a.station.motor.phase).toBe("Done");
      expect(direction * (p.offset - a.offset)).toBeCloseTo(0.03, 3);
      expect(
        direction * (a.station.motor.measured + a.offset - p.offset),
      ).toBeGreaterThan(0);
    },
  );
  it("keeps a calibrated multi-turn position and invalidates a single-turn datum across power loss", () => {
    const p = experiment("Switch and index homing");
    p.homing = "absolute";
    const off = run(p, 40, "MC_Power", run(p, 1800));
    const on = run(p, 40, "MC_Power", off);
    const home = run(p, 40, "MC_Home", on);
    expect(home.pair[0].station.motor.homed).toBe(true);
    expect(home.pair[1].station.motor.homed).toBe(false);
    expect(home.pair[1].station.motor.notice).toMatch(/absolute/);
    expect(home.pair[0].offset).toBe(0.01);
  });
  it("acknowledges and reenables one fault without toggling its healthy peer", () => {
    const p = experiment("Feedback polarity"),
      s = run(p, 1800);
    expect(s.pair[1].station.motor.fault).toMatch(/Following/);
    const cleared = run(p, 40, "MC_Reset", s);
    const on = run(p, 20, "MC_Power", cleared);
    expect(on.pair[0].station.motor.enabled).toBe(true);
    expect(on.pair[1].events.some((s) => s.includes("Power on"))).toBe(true);
  });
  it("clips target requests separately from measured travel", () => {
    const p = setup();
    p.software = 0.1;
    const bad = run(p, 40);
    expect(bad.pair[0].station.motor.fault).toMatch(/Software target/);
    const over = run(p, 1200, "MC_MoveVelocity");
    expect(over.pair[0].station.motor.fault).toMatch(/Software travel/);
    const hard = setup();
    hard.controls[0].positionScale = 0.5;
    hard.controls[0].velocityScale = 1;
    hard.controls[0].following = 0.3;
    expect(
      run(hard, 3000, "MC_MoveAbsolute", ready(hard), 0.38).pair[0].station
        .motor.fault,
    ).toMatch(/Hardware/);
  });
  it("tracks a relative request and brakes a velocity request from its current demand", () => {
    const p = setup();
    const a = run(p, 1300, "MC_MoveAbsolute", ready(p), 0.08);
    const b = run(p, 1200, "MC_MoveRelative", a, -0.05);
    expect(b.pair[0].station.load.x).toBeCloseTo(0.03, 3);
    const c = run(p, 600, "MC_MoveVelocity", b);
    const d = run(p, 1100, "MC_Stop", c);
    expect(d.pair[0].station.load.x).toBeGreaterThan(c.pair[0].station.load.x);
    expect(d.pair[0].station.load.v).toBeCloseTo(0, 3);
  });
  it("handles held brake, delayed release, descent absorption and power-off engagement", () => {
    const p = setup(preset("lift"));
    const waiting = run(p, 40);
    expect(waiting.pair[0].station.load).toEqual(ready(p).pair[0].station.load);
    const high = run(p, 1900);
    const low = run(p, 2000, "MC_MoveAbsolute", high, 0.02);
    expect(low.pair[0].station.generated).toBeGreaterThan(10);
    const off = run(p, 120, "MC_Power", low);
    expect(off.pair[0].station.brakeMs).toBe(-1);
    expect(off.pair[0].station.load.x).toBeLessThan(low.pair[0].station.load.x);
    expect(off.pair[0].events.some((e) => e.includes("engaged"))).toBe(true);
  });
  it("models pulse loss independently of observer-only steps", () => {
    const p = experiment("Open-loop step loss"),
      s = run(p, 2000);
    expect(s.pair[0].station.missed).toBe(0);
    expect(s.pair[1].station.missed).toBeGreaterThan(0);
    expect(s.pair[1].station.load.x).toBeLessThan(0.18);
  });
  it("changes travel with inertia while keeping the controller settings fixed", () => {
    const p = setup(preset("linear"));
    const light = run(p, 700);
    const heavy = run({ ...p, loadFactor: 4 }, 700);
    // Added mass travels at the same speed. During steady cruise no
    // extra inertial force is needed. During acceleration it is.
    expect(light.pair[0].station.load.x).toBeCloseTo(
      heavy.pair[0].station.load.x,
      5,
    );
    p.profile.acceleration = 0.3;
    const ramp = run(p, 700);
    const loaded = run({ ...p, loadFactor: 4 }, 700);
    expect(loaded.pair[0].station.load.x).toBeLessThan(
      ramp.pair[0].station.load.x,
    );
    expect(
      loaded.pair[0].station.motor.torque - ramp.pair[0].station.motor.torque,
    ).toBeGreaterThan(8);
  });
  it("keeps finite outputs at deliberately harsh but valid extremes", () => {
    const p = setup(preset("belt"));
    Object.assign(p.rig, {
      ratio: 1,
      diameter: 0.16,
      load: 160,
      rotor: 0.0001,
      stiffness: 4000000,
      dampingRatio: 0,
    });
    Object.assign(p.controls[1], {
      kp: 300,
      kv: 400,
      ki: 12000,
      reversed: true,
      delay: 35,
      noise: 30,
    });
    p.mechanicalMs = 1;
    const s = run(p, 1500);
    expect(
      s.history.every((f) =>
        [...Object.values(f.a), ...Object.values(f.b)].every(Number.isFinite),
      ),
    ).toBe(true);
  });
});
