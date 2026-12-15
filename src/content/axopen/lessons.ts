import walkthroughs from "./walkthroughs.json" with { type: "json" };
import type { Lesson } from "../../model";
import { axopenOrientation } from "../axopen";

export interface ComponentLesson extends Lesson {
  component: string;
}

export const componentLessons = [
  {
    component: "AXOpen.Core.AxoObject",
    id: "axopen-object",
    title: "AxoObject · Object trees",
    concept:
      "Trace a diagnostic from a nested device to the context that supplies its clock and logger.",
    scenario:
      "A child calls Run twice before any new messages arrive. Predict its second MsgCnt, then check the first lines of Initialize in the walkthrough.",
    explanation:
      "The first call copies the accumulated count and clears it. The next call copies zero, even on an already initialized instance. The early return comes after both assignments.",
  },
  {
    component: "AXOpen.Core.AxoContext",
    id: "axopen-context",
    title: "AxoContext · Cycle boundaries",
    concept:
      "Separate the PLC task that schedules your program from the context cycle observed by AXOpen objects.",
    scenario:
      "Start at open = closed = 40. Compare the counters inside Main with their values after Run. What if the program calls Run twice?",
    explanation:
      "Main sees 41 and 40. After Close both equal 41. A second Run advances both to 42 within the same scheduled activation. Consumers would see another context cycle.",
  },
  {
    component: "AXOpen.Core.AxoTaskLight",
    id: "axopen-task-light",
    title: "AxoTaskLight · Cyclic commands",
    concept:
      "Follow a command from a request to sustained execution, completion and rearming.",
    scenario:
      "A request was accepted in cycle 20. Compare the first Execute at 21 with the first Execute at 22, without renewing Invoke.",
    explanation:
      "With an enabled task still Kicking, 21 is within the start window. At 22 the saved invoke count is too old. Execute puts the task back in Ready, so its work never starts.",
  },
  {
    component: "AXOpen.Core.AxoTask",
    id: "axopen-task",
    title: "AxoTask · Command diagnostics",
    concept:
      "Find which layer detects missed or repeated execution and which layer turns that state into a diagnostic.",
    scenario:
      "Two stations call Execute on the same instance in one open cycle. Trace flag assignment across SUPER.Execute and identify the message code.",
    explanation:
      "With the duplicate check enabled, the base sets _multipleExecuteIsCalled and Error on the second call. The override reads the flag after delegation and requests acknowledgement for code 2.",
  },
  {
    component: "AXOpen.Core.AxoSequencer",
    id: "axopen-sequencer",
    title: "AxoSequencer · Ordered transitions",
    concept:
      "Reconstruct how cyclic step calls first establish an order and later execute a machine sequence.",
    scenario:
      "During continuous operation, compare moving from step 1 to 2 with requesting step 1 from step 2. Which target can run in the current pass?",
    explanation:
      "The call for step 2 still lies ahead and may match the changed order. The call for step 1 has already returned. Requesting it changes the order but cannot rewind ST execution.",
  },
  {
    component: "AXOpen.Core.AxoStep",
    id: "axopen-step",
    title: "AxoStep · Entry and continuity",
    concept:
      "Distinguish a step’s place in the sequence, its call history and the scans in which its action should run.",
    scenario:
      "The last call was at count 7. Compare calling a disabled step at 8 and enabling it at 9 with omitting the call at 8.",
    explanation:
      "A disabled call still records count 8. At 9 that satisfies the previous-count check. Omitting it leaves 7 and triggers the gap flag. The coordinator also checks order and mode before permitting work.",
  },
  {
    component: "AXOpen.Core.AxoComponent",
    id: "axopen-component",
    title: "AxoComponent · Device lifecycle",
    concept:
      "Separate a device’s parent binding, manual control hook, restoration policy and cyclic processing.",
    scenario:
      "A bound component last received manual activation at count 50. Inspect its eligibility at 51 and 52. Does the hook run again just because it is eligible?",
    explanation:
      "The comparison accepts 50 and 51, then expires at 52. The cached-context branch of ActivateManualControl calls the hook directly. Reading IsManuallyControllable alone never calls it.",
  },
  {
    component: "AXOpen.Messaging.Static.AxoMessenger",
    id: "axopen-messenger",
    title: "AxoMessenger · Alarm lifecycle",
    concept:
      "Track the physical condition and acknowledgement independently through a static message’s PLC lifecycle.",
    scenario:
      "A warning requires acknowledgement. The condition disappears before anyone acknowledges it. Follow the message code through both events.",
    explanation:
      "A matching fall moves the message to InactiveWaitingForAcknowledge and keeps its code. When Serve processes the acknowledgement, the waiting branch returns to Idle and releases the code.",
  },
] as const satisfies ComponentLesson[];

export type ComponentId = (typeof componentLessons)[number]["component"];
export const deviceLessons = [
  {
    component: "AXOpen.Components.Pneumatics.AxoCylinder",
    id: "axopen-cylinder",
    title: "AxoCylinder · Valve commands",
    concept:
      "A cylinder task reports Done while the outward command remains high. Follow the stored demand, end sensors and stop task separately. Sensor values are supplied by hand. No physical motion is modeled.",
    scenario:
      "Start MoveOut. Set OutSensor and step. Compare the task status with MoveOutSignal, then try Restore and Stop separately.",
    explanation:
      "DoneWhen ends the task without clearing the stored demand. Restore resets child tasks. Stop explicitly clears both command signals.",
  },
  {
    component: "AXOpen.Components.Drives.AxoDrive",
    id: "axopen-drive",
    title: "AxoDrive · Absolute move",
    concept:
      "A station polls a move request before its drive adapter refreshes feedback. Trace the request, Execute pin and completion of one positive absolute move. Feedback is manual and no axis physics is modeled.",
    scenario:
      "Issue AxoMoveAbsolute, then set MCDone and step. Compare the Execute pin with the final task status on that scan and the next.",
    explanation:
      "The drive evaluates Execute before passing feedback to DoneWhen. The completion scan can still have Execute high. The next visit sees Done and lowers the gate.",
  },
] as const satisfies ComponentLesson[];
export const practiceLessons = [...componentLessons, ...deviceLessons];
export type PracticeId = (typeof practiceLessons)[number]["component"];
export const sourceLessons: ComponentLesson[] = walkthroughs;
export const studyLessons: ComponentLesson[] = [
  ...practiceLessons,
  ...sourceLessons,
];
export const axopenLessons: Lesson[] = [axopenOrientation, ...studyLessons];
