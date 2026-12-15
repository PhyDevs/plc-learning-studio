import { describe, it, expect } from "vitest";
import { transmission, tau, sample } from "./physics";
import {
  geometry,
  integrateLink,
  storedEnergy,
  inputDemand,
  outputCapacity,
  rotationalSpeed,
} from "./mechanics";
import { drive, feedback, effortLimit } from "./technologies";
import {
  preset,
  commandRig,
  stepRig,
  fixture,
  standardStroke,
  systems,
  arcScale,
  telemetry,
  motorsFor,
  type Rig,
} from "./systems";
import { issue, ready, tick, type Pair } from "./comparison";

const still = { x: 0, v: 0, a: 0 };
const start = (p: Rig, target = 0.3) =>
  commandRig(fixture(p), p, { ...standardStroke, target }, "MC_MoveAbsolute");
describe("industrial transmission geometry and SI units", () => {
  it("maps angular travel to pitch, circumference and index angle", () => {
    expect(transmission(preset("screw")).scale * tau).toBeCloseTo(0.01, 10);
    expect(transmission(preset("belt")).scale).toBeCloseTo(0.008, 10);
    expect(transmission(preset("rack")).scale).toBeCloseTo(0.005, 10);
    expect(transmission(preset("table")).scale).toBe(1);
    expect(transmission(preset("table", "servo")).scale).toBeCloseTo(1 / 6);
    expect(transmission(preset("linear")).quantum).toBeCloseTo(0.000005, 10);
    expect(rotationalSpeed(50)).toBeCloseTo(50 * Math.PI);
  });
  it("trades speed for force and reflects inertia through the squared ratio", () => {
    const p = preset("rack"),
      r = { ...p, ratio: p.ratio * 2 };
    const a = transmission(p),
      b = transmission(r);
    expect(b.scale).toBe(a.scale / 2);
    expect(b.reflected).toBe(a.reflected / 4);
    expect(outputCapacity(p, 1)).toBeCloseTo(180);
    expect(outputCapacity(r, 1)).toBeCloseTo(360);
    expect(telemetry(fixture(p), p).ratio).toBeCloseTo(3.125);
  });
  it("supports both directions of efficiency without creating energy", () => {
    const p = {
      ...preset("lift"),
      load: 20,
      diameter: 0.1,
      ratio: 10,
      efficiency: 0.8,
      gravity: 10,
      friction: 0,
    };
    expect(inputDemand(p, 0.2, 0)).toBeCloseTo(1.25);
    expect(inputDemand(p, -0.2, 0)).toBeCloseTo(0.8);
    expect(inputDemand(p, -0.2, 0, false)).toBe(0);
    expect(
      storedEnergy(p, still, { x: 0.3, v: 0.2, a: 0 }).potential,
    ).toBeCloseTo(60);
  });
  it("adds mover mass directly in a linear motor and inertia directly in a torque motor", () => {
    const linear = { ...preset("linear"), friction: 0 };
    const table = { ...preset("table"), friction: 0 };
    expect(inputDemand(linear, 0, 2)).toBeCloseTo(56);
    expect(inputDemand(table, 0, 2)).toBeCloseTo(0.1);
    expect(integrateLink(linear, still, still, 56).load.a).toBeCloseTo(2);
    expect(integrateLink(table, still, still, 0.1).load.a).toBeCloseTo(2);
  });
  it("allows relative motion in a gap and reacts on contact", () => {
    const p = preset("rack");
    expect(integrateLink(p, { ...still, x: 0.0003 }, still, 0).force).toBe(0);
    expect(
      integrateLink(p, { ...still, x: -0.0006 }, still, 0).force,
    ).toBeLessThan(0);
    expect(
      integrateLink(p, { ...still, x: 0.0006 }, still, 0).load.v,
    ).toBeGreaterThan(0);
  });
  it("dissipates elastic energy without external input", () => {
    const p = preset("belt");
    let motor = { ...still, x: 0.005 },
      load = still;
    const initial = storedEnergy(p, motor, load).elastic;
    for (let i = 0; i < 500; i++) {
      const n = integrateLink(p, motor, load, 0);
      motor = n.motor;
      load = n.load;
      const e = storedEnergy(p, motor, load);
      expect(e.kinetic + e.elastic).toBeLessThanOrEqual(initial);
    }
    expect(storedEnergy(p, motor, load).elastic).toBeLessThan(initial / 1000);
  });
  it("rejects degenerate transmission inputs", () => {
    expect(() => geometry({ ...preset("rack"), efficiency: 0 })).toThrow();
    expect(() => geometry({ ...preset("screw"), ratio: 0 })).toThrow();
    expect(() => geometry({ ...preset("linear"), counts: 0 })).toThrow();
  });
});
describe("physical motion under common commands", () => {
  for (const id of systems)
    for (const kind of motorsFor(id)) {
      it(id + " / " + kind + " executes the 300 mm trial and settles", () => {
        const p = preset(id, kind);
        const s = stepRig(start(p), p, 3400);
        expect(s.motor.fault).toBe("");
        expect(s.motor.phase).toBe("Done");
        expect(Math.abs(s.load.v) * arcScale(p)).toBeLessThan(0.002);
        expect(s.load.x * arcScale(p)).toBeGreaterThan(0.25);
        expect(s.load.x * arcScale(p)).toBeLessThan(0.32);
        expect(s.peak).toBeLessThanOrEqual(p.torqueLimit);
      });
    }
  it("uses a real brake delay, gravity holding torque and negative power on lowering", () => {
    const p = preset("lift");
    const a = start(p);
    const b = stepRig(a, p, 80);
    expect(b.load).toEqual(a.load);
    expect(b.motor.ticks).toBe(0);
    const raised = stepRig(b, p, 2000);
    expect(raised.motor.torque).toBeCloseTo(inputDemand(p, 0, 0), 2);
    const down = commandRig(
      raised,
      p,
      { ...standardStroke, target: 0 },
      "MC_MoveAbsolute",
    );
    const lowered = stepRig(down, p, 2000);
    expect(lowered.generated).toBeGreaterThan(10);
    expect(lowered.generated).toBeLessThan(telemetry(raised, p).potential + 1);
    const hold = commandRig(raised, p, standardStroke, "MC_Power");
    expect(hold.brakeMs).toBe(-1);
    expect(stepRig(hold, p, 500).load).toEqual(hold.load);
  });
  it("distinguishes carrier error from motor tracking error at reversal", () => {
    const p = { ...preset("rack"), backlash: 0.004 };
    const one = stepRig(start(p), p, 2400);
    const back = stepRig(
      commandRig(one, p, { ...standardStroke, target: 0 }, "MC_MoveAbsolute"),
      p,
      2400,
    );
    expect(Math.abs(back.motor.error)).toBeLessThan(0.0001);
    // The decelerating rack can coast to the opposite flank. The gap
    // bounds the settled offset, but a direction alone cannot set its sign.
    expect(Math.abs(back.load.x)).toBeGreaterThan(0.001);
    expect(Math.abs(back.load.x - back.motor.x)).toBeLessThanOrEqual(
      p.backlash / 2,
    );
    const rigid = { ...p, backlash: 0 };
    const out = stepRig(start(rigid), rigid, 2400);
    const home = stepRig(
      commandRig(
        out,
        rigid,
        { ...standardStroke, target: 0 },
        "MC_MoveAbsolute",
      ),
      rigid,
      2400,
    );
    expect(Math.abs(home.load.x)).toBeLessThan(0.0001);
  });
  it("uses an independent monitor encoder for a pulse drive", () => {
    const p = preset("screw", "stepper");
    const ref = sample(start(p).motor.profile!, 0.5);
    expect(drive(p, still, ref, 0).lost).toBeGreaterThan(0);
    expect(effortLimit(p, 300)).toBeLessThan(effortLimit(p, 0));
    const a = { ...p, counts: 128 };
    expect(feedback(p, 0.00004)).not.toBe(feedback(a, 0.00004));
    expect(drive(p, still, ref, 0)).toEqual(drive(a, still, ref, 0));
  });
  it("requires a fresh datum after incremental encoder power loss", () => {
    for (const feedback of ["absolute", "incremental"] as const) {
      const p = { ...preset("belt"), feedback };
      const off = commandRig(fixture(p), p, standardStroke, "MC_Power");
      const on = commandRig(off, p, standardStroke, "MC_Power");
      expect(on.motor.homed).toBe(feedback === "absolute");
      expect(
        stepRig(commandRig(on, p, standardStroke, "MC_Home"), p, 100).motor
          .homed,
      ).toBe(true);
    }
  });
  it("the VFD speed ceiling changes travel without rescheduling the request", () => {
    const p = preset("conveyor");
    const low = { ...p, hz: 5 };
    const fast = stepRig(start(p), p, 2200),
      slow = stepRig(start(low), low, 2200);
    expect(fast.motor.reference.x).toEqual(slow.motor.reference.x);
    expect(fast.load.x - slow.load.x).toBeGreaterThan(0.12);
  });
  it("shares scan time, decouples axis dynamics and retains immutable frames", () => {
    const rigs: Pair<Rig> = [preset("lift"), preset("table")];
    const a = issue(ready(rigs), rigs, standardStroke, "MC_MoveAbsolute");
    const b = tick(tick(a, rigs, 15), rigs, 35);
    const c = tick(a, rigs, 50);
    expect(b.stations).toEqual(c.stations);
    expect(c.history[0].stations[0].brakeMs).toBe(80);
    expect(c.stations[0].brakeMs).toBe(30);
    expect(c.stations[1].motor.ticks).toBe(50);
    expect(c.ms).toBe(50);
  });
});
describe("servo, brake and power boundaries", () => {
  it("cancels the lift request without releasing the brake during its wait", () => {
    const p = preset("lift");
    const waiting = stepRig(start(p), p, 40);
    const stop = commandRig(waiting, p, standardStroke, "MC_Stop");
    expect(stop.brakeMs).toBe(-1);
    expect(stop.motor.profile).toBeNull();
    expect(stepRig(stop, p, 500).load).toEqual(fixture(p).load);
  });
  it("holds the lift by an ideal brake after a torque-limited trip", () => {
    const p = { ...preset("lift"), torqueLimit: 0.1 };
    const s = stepRig(start(p), p, 1200);
    expect(s.motor.fault).toMatch(/Following/);
    expect(s.brakeMs).toBe(-1);
    expect(s.load.v).toBe(0);
    expect(s.motor.torque).toBe(0);
    expect(stepRig(s, p, 500)).toEqual(s);
  });
  it("observes sag before the uncompensated motor loop can react", () => {
    const p = preset("lift");
    const no = { ...p, compensate: false };
    const hold = stepRig(start(p, 0), p, 130);
    const sag = stepRig(start(no, 0), no, 130);
    expect(hold.load.x - sag.load.x).toBeGreaterThan(0.0001);
    expect(hold.load.x).toBeCloseTo(fixture(p).load.x, 6);
  });
  it("returns an induction motor with low inertia to standstill without torque chatter", () => {
    const p = { ...preset("conveyor"), rotor: 0.0001, torqueLimit: 5 };
    const s = stepRig(start(p), p, 2500);
    expect(s.motor.v).toBeCloseTo(0, 5);
    expect(s.motor.torque).toBeCloseTo(0, 4);
    expect(s.motor.phase).toBe("Done");
  });
  it("distinguishes a clipped speed stroke from obtaining the datum", () => {
    const p = { ...preset("conveyor"), hz: 10 };
    const away = stepRig(start(p), p, 2300);
    expect(away.load.x).toBeGreaterThan(0.1);
    const home = stepRig(
      commandRig(away, p, standardStroke, "MC_Home"),
      p,
      3000,
    );
    expect(home.motor.homed).toBe(true);
    expect(Math.abs(home.motor.x)).toBeLessThan(0.00025);
  });
  it("stops a shared trial from running demand without replacing its history", () => {
    const rigs: Pair<Rig> = [preset("belt"), preset("linear")];
    let s = issue(ready(rigs), rigs, standardStroke, "MC_MoveAbsolute");
    for (let i = 0; i < 30; i++) s = tick(s, rigs, 20);
    const atStop = s.stations[0].load.x;
    s = issue(s, rigs, standardStroke, "MC_Stop");
    for (let i = 0; i < 60; i++) s = tick(s, rigs, 20);
    expect(s.history[0].time).toBe(0);
    for (const a of s.stations) {
      expect(a.load.x).toBeGreaterThan(atStop);
      expect(a.load.x).toBeLessThan(standardStroke.target);
      expect(Math.abs(a.load.v)).toBeLessThan(0.002);
      expect(a.motor.phase).toBe("Done");
    }
  });
});
