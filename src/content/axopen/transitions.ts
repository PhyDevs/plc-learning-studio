import type { PracticeId } from "./lessons";

type Edge = [from: string, condition: string, to: string];

const command: Edge[] = [
  ["Ready", "Invoke with recent service", "Kicking"],
  ["Kicking", "Execute now or next count", "Busy"],
  ["Kicking", "Request expired", "Ready"],
  ["Busy", "DoneWhen(TRUE)", "Done"],
  ["Busy", "Abort", "Aborted"],
  ["Aborted", "Resume when enabled", "Busy"],
  ["Done", "Invoke after a gap", "Ready"],
  ["Busy", "Process fault or duplicate service", "Error"],
  ["Error", "Restore", "Ready"],
];

const coordination: Edge[] = [
  ["Idle", "Accepted request and Open", "Configuring"],
  ["Configuring", "Duplicate visit", "Idle"],
  ["Configuring", "Next Open after registration", "Running · 1"],
  ["Running · 1", "Enabled, consecutive visit", "Action 1"],
  ["Action 1", "MoveNext", "Running · 2"],
  ["Running · 2", "Eligible later call", "Action 2"],
  ["Action 2", "RequestStep(1)", "Running · 1"],
  ["Action 2", "CompleteSequence", "Completed"],
];

// Selected paths only. The live path is recorded by the engine, not inferred
// from this reference diagram. Some paths have additional guards.
export const transitions: Record<PracticeId, Edge[]> = {
  "AXOpen.Core.AxoContext": [
    ["Closed", "Open increments count", "Main"],
    ["Main", "Close increments count", "Closed"],
    ["Closed", "Caller omitted Run", "No call"],
  ],
  "AXOpen.Core.AxoObject": [
    ["Unbound", "Null parent", "Unbound"],
    ["Unbound", "First valid Run", "Child attached"],
    ["Child attached", "Run with different parent", "Child attached"],
  ],
  "AXOpen.Core.AxoTaskLight": command,
  "AXOpen.Core.AxoTask": command,
  "AXOpen.Core.AxoSequencer": coordination,
  "AXOpen.Core.AxoStep": coordination,
  "AXOpen.Core.AxoComponent": [
    ["Device bound", "Activate with context", "Manual hook"],
    ["Ready", "Request accepted", "Kicking"],
    ["Kicking", "Child serviced in time", "Busy"],
    ["Busy", "Confirmed", "Done"],
    ["Busy", "Parent restores child", "Ready"],
  ],
  "AXOpen.Messaging.Static.AxoMessenger": [
    ["Idle", "Raise", "Active · needs ack"],
    ["Active · needs ack", "Fall first", "Waiting for ack"],
    ["Waiting for ack", "Acknowledge", "Idle"],
    ["Active · needs ack", "Acknowledge first", "Active · acknowledged"],
    ["Active · acknowledged", "Fall", "Idle"],
  ],
  "AXOpen.Components.Pneumatics.AxoCylinder": [
    ["Both off", "MoveOut accepted", "Out busy"],
    ["Out busy", "Publish unmasked", "Out signal"],
    ["Out busy", "Suspend this visit", "Both off"],
    ["Out signal", "MoveIn accepted", "In busy"],
    ["In busy", "Publish", "In signal"],
    ["In signal", "Stop", "Both off"],
    ["Out signal", "Stop", "Both off"],
  ],
  "AXOpen.Components.Drives.AxoDrive": [
    ["Ready", "Move accepted", "Kicking"],
    ["Kicking", "Execute request", "Busy"],
    ["Busy", "MCDone", "Done"],
    ["Busy", "MCError", "Error"],
    ["Busy", "CommandAborted", "Aborted"],
    ["Error", "Restore", "Ready"],
  ],
};
