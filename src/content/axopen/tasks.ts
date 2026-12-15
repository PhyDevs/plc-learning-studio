import type { Guide } from "./guide";

export const light: Guide = {
  purpose:
    "A measuring station sends a one-scan start request to a gauge that takes many cycles to settle. If the task body lives under the start contact, it stops reading feedback when the pulse ends. If a level starts new work every cycle, one part can be measured repeatedly. The request, the work and the result need independent lifetimes.",
  architecture: {
    contract:
      "AxoTaskLight extends AxoObject and implements IAxoTask and IAxoTaskState. Invoke returns a state interface to the requester. The cyclic owner evaluates Execute and reports progress. This PLC object runs inside the caller’s context. It has no thread or scheduler of its own.",
    state:
      "Status, the last invoke and execute counts, the first-cycle flag, start signature and task timer live on one instance. The context supplies cycle counts, time services and the logger. AxoTask and AxoStep both specialize this class. The behavior below comes from the implementation, with the normal checks enabled.",
    rationale:
      "Separating admission from work lets a caller issue a pulse or poll the same request. The short admission window also prevents a forgotten command from starting much later. Both properties depend on servicing one instance consistently.",
    flow: [
      { title: "Invoke", detail: "Ready → Kicking" },
      { title: "Execute", detail: "Kicking → Busy · TRUE" },
      { title: "DoneWhen(TRUE)", detail: "Busy → Done" },
    ],
  },
  walkthrough: [
    {
      source: "invokeParent",
      title: "Bind a request to its owner",
      note: "Invoke accepts an IAxoObject and calls the inherited Run before looking up the context. The same context must supply the counts used by Execute.",
    },
    {
      source: "invokeGap",
      title: "Find the rearm condition",
      note: "At count 12, an invoke saved at 11 fails the strict comparison. One saved at 10 passes. This distinguishes continuous polling from a fresh request after a gap.",
    },
    {
      source: "admit",
      title: "Separate Done, Ready and Kicking",
      note: "Invoke can rearm Done before saving the new count. A Ready, enabled task with current or previous execution enters Kicking. If execution is too old, the default check sets Error and records CyclicExecuteIsNotCalled. Kicking means accepted, with work still pending.",
    },
    {
      source: "previous",
      title: "Check the startup boundary",
      note: "The previous-cycle comparison accepts a stored zero at open count one. A first-cycle success alone tells you very little about a missing cyclic owner. Repeat the test after several context cycles.",
    },
    {
      source: "executeParent",
      title: "Service the task even without a request",
      note: "Execute also takes an IAxoObject, calls SUPER.Run and resolves the context. Place the call outside the request condition. Use its Boolean result to gate the work.",
    },
    {
      source: "duplicate",
      title: "Detect two owners",
      note: "A matching positive count with the check enabled sets Error. Two call sites on the same instance are enough. Two independent tasks may each execute in that cycle.",
    },
    {
      source: "start",
      title: "Reject a stale start",
      note: "For an enabled Kicking task the accepted counts are the request count and the next one. On a valid start the task becomes Busy, the timer is restored and OnStart runs. StartSignature records a cycle number. StartTimeStamp uses UTC.",
    },
    {
      source: "duration",
      title: "Keep monitoring while busy",
      note: "Execute returns whether the state is Busy. The long OnDelay preset supplies an elapsed value for Duration. These lines do not impose an application completion deadline.",
    },
    {
      source: "finish",
      title: "Finish against actual feedback",
      note: "DoneWhen only transitions on a true condition while Busy. It calls OnDone and records the count. Test the result after this call if the caller needs to observe completion in the same scan.",
    },
  ],
  usage: {
    setup:
      "No dedicated AxoTaskLight showcase or direct fixture is indexed at this revision. First read a real derived use, then apply the two parent-aware signatures to a gauge. The fixtures exercise MyTask, which derives from AxoTask.",
    examples: [
      {
        source: "derivedTask",
        title: "Locate a real consumer of the base",
        note: "This declaration identifies which implementation SUPER resolves to in AxoTask. An AxoTask instance inherits the task state and timing logic.",
      },
      {
        source: "delegate",
        title: "Trace the inherited Boolean result",
        note: "The override delegates Execute to AxoTaskLight and propagates its return value. The surrounding messenger belongs to the derived class.",
      },
      {
        source: "taskBody",
        title: "Read the cyclic caller through that override",
        note: "The upstream counter advances only inside the work gate. The example uses Execute() after Run(THIS). The base signature explicitly declares inParent. The adaptation below passes it directly.",
      },
    ],
    adaptation: {
      code: `VAR
    gauge : AXOpen.Core.AxoTaskLight;
END_VAR

IF request THEN
    gauge.Invoke(THIS);
END_IF;
IF gauge.Execute(THIS) THEN
    gauge.DoneWhen(confirmed);
END_IF;`,
      note: "Place the field on an initialized AxoObject and the statements in its cyclic method. Assume request and confirmed are BOOL inputs, working clock services and a confirmation belonging to this measurement. Review the call signatures above. The snippet omits timeout handling and is authored for this lesson.",
    },
    fixtures: [
      {
        source: "nextTest",
        title: "Derived task · next cycle",
        note: "The harness opens and closes one cycle after requesting work, then expects Execute to start it in the next cycle.",
      },
      {
        source: "expiredTest",
        title: "Derived task · one empty cycle",
        note: "Compare the extra Open and Close between the request and execution. This fixture expects no start. These are indirect checks of the inherited window.",
      },
    ],
  },
  evolution: {
    naive:
      "IF startMeasurement THEN\n    measuring := TRUE;\n    done := confirmed;\nEND_IF;",
    failure:
      "Pulse the input for one scan and raise confirmation three scans later. The confirmation assignment is unreachable then. A held request has the opposite problem when confirmation belongs to the previous part.",
    tradeoff:
      "The task keeps checking feedback while Busy and distinguishes a repeated Invoke from a new one. The caller still owns feedback freshness, a deadline, recovery and a unique instance per concurrent command.",
  },
  build: {
    brief:
      "Build a smaller gauge handshake. Accept a rising request only while idle, keep measuring after the pulse, then hold completion until the next accepted request. Assume confirmed is fresh.",
    steps: [
      {
        title: "Keep command memory",
        decision:
          "Use two persistent outputs and a previous sample. A temporary previous sample would treat a held request as new on every scan.",
        code: `FUNCTION_BLOCK GaugeCommand
VAR_INPUT
    request, confirmed : BOOL;
END_VAR
VAR_OUTPUT
    busy, done : BOOL;
END_VAR
VAR
    previous : BOOL;
END_VAR`,
      },
      {
        title: "Admit one request",
        decision:
          "Consume the edge even while busy. A request that arrives during work is deliberately discarded. This design combines acceptance and start.",
        code: `IF request AND NOT previous AND NOT busy THEN
    busy := TRUE;
    done := FALSE;
END_IF;
previous := request;`,
      },
      {
        title: "Complete independently",
        decision:
          "Sample confirmation after admission on every call. Already-high confirmation can complete immediately. A real device may need a fresh response edge or a transaction identifier.",
        code: `IF busy AND confirmed THEN
    busy := FALSE;
    done := TRUE;
END_IF;
END_FUNCTION_BLOCK`,
      },
    ],
    check:
      "Hold request for four scans. Pulse confirmed only on scan 3. Drop request on 5 and raise it on 6. Which scans have busy set?",
    result:
      "Busy is true on 1, 2 and 6. Done stays true from 3 through 5. Unlike AxoTaskLight this block has no Kicking window, shared cycle count or missed-call diagnostic.",
  },
};

export const task: Guide = {
  purpose:
    "Two operations reuse the same label-print command. A duplicate owner advances it twice, while a disabled station can leave a requester polling work that nobody services. A single failure bit cannot distinguish a wiring error from a printer rejecting a job. AxoTask adds command handling and diagnostics around the inherited execution checks.",
  architecture: {
    contract:
      "AxoTask extends AxoTaskLight and declares IAxoTask and IAxoTaskState. The guide separates Invoke at the requester from Execute at the cyclic owner. The inherited state machine supplies completion, error and recovery. The override adds a messenger and processes command flags.",
    state:
      "_cyclicExecuteIsNotCalled and _multipleExecuteIsCalled carry observations from the base to the override. Command bits are consumed in source order. The messenger tracks a code, category and acknowledgement separately from the work status.",
    rationale:
      "Keeping lifecycle checks in one base reduces drift between command types. Adding diagnostics introduces ordering obligations. Inspect both layers before using a message as evidence of a device failure.",
    flow: [
      { title: "Before delegation", detail: "clear duplicate flag" },
      { title: "Base check", detail: "same cycle → Error" },
      { title: "After delegation", detail: "code 2 · acknowledgement" },
    ],
  },
  walkthrough: [
    {
      source: "diagnoseInvoke",
      title: "Map missing execution to code 1",
      note: "The override first attaches the parent, clears the missed-service flag and calls SUPER.Invoke(). The base may set that flag again. Serve precedes the conditional programming-error message. Invoke returns THIS for state inspection.",
    },
    {
      source: "commands",
      title: "Read simultaneous requests in program order",
      note: "The override evaluates invoke, restore, abort and resume before the base work gate. Disabled restore and abort branches also clear their request bits. A bit being consumed cannot establish that its transition succeeded.",
    },
    {
      source: "disableRestore",
      title: "Inspect the polarity of a setter",
      note: "At this pin SetRemoteRestoreEnabled stores its inDisable parameter directly in _RemoteRestoreDisabled. In the previous excerpt TRUE blocks the restore branch. Check the stored flag before relying on the name.",
    },
    {
      source: "delegate",
      title: "Map duplicate execution to code 2",
      note: "The messenger is serviced, then the duplicate flag is cleared just before the inherited check. Read the base assignment and the derived ActivateOnCondition together. Acknowledging a message does not remove a duplicate call site.",
    },
    {
      source: "pause",
      title: "Trace interruption in the inherited methods",
      note: "Abort moves Busy to Aborted. Resume requires Aborted and an enabled task. The hook and cycle stamp differ for each transition. With both requests present, inspect the state after each in turn.",
    },
    {
      source: "throw",
      title: "Distinguish a process failure",
      note: "The inherited ThrowWhen branch sets Error, logs, invokes error hooks and stamps the cycle. This is a separate path from the duplicate flag. Decide which device feedback warrants a process failure.",
    },
    {
      source: "restore",
      title: "Separate recovery from acknowledgement",
      note: "Restore returns the task to Ready, clears ErrorDetails and calls OnRestore. The device-specific hook must define what to do with a partially processed job. Setting Ready alone cannot prove the device recovered.",
    },
  ],
  usage: {
    setup:
      "In the showcase _myTask is an AxoTask field of an AxoObject. Establish the parent first, issue a request from the process and keep servicing the same instance every context cycle. The upstream example uses parameterless calls after Run. The actual overrides declare inParent. These excerpts preserve the original spelling.",
    examples: [
      {
        source: "taskRequest",
        title: "Issue the request",
        note: "This line comes from the example’s request alternatives. Choose a single request path. A continuously polled Done result needs an invoke gap or an explicit recovery policy before another job.",
      },
      {
        source: "taskBody",
        title: "Own the cyclic work",
        note: "The body counts 100 successful work passes and resets its private count when Done. At a constant 10 ms period, 100 passes correspond to roughly a second of scheduling. A pass count is a poor substitute for a device deadline.",
      },
    ],
    fixtures: [
      {
        source: "testSetup",
        title: "Read the fixture preconditions",
        note: "The test supplies elapsed and calendar time, binds a root and attaches the task. Reproduce those dependencies before attributing an error to the command.",
      },
      {
        source: "duplicateTest",
        title: "Compare message state and code",
        note: "Each test executes twice between one Open and Close. One expects ActiveAcknowledgeRequired and the other expects code 2. A test of HasError alone would miss the diagnostic classification.",
      },
    ],
  },
  evolution: {
    naive:
      "IF printRequest THEN\n    attempts := attempts + 1;\nEND_IF;\nfailed := printerFault;",
    failure:
      "The same request can be counted by two owners. The printer input stays healthy, so the diagnostic hides the scheduling problem.",
    tradeoff:
      "AxoTask records programming errors alongside the ordinary work lifecycle. This gives a maintainer a specific investigation path but requires context services, cyclic calls and a separate policy for retrying the physical job.",
  },
  build: {
    brief:
      "Build a diagnostic wrapper around a print-service visit. Pass the same positive cycle number from the root to every caller. Latch a local fault until a clean reset. The two outputs are workshop diagnostics.",
    steps: [
      {
        title: "Separate the causes",
        decision:
          "Expose independent duplicate and gap latches. Store only the cycle observed by this instance. Cycle zero means no history.",
        code: `FUNCTION_BLOCK PrintVisit
VAR_INPUT
    cycle : ULINT;
    resetFault : BOOL;
END_VAR
VAR_OUTPUT
    duplicate, gap, allowWork : BOOL;
END_VAR
VAR
    last : ULINT;
END_VAR`,
      },
      {
        title: "Check the visit before updating memory",
        decision:
          "Compare against the previous count first. A gap becomes observable only on return. A clean reset must itself be an adjacent visit.",
        code: `IF last > ULINT#0 THEN
    IF cycle = last THEN
        duplicate := TRUE;
    ELSIF cycle > last + ULINT#1 THEN
        gap := TRUE;
    ELSIF resetFault AND (cycle = last + ULINT#1) THEN
        duplicate := FALSE;
        gap := FALSE;
    END_IF;
END_IF;`,
      },
      {
        title: "Gate the job and record the visit",
        decision:
          "Suppress work on reset and while either fault is latched. This cannot undo work already performed by the first caller.",
        code: `allowWork := (cycle > ULINT#0) AND NOT resetFault
    AND NOT duplicate AND NOT gap;
last := cycle;
END_FUNCTION_BLOCK`,
      },
    ],
    check:
      "Supply 18, 18, 20, 21, 22. Raise resetFault only at 21. When can the caller process a job?",
    result:
      "Only the first 18 and 22 permit work. The second 18 latches duplicate, 20 adds gap and 21 clears both. This wrapper checks every visit. AxoTask checks missed execution during request admission and also tracks the command itself.",
  },
};
