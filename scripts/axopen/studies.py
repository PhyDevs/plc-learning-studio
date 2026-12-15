"""Reviewed reading selections. Ranges are inclusive, from the pinned ST files.

The fourth field of a passage selects a related declaration or an indexed
showcase (e) or fixture (t) file. The build checks these against the registry.
"""
studies = {}
notes = {}


def study(name, title, purpose, problem, diagnosis, *passages):
    studies[name] = (title, purpose, problem, diagnosis, passages)


def note(name, first, last, reading):
    notes[name] = (first, last, reading)


study("AxoToggleTask", "Remember a mode",
      "A station needs to retain a selected mode between requests. Separate a change of state from the work performed while that state holds.",
      "A maintained input calls Toggle on every visit. Why does the mode oscillate even when only one station owns it?",
      "Each accepted call inverts State. A recent Run qualifies the caller, it does not debounce the input. Request a target state with SwitchOn or detect the request edge at the owner.",
      (84, 100, "Service the instance", "Run records the context count. It consumes RemoteToggle and dispatches a level hook every visit. Disabling suppresses the remote request without clearing the stored State."),
      (137, 158, "Qualify the request", "The current or prior count qualifies Toggle. Notice the state-change hook and the extra current-cycle hook. Counting SwitchedOn calls as transitions can overcount."),
      (189, 205, "Ask for a target", "SwitchOn only changes an off instance. Its Boolean result describes a change. Read IsSwitchedOn separately when the consumer needs the held state."),
      (88, 99, "Check the caller order", "The fixture puts the request before Run inside Open and Close. Move it after Run on paper and trace the different hook calls.", "t0"))

study("AxoMomentaryTask", "Follow a held request",
      "Separate a maintained command from a latched selection. This is a PLC state abstraction with no guarantee of physical stopping.",
      "A maintenance request goes low while the owner skips Run for a scan. Which piece of code actually releases State?",
      "SwitchOff runs on the next serviced low request. The stored state cannot sample a change during an omitted visit. Explicitly test the release and the disabled path.",
      (84, 100, "Sample a level", "Run clears RemoteSwitchOn if disabled. Both branches service the selected level each visit, unlike the one-shot consumption of RemoteToggle."),
      (137, 145, "Release on change", "The off path tests the service stamp and current state. OnSwitchedOff and OnStateChanged run on the transition, separately from SwitchedOff in Run."),
      (106, 114, "Disable during work", "SetIsDisabled can re-enter Run immediately when State is true. Include that call when counting work in the scan."),
      (143, 148, "Read the counter", "The fixture compares a callback counter across a single visit. Extend the trace with another high sample and a release, keeping level and edge counts separate.", "t0"))

study("AxoSequencerContainer", "Own the sequence body",
      "Put the step instances and their ordered calls behind a single cyclic entry point so two callers cannot accidentally maintain different step lists.",
      "A parent calls the container every cycle. Why might no step action run on the first successful Open?",
      "The inherited coordinator registers calls while configuring. Main can run before any action gate opens. Keep step instances stable and distinguish an open sequence from a permitted action.",
      (3, 14, "Bind and delegate", "Run calls the base first. The protected Main belongs to the derived station and only runs behind Open. A caller that also drives the steps duplicates that ownership."),
      (104, 124, "Trace the inherited guard", "Open delegates to task execution. Idle starts configuration. A later Open moves to Running and selects order one. Compare this with the AxoSequencer simulator.", "AxoSequencer"),
      (12, 26, "Read two gates in order", "The example keeps separate step instances. The first action clears its counter before MoveNext. The following action can observe that write in the same scan.", "e0"),
      (209, 219, "Locate the caller", "Follow the outer Execute into Run. To diagnose a stalled procedure inspect the parent visit, coordinator state and individual step gate in that order.", "e0"))

study("AxoMessengerService", "Separate routing from alarm state",
      "A station shares a service across child devices. Distinguish storing references, serving active messages and changing the policy for new activations.",
      "Two messengers queue before the next Run. Can the caller assume that both occupy distinct slots?",
      "The shown assignment uses the selected index without incrementing it. Run resets the index to the lower bound. Two successful writes can replace the same reference. Inspect slot identities before relying on queue depth.",
      (28, 46, "Service caller-owned slots", "The service retains an array reference, reads both bounds and calls Serve with each non-null entry’s Sender. The local count describes visited entries."),
      (63, 83, "Follow the write index", "Null references and invalid length return early. After the bounds check, the cast and assignment are followed by TRUE. There is no search for a free slot in this branch."),
      (86, 110, "Separate service policy", "Suspension and downstream category are stored independently. An operator acknowledgement belongs to the messenger. Neither setting clears an existing process condition."),
      (32, 46, "Install the service", "The context example injects MsgSvc alongside the logger. Injection alone does not populate the array used by QueueMessage.", "e0"))

study("AxoLogger", "Read a bounded event history",
      "A fault investigation needs the sender and event code as well as a message. Trace which calls produce records and what can be lost when the buffer wraps.",
      "A repeated low-priority message disappears, then a later fault seems to inherit a sender. Which two checks distinguish filtering from slot reuse?",
      "Compare the level against MinimumLevel before looking at Carret. In the four-argument overload a null sender skips the identity write. A reused slot can retain its prior identity.",
      (10, 25, "Locate storage", "The buffer spans indices zero through 100. Carret is a write position shared across calls. It cannot serve as a lifetime count of events."),
      (43, 58, "Trace the rich overload", "Filtering precedes the wrap check. Watch the conditional sender write, the dequeue flag and the increment. A full buffer can be overwritten."),
      (74, 82, "Contrast the short overload", "The shorter call explicitly zeros Sender and MessageCode. Compare the same slot after each overload before trusting provenance."),
      (18, 29, "Compare logger instances", "The showcase changes the logger installed in the context and changes its threshold. Identify which instance receives each call before comparing histories.", "e0"))

study("OnDelayTimer", "Qualify a sustained signal",
      "A clamp confirmation needs a continuous dwell. Trace the elapsed-time service supplied by the context and the edge memory owned by the timer.",
      "The input first samples high at 31 s. The next visit is at 36 s with a 5 s preset. Does skipping intermediate calls prevent expiry?",
      "The elapsed difference reaches the inclusive threshold at 36 s. An intervening low that was never sampled is invisible. The software observation alone cannot establish uninterrupted physical contact.",
      (55, 70, "Acquire a time origin", "The context and RTM guards precede timing. A sampled rise captures Elapsed. Counting scans or substituting a wall-clock timestamp would change the contract."),
      (75, 90, "Compare and publish", "A sampled fall restores the timer and returns early. Otherwise the inclusive comparison updates output, elapsedTime and history on this invocation."),
      (77, 86, "Control time in the fixture", "The fixture changes the mock clock explicitly between two calls. Add observations just below and exactly at the preset to distinguish a strict comparison.", "t1"),
      (50, 53, "Follow the parent overload", "The showcase passes THIS and a two-second delay. Find the overload that forwards the parent’s context before applying the fixture reasoning.", "e0"))

study("OffDelayTimer", "Challenge a delayed release",
      "A run-on delay is meant to bridge a falling input. Inspect the particular implementation before transferring expectations from the Runtime Lab TOF.",
      "Use a five-second preset. Sample high, then low at 9 s and low again at 10 s. What happens on the second low visit?",
      "The fall records a low previous value. The next low returns FALSE before the counting branch. The fixture jumps straight to 14 s and misses the premature drop. This is a source-derived edge case to reproduce in a real test environment.",
      (64, 80, "Read the early exits", "Consecutive low samples take the first return. A rising sample restores state and sets output immediately. Track the previous signal before each test."),
      (84, 97, "Record the falling visit", "The falling call starts timing and writes the new low to history. Follow control from the top on the next call instead of continuing at the counting block."),
      (82, 92, "Find the missing observation", "The fixture observes the fall and a later false result. Insert a call at 10 s on paper. This probes a different branch from simply waiting five seconds.", "t0"),
      (55, 57, "Check cyclic usage", "The showcase calls the off-delay with a three-second preset. Draw three successive low visits at one scan intervals and compare their results with the intended run-on.", "e0"))

study("PulseTimer", "Inspect pulse rearming",
      "Trace the difference between a pulse timed while the input is high and an independently held pulse. An early return changes how the next trigger is recognized.",
      "The output has expired. After one low visit the input rises again. Will that call capture a fresh start time?",
      "The low branch forces output false and returns before updating the remembered high. A subsequent high can still use the old origin. Restore explicitly clears the remembered level. This reading applies to the pinned source.",
      (58, 68, "Trace an interrupted pulse", "A low sample ends the visible output immediately. It copies the old difference to elapsedTime. Mark which fields remain untouched on this return."),
      (72, 78, "Locate the boundary", "The comparison is strictly less than PulseLenght, with the upstream spelling. Equality already gives FALSE. The previous signal is written here only on the continuing path."),
      (86, 89, "Separate reset from low", "Restore clears the previous level, time difference and start. Inspect the next high invocation to see how that differs from one low call."),
      (45, 60, "Extend the fixture", "The mock moves through the high window. Add a low and a second high beyond the original deadline, then repeat with Restore between requests.", "t0"))

study("AxoDo", "Publish a buffered command",
      "A digital output can expose two different values within a call. Separate the stored command, the assigned output argument and the physical channel.",
      "A set task executes during Run with the previous signal false. Which value reaches oSignal on this call?",
      "The assignment to oSignal precedes the task actions. The task changes internal state afterwards. A later Run can publish that new command. A direct Set before Run follows a different order.",
      (64, 70, "Find the publication point", "The child tasks bind to the device and the messenger is served. At the assignment, capture the value of the private signal."),
      (72, 89, "Apply ordered writes", "Set is evaluated before Reset. Track both the task completion and the private write. Neither path repeats the earlier copy to the output argument."),
      (152, 156, "Read the showcase order", "Here Set follows Run. Move Set ahead of Run on paper and compare the argument value observed by the caller.", "e0"),
      (24, 27, "Check the assertion target", "The test observes IsTrue. Add a separate check on the output variable before and after the next Run to detect a publication delay.", "t0"))

study("AxoAi", "Scale a measured value",
      "Read an industrial input as a pipeline of raw span, engineering range and calibration. Trace diagnostics independently from the published measurement.",
      "Compare a zero raw span with zero gain. Does raising an error prevent a new scaled status in both cases?",
      "A zero raw span returns early and can leave the prior status visible. Zero gain activates a diagnostic but continues, so the offset can become the scaled result. Consumers need a validity policy in addition to the value.",
      (63, 76, "Guard the denominator", "Run samples the signal and derives the spans. Follow the return in the first error branch and compare it with the gain check."),
      (78, 93, "Apply calibration last", "Normalization precedes scaling and offset. Error 3 depends on calibration settings. The status assignment still occurs after this check."),
      (166, 175, "Calculate a midpoint", "Use the example’s 0 to 27648 counts and 0 to 100 engineering units. A raw 13824 maps to 50 at the given gain and offset. Repeat after changing only the offset.", "e0"))

study("AxoRecordAccessTool", "Arbitrate record access",
      "An acyclic device record spans multiple PLC visits. Inspect task ownership, the shared data buffer and the distinction between valid data and a finished write.",
      "Both requests are pending. Which status determines whether the write task can execute on this visit?",
      "The write disable check observes the read task after its branch. A still-busy read blocks writing. A read completed earlier in the visit may already have released it. Inspect the ordered state changes before assuming one request per scan.",
      (58, 73, "Service a read", "The read checks write ownership first. Valid data toggles the change flag before completion. Error is a separate test. The requested read bound here is 255."),
      (74, 93, "Inspect the second gate", "The inactive path still calls the underlying block with FALSE. The write uses length and shares status. A later assignment can replace an earlier diagnostic."),
      (105, 109, "Trace recovery", "Restore zeroes status and restores both child tasks. No explicit clearing of the data bytes appears in this method. Do not equate reset with new data."),
      (22, 32, "Locate the cyclic owner", "The example optionally activates manual control, then calls Run before UseInSequencer. The actual record service and hardware response remain outside this browser.", "e0"))


study("AxoIoComponent", "Separate device and subordinate health",
      "A machine module can be reachable while a subordinate channel has a fault. Follow two diagnostic tasks that share an address and keep separate state.",
      "A caller services the component every cycle and expects both detail records to be fresh. Which conditions actually authorize a copy?",
      "The owner binds both children. Each child checks its own Execute result and the diagnostic return code. Check completion and errors separately before using a cached detail field.",
      (8, 16, "Find the two owners", "The parent contains two distinct task instances. Their service stamps and results can differ even with the same hardware identifier."),
      (23, 35, "Follow the cyclic fan-out", "The null-parent return precedes binding. The same hwID is forwarded to both children after the parent Run."),
      (38, 48, "Inspect component health", "The first task queries hardware through GetDiagnostics. A successful return permits individual component-state fields to be copied.", "AxoHardwareDiagnostics"),
      (38, 49, "Compare subordinate health", "The sibling exposes the subordinate state and I/O flags. A caller that reads only the first record can miss this distinction. Hardware results cannot be inferred here.", "AxoHardwareSubDiagnostics"),
      (28, 33, "Read the integration point", "Trace the hardware identifier from the caller. Treat the showcase binding as project-specific.", "e0"))

study("IAxoDrive", "Separate task state from axis feedback",
      "Distinguish three boundaries in a cyclic move request. The public interface returns a task, a wrapper copies adapter outputs and a cyclic call samples fresh feedback.",
      "The caller reads Done before the drive runs. Can that result already reflect feedback delivered later in the same scan?",
      "The wrapper copies stored values before invoking the task. The later MC call may update completion. Compare the returned argument with the task state after Run in the AxoDrive simulation.",
      (49, 66, "Read both result channels", "AxoMoveAbsolute returns IAxoTaskState and exposes outputs including Busy, Active and CommandAborted. The interface says nothing about when an adapter refreshes them."),
      (2560, 2575, "Identify the snapshot", "The abstract drive stores command parameters, copies previous feedback to output arguments and invokes its task. Trace the order before diagnosing a stale value.", "AxoDrive"),
      (1385, 1399, "Cross the adapter boundary", "The direction and movement conditions feed SetIsDisabled. Execute is evaluated as an argument to MC_MoveAbsolute. This is the point where a concrete adapter is required.", "AxoDrive"),
      (1408, 1417, "Consume feedback", "Inside the busy branch the task processes completion, then error and abort. Inspect the specific vendor override for actual status production. No physical response follows from this interface.", "AxoDrive"))

study("IAxoRobotics", "Decouple station and robot commands",
      "A station coordinates a sequence using common task states. Trace what the shared interface promises and where each controller introduces its own feedback.",
      "A movement request returns a task object. Can the caller treat the copied movement parameters as evidence that the robot arrived?",
      "The adapters copy the request before invoking the task. Those parameters identify the requested work. The caller must separately inspect the task and the adapter’s feedback logic. No physical arrival can be established here.",
      (3, 19, "Define the station contract", "The movement method takes a VAR_IN_OUT parameter and returns IAxoTaskState. Separate stopping movements from stopping the program. These calls give no safety assurance."),
      (1725, 1732, "Trace the ABB wrapper", "The method copies inData into Status.CurrentMovementParameters before invoking the child task. A call can update the copy before the command succeeds.", "AxoIrc5"),
      (1873, 1880, "Compare the KUKA wrapper", "The wrapper has the same two operations. Trace the separate Run implementation before inferring that the two controllers acknowledge work identically.", "AxoKrc4"),
      (82, 88, "Inspect the consumer", "The showcase checks IsDone, restores the task and advances the sequence. Trace a busy return and identify the statements that must wait.", "AxoIrc5:e0"))

study("IAxoVisionSensor", "Separate trigger and inspection result",
      "A trigger request and an accepted part are different events. Follow the common contract through a versioned In-Sight implementation and its diagnostic fixture.",
      "A step advances after Trigger().IsDone(). Which part of the call proves the inspected part passed?",
      "The return describes task completion. The example alone cannot establish product quality. Check the matching job, result payload and application criteria before using a part disposition.",
      (3, 8, "Inspect the return type", "Clear, trigger and both ChangeJob overloads return task state. Keep numeric job selection and string selection distinct."),
      (2417, 2419, "Enter the versioned task", "The v24 Trigger wrapper invokes a task. It does not synchronously read a camera. Follow that instance through the cyclic body.", "v_24_0_0.AxoInsight"),
      (1445, 1450, "Read the acknowledgement", "The acquisition trigger is lowered and results acknowledged. ThrowWhen evaluates the inspection error before DoneWhen. Compare this with the busy guard in AxoTaskLight.", "v_24_0_0.AxoInsight"),
      (78, 83, "Trace the caller", "The example checks task completion. Mark where a station would also need a decision about the measured result.", "v_24_0_0.AxoInsight:e0"),
      (51, 54, "Limit the inference", "The v24 fixture checks the null-parent diagnostic. A guard assertion supplies no evidence about live image acquisition.", "v_24_0_0.AxoInsight:t0"))

study("AxoSimaticIdentCyclic", "Assemble an identification result",
      "A reader can transfer one identifier over several input blocks. Follow ownership of the destination buffer through copy, continuation and cleanup.",
      "A shorter UID follows a long one. When can trailing bytes still belong to the old tag?",
      "Copying the first block replaces only a prefix. Cleanup follows the final block. A bounds fault returns before that cleanup. Inspect transaction state and diagnostics before consuming the buffer.",
      (601, 609, "Protect each write", "The write index adds the offset. Exceeding DataBufferHighIndex reports 1301 and returns. Earlier bytes can already have been copied."),
      (610, 618, "Choose continuation", "The offset advances by BLOCKLENGTH. BLOCK selects the path that remembers NDR and returns to progress 301. Otherwise the task enters the cleanup path."),
      (627, 646, "Observe the final buffer", "The remaining bytes are zeroed. Completion and timeout checks appear in the same cyclic body. Track the final task state as well as the data."),
      (81, 87, "Read the step gate", "The RF260R example checks ReadUID().IsDone() in a sequencer step. Interleave a second block on paper and keep the step waiting for completion.", "e0"))

study("AxoSmartFunctionKit", "Correlate a process command",
      "A press controller exchanges requests and responses over repeated visits. Trace how the PLC associates a response with the request it issued.",
      "Inputs.Status is zero but the returned handle is from an earlier request. Does the command complete?",
      "Progress 302 requires a matching handle before considering status. A mismatch leaves the command waiting. Matching success can finish the command, while separate result and curve tasks still have their own lifecycles.",
      (724, 737, "Capture parameters", "A null reference takes the programming-error branch. A valid reference is copied before invoking RunCommandTask. Inspect repeated requests for changes to that copy."),
      (540, 557, "Publish a handle", "RequestPossible gates progress. The output handle is derived from the input handle and wraps to one above 1000. Track the two directions separately."),
      (566, 584, "Accept a response", "A matching handle exposes either an error or the path to DoneWhen. Observe the timeout guards below. Command completion cannot certify the quality of the operation."),
      (743, 751, "Separate acquisition", "GetResults and ExportCurve invoke their own tasks. Identify the point where the caller must explicitly request additional data."),
      (69, 75, "Inspect the calling step", "The example passes REF(Request) and observes IsDone. Change only the returned handle in a paper trace and predict whether the step advances.", "e0"))

study("AxoRemoteTask", "Match an asynchronous completion",
      "The PLC must distinguish a reply for the current operation from an old completion. Follow the signature handshake without modeling any external service.",
      "A new invocation starts at context count 71 while DoneSignature is still 62. Why does IsInitialized alone fail to establish completion?",
      "The equality test compares the signature of this start with the recorded completion. Initialization and invocation counts provide different evidence. Matching signatures still require a busy task for DoneWhen to finish it.",
      (41, 54, "Open the busy branch", "The base Execute determines whether work is active. Distinguish the private initialization guard from the public IsInitialized used for the warning."),
      (56, 66, "Order exception and completion", "ThrowWhen runs before DoneWhen. The equality check outside the busy branch can set initialization independently of successful work. A separate diagnostic reports the exception."),
      (70, 73, "Trace recovery", "Restore delegates to the parent and clears the exception flag. Do not infer a new response or a durable result from that reset."),
      (108, 116, "Find the start stamp", "The fixture observes the signature around Invoke and Execute. Record the count at each statement before considering an acknowledgement.", "t0"))

study("AxoDataExchange", "Share a single operation task",
      "A station creates and reads records keyed by identifier. Trace the PLC-side ownership of operation, identifier and state across multiple requests.",
      "A read for B arrives while a create for A is busy. Does each method queue its own command?",
      "Both methods delegate to the same Operation. The child captures request fields only while ready. A second call during Busy can observe the existing operation. Serialize requests in the station and retain the accepted key.",
      (18, 25, "Service the operation", "The parent Run calls Execute on a shared child. Without this cyclic service a chain of request calls cannot make progress."),
      (31, 47, "Compare entry points", "Create and Read pass different operation selectors to the same instance. Each returns a state interface, so inspect its ownership."),
      (39, 54, "Locate the capture guard", "A different key or operation restores a completed task. Ready gates the new payload. A busy call cannot rewrite it here.", "AxoDataCrudTask"),
      (73, 87, "Check simultaneous requests", "The showcase uses independent IF branches. Trace two true flags during one visit. A robust caller needs to know which operation owns a reported Done.", "e0"))

study("AxoDataPersistentExchange", "Protect startup and ownership",
      "A station must finish its initial read before accepting a new operation. Follow the identity and context counters that arbitrate callers.",
      "The last caller ran at count 40. Another valid caller arrives at 42 with the operation Ready and startup complete. Will that gap release ownership?",
      "The normal forward comparison is strict. 40 + 2 is not less than 42. With no intervening renewal, 43 satisfies it. A counter rollback has a separate recovery branch.",
      (95, 106, "Finish initialization", "The initial ReadAll is gated by task initialization and a nonzero identity. A completed ReadAll sets the flag that permits later requests."),
      (44, 56, "Identify the caller", "Zero identity returns immediately. The same identity renews its stamp. Trace an uninitialized child before diagnosing a storage failure."),
      (57, 70, "Transfer the slot", "A different owner must find Ready or Done and satisfy the counter conditions. The accepted path restores Operation. This is a local scheduling rule, with no storage durability guarantee."),
      (138, 143, "Interpret the return", "InvokeRead reports IsBusy when it reaches the invocation. FALSE can result from an earlier guard. Use the initial-read and ownership observations to distinguish these causes."),
      (97, 101, "Reconstruct the fixture", "The test supplies a clock and assigns a caller identity during setup. Remove the identity on paper and identify the early return.", "t0"))

study("AxoInspector", "Route a failed inspection",
      "Separate the inspection outcome from what a station does next. Trace how a retry budget, a coordinator and the result interact.",
      "A failed check has NumberOfAllowedRetries equal to zero. Does CheckOverInspection immediately reject it?",
      "The nonzero guard prevents this predicate from declaring the budget exhausted at zero. A station still needs an explicit failure route. Inspect the coordinator and step references as well as the count.",
      (38, 43, "Read the budget guard", "The comparison requires attached inspection data. At a positive limit equality already satisfies the threshold."),
      (52, 60, "Observe the forced failure", "The over-inspection branch services the task and writes Failed inside its execution gate. Track both task state and inspection result."),
      (105, 118, "Route through the coordinator", "A missing coordinator returns. A failed result with a retry step requests that step and restores the inspector task. The alternative path advances and restores the inspector."),
      (56, 58, "Identify per-station state", "The showcase supplies different data references to the digital, analogue and data inspectors. Sharing that storage would also share mutable retry history.", "e0"))

study("AxoInspectorTask", "Resolve competing verdicts",
      "A completed inspection task can carry a failed, excluded or bypassed result. Track how two timer outputs and the inspection data determine the verdict.",
      "Pass and fail timer outputs are both true on completion. What happens to an ordinary result, and how does exclusion change the answer?",
      "OnDone starts from Failed and requires pass without fail. Exclusion is evaluated afterwards and can replace that result. A bypass follows its own earlier return.",
      (66, 78, "Normalize the timing window", "OnStart changes the referenced data. A zero FailTime gets a default. A fail window no greater than PassTime becomes PassTime plus 100 ms. Both timers are restored."),
      (90, 102, "Count the completion", "The retry count increments before the bypass check. The early return skips the timestamp and subsequent verdict logic. Track this when reconciling counts."),
      (105, 114, "Apply precedence", "The pass condition excludes simultaneous failure. The later exclusion write takes precedence. The done flag is a separate observation from the result."),
      (45, 52, "Find the pulse lifetime", "Execute clears the flag before delegating. A late observer can miss it. Compare the stored inspection result with the one-visit notification."))


# Short readings point to the particular decision that distinguishes a
# contract, reusable helper or vendor implementation from its neighbours.
note("IAxoObject", 2, 8, "An object can expose identity, context and parent separately. When investigating an unattached child compare the two context getters in the concrete AxoObject before trusting the reference.")
note("IAxoContext", 6, 14, "The owner supplies both a cycle number and replaceable services. Use the count for a missed visit, the RTC for an event timestamp and the runtime clock for a duration.")
note("IAxoTask", 2, 10, "Separate the owner's cyclic Execute from a requester’s Invoke. DoneWhen and ThrowWhen need process evidence. Receiving a state handle alone leaves the outcome open.")
note("IAxoTaskState", 2, 7, "A consumer can observe completion, work, abort and error without owning Execute. Check abort separately when a sequence waits on IsDone.")
note("eAxoTaskState", 3, 11, "Kicking separates acceptance from Busy. Error has value 10, so an arithmetic increment of the status would skip the actual transition rules.")
note("AxoTaskStateSatisfied", 18, 32, "Satisfy writes a status and returns the same instance. Only the longer overload shown writes ErrorDetails. Read the status before interpreting an older detail string.")
note("IAxoSequencer", 2, 15, "Stepping mode and task state answer different questions. A busy coordinator can still require a step command before an action runs.")
note("IAxoCoordinator", 2, 10, "The caller can move to the next registered order or request a particular step. Neither call rewinds ST statements already evaluated this visit.")
note("IAxoStep", 2, 9, "Registration order, call continuity and activity are separate observations. A disabled step can still have a consecutive call history.")
note("IAxoComponent", 2, 2, "This contract joins object ownership and manual control. Follow both parents for inherited methods. A device must supply its own policy for actuating a command.")
note("IAxoManuallyControllable", 2, 4, "Activation is a command and eligibility is a query. Reading the query alone does not call the manual hook.")
note("IAxoMessenger", 2, 3, "This marker lets a service accept a messenger through a common type. Inspect the concrete cast in QueueMessage before assuming every implementation supports the same storage.")
note("IAxoMessagingServices", 3, 17, "Compare queue acceptance with global suspension. Existing alarm state belongs to the individual messenger, so releasing suspension alone cannot acknowledge it.")
note("IAxoMessageProperties", 2, 5, "Configure acknowledgement policy independently of the physical condition. Test a falling condition while acknowledgement is still outstanding.")
note("eAxoMessageCategory", 7, 45, "Trace category comparisons in Serve. Warning is the lower threshold used for parent aggregation. An active lower category can therefore be absent from the count.")
note("AxoStepTimedOutMessenger", 549, 560, "The specialized messenger holds a reference to an observed step. Its activation overload is internal. Look for its owner inside the sequencer when diagnosing a timeout.")
note("IAxoRtm", 2, 3, "Elapsed returns an interval. Supply a controlled elapsed-time service in timing tests so repeated calls alone cannot stand in for time passing.")
note("IAxoRtc", 2, 3, "NowUTC supplies a calendar timestamp for diagnostic records. Changing a mock RTC alone does not advance timers that query IAxoRtm.")
note("Rtc", 4, 16, "NowUTC reads system time. SetUTC is an additional method on this concrete service. A timestamp observed through IAxoRtc supplies no evidence of clock accuracy.")
note("Rtm", 5, 11, "Elapsed calls a timer with a long preset and returns elapsedTime. Inspect that finite preset before assuming this implementation is a perpetual counter.")
note("AxoBlinker", 74, 83, "A discontinuity in the expected context count resets the phase and services both timers low. Skipping the call can restart the visual pattern.")
note("AxoCRC_8", 35, 48, "The one-byte accumulator indexes a table by XOR with the converted serialized byte. To investigate a mismatch, compare the serialized text and loop bounds before the polynomial.")
note("AxoCRC_16", 35, 49, "Each byte selects a table entry using the accumulator’s high byte. The shift is left by eight. Do not select a fieldbus CRC by width alone.")
note("AxoCRC_32", 35, 49, "Trace the shift by 24 used for indexing and the final assignment of crc. The function returns its accumulator directly. Compare final inversion conventions before interchanging checksum routines.")
note("AxoBytesToDint", 14, 18, "Little endian starts the shifted chain at byte 3 and big endian at byte 0. Check the high byte before interpreting the signed DINT result.")
note("AxoBytesToInt", 4, 15, "The function declares DINT while each branch converts the assembled word through TO_INT. Inspect a high-bit-set value before treating the result as an unsigned register.")
note("AxoStringBuilder", 24, 43, "Clear resets the work string. Append concatenates and returns THIS. Clear at the start of a new diagnostic record or cyclic calls can retain previous content.")
note("AxoComponent_Status", 6, 15, "Action and Error occupy separate text-list objects. A progress code and a diagnostic code can coexist. Record both before restoring a device.")
note("AxoHardwareDiagnostics", 38, 48, "The hardware query is guarded by the inherited task. A successful return permits the component-state copy. Compare MaintenanceRequired and Error before collapsing the state into a single lamp.")
note("AxoHardwareSubDiagnostics", 38, 49, "This sibling reads subordinate I/O conditions including Disabled and NotAccessible. A single module-level status cannot reconstruct those flags.")
note("AxoHwDiag", 97, 118, "The first checks require a parent and a zero lower bound. An upper minus lower index of one or less takes error 702. A list with only two entries fails this guard.")
note("AxoDi", 62, 76, "The input is copied before both task predicates run. Compare IsTrue on this visit with an action that read the instance before Run.")
note("AxoAo", 86, 103, "The required value is limited before dividing by the engineering span and applying calibration. Check RealHigh against RealLow independently of the raw span.")
note("AxoBacklitButton", 35, 42, "Button and Led run as separate children of THIS. The composition shown does not automatically echo a press to the lamp. Find the station’s feedback policy.")
note("AxoSignalTower", 53, 57, "Each color and the horn publish via separate output children. A station that needs mutually exclusive indications must decide priority before these calls.")
note("AxoRotaryIndexingTable", 105, 118, "Counts below two and above 32 take distinct diagnostic returns. A zero offset is instead changed to one. Compare the effective configuration with the supplied values.")
note("IAxoAxisReference", 3, 3, "The common marker declares no motion operations. Follow the adapter’s checked cast before assuming an arbitrary reference will supply device-specific status.")
note("Axo_Power", 41, 57, "The two directional toggle children receive the parent’s switched-on state as their disable argument. Trace their stored states before equating EnablePositive with accepted direction.")
note("AxoCmmtAs", 2309, 2319, "The Festo absolute-move override reports 1490 for an incompatible reference. The following velocity and acceleration checks are conditioned on Execute. Distinguish binding faults from request faults.")
note("AxoIndraDrive", 1912, 1927, "The Rexroth override checks access and examines the Execute edge. It captures ContinuousUpdate and a cyclic call number on the rising path. A held request follows a different branch.")
note("AxoCtrlxDriveXsc", 2652, 2659, "StartTriggered records the motion task identity. A separate rising Execute condition with idle state advances the axis cycle by two. Keep this adapter counter distinct from the PLC context count.")
note("AxoReadWritePROFIdriveParameter", 77, 90, "Hardware ID zero returns error 16#1010. The delay output and the Enable edge offer separate paths to StartRW. Trace both before diagnosing repeated parameter access.")
note("AxoRoboticsMovementsParams", 9, 25, "The command carries action, tool, work object and point numbers alongside coordinates. A matching position alone cannot identify the requested operation.")
note("AxoRobot_Status", 5, 10, "CurrentMovementParameters extends generic action and error status. In the IRC5 wrapper these fields are copied at request time. They cannot establish measured position.")
note("CalculateDistance", 23, 37, "XY excludes Z, whereas XYZ includes all three translational components. Neither branch checks orientation. Choose the projection that matches the station’s measurement question.")
note("CoordinatesAreNearlyEqual", 18, 23, "Six component checks are combined with AND. Rotation has separate tolerances. Inspect the scalar comparison before interpreting EpsilonX as an absolute length.")
note("IsNearlyEqual", 23, 33, "Negative epsilon returns early. The zero-coordinate branch checks an absolute difference, while the general branch divides by the sum of magnitudes. Trace both sides of zero.")
note("AxoIrc5", 443, 453, "In the ABB start-at-main path PpMoved clears the command, then progress 301 completes this task. A completed pointer change alone says nothing about movement completion.")
note("AxoOmnicore", 491, 502, "The OmniCore PpMoved branch also clears ActionNo and advances the power sequence to 303. Compare this with the IRC5 progress numbers before interpreting a trace.")
note("AxoKrc4", 459, 475, "KRC4 clears StartAtMain on PpMoved and finishes at power progress 301. Inspect both the error timer and the overall task timeout after that branch.")
note("AxoKrc5", 493, 511, "The KRC5 request combines the inverse PpMoved feedback with a blinker. A low request sample alone cannot prove completion. Follow power progress and the duration guard.")
note("AxoCr800", 427, 437, "This implementation waits for ProgramReset, clears its request and uses power progress 305 for completion. An ABB pointer feedback trace cannot be reused here.")
note("AxoUrCb3", 1596, 1608, "The UR program-running input releases Start and leads into the completion branch. Compare program-running feedback with the separate movement task before interpreting Done.")
note("IAxoCodeReader", 3, 8, "Read exposes a byte array indexed from 0 to 245 and returns task state. Separate storage capacity from valid payload length when integrating an adapter.")
note("AxoDataman", 784, 789, "A zero length or a result longer than ResultDataSize throws a read error. The commented code comparison is inactive. Inspect the configured bound before trusting the payload.")
note("v_6_0_0_0.AxoInsight", 968, 979, "In this older namespace trigger progress 319 acknowledges results and tests InspectionStatus.Error before DoneWhen. Use the namespace in the declaration, which differs from its folder name.")
note("v_24_0_0.AxoInsight", 1439, 1450, "In v24, progress 319 drops acquisition trigger and buffering before acknowledging results. Check the v24 null-parent fixture separately from this device-dependent branch.")
note("AxoVisionPro", 1164, 1174, "The camera-reset sequence clears an output and InitiateJobLoad before completing at 302. A completed reset supplies no inspection result. Follow ReadResults separately.")
note("AxoVisionProNet", 169, 185, "Trigger, InspectionResult and SetRecipe invoke distinct task instances. A station that consumes results immediately after the trigger request can observe a previous inspection.")
note("Axo_IV3", 6345, 6355, "The program-change failure bit and timeout checks follow the nominal completion branch. Inspect the final task state at the end of the visit.")
note("Axo_SR_750", 1490, 1499, "A cleared ReadComplete releases ReadCompleteClear before progress 392 finishes. Look for a missing falling response when the result is present but the task remains busy.")
note("Axo_SR_1000", 1463, 1471, "ReadComplete clears the request. ReadFailure still distinguishes the exception path from progress 390. A completion bit alone cannot qualify a barcode.")
note("AxoEA3600", 525, 530, "With fragmentation disabled the reader copies Inputs.Length to BarcodeLength and advances to 308. Follow the alternate path for fragmented data. Template-named methods have no lesson or validated device semantics.")
note("Axo_BIS_M_4XX_045", 460, 469, "The final read processing finds the configured rest character and conditionally takes a prefix. Compare the raw tag bytes with the resulting string before diagnosing truncation.")
note("AxoIOLink_RF200Device", 307, 310, "A failed antenna request can put ReadTagTask into error before data transfer. Compare this diagnostic with the later read-tag error from the same task.")
note("AxoIOLinkET200SP_Balluff_IO", 104, 120, "The initialization path rejects a null owner and zero hardware ID separately, then resolves the slot. Separate configuration faults from a later device response.")
note("Axo_IdentDevice", 309, 320, "The device checks the underlying profile error before using its Done output to advance. Inspect the profile state as well as the wrapper’s progress.")
note("AxoCmPtp", 182, 192, "A rising hardware-check result invokes the port configuration task automatically. Check this first-cycle path before assigning responsibility for a request to the station.")
note("AxoCVIC_II", 757, 770, "The selected program must match the input echo. The timeout uses a strict greater-than test. Program confirmation precedes the separate tightening command.")
note("Axo_CS351_compact", 1754, 1763, "The Disable path advances when EnableAck is low. A commanded output change and its acknowledgement can occur on different visits.")
note("Axo_IQ_SeriesWelder", 843, 851, "The setup-change request waits for the selected setup to match the running setup. This confirms selection only. Process completion and weld quality are separate concerns.")
note("AxoComprehensiveResult", 82, 86, "AddFailure appends to existing text with a separator. Compare the accumulated history with the separate overall verdict and clear the record at the correct product boundary.")
note("AxoProberWithCounterBase", 10, 15, "The counter advances inside Execute. Reaching or exceeding RequredNumberOfCycles calls DoneWhen. A skipped probe visit contributes no count.")
note("AxoProberWithCompletedCondition", 39, 43, "An active visit delegates completion to Test(). A condition that never becomes true leaves this branch without completion. Give a test harness an independent observation limit.")
note("AxoDataEntity", 13, 25, "SetId stores a string on the instance and GetId returns it. This identity is separate from the numeric identity used to arbitrate persistent callers.")
note("AxoDataLocalExchange", 8, 24, "The class exposes a task and operation but leaves Create and Read abstract. The indexed fixture provides concrete in-memory behavior. Read it before inferring any storage semantics.")
note("AxoDataFragmentExchange", 64, 77, "Existence and create-or-update share Operation with different selectors. Inspect the returned state before taking the existence flag as evidence for this identifier.")


note("IAxoLogger", 16, 28, "The log interface inherits the configuration contract. Check which overload carries sender identity and an event code when two devices report the same text.")
note("IAxoLoggerConfig", 68, 77, "SetMinimumLevel returns a configuration interface. A shared context logger can change the visibility of messages from several child devices at once.")
note("IAxo_Power", 10, 22, "Read positive and negative permission independently. These four queries report directional state without exposing motion feedback.")
note("IAxisReference", 4, 5, "This marker belongs to the drive package. Compare its qualified name with IAxoAxisReference in the abstractions package before following a vendor cast.")
note("AxoIOLink_Device", 155, 166, "The first-call branch requires an Execute edge and STATUS_NO_CALL. It clears the diagnostics snapshot while entering Busy. Capture a prior fault before issuing another request.")
note("AxoIOLink_RF200", 215, 224, "The RF200 layer samples request settings when the lower device is idle. Check that gate before interpreting a changed polling period as active.")
note("AxoIOLink_RF200_ReadTag", 181, 195, "The idle edge captures address and length, resets the copy offset and clears the destination. A zeroed buffer during Busy is not a tag result.")
note("AxoIOLink_RF200_SwitchAntenna", 142, 151, "The Execute edge enters Busy and chooses the on or off state from antennaState. Follow completion separately from this selection.")
note("AxoIOLink_RF200_WriteTag", 172, 182, "An accepted edge stores address and length and resets both transfer offsets. Inspect the busy guard before expecting a new address to apply.")
note("Axo_IdentProfile", 160, 179, "The state machine checks connection, transmit, receive and command references separately. A missing buffer can prevent a transaction before any reader response.")
note("AxoAlert", 41, 54, "Show checks initialization and uses the parent’s open count to detect duplicate visits. Distinguish an unavailable task from a repeated call in the same visit.")
note("IAxoAlertFormat", 3, 16, "Title, message and display time belong to one formatting chain. Setting text provides no evidence that the underlying alert task ran.")
note("AxoBoolArray", 8, 18, "The change flag toggles. Two toggles before DataHasChanged can cancel, so this signal cannot count individual transitions.")
note("AxoByteArray", 9, 19, "DataHasChanged updates its comparison copy on read. Two consumers observing the same instance in order can see different results for the same buffer.")
note("IAxoSequencerAnalytics", 13, 31, "The sequencer can restart, update and save observations separately. Look for each call site when a trace contains step samples but no final record.")
note("AxoDialog", 58, 68, "A second Show at the same context count sets NoAnswer. Track call ownership before interpreting a missing answer as a new decision.")
note("AxoDialogBase", 20, 35, "The null-context restore path sets Ready and calls the hook directly. The hook raises a close signal. Separate task recovery from an answer.")
note("IAxoDialogAnswer", 2, 5, "Answer is the observation boundary. Compare the returned enum with NoAnswer before branching the station sequence.")
note("IAxoDialogFormat", 3, 13, "Caption, response choices and text describe one pending request. Follow the answer contract separately when deciding how the PLC proceeds.")
note("AdamAxoObject", 8, 14, "The parent override returns the null object. Stop a parent traversal at an invalid object rather than expecting an unassigned reference.")
note("MockAxoContext", 28, 35, "Open and Close increment independent counters. A fixture can hold the open count constant across several calls to reproduce duplicate service.")
note("MockAxoObject", 9, 14, "The test-only initializer exposes direct context binding. It allows service injection without demonstrating production parent initialization.")
note("MockAxoRtc", 15, 23, "A fixture can set the calendar clock used by NowUTC. Set an explicit non-epoch time when testing messenger validity.")
note("MockAxoRtm", 15, 23, "Elapsed and SetElapsed share a stored interval. Advance it between calls to test the exact timer threshold independently of context counts.")
note("IAxoMomentaryTask", 16, 21, "The two state queries let a consumer observe a held command without owning the switching logic. Inspect Run to understand release.")
note("IAxoTaskInt", 16, 19, "This internal interface exposes the disable flag. Treat the declaration as evidence of internal coordination, with no public application contract implied.")
note("IAxoToggleTask", 6, 16, "Toggle changes a selection relative to the prior state. Prefer the explicit target methods when a caller retries a request whose outcome is unknown.")
note("_NULL_CONTEXT", 26, 32, "The invalid context returns identity and count zero while still supplying a clock object. Check validity before using zero as a startup observation.")
note("IAxoNullObject", 52, 52, "This specialized contract inherits the parent object API. Inspect the null implementation before using the result of a parent lookup.")
note("_NULL_OBJECT", 62, 70, "Identity is zero and both context getters return the fallback context. A dereferenceable value can still represent an unattached device.")
note("_NULL_RTC", 108, 114, "The fallback clock returns the epoch sentinel. The messenger checks that value to detect invalid timing infrastructure.")
note("_NULL_LOGGER", 122, 138, "Both Log bodies discard the arguments. A successful call can therefore leave no event record when injection is missing.")
note("_NULL_RTM", 153, 159, "Elapsed returns an unadvanced local interval. A timer using this fallback has no advancing time source to reach a positive preset.")
note("IAxoNullMessagingServices", 164, 164, "The specialized service inherits the messaging API. Inspect the fallback QueueMessage result before assuming a reference was stored.")
note("_NULL_MESSENGER_SERVICE", 172, 186, "QueueMessage returns FALSE even though suspension has its own mutable state. A successful policy change cannot establish queue availability.")
note("AxoDataCrudTask", 39, 54, "A change of key or operation restores a Done task. Payload capture is gated by Ready. Watch the stored identifier when a second caller arrives during Busy.")
note("AxoDataCrudTaskEntityExistsSatisfied", 14, 17, "Exist reads and then clears the stored result. Cache one observation for downstream consumers or a second call can turn a positive result into a negative one.")
note("AxoDataExchangeBase", 8, 9, "This interface inherits object ownership. Compare it with IAxoDataExchange before expecting identifier-based operations on the reference.")
note("AxoDataPersistentCurdTask", 25, 32, "The persistent variant writes both request fields before the base Invoke. The outer caller arbitration therefore matters even when the current task is busy.")
note("IAxoDataCrudTaskEntityExistState", 2, 4, "Exist exposes a Boolean alongside task state. Check completion first and inspect the implementation for a destructive read.")
note("IAxoDataEntity", 3, 8, "SetId and GetId exchange a string identifier. Track it separately from the context identity of the caller performing the exchange.")
note("IAxoDataExchange", 8, 23, "Create, Read and Update all return task state. The contract does not promise a separate task or queue for each operation.")
note("AxoInspectorDialog", 66, 81, "The inspector skips duplicate visits and restores after a count gap. Compare omission with a deliberate one-cycle pause before diagnosing lost state.")
note("IAxoComprehensiveResult", 5, 11, "Overall verdict, failure text and error codes are separate reads. Preserve them together when capturing a product record.")
note("IInspector", 5, 12, "Busy and the common inspection data serve different consumers. Follow the coordinator reference before interpreting a completed check as permission to advance.")
note("IOnFail", 5, 17, "A continuation, a retry step and an operator decision require different control paths. Identify which path owns movement to the next sequence step.")
note("IAxoStringBuilder", 17, 24, "The typed Append overloads return the builder contract. Start a fresh chain with Clear to prevent two cyclic records sharing a prefix.")

note("AxoMotionJogTask", 5, 17, "The momentary transition hooks set opposite StartMotion and StopMotion flags. The assignments are state changes, with no automatic one-scan pulse reset here. Trace the consumer before interpreting a held flag as a fresh request.")
