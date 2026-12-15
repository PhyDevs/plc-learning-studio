import { describe, expect, it } from "vitest";
import { advance, fresh } from "./bench";
import { cycleTimes } from "../runtime";
import {
  analogue,
  belt,
  doubleActing,
  pressureFromRaw,
  regulated,
  singleActing,
  standardAir,
  stopped,
} from "./equipment";
import {
  encoder,
  energy,
  pistonArea,
  plan,
  sample,
  stoppingDistance,
  tau,
  thrust,
  transmission,
} from "./physics";
import {
  advanceAxis,
  defaults,
  healthy,
  initialAxis,
  request,
  type Axis,
  type Command,
} from "./motion";
import { automatic } from "./controller";
import { machine } from "./machine";
import { nominal } from "./plant";
import { off } from "./io";

const p = defaults();
const cmd = (s: Axis, command: Command, distance = 0.3) =>
  request(s, { command, distance, reverse: false }, p);
const enabled = initialAxis(0, true);
describe("SI equipment models", () => {
  it("uses gauge pressure and caps the regulator at available supply", () => {
    expect(pistonArea(0.04)).toBeCloseTo(0.00125664, 7);
    expect(thrust(500000, 0.04)).toBeCloseTo(628.319, 3);
    const air = { ...standardAir, supply: 50000 };
    expect(regulated(air)).toBe(50000);
    expect(doubleActing(0, true, air, 1)).toBe(0);
    expect(doubleActing(0, true, standardAir, 1)).toBe(0.3);
    expect(doubleActing(0.3, false, standardAir, 1)).toBe(0);
    expect(singleActing(0, true, 400000, 1)).toBe(0.05);
    expect(singleActing(0.05, false, 0, 1)).toBe(0);
    expect(pressureFromRaw(analogue(400000, 800000))).toBeCloseTo(400098, 0);
  });
  it("uses a four pole motor, gear reduction and no-slip roller", () => {
    expect(belt(stopped(), 50, 1).speed).toBeCloseTo(0.62832, 4);
    expect(belt(stopped(), 50, 1, true).distance).toBe(0);
  });
  it("reflects load through squared transmission scale and quantizes position", () => {
    const m = transmission(p);
    expect(m.scale * tau).toBeCloseTo(0.01);
    expect(transmission({ ...p, ratio: 4 }).reflected).toBeCloseTo(
      m.reflected / 4,
      9,
    );
    expect(encoder(1.51 * m.quantum, m.quantum)).toBeCloseTo(2 * m.quantum, 9);
    expect(energy(2, 3)).toBe(9);
    expect(stoppingDistance(3, 1.5)).toBe(3);
  });
});
describe("trajectory and closed-loop drive", () => {
  it("reaches trapezoid corners at the analytic times", () => {
    const t = plan(0, 0.4, { ...p, smooth: false });
    expect(t.total).toBeCloseTo(1.85);
    expect(sample(t, 0.25).x).toBeCloseTo(0.03125);
    expect(sample(t, 0.25).v).toBeCloseTo(0.25);
    expect(sample(t, 1.7).a).toBe(-1);
  });
  it.each([0, 0.001, -0.01, 0.18, -0.45])(
    "bounds jerk on short and long moves to %s",
    (target) => {
      const t = plan(0, target, { ...p, deceleration: 0.65 });
      let last = 0;
      for (let i = 0; i <= Math.ceil(t.total * 1000); i += 5) {
        const s = sample(t, i / 1000);
        expect(Math.abs(s.a - last)).toBeLessThanOrEqual(0.030001);
        expect(Math.abs(s.v)).toBeLessThanOrEqual(0.250001);
        last = s.a;
      }
      expect(sample(t, Math.max(0, t.total - 1e-6)).x).toBeCloseTo(target, 7);
      expect(sample(t, t.total)).toEqual({ x: target, v: 0, a: 0 });
    },
  );
  it("requires enable and reference before an absolute and then a relative move", () => {
    const ready = cmd(initialAxis(-0.04), "MC_Power");
    expect(cmd(ready, "MC_MoveAbsolute").profile).toBeNull();
    const home = advanceAxis(cmd(ready, "MC_Home"), p, 1000);
    expect(home.homed).toBe(true);
    const a = advanceAxis(cmd(home, "MC_MoveAbsolute"), p, 2400);
    expect(a.phase).toBe("Done");
    expect(a.measured).toBeCloseTo(0.3, 3);
    const b = advanceAxis(cmd(a, "MC_MoveRelative", -0.1), p, 1600);
    expect(b.x).toBeCloseTo(0.2, 3);
    expect(b.phase).toBe("Done");
  });
  it("ramps a velocity command to standstill and rejects competing moves", () => {
    const a = advanceAxis(cmd(enabled, "MC_MoveVelocity"), p, 600);
    expect(a.phase).toBe("In velocity");
    expect(cmd(a, "MC_MoveAbsolute").notice).toContain("busy");
    const b = advanceAxis(cmd(a, "MC_Stop"), p, 1000);
    expect(b.phase).toBe("Done");
    expect(b.v).toBeCloseTo(0, 3);
    expect(b.x).toBeGreaterThan(a.x);
  });
  it("trips on excessive lag, requires fault clearance and re-reference", () => {
    const jam = { ...healthy, jam: true };
    const a = advanceAxis(cmd(enabled, "MC_MoveAbsolute"), p, 1000, jam);
    expect(a.fault).toBe("Following error");
    expect(
      request(a, { command: "MC_Reset", distance: 0, reverse: false }, p, jam)
        .fault,
    ).toBeTruthy();
    expect(cmd(a, "MC_Reset")).toMatchObject({
      fault: "",
      enabled: false,
      homed: false,
    });
    expect(cmd(enabled, "MC_MoveAbsolute", 0.6).fault).toContain("software");
    expect(
      advanceAxis(enabled, p, 1, { ...healthy, limit: true }).fault,
    ).toContain("Hardware");
    const over = advanceAxis(cmd(enabled, "MC_MoveVelocity"), p, 4000);
    expect(over.fault).toContain("Software");
    const back = cmd(cmd(cmd(over, "MC_Reset"), "MC_Power"), "MC_Home");
    expect(advanceAxis(back, p, 4000).homed).toBe(true);
  });
  it("rotates in radians and repeats exactly across PLC periods", () => {
    const r = defaults(true);
    const a = request(
      enabled,
      { command: "MC_MoveAbsolute", distance: 3, reverse: false },
      r,
    );
    const b = advanceAxis(a, r, 2500);
    expect(b.x).toBeCloseTo(3, 2);
    expect(b).toEqual(advanceAxis(advanceAxis(a, r, 1025), r, 1475));
  });
  it("load increases torque demand and saturation causes lag", () => {
    const a = cmd(enabled, "MC_MoveAbsolute");
    const heavy = { ...p, load: 300 };
    expect(advanceAxis(a, heavy, 150).torque).toBeGreaterThan(
      advanceAxis(a, p, 150).torque,
    );
    expect(advanceAxis(a, { ...heavy, torqueLimit: 0.02 }, 1000).fault).toBe(
      "Following error",
    );
  });
});
const cell = machine(automatic);
const panel = { run: true, manual: false, jog: off };
describe("closed production sequence", () => {
  it.each(cycleTimes)("sorts two good parts and one reject at %i ms", (ms) => {
    let s = cell.initial();
    const steps = new Set<string>();
    for (let i = 0; i < 32000 / ms && s.plant.rejected === 0; i++) {
      s = cell.step(s, panel, nominal, ms);
      steps.add(s.history.at(-1)!.step);
    }
    expect(s.plant).toMatchObject({ passed: 2, rejected: 1, errors: 0 });
    expect(steps.size).toBe(7);
    expect(s.elapsed).toBe(s.memory.elapsed);
  });
  it("samples before movement, preserves prior states and publishes once per scan", () => {
    const start = cell.initial();
    const first = cell.step(start, panel, nominal, 20);
    const next = cell.step(first, panel, nominal, 20);
    expect(start.plant.first.speed).toBe(0);
    expect(first.history[0].outputs.Infeed).toBe(true);
    expect(next.plant.first.speed).toBeGreaterThan(first.plant.first.speed);
    expect(cell.step(start, panel, nominal, 20)).toEqual(first);
    expect(
      cell.step(next, { ...panel, run: false }, nominal, 20).history.at(-1)
        ?.outputs,
    ).toEqual(off);
  });
  it("stalls on low air and resumes only with feedback", () => {
    let s = cell.initial();
    const noAir = { ...nominal, air: { ...standardAir, supply: 0 } };
    for (let i = 0; i < 100; i++) s = cell.step(s, panel, noAir, 50);
    expect(s.history.at(-1)?.step).toBe("Transfer");
    expect(s.plant.stroke).toBe(0);
    for (let i = 0; i < 20; i++) s = cell.step(s, panel, nominal, 50);
    expect(s.plant.part?.y).toBe(0.3);
    expect(s.history.at(-1)?.step).toBe("Retract");
  });
  it("keeps manual outputs independent and blocks them without a permit", () => {
    const jog = {
      run: true,
      manual: true,
      jog: { ...off, Divert: true, Extend: true },
    };
    const a = cell.step(cell.initial(), jog, nominal, 50);
    expect(a.history[0].inputs.ai.Stroke_m).toBe(0);
    expect(a.plant.stroke).toBeGreaterThan(0);
    expect(a.plant.first.distance).toBe(0);
    expect(
      cell.step(a, jog, { ...nominal, permit: false }, 50).history.at(-1)
        ?.outputs,
    ).toEqual(off);
  });
});
describe("bench commands across complete scans", () => {
  const move = (command: Command, distance = 0.3) => ({
    command,
    distance,
    reverse: false,
  });
  it("homes back from a travel violation after reset and a powered scan", () => {
    let s = fresh(p);
    for (const c of ["MC_Power", "MC_Home"] as const)
      s = advance(s, p, healthy, 20, move(c));
    for (let i = 0; i < 60; i++) s = advance(s, p, healthy, 20);
    s = advance(s, p, healthy, 20, move("MC_MoveVelocity"));
    for (let i = 0; i < 150; i++) s = advance(s, p, healthy, 20);
    expect(s.axis.fault).toMatch(/Software/);
    for (const c of ["MC_Reset", "MC_Power", "MC_Home"] as const)
      s = advance(s, p, healthy, 20, move(c));
    for (let i = 0; i < 150; i++) s = advance(s, p, healthy, 20);
    expect(s.axis).toMatchObject({
      phase: "Done",
      enabled: true,
      homed: true,
      fault: "",
    });
    expect(s.ms).toBe(20 * s.cycle);
  });
  it("keeps a stop in the current trace and begins a new trace on a new move", () => {
    let s = { ...fresh(p), axis: enabled };
    s = advance(s, p, healthy, 20, move("MC_MoveVelocity"));
    for (let i = 0; i < 32; i++) s = advance(s, p, healthy, 20);
    const start = s.axis.measured;
    s = advance(s, p, healthy, 20, move("MC_Stop"));
    for (let i = 0; i < 34; i++) s = advance(s, p, healthy, 20);
    expect(s.samples[0].ms).toBe(0);
    expect(s.axis.phase).toBe("Done");
    expect(s.axis.x - start).toBeGreaterThan(
      stoppingDistance(p.speed, p.deceleration),
    );
    const next = advance(s, p, healthy, 20, move("MC_MoveRelative", 0.05));
    expect(next.samples.map((item) => item.ms)).toEqual([s.ms, s.ms + 20]);
  });
  it("recovers a small disturbance with feedback but retains offset in open loop", () => {
    const run = (closedLoop: boolean) => {
      const tuning = { ...p, closedLoop };
      const a = advanceAxis(cmd(enabled, "MC_MoveAbsolute"), tuning, 240);
      const b = advanceAxis(a, tuning, 5, { ...healthy, jam: true });
      return advanceAxis(b, tuning, 1800);
    };
    expect(run(true).phase).toBe("Done");
    expect(Math.abs(run(false).error)).toBeGreaterThan(0.001);
  });
  it("retains only the last 1600 scan readings", () => {
    let s = fresh(p);
    for (let i = 0; i < 1700; i++) s = advance(s, p, healthy, 5);
    expect(s.samples).toHaveLength(1600);
    expect(s.samples[0].ms).toBe(505);
  });
});
it("resets the exposure timer on loss of camera feedback", () => {
  let s = cell.initial();
  for (let i = 0; i < 180 && s.memory.memory.values.ET_ms !== 200; i++)
    s = cell.step(s, panel, nominal, 50);
  expect(s.memory.memory.values.ET_ms).toBe(200);
  s = cell.step(s, panel, { ...nominal, blind: true }, 50);
  expect(s.memory.memory.values).toMatchObject({
    ET_ms: 0,
    Step: 4,
    Inspect: false,
  });
  for (let i = 0; i < 6; i++) s = cell.step(s, panel, nominal, 50);
  expect(s.memory.memory.values).toMatchObject({
    ET_ms: 250,
    Step: 4,
    Inspect: true,
  });
  s = cell.step(s, panel, nominal, 50);
  expect(s.memory.memory.values).toMatchObject({ ET_ms: 300, Step: 5 });
});
