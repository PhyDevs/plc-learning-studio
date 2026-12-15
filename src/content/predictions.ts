import type { Command, Inputs } from "../simulation/runtime";
import type { ProgramId } from "../simulation/programs";
import type { PracticeId } from "./axopen/lessons";

export interface Prediction {
  commands: Command[];
  probes: [scan: number, signal: string][];
  reasoning: string;
}

function trace(
  inputs: (Inputs | "restart")[],
  first: [number, string],
  second: [number, string],
  reasoning: string,
  duration = 10,
): Prediction {
  return {
    commands: inputs.map((changes) =>
      changes === "restart"
        ? { duration, restart: true }
        : { duration, changes },
    ),
    probes: [first, second],
    reasoning,
  };
}

export const runtimePredictions: Record<ProgramId, Prediction> = {
  scan: trace(
    [{}, { BoxPresent: true }, { BoxPresent: false, Enabled: false }],
    [1, "BeltRun"],
    [3, "BeltRun"],
    "The final sample clears the beam but removes permission. Inspect Clear alongside BeltRun, then re-enable and step once.",
  ),
  image: trace(
    [{ FlipMidScan: true }, { FlipMidScan: false }],
    [1, "Late"],
    [2, "Early"],
    "The field flips after sampling. Both reads in the first scan use the old level. Compare FieldEnd with the next Early.",
  ),
  order: trace(
    [{ Request: true }, { Inhibit: true }],
    [2, "FirstWrite"],
    [2, "Feed"],
    "The earlier copy still holds demand. Only the final write reaches Feed. Leave Inhibit high and change Request to isolate the two paths.",
  ),
  lifetime: trace(
    [{ Running: true }, {}, { Running: false }, { Running: true }],
    [4, "Scratch"],
    [4, "ActiveScans"],
    "Scratch restarts on every call. ActiveScans holds its value through the idle third scan. Step low again to see which value survives.",
  ),
  instances: trace(
    [{ BeamA: true }, { BeamB: true }, { BeamB: false }, { BeamB: true }],
    [4, "A.Count"],
    [4, "B.Count"],
    "Lane A never clears. Only B sees another rise. Compare A.Last and B.Last on the third scan.",
  ),
  ton: trace(
    [{ Signal: true }, {}, {}, {}],
    [3, "Delay.ET"],
    [4, "Delay.ET"],
    "The first high starts at zero. At 45 ms the timer reports the 40 ms preset. Compare Q immediately before and after the crossing.",
    15,
  ),
  tof: trace(
    [
      { Signal: true },
      { Signal: false },
      {},
      { Signal: true },
      { Signal: false },
    ],
    [3, "Delay.ET"],
    [5, "Delay.ET"],
    "The returning high cancels the old deadline. The second fall starts a new interval. Continue stepping until Q drops.",
  ),
  tp: trace(
    [{ Signal: true }, { Signal: false }, { Signal: true }, {}, {}],
    [2, "Delay.Q"],
    [5, "Delay.Q"],
    "The low does not shorten this model’s pulse. The extra rise before expiry cannot extend it. Compare the trace with a fresh edge after expiry.",
  ),
  edges: trace(
    [{ Beam: true }, {}, { Beam: false }, {}],
    [2, "Rising"],
    [3, "Falling"],
    "A held beam produces no second arrival. The first low still sees the preceding high before overwriting Last.",
  ),
  tasks: trace(
    [{}, { Sensor: true }, { Sensor: false }, {}, {}],
    [2, "Fast"],
    [5, "Slow"],
    "The reporter samples on visits 1 and 5. Shift the rising input to visit 5 to make the difference visible.",
  ),
  priority: trace(
    [{ ReaderFirst: true, Sensor: true }, { Sensor: false }],
    [2, "Shared"],
    [2, "Lamp"],
    "Lamp reads the prior publication before the writer samples low. Run the same pair with the writer first.",
  ),
  sequence: trace(
    [{ Bottle: true, Full: true }, {}, { Bottle: false }],
    [1, "State"],
    [2, "State"],
    "Even simultaneous feedback advances only one CASE branch per scan. Check Filling during the first visit and Ready on the next.",
  ),
  startup: trace(
    [{}, {}, "restart"],
    [3, "AtStart"],
    [3, "Session"],
    "The first call after the restart saves the prior Total before counting. Running stays high, so Session has already advanced.",
  ),
};

export const componentPredictions: Record<PracticeId, Prediction> = {
  "AXOpen.Core.AxoContext": trace(
    [{}, { DoubleRun: true }],
    [2, "ClosedInMain"],
    [2, "ClosedCount"],
    "The last Main sees one fewer close than the completed context. Two Run calls during one scheduled visit advance both counters twice.",
  ),
  "AXOpen.Core.AxoObject": trace(
    [{ AggregateMessage: true }, { UseStationB: true, DoubleChildRun: true }],
    [2, "StationA"],
    [2, "MsgCnt"],
    "The cached parent receives the contribution. The second child call publishes the already cleared accumulator. Remove the duplicate visit to compare.",
  ),
  "AXOpen.Core.AxoTaskLight": trace(
    [{ SkipExecute: true, Invoke: true }, {}, { SkipExecute: false }],
    [3, "Work"],
    [3, "Calls"],
    "The saved request has aged beyond the start window. Reset and resume Execute one visit earlier to compare.",
  ),
  "AXOpen.Core.AxoTask": trace(
    [
      { Invoke: true },
      { DoubleExecute: true },
      { DoubleExecute: false },
      { Acknowledge: true },
    ],
    [2, "MessageCode"],
    [4, "MessageCode"],
    "Duplicate service raises code 2. A normal visit removes the condition. Acknowledgement clears the waiting code, but the task still needs Restore.",
  ),
  "AXOpen.Core.AxoSequencer": trace(
    [{ Invoke: true }, { MoveNext: true }, { RequestStep: true }],
    [2, "Gate2"],
    [3, "Gate1"],
    "MoveNext can reach the later action in this pass. A backward request changes CurrentOrder after the earlier gate was evaluated. Step once more.",
  ),
  "AXOpen.Core.AxoStep": trace(
    [{ Invoke: true }, {}, {}],
    [3, "Gate1"],
    [3, "Entry1"],
    "The first active visit produced the entry pulse. A continuing gate allows work without repeating initialization.",
  ),
  "AXOpen.Core.AxoComponent": trace(
    [{ ActivateManualControl: true }, {}],
    [2, "Eligible"],
    [2, "HookCalled"],
    "The stamp is still recent. A visit without activation does not repeat the manual hook. Step once more to see eligibility expire.",
  ),
  "AXOpen.Messaging.Static.AxoMessenger": trace(
    [{ Condition: true }, { Condition: false }, { Acknowledge: true }],
    [2, "MessageCode"],
    [3, "MessageCode"],
    "A falling condition leaves a waiting code. Acknowledgement releases it. Repeat with acknowledgement while the condition is still high.",
  ),
  "AXOpen.Components.Pneumatics.AxoCylinder": trace(
    [{ MoveOut: true }, { OutSensor: true }, { Restore: true }, { Stop: true }],
    [3, "MoveOutSignal"],
    [4, "MoveOutSignal"],
    "Restoring the tasks leaves the stored demand intact. The stop branch explicitly clears it. These are command bits only.",
  ),
  "AXOpen.Components.Drives.AxoDrive": trace(
    [{ AxoMoveAbsolute: true }, { MCDone: true }, { MCDone: false }],
    [2, "ExecutePin"],
    [3, "ExecutePin"],
    "The adapter receives Execute before completion feedback updates the task. The next visit observes Done. No movement is inferred.",
  ),
};
