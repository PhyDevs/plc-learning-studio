import { describe, expect, it } from "vitest";
import { runtimeLessons } from "../content/runtime";
import { programs, type ProgramId } from "./programs";
import {
  createRuntime,
  historyLimit,
  runExample,
  type Inputs,
  type Program,
} from "./runtime";
import { idleTimer, tickTimer, type TimerKind } from "./timer";

function controller(id: ProgramId) {
  const simulation = createRuntime(programs[id]);
  let state = simulation.initial();
  return {
    step(changes: Inputs = {}, duration = 10, restart = false) {
      state = simulation.step(state, { changes, duration, restart });
      return state.memory.values;
    },
    state: () => state,
  };
}

describe("sample, execute and publish", () => {
  it("latches inputs, then commits the final command", () => {
    const plc = controller("scan");
    expect(plc.step()).toEqual({ Clear: true, BeltRun: true });
    const snapshot = plc.state();
    expect(plc.step({ BoxPresent: true })).toEqual({
      Clear: false,
      BeltRun: false,
    });
    expect(snapshot.history[0].inputs.BoxPresent).toBe(false);
    expect(snapshot.memory.values.BeltRun).toBe(true);
    expect(plc.step({ BoxPresent: false, Enabled: false })).toEqual({
      Clear: true,
      BeltRun: false,
    });
  });
  it("keeps the image stable despite a field transition", () => {
    const plc = controller("image");
    expect(plc.step({ FlipMidScan: true })).toEqual({
      Early: false,
      Late: false,
      FieldEnd: true,
    });
    expect(plc.state().field.Photoeye).toBe(true);
    expect(plc.step()).toEqual({ Early: true, Late: true, FieldEnd: false });
  });
  it("exposes intermediate writes without publishing them", () => {
    const plc = controller("order");
    expect(plc.step({ Request: true, Inhibit: true })).toEqual({
      Feed: false,
      FirstWrite: true,
    });
    expect(plc.step({ Inhibit: false }).Feed).toBe(true);
  });
  it("initializes temporary storage on every call but preserves instance data", () => {
    const plc = controller("lifetime");
    plc.step({ Running: true });
    expect(plc.step()).toEqual({ Scratch: 1, ActiveScans: 2 });
    expect(plc.step({ Running: false })).toEqual({
      Scratch: 0,
      ActiveScans: 2,
    });
    expect(plc.step({ Running: true })).toEqual({ Scratch: 1, ActiveScans: 3 });
  });
  it("keeps two FBs independent even when both see the same edge", () => {
    const plc = controller("instances");
    plc.step({ BeamA: true, BeamB: true });
    plc.step({ BeamB: false });
    expect(plc.step({ BeamB: true })).toMatchObject({
      "A.Count": 1,
      "B.Count": 2,
    });
  });
  it("reports each sampled edge for exactly one scan", () => {
    const plc = controller("edges");
    expect(
      [false, true, true, false, false].map((Beam) => {
        const v = plc.step({ Beam });
        return [v.Rising, v.Falling];
      }),
    ).toEqual([
      [false, false],
      [true, false],
      [false, false],
      [false, true],
      [false, false],
    ]);
  });
});

describe("IEC timer examples", () => {
  function sample(kind: TimerKind) {
    let timer = idleTimer;
    return (at: number, input: boolean) => {
      timer = tickTimer(kind, timer, input, at, 40);
      return [timer.q, timer.et];
    };
  }
  it("TON restarts after interruption and saturates at the preset", () => {
    const call = sample("TON");
    expect(call(0, true)).toEqual([false, 0]);
    expect(call(39, true)).toEqual([false, 39]);
    expect(call(40, false)).toEqual([false, 0]);
    expect(call(50, true)).toEqual([false, 0]);
    expect(call(89, true)).toEqual([false, 39]);
    expect(call(90, true)).toEqual([true, 40]);
    expect(call(120, true)).toEqual([true, 40]);
    expect(call(130, false)).toEqual([false, 0]);
  });
  it("TOF requires a falling edge and cancels on reassertion", () => {
    const call = sample("TOF");
    expect(call(0, false)).toEqual([false, 0]);
    expect(call(5, true)).toEqual([true, 0]);
    expect(call(10, false)).toEqual([true, 0]);
    expect(call(49, false)).toEqual([true, 39]);
    expect(call(50, true)).toEqual([true, 0]);
    expect(call(55, false)).toEqual([true, 0]);
    expect(call(95, false)).toEqual([false, 40]);
    expect(call(110, false)).toEqual([false, 40]);
  });
  it("TP ignores short interruptions and does not repeat on a held input", () => {
    const call = sample("TP");
    expect(call(0, true)).toEqual([true, 0]);
    expect(call(10, false)).toEqual([true, 10]);
    expect(call(39, true)).toEqual([true, 39]);
    expect(call(40, true)).toEqual([false, 40]);
    expect(call(60, true)).toEqual([false, 40]);
    expect(call(70, false)).toEqual([false, 0]);
    expect(call(80, true)).toEqual([true, 0]);
    expect(call(120, false)).toEqual([false, 0]);
  });
  it("TP accepts a new rising edge exactly at expiry", () => {
    const call = sample("TP");
    call(0, true);
    call(20, false);
    expect(call(40, true)).toEqual([true, 0]);
  });
  it("samples TP expiry on the first scan past a non-aligned preset", () => {
    const plc = controller("tp");
    for (let i = 0; i < 4; i++) plc.step({ Signal: i === 0 }, 15);
    expect(
      plc
        .state()
        .history.map((f) => [f.at, f.values["Delay.Q"], f.values["Delay.ET"]]),
    ).toEqual([
      [0, true, 0],
      [15, true, 15],
      [30, true, 30],
      [45, false, 0],
    ]);
  });
  it("uses elapsed simulation time including changes of cycle time", () => {
    const plc = controller("ton");
    plc.step({ Signal: true }, 15);
    plc.step({}, 15);
    expect(plc.step({}, 20)).toEqual({ "Delay.Q": false, "Delay.ET": 30 });
    expect(plc.step()).toEqual({ "Delay.Q": true, "Delay.ET": 40 });
    expect(plc.state().history.map((f) => f.at)).toEqual([0, 15, 30, 50]);
  });
});

describe("task scheduling and lifecycle", () => {
  it("a period-four reader can miss a pulse between releases", () => {
    const plc = controller("tasks");
    plc.step();
    plc.step({ Sensor: true });
    plc.step({ Sensor: false });
    plc.step();
    plc.step();
    expect(plc.state().history.map((f) => f.values.SlowDue)).toEqual([
      true,
      false,
      false,
      false,
      true,
    ]);
    expect(plc.state().history.every((f) => !f.values.Slow)).toBe(true);
    expect(plc.state().history[1].values.Fast).toBe(true);
  });
  it("priority determines whether the reader sees the previous sample", () => {
    const plc = controller("priority");
    expect(plc.step({ Sensor: true }).Lamp).toBe(true);
    expect(plc.step({ ReaderFirst: true, Sensor: false })).toEqual({
      Shared: false,
      Lamp: true,
    });
    expect(plc.step().Lamp).toBe(false);
  });
  it("executes at most one CASE branch per scan", () => {
    const plc = controller("sequence");
    expect(plc.step({ Bottle: true, Full: true })).toEqual({
      State: 1,
      Filling: true,
      Ready: false,
    });
    expect(plc.step()).toEqual({ State: 2, Filling: false, Ready: true });
    expect(plc.step({ Bottle: false }).State).toBe(0);
  });
  it("keeps filling after early bottle removal because state 1 only tests Full", () => {
    const plc = controller("sequence");
    plc.step({ Bottle: true });
    expect(plc.step({ Bottle: false })).toEqual({
      State: 1,
      Filling: true,
      Ready: false,
    });
    expect(plc.step({ Full: true }).State).toBe(2);
    expect(plc.step().State).toBe(0);
  });
  it("runs startup once per boot and retains only Total on a warm restart", () => {
    const plc = controller("startup");
    expect(plc.step()).toEqual({
      FirstScan: true,
      Total: 1,
      Session: 1,
      AtStart: 0,
    });
    expect(plc.step().FirstScan).toBe(false);
    expect(plc.step({}, 10, true)).toEqual({
      FirstScan: true,
      Total: 3,
      Session: 1,
      AtStart: 2,
    });
    expect(plc.step({ Running: false })).toEqual({
      FirstScan: false,
      Total: 3,
      Session: 1,
      AtStart: 2,
    });
    expect(controller("startup").state().memory.values.Total).toBe(0);
  });
  it("bounds the trace without losing state", () => {
    const plc = controller("lifetime");
    for (let i = 0; i < historyLimit + 7; i++) plc.step({ Running: true });
    expect(plc.state().history).toHaveLength(historyLimit);
    expect(plc.state().memory.values.ActiveScans).toBe(historyLimit + 7);
    expect(plc.state().history[0].cycle).toBe(8);
  });
  it.each([0, -1, NaN, 2.5])("rejects invalid cycle time %s", (duration) => {
    expect(() => controller("scan").step({}, duration)).toThrow(RangeError);
  });
});

describe("lesson fixtures", () => {
  it.each(runtimeLessons)(
    "replays $id deterministically with valid trace signals",
    (lesson) => {
      const program: Program = programs[lesson.id];
      const state = runExample(program, lesson.example);
      expect(state).toEqual(runExample(program, lesson.example));
      expect(state.history.length).toBeGreaterThan(1);
      for (const frame of state.history) {
        expect(Object.keys(frame.inputs)).toEqual(Object.keys(program.inputs));
        expect(Object.keys(frame.values).sort()).toEqual(
          Object.keys(program.initial).sort(),
        );
        for (const tag of [...lesson.signals, ...program.outputs]) {
          expect({ ...frame.inputs, ...frame.values }).toHaveProperty([tag]);
        }
      }
    },
  );
});
