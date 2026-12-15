import { describe, it, expect } from "vitest";
import {
  createRuntime,
  runExample,
  type Program,
  type Inputs,
} from "../runtime";
import { runTests, planSuite } from "../axunit";
import { testSource, implementation } from "../../content/axunit/source";
import { exercises } from "../../content/axopen/rebuild";
import { experiments } from "../../content/axopen/experiments";
import { practiceLessons } from "../../content/axopen/lessons";
import { reconstruction } from "./rebuild";
import { benches } from "./programs";

function visits(program: Program, ...steps: Inputs[]) {
  return runExample(
    program,
    steps.map((changes) => ({ duration: 10, changes })),
  ).history;
}
const core = benches["AXOpen.Core.AxoContext"];
const child = benches["AXOpen.Core.AxoObject"];
const light = benches["AXOpen.Core.AxoTaskLight"];
const full = benches["AXOpen.Core.AxoTask"];
const seq = benches["AXOpen.Core.AxoSequencer"];
const step = benches["AXOpen.Core.AxoStep"];
const device = benches["AXOpen.Core.AxoComponent"];
const alarm = benches["AXOpen.Messaging.Static.AxoMessenger"];
const cylinder = benches["AXOpen.Components.Pneumatics.AxoCylinder"];
const drive = benches["AXOpen.Components.Drives.AxoDrive"];

describe("context and object relationships", () => {
  it("counts two open/main/close calls inside one scan and detects a gap only on a child visit", () => {
    const [a, b, c, d] = visits(
      core,
      { DoubleRun: true },
      { DoubleRun: false, SkipChild: true },
      { SkipRun: true },
      { SkipRun: false, SkipChild: false },
    );
    expect(a.states).toEqual([
      "Open 1",
      "Main",
      "Close 1",
      "Open 2",
      "Main",
      "Close 2",
    ]);
    expect(a.values).toMatchObject({
      ClosedInMain: 1,
      MainCalls: 2,
      OpenCount: 2,
      ClosedCount: 2,
    });
    expect(b.values.Gap).toBe(false);
    expect(c.values).toEqual(b.values);
    expect(d.values).toMatchObject({ OpenCount: 4, Gap: true });
  });
  it("rejects a null parent, caches the first valid owner and publishes before returning early", () => {
    const [a, b, c, d] = visits(
      child,
      { NullParent: true },
      { NullParent: false, UseStationB: true, AggregateMessage: true },
      { UseStationB: false, AggregateMessage: true },
      { DoubleChildRun: true },
    );
    expect(a.values).toMatchObject({ Parent: 0, ErrorState: 20, Bound: false });
    expect(b.values).toMatchObject({
      Parent: 2,
      SharedContext: true,
      Pending: 1,
      MsgCnt: 0,
    });
    expect(c.values).toMatchObject({
      Parent: 2,
      MsgCnt: 1,
      StationA: 0,
      StationB: 1,
    });
    expect(d.values).toMatchObject({ Parent: 2, MsgCnt: 0, StationB: 1 });
  });
});

describe("task state and diagnostics", () => {
  for (const program of [light, full]) {
    it(
      "keeps a request through the next context count only · " +
        program.outputs[1],
      () => {
        const kick = { Invoke: true, SkipExecute: true };
        const next = visits(program, kick, { SkipExecute: false });
        expect(next.map((f) => f.values.Status)).toEqual([2, 3]);
        expect(next[1].inputs.Invoke).toBe(false);
        expect(
          visits(program, kick, {}, { SkipExecute: false })[2].values.Status,
        ).toBe(1);
      },
    );
    it("rearms only after a gap in Invoke · " + program.outputs[1], () => {
      const scans = visits(
        program,
        { HoldInvoke: true },
        { Confirmed: true },
        { Confirmed: false },
        { HoldInvoke: false },
        { Invoke: true },
      );
      expect(scans.map((f) => f.values.Status)).toEqual([3, 4, 4, 4, 3]);
      expect(scans[0].states).toEqual(["Ready", "Kicking", "Busy"]);
      expect(scans[4].values).toMatchObject({ Calls: 1, First: true });
    });
    it(
      "abort, resume, process failure and restore · " + program.outputs[1],
      () => {
        const scans = visits(
          program,
          { Invoke: true },
          { Abort: true },
          { Resume: true },
          { ProcessFault: true },
          { Resume: true },
          { Restore: true },
        );
        expect(scans.map((f) => f.values.Status)).toEqual([3, 5, 3, 10, 10, 1]);
        expect(scans[2].values.First).toBe(false);
        expect(scans[2].values.ElapsedMs).toBe(20);
      },
    );
  }
  it("maps missed and repeated execution to separate messages", () => {
    expect(
      visits(
        full,
        { SkipExecute: true },
        {},
        { SkipExecute: false, Invoke: true },
      )[2].values,
    ).toMatchObject({ MessageCode: 1, Status: 10 });
    const [a, b, c] = visits(
      full,
      { DoubleExecute: true },
      { DoubleExecute: false },
      { Acknowledge: true },
    );
    expect(a.values).toMatchObject({
      MessageCode: 2,
      MessageState: 1,
      Status: 10,
    });
    expect(b.values).toMatchObject({
      Active: false,
      MessageState: 3,
      MessageCode: 2,
    });
    expect(c.values).toMatchObject({ Status: 10, MessageCode: 0 });
    expect(visits(light, { DoubleExecute: true })[0].values).not.toHaveProperty(
      "MessageCode",
    );
  });
});

describe("coordination and composition", () => {
  it("configures first, can advance this scan but cannot rewind it", () => {
    const [a, b, c, d, e] = visits(
      seq,
      { Invoke: true },
      { MoveNext: true },
      { RequestStep: true },
      { MoveNext: true },
      { CompleteSequence: true },
    );
    expect(a.values).toMatchObject({
      Coordinator: 1,
      Order1: 1,
      Order2: 2,
      Gate1: false,
      Gate2: false,
    });
    expect(b.values).toMatchObject({
      Coordinator: 2,
      CurrentOrder: 2,
      Gate1: true,
      Gate2: true,
    });
    expect(c.values).toMatchObject({
      CurrentOrder: 1,
      Gate1: false,
      Gate2: true,
    });
    expect(d.values.Entry1).toBe(true);
    expect(e.values).toMatchObject({
      Coordinator: 0,
      Status: 4,
      CurrentOrder: 1,
    });
  });
  it("separates entry, disabled visits and missing calls", () => {
    const held = visits(step, { Invoke: true }, {}, {});
    expect(held.map((f) => f.values.Entry1)).toEqual([false, true, false]);
    const [a, b, c, d] = visits(
      step,
      { Invoke: true },
      { EnableFirst: false },
      { SkipSecond: true },
      { SkipSecond: false },
    );
    expect(a.values.Configured).toBe(2);
    expect(b.values).toMatchObject({
      Gate1: false,
      Continuous1: true,
      Gate2: true,
    });
    expect(c.values.Visit2).toBe(2);
    expect(d.values).toMatchObject({ Gate2: false, Continuous2: false });
  });
  it("invalidates configuration on a duplicate visit", () => {
    expect(
      visits(seq, { Invoke: true, RepeatFirst: true })[0].values,
    ).toMatchObject({ Order1: 0, Coordinator: 0 });
  });
  it("distinguishes hook execution from eligibility and child recovery", () => {
    const scans = visits(
      device,
      { Invoke: true },
      { ActivateManualControl: true },
      {},
      { Restore: true },
    );
    expect(scans.map((f) => f.values.Eligible)).toEqual([
      true,
      true,
      true,
      false,
    ]);
    expect(scans.map((f) => f.values.HookCalled)).toEqual([
      false,
      true,
      false,
      false,
    ]);
    expect(scans[3].values.Status).toBe(1);
    expect(
      visits(device, { ActivateEarly: true, ActivateManualControl: true })[0]
        .values.HookCalled,
    ).toBe(false);
  });
});

describe("static warning", () => {
  it("keeps code after fall and clears it on a later acknowledgement", () => {
    const [rise, held, fall, ack] = visits(
      alarm,
      { Condition: true },
      {},
      { Condition: false },
      { Acknowledge: true },
    );
    expect(rise.values.RisenAt).toBe(1);
    expect(held.values).toMatchObject({
      RefreshAt: 2,
      RisenAt: 1,
      Contribution: true,
    });
    expect(fall.values).toMatchObject({
      MessageCode: 1,
      Active: false,
      MessageState: 3,
      ParentCount: 1,
      FallenAt: 3,
    });
    expect(ack.values).toMatchObject({
      MessageCode: 0,
      MessageState: 0,
      AckAt: 4,
    });
  });
  it("preserves active acknowledgement, ages on the second missed refresh and honors suspension", () => {
    const scans = visits(
      alarm,
      { Condition: true },
      { Acknowledge: true },
      { SkipRefresh: true },
      {},
      { SkipRefresh: false, SuspendMessages: true },
    );
    expect(scans.map((f) => f.values.MessageState)).toEqual([1, 2, 2, 0, 0]);
    expect(scans[3].values.FallenAt).toBe(4);
  });
});

describe("device calls with external feedback", () => {
  it("CylinderTests MoveWorkSuspendBeforeRun and MoveWorkStop", () => {
    const scans = visits(
      cylinder,
      { MoveOut: true },
      { SuspendMoveToOutWhile: true },
      {},
      { Stop: true },
    );
    expect(scans.map((f) => f.values.MoveOutSignal)).toEqual([
      true,
      false,
      true,
      false,
    ]);
    expect(scans.map((f) => f.values["Out.Status"])).toEqual([3, 3, 3, 1]);
    expect(scans[3].values["Stop.Status"]).toBe(4);
  });
  it("arrival and Restore leave the output latched until the opposing command", () => {
    const scans = visits(
      cylinder,
      { MoveOut: true },
      { OutSensor: true },
      { Restore: true },
      { MoveIn: true },
      { BothSensors: true },
    );
    expect(scans[1].values["Out.Status"]).toBe(4);
    expect(scans[2].values.MoveOutSignal).toBe(true);
    expect(scans[3].values).toMatchObject({
      MoveOutSignal: false,
      MoveInSignal: true,
    });
    expect(scans[4].values).toMatchObject({ Warning3: true, "In.Status": 4 });
    for (const f of scans)
      expect(f.values.MoveInSignal && f.values.MoveOutSignal).toBe(false);
  });
  it("publishes Execute before consuming Done and returns previous adapter feedback on the next request", () => {
    const [a, b, c, d] = visits(
      drive,
      { AxoMoveAbsolute: true },
      { MCActive: true, MCBusy: true },
      { MCDone: true },
      { AxoMoveAbsolute: true, MCDone: false },
    );
    expect(a.values).toMatchObject({
      ExecutePin: true,
      BusyFeedback: false,
      Target: 100,
    });
    expect(b.values.Status).toBe(3);
    expect(c.values).toMatchObject({ Status: 4, ExecutePin: true });
    expect(d.values.ReturnedDone).toBe(true);
    expect(
      visits(
        drive,
        { AxoMoveAbsolute: true, MCDone: true },
        { MCDone: false },
      )[1].values.ExecutePin,
    ).toBe(false);
  });
  it("separates abort from error, handles simultaneous feedback in ST order and honors the prior disable flag", () => {
    const start = { AxoMoveAbsolute: true };
    expect(
      visits(drive, start, { CommandAborted: true })[1].values.Status,
    ).toBe(5);
    expect(visits(drive, start, { PowerLost: true })[1].values.Status).toBe(5);
    expect(
      visits(drive, start, {
        MCDone: true,
        MCError: true,
        CommandAborted: true,
      })[1].values.Status,
    ).toBe(10);
    expect(visits(drive, { PowerLost: true }, start)[1].values.Status).toBe(1);
  });
});

for (const [index, lesson] of practiceLessons.entries()) {
  const id = lesson.component;
  it(
    id +
      " replays all samples without mutating history and resets method pulses",
    () => {
      const program = benches[id];
      const controller = createRuntime(program);
      const replay = () => runExample(program, experiments[id].example);
      const state = replay();
      const snapshot = structuredClone(state);
      expect(
        state.history.every((f) => f.states?.length && f.steps.length),
      ).toBe(true);
      for (const key of program.methods) {
        const next = controller.step(state, {
          duration: 25,
          changes: { [key]: true },
        });
        expect(next.field[key]).toBe(false);
        expect(next.history.at(-1)?.inputs[key]).toBe(true);
      }
      expect(state).toEqual(snapshot);
      expect(replay()).toEqual(snapshot);
    },
  );
  it(
    id +
      " reconstructs against the same three independent fixtures in both labs",
    () => {
      expect(exercises[index].component).toBe(id.split(".").at(-1));
      const baseline = planSuite("unit-axopen", index + 1, false);
      for (const revision of [0, 1, 2] as const) {
        const suite = reconstruction(index + 1, revision);
        expect(testSource(suite)).toBe(testSource(baseline));
        const results = runTests(suite).results;
        expect(results.filter((r) => r.failure === undefined)).toHaveLength(
          revision + 1,
        );
        expect(implementation(suite)).toContain(exercises[index].output);
        if (revision > 0) {
          const peer = planSuite("unit-axopen", index + 1, revision === 1);
          expect(implementation(suite)).toEqual(implementation(peer));
          expect(runTests(peer).results).toEqual(results);
        }
      }
    },
  );
}
