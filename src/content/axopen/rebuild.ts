// Each exercise isolates one design decision. All three implementations
// share the same interface and independently specified scan expectations.
export type Revision = 0 | 1 | 2;
interface Scenario {
  component: string;
  goal: string;
  inputs: string[];
  output: string;
  variables: string;
  versions: [string, string, string];
  guidance: [string, string, string];
  // Each pair describes one complete invocation, with all unlisted inputs low.
  cases: [string, [string[], boolean][]][];
}

export const exercises: Scenario[] = [
  {
    component: "AxoObject",
    goal: "Route a report to the first successfully attached station, even if a different parent is offered later.",
    inputs: ["OfferA", "ValidParent", "Report"],
    output: "ViaA",
    variables: "Bound, OwnsA : BOOL;",
    versions: [
      "ViaA := OfferA AND Report;",
      `IF NOT Bound THEN
    OwnsA := OfferA;
    Bound := TRUE;
END_IF;
ViaA := OwnsA AND Report;`,
      `IF ValidParent AND NOT Bound THEN
    OwnsA := OfferA;
    Bound := TRUE;
END_IF;
ViaA := Bound AND OwnsA AND Report;`,
    ],
    guidance: [
      "Change the offered parent on the second call. Reading the current input reroutes an already attached reporter.",
      "Remember the parent. Now try an invalid first call. The binding is consumed before a real parent is available.",
      "Separate validation from the one-time commit. A failed attachment leaves the instance available to retry. OfferA represents a reference choice in this reduced model.",
    ],
    cases: [
      ["A_Attach", [[["OfferA", "ValidParent", "Report"], true]]],
      [
        "B_KeepOwner",
        [
          [["OfferA", "ValidParent"], false],
          [["ValidParent", "Report"], true],
        ],
      ],
      [
        "C_Retry",
        [
          [[], false],
          [["OfferA", "ValidParent", "Report"], true],
          [["ValidParent", "Report"], true],
        ],
      ],
    ],
  },
  {
    component: "AxoContext",
    goal: "Report an omitted child call only on the next visit, excluding startup. One block call represents one context cycle.",
    inputs: ["Visit"],
    output: "Missed",
    variables: "Opened, LastVisit : ULINT;\nSeen : BOOL;",
    versions: [
      "Missed := NOT Visit;",
      `IF Visit THEN Seen := TRUE; END_IF;
Missed := Seen AND NOT Visit;`,
      `Opened := Opened + ULINT#1;
Missed := Visit AND (LastVisit > ULINT#0)
    AND (Opened > LastVisit + ULINT#1);
IF Visit THEN LastVisit := Opened; END_IF;`,
    ],
    guidance: [
      "A disabled inspection branch before its first visit has no history. A low level alone reports a fictitious omission.",
      "Track whether the child has ever run. The alarm still appears during the skipped cycle, when the child cannot observe it.",
      "Move counting to the unconditional owner and save the last child visit. Detect the discontinuity when the child returns. A skipped parent remains invisible here.",
    ],
    cases: [
      [
        "A_EveryScan",
        [
          [["Visit"], false],
          [["Visit"], false],
        ],
      ],
      [
        "B_LateStart",
        [
          [[], false],
          [["Visit"], false],
        ],
      ],
      [
        "C_Reentry",
        [
          [["Visit"], false],
          [[], false],
          [["Visit"], true],
          [["Visit"], false],
        ],
      ],
    ],
  },
  {
    component: "AxoTaskLight",
    goal: "Turn a request into sustained work. A held request must not restart a completed measurement.",
    inputs: ["Request", "Confirmed"],
    output: "Working",
    variables: "Previous : BOOL;",
    versions: [
      "Working := Request AND NOT Confirmed;",
      `IF Request THEN Working := TRUE; END_IF;
IF Confirmed THEN Working := FALSE; END_IF;`,
      `IF Request AND NOT Previous THEN Working := TRUE; END_IF;
Previous := Request;
IF Confirmed THEN Working := FALSE; END_IF;`,
    ],
    guidance: [
      "Release the pulse before feedback. The job disappears with its caller.",
      "Store work in the instance until feedback. A continuous request still restarts the job one call after confirmation.",
      "Require a new edge. This miniature handshake illustrates rearming. The full model uses context counts and a Kicking window.",
    ],
    cases: [
      ["A_Start", [[["Request"], true]]],
      [
        "B_Pulse",
        [
          [["Request"], true],
          [[], true],
          [["Confirmed"], false],
        ],
      ],
      [
        "C_Held",
        [
          [["Request"], true],
          [["Request", "Confirmed"], false],
          [["Request"], false],
          [[], false],
          [["Request"], true],
        ],
      ],
    ],
  },
  {
    component: "AxoTask",
    goal: "Keep a duplicate-owner diagnostic visible through the next healthy scan until explicitly reset.",
    inputs: ["CallA", "CallB", "ResetFault"],
    output: "Trip",
    variables: "",
    versions: [
      "Trip := NOT (CallA OR CallB);",
      "Trip := CallA AND CallB;",
      `IF CallA AND CallB THEN
    Trip := TRUE;
ELSIF ResetFault THEN
    Trip := FALSE;
END_IF;`,
    ],
    guidance: [
      "Checking only for missing service reports a healthy printer even when two callers issue work in one root pass.",
      "Detect overlapping owners. Inspect the following clean visit. A transient flag loses the diagnostic before maintenance can read it.",
      "Latch the trip and prioritize live duplication over a reset. The original task uses execution stamps and a separate messenger to generalize this check.",
    ],
    cases: [
      [
        "A_OneOwner",
        [
          [["CallA"], false],
          [["CallB"], false],
        ],
      ],
      ["B_Overlap", [[["CallA", "CallB"], true]]],
      [
        "C_Latch",
        [
          [["CallA", "CallB"], true],
          [["CallA"], true],
          [["ResetFault"], false],
        ],
      ],
    ],
  },
  {
    component: "AxoSequencer",
    goal: "Gate the recording action behind a preparation visit. Ignore acquired data before registration.",
    inputs: ["StartPulse", "Acquired"],
    output: "RecordVisit",
    variables: "Prepared : BOOL;",
    versions: [
      "RecordVisit := Acquired;",
      `IF StartPulse THEN Prepared := TRUE; END_IF;
RecordVisit := Prepared AND Acquired;`,
      `RecordVisit := Prepared AND Acquired;
IF StartPulse THEN Prepared := TRUE; END_IF;`,
    ],
    guidance: [
      "A stale acquired bit can start recording without an accepted sequence.",
      "Introduce the preparation latch. With feedback already high the next statement consumes the new latch during preparation.",
      "Read the prior state before committing preparation. This models the first configuration boundary only. Later forward transitions can still share a scan.",
    ],
    cases: [
      [
        "A_InOrder",
        [
          [["StartPulse"], false],
          [["Acquired"], true],
        ],
      ],
      ["B_BeforeStart", [[["Acquired"], false]]],
      [
        "C_Configure",
        [
          [["StartPulse", "Acquired"], false],
          [["Acquired"], true],
        ],
      ],
    ],
  },
  {
    component: "AxoStep",
    goal: "Pulse on entry to enabled work. Do not initialize a sample buffer on every busy visit.",
    inputs: ["Selected", "Enabled"],
    output: "Entered",
    variables: "Previous, Active : BOOL;",
    versions: [
      "Entered := Selected;",
      `Entered := Selected AND NOT Previous;
Previous := Selected;`,
      `Active := Selected AND Enabled;
Entered := Active AND NOT Previous;
Previous := Active;`,
    ],
    guidance: [
      "Hold selection for two calls. Clearing the buffer on a level discards the first reading.",
      "Store selection history. Selection alone can change while the operation is disabled.",
      "Take the edge after qualifying the action. This local detector assumes regular visits. The actual coordinator also checks order and call continuity.",
    ],
    cases: [
      ["A_First", [[["Selected", "Enabled"], true]]],
      [
        "B_Held",
        [
          [["Selected", "Enabled"], true],
          [["Selected", "Enabled"], false],
        ],
      ],
      [
        "C_Disabled",
        [
          [["Selected"], false],
          [["Selected", "Enabled"], true],
        ],
      ],
    ],
  },
  {
    component: "AxoComponent",
    goal: "Keep a manual selection eligible for the current and previous visit. Give the device’s reset policy priority.",
    inputs: ["Renew", "ResetMode"],
    output: "Eligible",
    variables: "Previous : BOOL;",
    versions: [
      "Eligible := Renew;",
      `Eligible := Renew OR Previous;
Previous := Renew;`,
      `Eligible := (Renew OR Previous) AND NOT ResetMode;
Previous := Renew AND NOT ResetMode;`,
    ],
    guidance: [
      "Consider a renewal issued after the device’s process call. Sampling only the present request loses its effect next cycle.",
      "Remember a renewal for one additional call. Try a simultaneous reset. The cached request leaks into the following scan.",
      "Clear both present eligibility and memory. This explicit reset policy belongs to the practice device. The base class uses a context stamp and abstract hooks.",
    ],
    cases: [
      ["A_Renew", [[["Renew"], true]]],
      [
        "B_Expiry",
        [
          [["Renew"], true],
          [[], true],
          [[], false],
        ],
      ],
      [
        "C_Reset",
        [
          [["Renew", "ResetMode"], false],
          [[], false],
        ],
      ],
    ],
  },
  {
    component: "AxoMessenger",
    goal: "Keep acknowledgement pending after recovery without rearming a live condition that was already acknowledged.",
    inputs: ["Fault", "Ack"],
    output: "Pending",
    variables: "Previous : BOOL;",
    versions: [
      "Pending := Fault;",
      `IF Fault THEN Pending := TRUE; END_IF;
IF Ack THEN Pending := FALSE; END_IF;`,
      `IF Fault AND NOT Previous THEN
    Pending := TRUE;
ELSIF Ack THEN
    Pending := FALSE;
END_IF;
Previous := Fault;`,
    ],
    guidance: [
      "A brief condition recovers before the event is reviewed. Mirroring the condition loses the event.",
      "Latch the event until acknowledgement. Holding the fault high rearms this latch on every visit.",
      "Arm on the rise and remember the condition independently. The exercise gives a simultaneous new rise priority. The live model also handles message aging and Serve order.",
    ],
    cases: [
      ["A_Alarm", [[["Fault"], true]]],
      [
        "B_Fall",
        [
          [["Fault"], true],
          [[], true],
          [["Ack"], false],
        ],
      ],
      [
        "C_AckActive",
        [
          [["Fault"], true],
          [["Fault", "Ack"], false],
          [["Fault"], false],
          [[], false],
          [["Fault"], true],
        ],
      ],
    ],
  },
  {
    component: "AxoCylinder",
    goal: "Separate a persistent extension request, a temporary output mask and a stop that cancels the request.",
    inputs: ["Extend", "StopPulse", "Mask"],
    output: "ExtendOutput",
    variables: "Demand : BOOL;",
    versions: [
      "ExtendOutput := Extend AND NOT StopPulse;",
      `IF Extend THEN Demand := TRUE; END_IF;
IF StopPulse THEN Demand := FALSE; END_IF;
ExtendOutput := Demand;`,
      `IF Extend THEN Demand := TRUE; END_IF;
IF StopPulse THEN Demand := FALSE; END_IF;
ExtendOutput := Demand AND NOT Mask;`,
    ],
    guidance: [
      "A one-scan pulse cannot maintain a logical valve demand for the travel interval.",
      "Remember demand until Stop. Check the mask case. An output pause must be possible without discarding the command.",
      "Gate publication separately. Releasing the mask resumes a pending demand. This exercise covers only outward travel before arrival and has no physical actuator.",
    ],
    cases: [
      ["A_Request", [[["Extend"], true]]],
      [
        "B_Stop",
        [
          [["Extend"], true],
          [[], true],
          [["StopPulse"], false],
          [[], false],
        ],
      ],
      [
        "C_Mask",
        [
          [["Extend"], true],
          [["Mask"], false],
          [[], true],
        ],
      ],
    ],
  },
  {
    component: "AxoDrive",
    goal: "Hold an abstract motion command until terminal feedback and publish Execute before processing that feedback.",
    inputs: ["Request", "DoneFeedback", "ErrorFeedback"],
    output: "ExecutePin",
    variables: "Busy : BOOL;",
    versions: [
      "ExecutePin := Request;",
      `IF Request THEN Busy := TRUE; END_IF;
ExecutePin := Busy;
IF DoneFeedback THEN Busy := FALSE; END_IF;`,
      `IF Request THEN Busy := TRUE; END_IF;
ExecutePin := Busy;
IF DoneFeedback OR ErrorFeedback THEN Busy := FALSE; END_IF;`,
    ],
    guidance: [
      "A short request drops Execute while the adapter still owes a result.",
      "Keep Busy across calls, then release on Done. Inject an error without Done. The command keeps executing indefinitely.",
      "Consume either terminal result after publishing the gate. The original task distinguishes error, completion and abort and requires recovery. This block isolates only gate timing.",
    ],
    cases: [
      ["A_Request", [[["Request"], true]]],
      [
        "B_Done",
        [
          [["Request"], true],
          [["DoneFeedback"], true],
          [[], false],
        ],
      ],
      [
        "C_Error",
        [
          [["Request"], true],
          [["ErrorFeedback"], true],
          [[], false],
        ],
      ],
    ],
  },
];
