import type { Command, Inputs } from "../../simulation/runtime";
import type { PracticeId } from "./lessons";

interface Experiment {
  prompt: string;
  limits: string;
  example: Command[];
  // A missing path means the selected declaration's own file.
  evidence: [label: string, first: number, last: number, path?: string][];
}
const sample = (...changes: Inputs[]): Command[] =>
  changes.map((inputs) => ({ duration: 10, changes: inputs }));
const test = "src/core/ctrl/test/";
const taskTests = test + "AxoTask/AxoTaskTests.st";
const sequenceTests = test + "AxoCoordination/AxoSequencerTests.st";
const cylinderTests = "src/components.pneumatics/ctrl/test/CylinderTests.st";

export const experiments: Record<PracticeId, Experiment> = {
  "AXOpen.Core.AxoObject": {
    prompt:
      "Send AggregateMessage, then step to publish. Switch UseStationB after binding and inspect the parent. Reset before trying NullParent on the first visit.",
    limits:
      "Two valid roots share one context. A single child reports one contribution per request. StationA and StationB show published counts. NullParent passes a null reference. The second Run can consume an already cleared counter.",
    example: sample(
      { AggregateMessage: true },
      { UseStationB: true, AggregateMessage: true },
      { DoubleChildRun: true },
    ),
    evidence: [
      ["Binding", 89, 136],
      ["Aggregation", 180, 208],
      ["Context assertion", 56, 69, test + "AxoObject/AxoObjectTests.st"],
    ],
  },
  "AXOpen.Core.AxoContext": {
    prompt:
      "Step once. Skip a child visit and then restore it. Compare the next gap with skipping the entire Run. Try DoubleRun and compare history scan numbers with context counts.",
    limits:
      "One scheduled caller. SkipRun suppresses the call even when DoubleRun is set. ClosedInMain is captured inside Main. The gap indicator belongs to a teaching child. Counters do not measure elapsed time.",
    example: sample(
      {},
      { SkipChild: true },
      { SkipChild: false },
      { DoubleRun: true },
    ),
    evidence: [
      ["Cycle boundary", 32, 50],
      ["Counters", 62, 77],
      ["Counter test", 47, 53, test + "AxoContext/AxoContextTests.st"],
    ],
  },
  "AXOpen.Core.AxoTaskLight": {
    prompt:
      "Invoke, step while Busy and set Confirmed to finish. Try HoldInvoke across completion, then leave a gap. For a stale request, reset, set SkipExecute, invoke, step once more and restore service.",
    limits:
      "One enabled task with the usual call checks. Work means the caller entered the action during this scan. ElapsedMs samples simulated elapsed time on work visits, including intervening aborted scans. The full library timer is omitted. No dedicated base-class fixture was found.",
    example: sample(
      { Invoke: true, SkipExecute: true },
      {},
      { SkipExecute: false },
    ),
    evidence: [
      ["Request", 230, 277],
      ["Start window", 343, 405],
      ["Derived task tests", 500, 541, taskTests],
    ],
  },
  "AXOpen.Core.AxoTask": {
    prompt:
      "Invoke and then enable DoubleExecute for a scan. Remove the fault, step and acknowledge. Inspect message code 2 separately from task Error. Restore the command. To provoke code 1, skip Execute for two scans before invoking a Ready task.",
    limits:
      "The caller processes local requests before work. ProcessFault calls ThrowWhen only during work. The single diagnostic slot handles codes 1 and 2. Acknowledge sets the request flag processed by Serve. Remote flags, other services and full timer behavior are omitted.",
    example: sample(
      { Invoke: true },
      { DoubleExecute: true },
      { DoubleExecute: false },
      { Acknowledge: true },
    ),
    evidence: [
      ["Overrides", 115, 188],
      ["Duplicate test", 1424, 1447, taskTests],
      ["Task base", 343, 405, "src/core/ctrl/src/AxoTask/AxoTaskLight.st"],
    ],
  },
  "AXOpen.Core.AxoSequencer": {
    prompt:
      "Invoke on the first scan to configure. MoveNext on the next scan can visit both actions. RequestStep from action 2 targets action 1. Step again to observe the backward jump. Finish with CompleteSequence while in action 2.",
    limits:
      "Two fixed steps, RunOnce and continuous stepping only. Transition requests are consumed inside the relevant action gate. Visit counts start at zero. A late first visit can invalidate registration. Reset for a new experiment. No timeouts, analytics or manual stepping.",
    example: sample(
      { Invoke: true },
      { MoveNext: true },
      { RequestStep: true },
      {},
      { MoveNext: true },
      { CompleteSequence: true },
    ),
    evidence: [
      ["Open", 96, 130],
      ["Transitions", 301, 365],
      ["Registration", 404, 419],
      ["Coordinator fixture", 259, 292, sequenceTests],
    ],
  },
  "AXOpen.Core.AxoStep": {
    prompt:
      "Invoke on scan 1, step twice and compare Gate1 with Entry1. Reset and disable EnableFirst before starting. Compare this with omitting step 2 for a scan, then resuming its visits.",
    limits:
      "Same two-step RunOnce caller as the coordinator. Entry is a simplified edge of the permitted action. Gate means work occurred during the scan. Use RepeatFirst during registration to observe the duplicate guard. No independent step abort or manual stepping.",
    example: sample(
      { Invoke: true },
      { EnableFirst: false },
      { SkipSecond: true },
      { SkipSecond: false },
      {},
    ),
    evidence: [
      ["Visit history", 124, 156],
      ["Step orders", 124, 141, test + "AxoCoordination/AxoStepTests.st"],
      ["Disabled visit", 520, 531, sequenceTests],
    ],
  },
  "AXOpen.Core.AxoComponent": {
    prompt:
      "ActivateManualControl, then step twice. Compare Eligible with HookCalled. Try Renew for continuous activation. Invoke a child, then restore it before confirmation. Try ActivateEarly immediately after reset.",
    limits:
      "A teaching subclass owns one task. Assume an initialized root. ActivateEarly runs before the component caches its context on the first Run. A zero stamp can satisfy the previous-cycle check on scan 1. Eligibility is a lifecycle indication only. Restoration policy belongs to this subclass.",
    example: sample(
      { Invoke: true },
      { ActivateManualControl: true },
      {},
      { Restore: true },
    ),
    evidence: [
      ["Manual hook", 12, 43],
      ["Parent binding", 68, 91],
      [
        "Derived Restore",
        180,
        184,
        "src/components.pneumatics/ctrl/src/AxoCylinder.st",
      ],
    ],
  },
  "AXOpen.Messaging.Static.AxoMessenger": {
    prompt:
      "Set Condition and step to raise a warning. Clear it and step, then acknowledge. Repeat with acknowledgement before the fall. Try SkipRefresh for two visits and compare a missing refresh with an explicit false.",
    limits:
      "One warning, code 1, required acknowledgement. Acknowledge sets AcknowledgeRequest before Serve. Counts stand in for timestamps. ParentCount snapshots the preceding Serve contribution. Service suspension suppresses activation. No RTC failures or message requalification.",
    example: sample(
      { Condition: true },
      {},
      { Condition: false },
      { Acknowledge: true },
    ),
    evidence: [
      ["Serve", 50, 97],
      ["Activate", 119, 179],
      ["Fall and acknowledge", 254, 311],
      [
        "Warning test",
        993,
        1017,
        test + "AxoMessaging/Static/AxoMessaging_UnitTests.st",
      ],
    ],
  },
  "AXOpen.Components.Pneumatics.AxoCylinder": {
    prompt:
      "MoveOut with both sensors low. Suspend for one scan before Run, then step. Set OutSensor and step to finish. Compare Restore with Stop. Inject BothSensors to see the warning condition independently of the outputs.",
    limits:
      "Sensor levels are supplied manually. HoldSuspension renews the outward mask using the previous sensor image. Warning3 shows the conflicting-input condition only. No air, motion, travel time, full message arbitration or physical interlocks.",
    example: sample(
      { MoveOut: true },
      { SuspendMoveToOutWhile: true },
      {},
      { OutSensor: true },
      { Stop: true },
    ),
    evidence: [
      ["Run and signals", 112, 170],
      ["Commands", 180, 235],
      ["Stop test", 167, 188, cylinderTests],
      ["Suspension test", 191, 224, cylinderTests],
    ],
  },
  "AXOpen.Components.Drives.AxoDrive": {
    prompt:
      "Request AxoMoveAbsolute, then supply MCBusy and MCActive. Set MCDone and step. Try MCError or CommandAborted on a separate run. Drop power while Busy and inspect the task. Restore before retrying.",
    limits:
      "Fixed positive target 100 in illustrative units. Invoke precedes Run and sees the previous disable flag. PowerLost models missing AxoPower_Status. Both directions are permitted. MC feedback is fully manual and may be inconsistent. The abstract adapter and empty test override provide no motion model. No position, torque, ramp, stop arbitration or safety behavior.",
    example: sample(
      { AxoMoveAbsolute: true },
      { MCActive: true, MCBusy: true },
      { MCActive: false, MCBusy: false, MCDone: true },
      { MCDone: false },
    ),
    evidence: [
      ["Request wrapper", 2540, 2575],
      ["Power gate", 1272, 1280],
      ["Feedback order", 1383, 1424],
      [
        "Empty test override",
        98,
        120,
        "src/components.drives/ctrl/test/AxoTestDrive.st",
      ],
      [
        "Scaffold only",
        27,
        41,
        "src/components.drives/ctrl/test/AxoDriveTests.st",
      ],
    ],
  },
};
