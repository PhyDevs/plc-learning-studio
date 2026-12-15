import type { Guide } from "./guide";

export const object: Guide = {
  purpose:
    "A packaging cell owns two inspection heads. Both report a reject, but a station summary must count each once and send diagnostics through the right cell’s logger. If every leaf reaches into globals, a second station can silently report to the first. Trace the owning instance before debugging its sensor.",
  architecture: {
    contract:
      "AxoObject implements IAxoObject. The upstream guide describes a tree rooted in a context. A context initializes a top-level object directly. A child receives an IAxoObject parent through Run and obtains the same IAxoContext. This is ownership by reference, separate from class inheritance.",
    state:
      "The private _parent and _context references outlive a call. _isInitialized guards binding. The message accumulator and last aggregation count change during operation. Treat these as instance state across calls, with no assumption of retention across power loss.",
    rationale:
      "One service path simplifies reuse across cells. The price is a startup dependency. Walking down the tree in the wrong order can leave a child without working services, and rebinding an initialized instance by passing a different parent is unreliable.",
    flow: [
      { title: "Context", detail: "InitializeRootObject(station)" },
      { title: "Station", detail: "head.Run(station)" },
      { title: "Inspection head", detail: "GetContext() → shared services" },
    ],
  },
  walkthrough: [
    {
      source: "snapshot",
      title: "Read the assignments before the guard",
      note: "Run delegates to Initialize. Every visit publishes the pending message count and clears the accumulator. The guard protects the binding only. Calling Run twice can change what a later observer sees.",
    },
    {
      source: "bind",
      title: "Follow a successful attachment",
      note: "Earlier guards handle invalid parent inputs. On success the method caches the parent’s context, saves the parent, then sets the latch. A later Run with another parent still reaches the earlier return. Give each head its own instance.",
    },
    {
      source: "contextLookup",
      title: "Distinguish a fallback from a bound reference",
      note: "When the stored reference is NULL, GetContext sets diagnostic bit 0 and returns NULL_CONTEXT. GetContextUnsafe exposes the raw reference. A non-null result from the first getter alone cannot prove that the expected context was attached.",
    },
    {
      source: "aggregate",
      title: "Follow reports back up the tree",
      note: "For nonzero reports the first aggregation in a different context cycle clears the old total. Further reports in the same cycle add to it and propagate upward. Zero follows a separate forwarding path. With a single parent Run before its children, their new reports appear in the next snapshot.",
    },
  ],
  usage: {
    setup:
      "In a cyclic program call the derived context’s Run. Keep each object as a field. In Main establish the root before descending to its children. The example uses AXOpen.Core.",
    examples: [
      {
        source: "objectRoot",
        title: "Create a root for this context",
        note: "The context owns _myObject and supplies it to InitializeRootObject. This is the top-level case. A child already inside an initialized object instead receives that object as its parent.",
      },
      {
        source: "componentRun",
        title: "Pass the parent to a nested object",
        note: "Follow only MyComponent.Run(THIS) here. MyComponent derives from AxoComponent, which forwards the parent to AxoObject. The later overload processes values and has a different responsibility.",
      },
    ],
    fixtures: [
      {
        source: "parentTest",
        title: "Check what the parent test proves",
        note: "The assertion compares the child’s resolved context with the parent’s. The fixture computes expectedIdentity but never asserts it here. Do not infer identity allocation from that local variable.",
      },
    ],
  },
  evolution: {
    naive:
      "IF headReject THEN\n    stationFaults := stationFaults + 1;\nEND_IF;",
    failure:
      "A held signal increments a shared total every scan. There is no reporting window, no ownership and no distinction between an active condition and a new occurrence.",
    tradeoff:
      "AxoObject gives reporters an owner, a context count and a snapshot boundary. Aggregation still counts contributions. Two calls from the same reporter can double-count. Use edge detection separately if the requirement is a lifetime event total.",
  },
  build: {
    brief:
      "Build a two-head station summary with an explicit numeric owner. Call one instance once per scan before reading its published result. The number substitutes for the parent reference.",
    steps: [
      {
        title: "Keep the owner and pending count",
        decision:
          "Use instance memory for a stable binding and two separate reporting windows. Reserve owner zero for unbound.",
        code: `FUNCTION_BLOCK HeadSummary
VAR_INPUT
    owner : UINT;
    leftFault, rightFault : BOOL;
END_VAR
VAR_OUTPUT
    boundOwner : UINT;
    published : INT;
    mismatch : BOOL;
END_VAR
VAR
    pending : INT;
END_VAR`,
      },
      {
        title: "Bind once and expose wiring errors",
        decision:
          "Reject contributions from a different owner. This extra mismatch indication is a workshop policy. It makes accidental reuse visible.",
        code: `IF boundOwner = UINT#0 THEN
    boundOwner := owner;
END_IF;
mismatch := (owner = UINT#0) OR (owner <> boundOwner);`,
      },
      {
        title: "Publish before collecting",
        decision:
          "Move the previous result to the output before clearing the accumulator. The two inputs contribute independently to the next window.",
        code: `published := pending;
pending := 0;
IF NOT mismatch THEN
    IF leftFault THEN pending := pending + 1; END_IF;
    IF rightFault THEN pending := pending + 1; END_IF;
END_IF;
END_FUNCTION_BLOCK`,
      },
    ],
    check:
      "Use owner 4 with both faults, then owner 4 with neither, then owner 9 with one fault. Predict published and mismatch.",
    result:
      "The snapshots are 0, 2, 0. Only the last call reports mismatch. The binding stays at 4. A second empty call within a scan would prematurely consume a window because this smaller design has no context counter.",
  },
};

export const context: Guide = {
  purpose:
    "An indexing station makes several method calls while one PLC task is active. Each device needs to agree on which calls belong to the same cycle. Separate counters scattered through devices drift when an optional branch is skipped. The context provides a shared boundary and a place to supply time and diagnostic services.",
  architecture: {
    contract:
      "AxoContext is an abstract implementation of IAxoContext. The guide assigns each context to one PLC task, allows several contexts on one task and advises isolation between contexts. The scheduled program calls Run. A subclass supplies protected Main.",
    state:
      "_openCounter and _closeCounter measure entries and exits. A different counter issues identities. The object tree reaches injected services through its context. RTC supplies calendar time and RTM supplies elapsed-time information. None of these can be derived solely from the scan number.",
    rationale:
      "A single call boundary lets commands detect stale requests without assuming a fixed task period. An extra Run or skipped Run changes every child’s view of time in cycles. Reserve the call for a single owner and inject dependencies before calling children.",
    flow: [
      { title: "Open", detail: "open 41 · closed 40" },
      { title: "Main", detail: "root and children observe 41" },
      { title: "Close", detail: "open 41 · closed 41" },
    ],
  },
  walkthrough: [
    {
      source: "cycle",
      title: "Locate the scheduling boundary",
      note: "Run calls Open, Main and Close synchronously. Each counter advances in its own protected method. Main is the extension point for process logic. Run does not create an operating-system task or wait for the next scan.",
    },
    {
      source: "counters",
      title: "Separate sequence numbers from identities",
      note: "OpenCycleCount and ClosedCycleCount only read state. CreateIdentity increments a separate field. PeekIdentity observes that field without consuming a number. The same object can live through many open counts.",
    },
    {
      source: "root",
      title: "Attach the actual root instance",
      note: "VAR_IN_OUT supplies the caller’s AxoObject to InitializeWithContext. The downstream child path uses a parent instead. Trace which call first gives a device access to a clock.",
    },
    {
      source: "clockGuard",
      title: "Inspect the guard before diagnosing elapsed time",
      note: "This revision stores inRtm in _rtm, yet GetRtm checks _rtc. With only RTM injected the fallback branch is selected. With only RTC the guard does not establish a valid RTM. Inspect both injections before blaming a task timer. This is an observation about this commit.",
    },
  ],
  usage: {
    setup:
      "Use a program assigned to a cyclic PLC task. The first pair shows the call boundary. The last excerpt belongs to a different subclass with service fields. Keep the two examples separate.",
    examples: [
      {
        source: "program",
        title: "Keep the context in the scheduled program",
        note: "Each entry to ProgramExample reaches the same MyContext instance. Verify the task assignment separately in the application configuration.",
      },
      {
        source: "overrideMain",
        title: "Locate the derived Main",
        note: "The minimal override intentionally performs no work. The wrapper still advances the counters. Put the calls to the root here in a working context.",
      },
      {
        source: "services",
        title: "Install services before using the root",
        note: "AxoContextWithServicesExample injects Lgr and MsgSvc, selects the logging threshold and initializes Root. These lines demonstrate the order for those services. They do not supply the two time sources.",
      },
    ],
    fixtures: [
      {
        source: "cycleTest",
        title: "Read the outside view of a cycle",
        note: "The fixture expects both counters to move from zero to one across Run. It samples after return. The temporary difference inside Main follows from reading the implementation.",
      },
    ],
  },
  evolution: {
    naive:
      "IF stationEnabled THEN\n    stationCycle := stationCycle + ULINT#1;\nEND_IF;",
    failure:
      "While disabled the local counter stops. A command serviced by a different branch continues to advance, so comparing their counters can disguise a missed call.",
    tradeoff:
      "An unconditional context boundary makes call history comparable for all children. It costs coordination at the root and does not synchronize separate contexts or measure wall-clock time.",
  },
  build: {
    brief:
      "Instrument a simplified station cycle. Preserve the last count at which the inspection branch ran, even while the station is disabled.",
    steps: [
      {
        title: "Define the observation points",
        decision:
          "Expose counters before and after the branch. Keep the last visit as instance memory. Start counting at one so zero means never visited.",
        code: `FUNCTION_BLOCK StationCycle
VAR_INPUT
    inspect : BOOL;
END_VAR
VAR_OUTPUT
    opened, closed, closedDuringWork : ULINT;
    missedVisit : BOOL;
END_VAR
VAR
    lastVisit : ULINT;
END_VAR`,
      },
      {
        title: "Open before any conditional work",
        decision:
          "Advance one shared counter and snapshot the previous close. Reset the diagnostic every visit to the block so it is a pulse.",
        code: `opened := opened + ULINT#1;
closedDuringWork := closed;
missedVisit := FALSE;`,
      },
      {
        title: "Detect a gap on re-entry and always close",
        decision:
          "Compare counts only after an earlier visit. Keep the close outside the conditional. This intentionally detects omissions of the branch only.",
        code: `IF inspect THEN
    IF lastVisit > ULINT#0 THEN
        missedVisit := opened > lastVisit + ULINT#1;
    END_IF;
    lastVisit := opened;
END_IF;
closed := closed + ULINT#1;
END_FUNCTION_BLOCK`,
      },
    ],
    check:
      "Call with inspect TRUE, FALSE, TRUE. Compare closedDuringWork and closed. Would skipping the entire block in the middle produce the same result?",
    result:
      "The snapshots are 0, 1, 2 and the final close counts are 1, 2, 3. The last visit detects the gap from 1 to 3. If the entire block is skipped it observes adjacent counts and cannot diagnose the omitted scheduling event.",
  },
};
