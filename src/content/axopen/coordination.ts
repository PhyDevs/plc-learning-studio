import type { Guide } from "./guide";

export const sequencer: Guide = {
  purpose:
    "An inspection cell waits for a part, captures a reading and records the result. A retry may return to capture. With independent flags, two operations can believe they own the part or a retry can skip preparation. A coordinator gives each operation a place in a common order and a specific transition point.",
  architecture: {
    contract:
      "AxoSequencer extends AxoTask and implements IAxoSequencer, which extends IAxoCoordinator. The guide describes a configuration pass followed by running passes. AxoStep instances call back into the coordinator. Read the sequencer first to understand why a step can be called without executing its action.",
    state:
      "The inherited task must be executing for the coordinator to advance. _coordinatorState separates Idle, Configuring and Running. _configurationFlowOrder counts registrations, CurrentOrder selects work, and step and sequence modes control different decisions. StepIn participates in step-by-step operation.",
    rationale:
      "Discovering order from the written calls keeps the machine procedure readable. It also makes that call list part of the configuration. Guard an optional action with Enable, keep instances stable and examine every later call that can observe a transition in the same scan.",
    flow: [
      { title: "Invoked and opened", detail: "Idle → Configuring" },
      { title: "Step calls", detail: "assign 1, 2, 3 · no work" },
      { title: "Next successful Open", detail: "Running · order 1" },
    ],
  },
  walkthrough: [
    {
      source: "openSequence",
      title: "Separate a successful Open from a running action",
      note: "Open suspends selected duplicate-execution checks internally. Follow the repeated SUPER.Execute calls here and in MoveNext. When SUPER.Execute succeeds, the Idle branch clears registration counters. The next Configuring branch starts at order 1. Both can return TRUE from Open. This is specific to the coordinator.",
    },
    {
      source: "assign",
      title: "Register a stable list",
      note: "During configuration DetermineOrder restores the arriving step, increments a shared number and passes it back as the order. A failed call-history check resets the coordinator to Idle and clears the offending order. Reusing an instance twice is a configuration problem.",
    },
    {
      source: "match",
      title: "Select a step by order and call history",
      note: "The running branch also needs the step’s once-per-cycle check. In the continuous branch, spelled Continous upstream, an enabled match can become active. A disabled match advances CurrentOrder. Do not rely on an automatic wrap after a disabled final step.",
    },
    {
      source: "move",
      title: "Trace MoveNext in the middle of a pass",
      note: "Inside the running branch the current step is finalized and deactivated, then CurrentOrder increments immediately. If the next call is later in the same pass, enabled and otherwise eligible, it can start before the scan ends.",
    },
    {
      source: "requestStep",
      title: "Jump by registered order",
      note: "RequestStep requires a nonzero target order here. It assigns that order directly. With written calls 1, 2, 3, a jump from 2 to 1 waits for the next pass because 1 already ran its check. A jump to 3 can be observed subsequently in this pass.",
    },
    {
      source: "complete",
      title: "End the sequence and inspect the parent task",
      note: "CompleteSequence puts the coordinator in Idle and sets order 1. The inherited DoneWhen receives the RunOnce comparison. In cyclic mode a subsequent successful Open can configure again. In RunOnce, plan for a new task request.",
    },
  ],
  usage: {
    setup:
      "Keep one sequencer and a distinct field for every step under an initialized parent. The showcase demonstrates the cyclic body. Its Initialize wrapper calls Run. Look at the fixture below for the separate Invoke that starts the task.",
    examples: [
      {
        source: "sequenceFields",
        title: "Locate the persistent instances",
        note: "Initialize belongs to the example class. The call on the sequencer is Run(THIS). Do not assume a public sequencer Initialize method from this wrapper’s name.",
      },
      {
        source: "sequenceRun",
        title: "Follow the counter across all three calls",
        note: "On the configuration pass the counter can advance inside Open even though no action runs. When the counter reaches 51, step 1 can call MoveNext and step 2 can see the new order. Its own threshold is greater than 100, so it cannot advance again at 51.",
      },
    ],
    fixtures: [
      {
        source: "prepare",
        title: "Find the missing start request",
        note: "The fixture binds the root, opens the test context, runs and invokes the sequencer, then visits all three steps. Here Open on the test context and Open on the sequencer serve different purposes. Use context Run in scheduled application code.",
      },
      {
        source: "configTest",
        title: "Compare configuration with running",
        note: "All three action gates are expected false while configuring. After PrepareSequence and a new context cycle the first is expected true. Checking only the return of Open would miss this distinction.",
      },
    ],
  },
  evolution: {
    naive: `IF present THEN capture := TRUE; END_IF;
IF captured THEN recordResult := TRUE; END_IF;
IF retry THEN capture := TRUE; END_IF;`,
    failure:
      "A held captured signal can request recording before the new acquisition, and retry never revokes recording. No single state indicates which action owns progress.",
    tradeoff:
      "Ordered, distinct steps give transitions a common owner and allow diagnostics by step. A small fixed process may be clearer as a CASE. The sequencer still needs fresh feedback and review of same-scan transitions.",
  },
  build: {
    brief:
      "Build a fixed-order inspection coordinator. Give it a preparation pass and write the two action checks in execution order. Observe the consequences of changing order before the pass ends.",
    steps: [
      {
        title: "Declare a single position",
        decision:
          "Use zero for idle. Both action outputs report visits during this call, so two true outputs will be meaningful.",
        code: `FUNCTION_BLOCK InspectionOrder
VAR_INPUT
    startPulse, acquired, recorded : BOOL;
END_VAR
VAR_OUTPUT
    position : INT;
    captureVisited, recordVisited : BOOL;
END_VAR`,
      },
      {
        title: "Separate preparation from work",
        decision:
          "Use an IF and ELSIF chain so the start call only selects position 1. Reset visit indicators on every call.",
        code: `captureVisited := FALSE;
recordVisited := FALSE;
IF position = 0 THEN
    IF startPulse THEN position := 1; END_IF;
ELSIF position > 0 THEN`,
      },
      {
        title: "Make forward movement visible",
        decision:
          "Use independent checks in the running branch. Each reads the current position. For a one-transition-per-call policy, snapshot the position or use CASE instead.",
        code: `    IF position = 1 THEN
        captureVisited := TRUE;
        IF acquired THEN position := 2; END_IF;
    END_IF;
    IF position = 2 THEN
        recordVisited := TRUE;
        IF recorded THEN position := 0; END_IF;
    END_IF;
END_IF;
END_FUNCTION_BLOCK`,
      },
    ],
    check:
      "Pulse start on scan 1. Set acquired and recorded on scan 2. Compare the end position with a version using ELSIF for the second running check.",
    result:
      "Scan 1 ends at 1 without a visit. Scan 2 visits both actions and ends idle. ELSIF would leave position 2. A stale recorded signal can therefore finish the job early. This reduced model omits dynamic registration and task modes.",
  },
};

export const step: Guide = {
  purpose:
    "An optional barcode verification step should be bypassed for an unmarked product. Removing its call entirely changes what the coordinator observes. Another common error is resetting the read buffer on every busy scan. The step separates a stable place in the procedure from permission to act and the first visit to the action.",
  architecture: {
    contract:
      "The pinned AxoStep.md introduction says AxoTask. The actual declaration extends AxoTaskLight and implements IAxoStep, which extends IAxoTask. Follow the declaration for inherited behavior. Execute accepts IAxoCoordinator, while the implementation dispatches to specific coordinator types.",
    state:
      "Order, Descr, IsEnabled and IsActive describe different properties. _openCycleCount records the last visit. The inherited task supplies busy state and first-execution tracking. The coordinator uses the step’s order and visit pattern, then returns the work gate.",
    rationale:
      "Keeping one step instance per operation lets a maintainer distinguish skipped, active and re-entered steps. This design makes textual call order and cyclic consistency observable requirements. The coordinator and the step depend on each other.",
    flow: [
      { title: "Visit", detail: "step.Execute(coord, Enable)" },
      { title: "Coordinator", detail: "check order and history" },
      { title: "Work gate", detail: "first entry or continued work" },
    ],
  },
  walkthrough: [
    {
      source: "order",
      title: "Locate the registration guard",
      note: "A valid coordinator in Configuring can assign a nonzero order. Zero has a reset path. Calling the setter during Running is a poor way to branch. Use the coordinator’s transition methods.",
    },
    {
      source: "simpleStep",
      title: "Inspect the shortest overload",
      note: "The one-argument form delegates with TRUE. It does not erase the previous description. Inspect all four declarations in the component explorer.",
    },
    {
      source: "stepArgs",
      title: "Store context for diagnosis",
      note: "This overload records Description before dispatching. A disabled call can still describe the step, which is useful when comparing configurations across product variants.",
    },
    {
      source: "history",
      title: "Work through the three comparisons",
      note: "With open count 18, a prior count of 17 satisfies continuity. A second visit now reads 18 and sets the multiple-call flag. A saved 16 indicates a gap. These flags describe history at the current call. A first call cannot foresee another later this scan.",
    },
    {
      source: "dispatch",
      title: "Follow the return path",
      note: "The implementation attempts casts to AxoSequencer and AxoSequencerContainer, then delegates to the matching Execute. Merely providing another IAxoCoordinator implementation does not supply either branch.",
    },
    {
      source: "taskGate",
      title: "Return from the coordinator to the task",
      note: "The sequencer invokes an eligible step according to mode and uses the parameterless task Execute result. That is distinct from the overload accepting the coordinator. An error in this branch sends the coordinator to Idle and escalates the failure.",
    },
    {
      source: "entry",
      title: "Reserve one-time work for entry",
      note: "IsFirstEntryToStep delegates to the inherited first-execution check. Inside a true action gate, clear the read buffer on entry and examine new data on subsequent busy scans. A registration call alone does not mean work started.",
    },
  ],
  usage: {
    setup:
      "Use the same three persistent steps introduced in the sequencer lesson. Keep every Execute call in the Open block. The following showcase method illustrates alternative calls, separate from the earlier three-threshold sequence.",
    examples: [
      {
        source: "sequenceFields",
        title: "Provide one instance per place",
        note: "The numeric suffixes are names only. First-pass call order determines the actual orders.",
      },
      {
        source: "stepEnable",
        title: "Pass Enable instead of hiding the call",
        note: "The second call always presents the step and passes a condition. At count 20 inside its body it requests the earlier step. The final call also supplies a description. A backward request cannot make an earlier ST statement run again this pass.",
      },
    ],
    fixtures: [
      {
        source: "orderTest",
        title: "Verify when order becomes available",
        note: "The fixture presents three distinct instances, closes configuration, then expects orders 1 through 3 in Running.",
      },
      {
        source: "disabledTest",
        title: "Distinguish a disabled visit from an omission",
        note: "In this coordinator fixture the disabled first call returns false and immediately advances CurrentOrder. The next enabled step is expected true within the same pass.",
      },
      {
        source: "descriptionTest",
        title: "Look for persistent descriptions",
        note: "The fixture assigns a description even to a disabled step and expects all three descriptions to remain after simpler calls in the next cycle.",
      },
    ],
  },
  evolution: {
    naive: `IF selected THEN
    samples := 0;
    IF freshReading THEN samples := samples + 1; END_IF;
END_IF;`,
    failure:
      "Three scans with a new reading each time still leave at most one sample. Selection is a level, so initialization repeatedly erases progress.",
    tradeoff:
      "AxoStep exposes entry separately and preserves a task lifecycle across scans. It also demands continuous visits from the coordinator. A locally stored edge may suffice for a simple operation without sequencing.",
  },
  build: {
    brief:
      "Build the local action of a verification step. Assume the coordinator supplies selected and that each freshReading pulse represents one sample. Keep calling the block when disabled.",
    steps: [
      {
        title: "Give the step its own memory",
        decision:
          "A previous active sample belongs to this instance. Two operations sharing it would contaminate each other’s entry detection.",
        code: `FUNCTION_BLOCK VerifyVisit
VAR_INPUT
    selected, enabled, freshReading : BOOL;
END_VAR
VAR_OUTPUT
    active, entered : BOOL;
    samples : INT;
END_VAR
VAR
    wasActive : BOOL;
END_VAR`,
      },
      {
        title: "Separate level from entry",
        decision:
          "Treat re-enabling a selected step as a new entry in this local design. Use the old sample before replacing it.",
        code: `active := selected AND enabled;
entered := active AND NOT wasActive;
wasActive := active;`,
      },
      {
        title: "Initialize once, then accumulate",
        decision:
          "Count a reading on entry if present. Cap the count at the required three so a long wait does not overflow it.",
        code: `IF entered THEN samples := 0; END_IF;
IF active AND freshReading AND (samples < 3) THEN
    samples := samples + 1;
END_IF;
END_FUNCTION_BLOCK`,
      },
    ],
    check:
      "Keep selected and freshReading true. Apply enabled TRUE, TRUE, FALSE, TRUE. Then repeat while omitting the third call entirely.",
    result:
      "The counts are 1, 2, 2, 1. Without the disabled visit the final count is 3 because wasActive stayed true. AxoStep also records visit gaps and delegates selection, which this local edge cannot do.",
  },
};
