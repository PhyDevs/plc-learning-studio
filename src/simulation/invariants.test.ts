import { describe, expect, it } from "vitest";
import { runtimeLessons } from "../content/runtime";
import {
  createRuntime,
  historyLimit,
  runExample,
  type Program,
} from "./runtime";
import { programs } from "./programs";
import { idleTimer, tickTimer, type TimerKind } from "./timer";
import { incidents } from "./arena";
import { planSuite, runTests } from "./axunit";
import { execute, start } from "./ax/workspace";

describe.each(runtimeLessons)("$title", (lesson) => {
  it("replays the recording by independent steps and exposes every displayed signal", () => {
    const program = programs[lesson.id];
    const runtime = createRuntime(program);
    let state = runtime.initial();
    for (const command of lesson.example) {
      const snapshot = structuredClone(state);
      const next = runtime.step(state, command);
      expect(state).toEqual(snapshot);
      const f = next.history.at(-1)!;
      expect(f.at).toBe(state.elapsed);
      expect(f.inputs).toEqual({ ...state.field, ...command.changes });
      expect(f.values).toEqual(next.memory.values);
      for (const tag of lesson.signals)
        expect({ ...f.inputs, ...f.values }).toHaveProperty([tag]);
      for (const output of program.outputs)
        expect(f.values).toHaveProperty([output]);
      state = next;
    }
    expect(runExample(program, lesson.example)).toEqual(state);
  });
});

describe("scan contract", () => {
  const program: Program = {
    inputs: { Contact: false },
    initial: { Stored: 0, Transient: 0, Read: false, First: false },
    outputs: ["Read"],
    retained: ["Stored"],
    execute({ previous, inputs, firstScan }) {
      return {
        values: {
          Stored: Number(previous.values.Stored) + 1,
          Transient: Number(previous.values.Transient) + 1,
          Read: inputs.Contact,
          First: firstScan,
        },
        field: { Contact: !inputs.Contact },
        steps: ["Read the latched image", "Change the field level"],
      };
    },
  };
  it("separates the latched image, live field, warm restart and cold reset", () => {
    const sim = createRuntime(program);
    const cold = sim.initial();
    const first = sim.step(cold, { duration: 7 });
    expect(first.memory.values).toEqual({
      Stored: 1,
      Transient: 1,
      Read: false,
      First: true,
    });
    expect(first.field.Contact).toBe(true);
    expect(first.history[0].inputs.Contact).toBe(false);
    const second = sim.step(first, { duration: 13 });
    expect(second.memory.values).toEqual({
      Stored: 2,
      Transient: 2,
      Read: true,
      First: false,
    });
    const restart = sim.step(second, { duration: 5, restart: true });
    expect(restart.memory.values).toEqual({
      Stored: 3,
      Transient: 1,
      Read: false,
      First: true,
    });
    expect(restart.history.at(-1)).toMatchObject({
      cycle: 3,
      at: 20,
      restart: true,
      duration: 5,
    });
    expect(sim.initial()).toEqual(cold);
  });
  it("trims only the observation window across uneven cycle durations", () => {
    const commands = Array.from({ length: historyLimit + 17 }, (_, i) => ({
      duration: i % 2 ? 15 : 5,
    }));
    const run = runExample(program, commands);
    expect(run.cycle).toBe(commands.length);
    expect(run.history).toHaveLength(historyLimit);
    expect(run.history[0]).toMatchObject({ cycle: 18, at: 165 });
    expect(run.memory.values.Stored).toBe(commands.length);
    expect(run.elapsed).toBe(commands.reduce((ms, c) => ms + c.duration, 0));
  });
  it.each([NaN, Infinity, -1, 0, 1.5, Number.MAX_SAFE_INTEGER + 1])(
    "rejects invalid cycle duration %s",
    (duration) => {
      const runtime = createRuntime(program);
      expect(() => runtime.step(runtime.initial(), { duration })).toThrow(
        RangeError,
      );
    },
  );
});

function samples(kind: TimerKind, events: [number, boolean][]) {
  let timer = idleTimer;
  return events.map(([time, input]) => {
    timer = tickTimer(kind, timer, input, time, 30);
    return [timer.q, timer.et];
  });
}
describe("timer edges on the logical clock", () => {
  it("TON cancels just before expiry and a new part waits the whole interval", () => {
    expect(
      samples("TON", [
        [0, true],
        [29, true],
        [30, false],
        [32, true],
        [61, true],
        [62, true],
        [77, true],
      ]),
    ).toEqual([
      [false, 0],
      [false, 29],
      [false, 0],
      [false, 0],
      [false, 29],
      [true, 30],
      [true, 30],
    ]);
  });
  it("TOF cancels an outstanding delay on a return to high", () => {
    expect(
      samples("TOF", [
        [0, false],
        [2, true],
        [4, false],
        [33, false],
        [34, true],
        [37, false],
        [66, false],
        [67, false],
      ]),
    ).toEqual([
      [false, 0],
      [true, 0],
      [true, 0],
      [true, 29],
      [true, 0],
      [true, 0],
      [true, 29],
      [false, 30],
    ]);
  });
  it("TP ignores a second edge while active and a held level cannot restart it", () => {
    expect(
      samples("TP", [
        [0, true],
        [4, false],
        [9, true],
        [29, true],
        [30, true],
        [35, true],
        [36, false],
        [40, true],
      ]),
    ).toEqual([
      [true, 0],
      [true, 4],
      [true, 9],
      [true, 29],
      [false, 30],
      [false, 30],
      [false, 0],
      [true, 0],
    ]);
  });
  it("a warm restart discards a nonretained timer even when its input is still high", () => {
    const run = runExample(programs.ton, [
      { duration: 20, changes: { Signal: true } },
      { duration: 20 },
      { duration: 20, restart: true },
    ]);
    expect(run.history.map((f) => f.values["Delay.ET"])).toEqual([0, 20, 0]);
  });
});

it("replays the stale-output regression in the arena and AxUnit runner on the same scan engine", () => {
  for (const defect of [false, true]) {
    const suite = planSuite("unit-regression", 3, defect);
    const regression = suite.tests.find((t) => t.name === "LeaveAutoOccupied")!;
    const test = runTests(suite, regression.name).results[0];
    const program = incidents["arena-feed"].program(
      defect ? "incident" : "repair",
    );
    const runtime = runExample(
      program,
      regression.calls.map((c) => ({
        duration: suite.period,
        changes: c.inputs,
      })),
    );
    expect(test.frames).toEqual(runtime.history);
    expect(test.failure).toBe(defect ? 3 : undefined);
  }
});

it("failed restores and unsupported project commands leave the working state intact", () => {
  const w = start("conflict");
  const baseline = structuredClone(w);
  for (const cmd of ["install", "frozen", "make", "tree", null] as const) {
    const attempt = execute(w, cmd);
    expect(attempt.blocked).toBe(true);
    expect(attempt.workspace).toEqual(baseline);
  }
  expect(w).toEqual(baseline);
  const fixed = execute(w, "align").workspace;
  expect(fixed).toMatchObject({
    installed: true,
    lock: "current",
    issue: null,
  });
  expect(execute(fixed, "frozen").workspace.immutable).toBe(true);
  expect(w).toEqual(baseline);
});

describe("invalid simulation parameters", () => {
  it("rejects a misspelled field tag instead of silently creating another signal", () => {
    expect(() =>
      runExample(programs.ton, [{ duration: 5, changes: { signal: true } }]),
    ).toThrow("Invalid input signal");
  });
  it("stops before the logical clock loses millisecond precision", () => {
    expect(() =>
      runExample(programs.scan, [
        { duration: Number.MAX_SAFE_INTEGER },
        { duration: 1 },
      ]),
    ).toThrow("integer precision");
  });
  it("rejects invalid timer presets and samples before the start", () => {
    expect(() => tickTimer("TON", idleTimer, true, 0, 0)).toThrow("preset");
    const started = tickTimer("TON", idleTimer, true, 10, 30);
    expect(() => tickTimer("TON", started, true, 5, 30)).toThrow("sample time");
  });
  it("rejects invalid cyclic intervals and excessive fixture lengths before generating cases", () => {
    expect(() => planSuite("unit-dwell", 0, false)).toThrow(
      "Unsupported parameter",
    );
    expect(() => planSuite("unit", 100, false)).toThrow(
      "Unsupported parameter",
    );
  });
});

it("allows a new TP edge at exact expiry without a sampled low Q", () => {
  let timer = tickTimer("TP", idleTimer, true, 0, 30);
  timer = tickTimer("TP", timer, false, 20, 30);
  expect(timer.q).toBe(true);
  timer = tickTimer("TP", timer, true, 30, 30);
  expect(timer).toMatchObject({ q: true, startedAt: 30, et: 0 });
  expect(tickTimer("TP", timer, true, 60, 30).q).toBe(false);
});

describe("periodic tasks after a warm restart", () => {
  // The trace clock stays continuous. The first call of each boot is a
  // release for both of the studio's period-four tasks.
  it.each([1, 2, 3, 4, 27])(
    "restarts the release phase after %i scans",
    (before) => {
      const commands = Array.from({ length: before + 5 }, (_, i) => ({
        duration: i % 2 ? 5 : 15,
        restart: i === before,
      }));
      const station = runExample(
        programs.tasks,
        commands.map((c) => ({ ...c, changes: { Sensor: c.restart } })),
      );
      const calls = station.history.slice(-5);
      expect(calls.map((f) => f.cycle)).toEqual(
        [1, 2, 3, 4, 5].map((i) => before + i),
      );
      expect(calls.map((f) => f.values.SlowDue)).toEqual([
        true,
        false,
        false,
        false,
        true,
      ]);
      expect(calls.map((f) => f.values.Slow)).toEqual([
        true,
        true,
        true,
        true,
        false,
      ]);
      expect(calls[0].at).toBe(
        commands.slice(0, before).reduce((sum, c) => sum + c.duration, 0),
      );

      const reporter = runExample(
        incidents["arena-handoff"].program("repair"),
        commands.map((c) => ({ ...c, changes: { Pulse: c.restart } })),
      );
      const afterRestart = reporter.history.slice(-5);
      expect(afterRestart.map((f) => f.values.Due)).toEqual([
        true,
        false,
        false,
        false,
        true,
      ]);
      expect(afterRestart.map((f) => f.values.Reports)).toEqual([
        1, 1, 1, 1, 1,
      ]);
    },
  );
});
