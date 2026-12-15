import type { Guide } from "./guide";

export const component: Guide = {
  purpose:
    "A station can request a measurement automatically or let a technician request one during setup. If both branches write the same command or leave their last request latched, the next cycle can use the wrong source. A device boundary should own its tasks, expose status and define exactly what restoration and manual operation mean.",
  architecture: {
    contract:
      "AxoComponent is an abstract AxoObject. IAxoComponent combines IAxoObject with IAxoManuallyControllable. The guide requires derived implementations of Restore and ManualControl, with cyclic ActivateManualControl for manual use. A component can own many AxoTask instances without being a task itself.",
    state:
      "The component caches a context and stamps _manualControlContextCycle. The final methods govern activation and eligibility. The derived class owns the process contract, status and subordinate tasks. No automatic hardware recovery follows from these hooks.",
    rationale:
      "Accepting a recent stamp accommodates activation before or after a device is serviced. That extra cycle matters when changing modes. Define arbitration and cancel stale requests explicitly. Eligibility alone supplies neither authorization nor a safety function.",
    flow: [
      { title: "Count 50", detail: "activate → stamp 50 + hook" },
      { title: "Count 51", detail: "previous count accepted" },
      { title: "Count 52", detail: "no renewal → expired" },
    ],
  },
  walkthrough: [
    {
      source: "requiredHooks",
      title: "Separate the two policies",
      note: "Restore is a public recovery entry. ManualControl is a protected extension point invoked through activation. A derived class must decide which internal states and child commands to reset or propagate.",
    },
    {
      source: "refresh",
      title: "Bind the parent before device processing",
      note: "Run calls the inherited object method. The component then evaluates eligibility when its own cache is populated. Otherwise it fetches the context and initializes the flag to false. Check which path was reached on the first scan.",
    },
    {
      source: "manual",
      title: "Locate the actual call to the hook",
      note: "With a cached context, activation stamps the current open count and immediately invokes ManualControl. The alternate branch caches the context and writes zero without invoking the hook. An isolated early activation can miss the intended work.",
    },
    {
      source: "eligibility",
      title: "Read the two accepted counts",
      note: "A matching current or previous stamp is sufficient. There is no separate received-activation bit in this expression. At open count one a zero stamp can satisfy the previous-count comparison. Inspect startup separately from steady operation.",
    },
  ],
  usage: {
    setup:
      "Derive a device class, implement both hooks, and attach its persistent instance from the owning object. The first example uses arithmetic to show where values cross that boundary. The cylinder shows a real task restoration policy.",
    examples: [
      {
        source: "hooks",
        title: "Read the two overrides",
        note: "The showcase resets two status values. Its manual hook contains an empty statement. Calling activation there demonstrates dispatch only. A real device must define its manual actions.",
      },
      {
        source: "process",
        title: "Separate the process overload",
        note: "This Run receives process inputs, updates status and writes outputs. Those updates depend on the previous status, so a second process call in one scan can change the result.",
      },
      {
        source: "componentRun",
        title: "Trace the owning object",
        note: "Run(THIS) binds the device, the optional activation follows and the named-argument Run transfers process data. These are two distinct signatures. Keep the process call reachable when manual activation is false.",
      },
      {
        source: "cylinderBase",
        title: "Find a concrete industrial subclass",
        note: "AxoCylinder uses the same base. Follow its implementation to see which commands the cylinder owns.",
      },
      {
        source: "cylinderRestore",
        title: "Inspect the cylinder’s Restore",
        note: "This implementation restores the move-out, move-in and stop tasks. It makes no sensor-based claim about the current pneumatic position.",
      },
    ],
    fixtures: [
      {
        source: "cylinderTest",
        title: "Indirect evidence · cylinder command",
        note: "The derived-device fixture requests MoveIn, services the cylinder and checks both opposing signals and task states. No direct AxoComponent fixture is indexed. These assertions establish neither physical motion nor the base manual-control timing.",
      },
    ],
  },
  evolution: {
    naive: `IF automaticRead THEN request := TRUE; END_IF;
IF setupMode THEN request := manualRead; END_IF;`,
    failure:
      "After leaving setup mode with automaticRead false, neither assignment may execute. The old manual request remains in instance memory. Simultaneous branches also make priority depend on source order.",
    tradeoff:
      "AxoComponent centralizes lifecycle entry points and bounds recent manual activation. The device author still has to write an exclusive request policy and define recovery for every subordinate task.",
  },
  build: {
    brief:
      "Build a request selector for a virtual measuring head. Use positive context counts and a separate valid bit to avoid treating startup zero as an activation. The output is a logical request only.",
    steps: [
      {
        title: "Model a renewable selection",
        decision:
          "Keep the activation count and whether a renewal was ever seen. Use a single output consumed by the device’s command owner.",
        code: `FUNCTION_BLOCK ReadSelector
VAR_INPUT
    cycle : ULINT;
    renew, manualRead, autoRead, restore : BOOL;
END_VAR
VAR_OUTPUT
    manualEligible, readRequested : BOOL;
END_VAR
VAR
    seen : BOOL;
    stamp : ULINT;
END_VAR`,
      },
      {
        title: "Give restoration priority",
        decision:
          "Ignore renewal during reset. Otherwise store the latest cycle with an explicit request for manual control.",
        code: `IF restore THEN
    seen := FALSE;
ELSIF renew THEN
    stamp := cycle;
    seen := TRUE;
END_IF;
manualEligible := seen AND
    ((stamp = cycle) OR (stamp + ULINT#1 = cycle));`,
      },
      {
        title: "Choose one writer",
        decision:
          "Assign on every path. During the extra eligible cycle the manual source still owns selection even if its request is low. This arbitration is local to the exercise.",
        code: `IF restore THEN
    readRequested := FALSE;
ELSIF manualEligible THEN
    readRequested := manualRead;
ELSE
    readRequested := autoRead;
END_IF;
END_FUNCTION_BLOCK`,
      },
    ],
    check:
      "Hold autoRead high and manualRead low. Renew only at count 10, then raise both restore and renew at 13. Evaluate counts 10 to 13.",
    result:
      "The request is false, false, true, false. Count 11 still uses manual selection. Count 13 cancels both sources. A derived AXOpen component would also need to define what happens to work already in progress.",
  },
};

export const messenger: Guide = {
  purpose:
    "Air pressure falls for two scans and recovers before the operator reviews the station. A live low-pressure bit has already cleared. A permanently latched bit implies that the physical fault is still present. A diagnostic needs separate evidence of the condition, its time of occurrence and whether the event has been acknowledged.",
  architecture: {
    contract:
      "The static AxoMessenger derives from AxoObject and implements IAxoMessenger and IAxoMessageProperties. The guide requires cyclic Serve. Activation returns the properties interface, allowing a caller to request acknowledgement. The context provides cycle counts, UTC, the message service and logging.",
    state:
      "MessengerState, MessageCode, Category and ActiveContextCount describe one message lifecycle. Risen, Fallen and Acknowledged mark different events. AcknowledgeRequest is processed during Serve. The inherited aggregation path reports qualifying active messages up the object tree.",
    rationale:
      "Use distinct instances for conditions that must remain independently visible. Treating one code field as an event queue risks losing independent lifetimes. Separate the operator’s acknowledgement from the process action that clears a fault.",
    flow: [
      { title: "Condition true", detail: "ActiveAcknowledgeRequired" },
      { title: "Condition false", detail: "InactiveWaitingForAcknowledge" },
      { title: "Acknowledge", detail: "Idle · MessageCode = 0" },
    ],
  },
  walkthrough: [
    {
      source: "serve",
      title: "Service the owner every cycle",
      note: "Serve takes an IAxoObject and binds through the inherited Run. Keep this call outside the fault condition so aging and acknowledgement processing continue after the condition falls.",
    },
    {
      source: "stale",
      title: "Distinguish silence from an explicit fall",
      note: "With an active message last refreshed at 20, Serve at 21 sees a difference of one. At 22 it exceeds one and calls Deactivate if still active. The code also checks for an unopened context or epoch UTC and processes acknowledgement requests.",
    },
    {
      source: "rise",
      title: "Capture the first occurrence",
      note: "A suspended message service or zero code exits this activation path. A fresh idle activation stores UTC, resets the other timestamps to epoch, logs the rise and records the code and category.",
    },
    {
      source: "renew",
      title: "Refresh the same code",
      note: "A matching code updates ActiveContextCount. A zero count or epoch rise marks InvalidImplementation. An already acknowledged active state is preserved across subsequent matching activations.",
    },
    {
      source: "condition",
      title: "Take the explicit false path",
      note: "ActivateOnCondition selects Activate or Deactivate on this call. With a matching active code, passing FALSE gives a falling event during that visit instead of waiting for a later Serve to notice a gap.",
    },
    {
      source: "requireAck",
      title: "Set the acknowledgement policy",
      note: "The chained call sets the policy flag and can upgrade an active state. Decide on that policy deliberately. Requiring acknowledgement changes what a subsequent fall does.",
    },
    {
      source: "fall",
      title: "Keep an unresolved message visible",
      note: "For a matching active code, the method records Fallen and clears the active count. A required acknowledgement still outstanding leaves a waiting state. Already acknowledged and no-acknowledgement branches release the code.",
    },
    {
      source: "acknowledge",
      title: "Compare acknowledgement before and after the fall",
      note: "An active required message becomes ActiveAlreadyAcknowledged. A waiting inactive message returns to Idle. Both matching paths clear the request and stamp UTC. Acknowledgement does not clear a live low-pressure condition.",
    },
    {
      source: "propagate",
      title: "Return to AxoObject",
      note: "Serve aggregates one contribution for listed active states at Warning or above. An inactive waiting message is outside these branches. A parent’s MsgCnt and the number of unacknowledged events answer different questions.",
    },
  ],
  usage: {
    setup:
      "Use a bound root, an open context with valid time services and distinct static messenger instances. Supply nonzero codes from the application’s defined messages. The original showcase uses code variables. Declaring a numeric field alone leaves its initial value at zero.",
    examples: [
      {
        source: "messageCall",
        title: "Compare two station diagnostic policies",
        note: "Both instances are served first. The first calls Activate only while its condition is true, so a missing refresh matters. The second explicitly supplies both condition values and chains RequireAcknowledgement. Follow one instance at a time.",
      },
      {
        source: "diagnoseInvoke",
        title: "Find the same pattern inside AxoTask",
        note: "A real library consumer supplies a literal nonzero code and a programming-error category for a missed task check. The condition represents a software lifecycle failure, independent of plant feedback.",
      },
    ],
    fixtures: [
      {
        source: "warningTest",
        title: "Read both assertions after the warning falls",
        note: "After TRUE with required acknowledgement and then FALSE, the fixture expects IsActive false and AcknowledgementRequired true. The exact waiting-state transition is visible in Deactivate. The fixture does not assert every state in the diagram.",
      },
    ],
  },
  evolution: {
    naive: `IF lowPressure THEN faultLamp := TRUE; END_IF;
IF acknowledge THEN faultLamp := FALSE; END_IF;`,
    failure:
      "Acknowledgement can hide a still-active condition for one scan. When pressure returns there is no record of when the condition fell or whether a pending indication represents an active fault.",
    tradeoff:
      "The static messenger has explicit active, waiting and acknowledged paths, with timestamps and propagation. It requires a working clock, stable ownership, valid codes and cyclic service. It cannot replace a history of multiple independent events.",
  },
  build: {
    brief:
      "Build a single-condition annunciator with independent active and pending indications. Record scan numbers for rise and fall. Use an acknowledgement pulse and decide how to handle simultaneous events.",
    steps: [
      {
        title: "Separate condition and memory",
        decision:
          "Expose the current state and the unresolved event independently. Retain the previous sample and the most recent pair of transition counts.",
        code: `FUNCTION_BLOCK PressureNotice
VAR_INPUT
    cycle : ULINT;
    lowPressure, ackPulse : BOOL;
END_VAR
VAR_OUTPUT
    active, pending : BOOL;
    riseCycle, fallCycle : ULINT;
END_VAR
VAR
    previous : BOOL;
END_VAR`,
      },
      {
        title: "Give a new rise precedence",
        decision:
          "Record a new event once. Ignore a simultaneous acknowledgement on the rise so a previous event’s acknowledgement cannot consume a new one.",
        code: `active := lowPressure;
IF active AND NOT previous THEN
    riseCycle := cycle;
    fallCycle := ULINT#0;
    pending := TRUE;
ELSIF ackPulse THEN
    pending := FALSE;
END_IF;`,
      },
      {
        title: "Record recovery independently",
        decision:
          "Only a falling edge updates the fall count. Recovery alone leaves pending untouched. Keep this call reachable when pressure is normal.",
        code: `IF previous AND NOT active THEN
    fallCycle := cycle;
END_IF;
previous := active;
END_FUNCTION_BLOCK`,
      },
    ],
    check:
      "Start healthy. At counts 4, 5, 6 supply lowPressure TRUE, FALSE, FALSE and acknowledge at 6. Repeat with acknowledgement at 5 while pressure stays low until 6.",
    result:
      "First trace, count 5 is inactive and pending, then 6 clears pending. Second trace, count 5 is active and acknowledged, then 6 records recovery. The block omits message codes, UTC, missing-refresh handling and aggregation.",
  },
};
