// Instructor-authored desk traces. Each answer is conditional on the stated
// inputs and branch in a specific pinned passage. No ST is run for these.
interface Observation {
  question: string;
  expected: number | boolean;
  passage: string;
  line: number;
  statement: string;
  reason: string;
}

export const observations: Record<string, Observation> = {
  "axopen-read-axotoggletask": {
    question:
      "Start off. Three successive enabled, qualified Toggle calls are accepted. Predict State after the last call. Find the inversion.",
    expected: true,
    passage: "Qualify the request",
    line: 144,
    statement: "NOT State",
    reason:
      "Three inversions give on, off, on. A maintained request can repeat this sequence.",
  },
  "axopen-read-axomomentarytask": {
    question:
      "An enabled instance is on. Two consecutive qualified low visits call SwitchOff. How many times does OnStateChanged run? Find the guard inside SwitchOff.",
    expected: 1,
    passage: "Release on change",
    line: 140,
    statement: "IF State THEN",
    reason:
      "Only the first release sees State high. The recurring level hook and the change hook have different lifetimes.",
  },
  "axopen-read-axosequencercontainer": {
    question:
      "The showcase enters Main with _myCounter at 99. Both gates admit work in order. Predict the counter seen at the second comparison. Find the write inside the first action.",
    expected: 0,
    passage: "Read two gates in order",
    line: 17,
    statement: "_myCounter := ULINT#0",
    reason:
      "The entry increment reaches 100. The first action clears the count before advancing. The second action sees the new value.",
  },
  "axopen-read-axomessengerservice": {
    question:
      "Start with three empty slots and a valid index. Two different valid messages queue without an intervening service or index change. How many slots were written at least once? Locate the store.",
    expected: 1,
    passage: "Follow the write index",
    line: 82,
    statement: "_nextMessageIndex] := tmpMsg",
    reason:
      "The second store uses the same slot. A successful return supplies no evidence that the first reference survived.",
  },
  "axopen-read-axologger": {
    question:
      "Carret is 101. One four-argument call is filtered, then one meets MinimumLevel. Predict Carret after both calls. Find the wrap check.",
    expected: 1,
    passage: "Trace the rich overload",
    line: 44,
    statement: "Carret > 100",
    reason:
      "The filtered event leaves the cursor alone. The accepted event wraps to slot zero, writes it and advances once.",
  },
  "axopen-read-ondelaytimer": {
    question:
      "With a valid time service, a high was first sampled at 18 s. Signal is still high at 23 s, with a 5 s preset. Predict output. Find the threshold comparison.",
    expected: true,
    passage: "Compare and publish",
    line: 87,
    statement: ">= TimeDelay",
    reason:
      "The elapsed difference is exactly five seconds. The comparison accepts equality on this visit.",
  },
  "axopen-read-offdelaytimer": {
    question:
      "The first low has already saved a low previous level. A second low arrives 1 s into a 5 s run-on. Predict output. Find the consecutive-low guard.",
    expected: false,
    passage: "Read the early exits",
    line: 64,
    statement: "AND NOT THIS._previousSignalStatus",
    reason:
      "The early return writes false before reaching the clock comparison. This differs from the Runtime Lab model.",
  },
  "axopen-read-pulsetimer": {
    question:
      "A high call saved a high previous level. A low call follows without Restore. Predict the remembered level immediately after the low call. Find the return that bypasses the update.",
    expected: true,
    passage: "Trace an interrupted pulse",
    line: 62,
    statement: "RETURN",
    reason:
      "Pulse goes low, but this exit leaves the previous level high. A following high need not establish a fresh origin.",
  },
  "axopen-read-axodo": {
    question:
      "The stored signal starts high. Only the reset task acts during Run. Predict oSignal for this call. Locate the publication statement.",
    expected: true,
    passage: "Find the publication point",
    line: 70,
    statement: "oSignal := _signal",
    reason:
      "The copy precedes the reset action. Compare the argument with the private state at the end of the visit.",
  },
  "axopen-read-axoai": {
    question:
      "Use raw limits 0 and 1000, range 0 to 100, raw value 500, gain 0 and offset 7. Predict the scaled status. Locate the calibration calculation.",
    expected: 7,
    passage: "Apply calibration last",
    line: 83,
    statement: "_config.Gain + _config.Offset",
    reason:
      "The midpoint gives 50 before calibration. Zero gain leaves only the offset. The gain diagnostic does not prevent this write.",
  },
  "axopen-read-axorecordaccesstool": {
    question:
      "The read completes and is no longer busy before the write branch. Predict the Boolean argument to the write task’s disable call. Find that interlock.",
    expected: false,
    passage: "Inspect the second gate",
    line: 83,
    statement: "SetIsDisabled(ReadRecordTask.IsBusy())",
    reason:
      "This guard uses the updated read state. A false disable request does not by itself prove a write occurred.",
  },
  "axopen-read-axoiocomponent": {
    question:
      "The stored subordinate Good flag was true. Execute admits a query which returns an error. Predict that cached flag after this branch. Locate the subordinate copy guard.",
    expected: true,
    passage: "Compare subordinate health",
    line: 41,
    statement: "GetDiagnosticsReturnCode#NoError",
    reason:
      "A failed query skips the guarded copies. The old flag cannot establish the channel’s present health.",
  },
  "axopen-read-iaxodrive": {
    question:
      "Stored completion is false when AxoMoveAbsolute is called. The adapter reports completion later in Run. Predict the Done argument returned by the earlier call. Locate the copy.",
    expected: false,
    passage: "Identify the snapshot",
    line: 2567,
    statement: "AxoMoveAbsolute_Done",
    reason:
      "The wrapper copies a stored value before invocation. Later feedback cannot revise the already returned sample.",
  },
  "axopen-read-iaxorobotics": {
    question:
      "In the ABB showcase the step runs twice. The first movement call reports busy, the next done. How many MoveNext calls occur? Find the caller’s completion guard.",
    expected: 1,
    passage: "Inspect the consumer",
    line: 84,
    statement: "StartMovements(movementParams).IsDone()",
    reason:
      "The busy visit waits. Only the completed visit restores the task and advances. The copied coordinates alone do not release the step.",
  },
  "axopen-read-iaxovisionsensor": {
    question:
      "In the v24 acknowledgement branch, InspectionStatus.Error is true. Predict the acknowledgement bit written before ThrowWhen. Locate the bit write.",
    expected: true,
    passage: "Read the acknowledgement",
    line: 1447,
    statement: "AcknowledgeInspectionResults := TRUE",
    reason:
      "The bit is set before the error check. Acknowledging a result cannot classify the inspected part.",
  },
  "axopen-read-axosimaticidentcyclic": {
    question:
      "The buffer high index is 7, offset 6 and incoming block length 4. How many bytes are copied before the bounds error? Locate the bounds check.",
    expected: 2,
    passage: "Protect each write",
    line: 602,
    statement: "> Config.DataBufferHighIndex",
    reason:
      "Indices 6 and 7 are valid. The check returns on 8, after two writes. The buffer may be incomplete.",
  },
  "axopen-read-axosmartfunctionkit": {
    question:
      "At progress 301 the input handle is 1000. Predict the handle sent to the device. Locate its wrap rule.",
    expected: 1,
    passage: "Publish a handle",
    line: 553,
    statement: ">WORD#1000",
    reason:
      "Incrementing produces 1001, which wraps to 1. Check that returned handle before interpreting a zero status.",
  },
  "axopen-read-axoremotetask": {
    question:
      "Inside the active branch, HasRemoteException is true and the signatures match. Predict IsInitialized after the equality branch. Locate the explicit write.",
    expected: true,
    passage: "Order exception and completion",
    line: 61,
    statement: "IsInitialized := TRUE",
    reason:
      "The matching signatures set the initialization flag independently of the earlier exception. Inspect task status separately.",
  },
  "axopen-read-axodataexchange": {
    question:
      "An operation is busy on key A when a read of B arrives. Does this call capture B in _EntityId? Find the payload guard.",
    expected: false,
    passage: "Locate the capture guard",
    line: 46,
    statement: "SUPER.IsReady()",
    reason:
      "The busy instance skips payload capture. A second caller can see the existing task with its original fields.",
  },
  "axopen-read-axodatapersistentexchange": {
    question:
      "Startup is complete and the operation stays Ready. A different valid caller waits after the owner’s last visit at 17. Without renewal or rollback, what is the earliest forward count for transfer? Find the strict comparison.",
    expected: 20,
    passage: "Transfer the slot",
    line: 65,
    statement: "ULINT#2) < newCycleCount",
    reason:
      "17 plus 2 equals 19. The new count must exceed 19. The rollback path has separate conditions.",
  },
  "axopen-read-axoinspector": {
    question:
      "Inspection data exists. The count is 4 and the configured allowance is zero. Predict CheckOverInspection. Locate the special-case guard.",
    expected: false,
    passage: "Read the budget guard",
    line: 42,
    statement: "NumberOfAllowedRetries <> UINT#0",
    reason:
      "The nonzero test fails. This predicate alone cannot enforce rejection at zero.",
  },
  "axopen-read-axoinspectortask": {
    question:
      "OnStart receives PassTime 300 ms and FailTime 300 ms. Predict the resulting FailTime in ms. Locate the adjustment.",
    expected: 400,
    passage: "Normalize the timing window",
    line: 72,
    statement: "PassTime + T#100MS",
    reason:
      "Equality triggers the adjustment to pass time plus 100 ms. Later tests sharing this data can observe the modified setting.",
  },
};
