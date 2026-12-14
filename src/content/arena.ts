import { project } from "./ax/project";
import { snapshot, type Run, type Workspace } from "../simulation/ax/workspace";
import { docs, siemens } from "./ax/docs";
import type { Lesson } from "../model";
import type { Variant } from "../simulation/arena";

export interface Investigation extends Lesson {
  level: "Foundation" | "Intermediate" | "Advanced";
  actual: string;
  reference?: string;
  hints: string[];
  hypotheses: string[];
  cause: number;
  changes: Record<Exclude<Variant, "incident">, string>;
  code?: Record<Variant, string>;
}

export const arena: Investigation[] = [
  {
    id: "arena-feed",
    title: "A feeder that stays on",
    level: "Foundation",
    concept:
      "A tray feeder drops out of automatic mode while its photoeye is occupied. Inspect the controller command before blaming the drive.",
    scenario: "Feed is true only with Auto and Tray both high.",
    actual: "The last automatic command persists in manual mode.",
    hypotheses: [
      "Manual mode skips an assignment",
      "The photoeye never goes low",
      "The drive ignores the PLC output",
    ],
    cause: 0,
    hints: [
      "Select the final two samples. Which input changed?",
      "Follow the assignment when Auto is false.",
      "A skipped assignment leaves the previous output image value intact.",
    ],
    explanation:
      "Manual mode bypassed the only write. Assign the command on every scan and include both conditions. Copying Tray alone still starts the feeder in manual mode.",
    changes: {
      repair: "Compute Feed from both conditions every scan",
      alternative: "Move the Tray copy outside the IF",
    },
    code: {
      incident: "IF Auto THEN\n    Feed := Tray;\nEND_IF;",
      alternative: "Feed := Tray;",
      repair: "Feed := Auto AND Tray;",
    },
  },
  {
    id: "arena-order",
    title: "Occupied transfer lane",
    level: "Foundation",
    concept:
      "A diverter should wait for a free destination. A technician observed the command clear inside the program, yet it was true at the output.",
    scenario: "Blocked cancels Send immediately, even during an existing call.",
    actual: "First is false but the final Send value is true.",
    hypotheses: [
      "A held call is a one-shot event",
      "Blocked is sampled after execution",
      "A later assignment overwrites the inhibit",
    ],
    cause: 2,
    hints: [
      "Compare First and Send on the last scan.",
      "Check whether the input image contains Blocked.",
      "Find the last writer to Send.",
    ],
    explanation:
      "First captures a temporary result. The final unconditional copy cancels the override. Evaluate the request first and apply the inhibit last, including on an already active transfer.",
    changes: {
      repair: "Write the request first and apply the override last",
      alternative: "Block new requests while preserving active calls",
    },
    code: {
      incident:
        "Send := Call;\nIF Blocked THEN Send := FALSE; END_IF;\nFirst := Send;\nSend := Call;",
      alternative: "First := Call;\nSend := Call AND (NOT Blocked OR Send);",
      repair:
        "Send := Call;\nFirst := Send;\nIF Blocked THEN Send := FALSE; END_IF;",
    },
  },
  {
    id: "arena-life",
    title: "The missing reject count",
    level: "Foundation",
    concept:
      "A quality station gets one Reject sample per failed item. Its block is called once per scan. NewLot may coincide with a reject.",
    scenario:
      "Divert on the third rejection in the lot. Count a simultaneous reject in the new lot.",
    actual: "The reject count never exceeds one.",
    hypotheses: [
      "A count is initialized on each call",
      "NewLot is constantly asserted",
      "Reject pulses arrive between scans",
    ],
    cause: 0,
    hints: [
      "Step with Reject off after an item.",
      "Check NewLot on the scan where Count drops.",
      "Compare call-local storage with the life of a lot.",
    ],
    explanation:
      "The block explicitly clears its temporary on every call. Accumulate in instance storage, with an explicit lot reset before processing the first item. Merely removing the reset lets lots contaminate one another.",
    changes: {
      alternative: "Keep Count in instance data without a reset",
      repair: "Keep Count per instance and clear on NewLot",
    },
    code: {
      incident:
        "VAR_TEMP Count : DINT; END_VAR\nCount := 0;\nIF Reject THEN Count := Count + 1; END_IF;\nDivert := Count >= 3;",
      alternative:
        "VAR Count : DINT; END_VAR\nIF Reject THEN Count := Count + 1; END_IF;\nDivert := Count >= 3;",
      repair:
        "VAR Count : DINT; END_VAR\nIF NewLot THEN Count := 0; END_IF;\nIF Reject THEN Count := Count + 1; END_IF;\nDivert := Count >= 3;",
    },
  },
  {
    id: "arena-edge",
    title: "Silent label printer",
    level: "Foundation",
    concept:
      "The beam goes high for several scans as each carton crosses a printer. The printer accepts a one-scan request.",
    scenario: "Print once on each low-to-high transition.",
    actual: "The input image changes but Print stays low.",
    hypotheses: [
      "The carton passes between samples",
      "The current sample replaces history too early",
      "Print pulses on both edges",
    ],
    cause: 1,
    hints: [
      "Locate the scan where Beam first rises.",
      "Compare the value read by the test with the previous frame.",
      "Which statement must run after the comparison?",
    ],
    explanation:
      "Both operands described the current scan. Compute the edge against the stored previous sample, then update Last. Passing the beam level through can print duplicates.",
    changes: {
      alternative: "Drive Print from Beam for the entire detection",
      repair: "Delay the Last update until after the comparison",
    },
    code: {
      incident: "Last := Beam;\nPrint := Beam AND NOT Last;",
      alternative: "Print := Beam;\nLast := Beam;",
      repair: "Print := Beam AND NOT Last;\nLast := Beam;",
    },
  },
  {
    id: "arena-ton",
    title: "A shortcut through dwell time",
    level: "Intermediate",
    concept:
      "An inspection fixture requires 30 ms of uninterrupted presence. Called tracks timer invocation. ET is the elapsed time in milliseconds.",
    scenario:
      "Accept clears on departure and every new part waits a full dwell.",
    actual:
      "Accept stays high after removal. A replacement can inherit the previous dwell.",
    hypotheses: [
      "PT is shorter than one scan",
      "A low sensor sample is absent",
      "The timer never processes the low sample",
    ],
    cause: 2,
    hints: [
      "Find the first low sample after Q turns on.",
      "Compare Called with Present during the gap.",
      "Masking Accept can leave the internal timer state unchanged.",
    ],
    explanation:
      "The timer runs only in the true branch. Its state survives a skipped call. Call TON every scan with the real input so a low level resets the instance before a replacement arrives.",
    changes: {
      repair: "Invoke TON every scan with Present as IN",
      alternative: "Gate only Accept with Present",
    },
    code: {
      incident:
        "IF Present THEN\n    Dwell(IN := TRUE, PT := T#30ms);\nEND_IF;\nAccept := Dwell.Q;",
      alternative:
        "IF Present THEN\n    Dwell(IN := TRUE, PT := T#30ms);\nEND_IF;\nAccept := Dwell.Q AND Present;",
      repair: "Dwell(IN := Present, PT := T#30ms);\nAccept := Dwell.Q;",
    },
  },
  {
    id: "arena-instance",
    title: "Two lanes, one extra count",
    level: "Intermediate",
    concept:
      "Two lane photoeyes call rising-edge detectors. Hold one lane high with the other low. LastA and LastB log the samples passed at each call site.",
    scenario: "Each lane generates a hit only on its own rising edge.",
    actual:
      "A stationary carton on A produces a hit every scan when B is empty.",
    hypotheses: [
      "One detector instance sees both streams",
      "The inputs are filtered together",
      "HitA is never assigned false",
    ],
    cause: 0,
    hints: [
      "Hold A high, then toggle only B.",
      "Follow the value each call sees as its previous sample.",
      "Swapping the calls may move the defect to the other lane.",
    ],
    explanation:
      "A single R_TRIG stores one previous level. B overwrites the history A needs on its next call. Use a dedicated instance for each independent signal.",
    changes: {
      alternative: "Run the B detector call before the A call",
      repair: "Give each lane a separate detector instance",
    },
    code: {
      incident:
        "VAR Edge : R_TRIG; END_VAR\nEdge(CLK := A); HitA := Edge.Q;\nEdge(CLK := B); HitB := Edge.Q;",
      alternative:
        "VAR Edge : R_TRIG; END_VAR\nEdge(CLK := B); HitB := Edge.Q;\nEdge(CLK := A); HitA := Edge.Q;",
      repair:
        "VAR EdgeA, EdgeB : R_TRIG; END_VAR\nEdgeA(CLK := A); HitA := EdgeA.Q;\nEdgeB(CLK := B); HitB := EdgeB.Q;",
    },
  },
  {
    id: "arena-shared",
    title: "The disappearing alarm",
    level: "Intermediate",
    concept:
      "Two packing cells share a status beacon. Each owner must acknowledge its own fault. LatchedA and LatchedB show each owner’s storage at scan end.",
    scenario:
      "The beacon stays on until every fault is inactive and acknowledged by its own cell.",
    actual: "Acknowledging B clears an unacknowledged alarm from A.",
    hypotheses: [
      "AckB changes the physical FaultA input",
      "Both stations update one shared latch",
      "Only one cell is scheduled",
    ],
    cause: 1,
    hints: [
      "Pulse FaultA, clear it and step AckB.",
      "Compare both latch readings after just one fault.",
      "Consider which data must be private and which output should be shared.",
    ],
    explanation:
      "One bit cannot carry the ownership of two outstanding alarms. Acknowledgment needs per-cell memory. Combine the two latched results only when computing Beacon.",
    changes: {
      alternative: "Give A the last write to the shared alarm",
      repair: "Latch each fault independently and combine the results",
    },
    code: {
      incident:
        "Alarm := FaultA OR (Alarm AND NOT AckA);\nAlarm := FaultB OR (Alarm AND NOT AckB);\nBeacon := Alarm;",
      alternative:
        "Alarm := FaultB OR (Alarm AND NOT AckB);\nAlarm := FaultA OR (Alarm AND NOT AckA);\nBeacon := Alarm;",
      repair:
        "LatchedA := FaultA OR (LatchedA AND NOT AckA);\nLatchedB := FaultB OR (LatchedB AND NOT AckB);\nBeacon := LatchedA OR LatchedB;",
    },
  },
  {
    id: "arena-state",
    title: "Missing seal phase",
    level: "Advanced",
    concept:
      "A packaging model has three states, idle (0), seal (1) and release (2). The previous cycle’s completion indication can still be high on arrival.",
    scenario:
      "Run at most one transition per scan. Seal for at least one scan before Release.",
    actual:
      "When both inputs are high the station jumps from idle straight to release.",
    hypotheses: [
      "The output decode runs before the transitions",
      "The state resets on every call",
      "Several conditions consume the updated state in one invocation",
    ],
    cause: 2,
    hints: [
      "Inspect the operations in the arrival scan.",
      "Which state does the second IF examine?",
      "Separate selecting a transition from decoding its result.",
    ],
    explanation:
      "Sequential IF statements re-read State after each assignment. A CASE dispatches on the entry state once. The outputs can then use the updated result. Real equipment would also validate the completion feedback independently.",
    changes: {
      repair: "Dispatch one CASE branch on entry state",
      alternative: "Require the box to leave before accepting Sealed",
    },
    code: {
      incident:
        "IF State = 0 AND Box THEN State := 1; END_IF;\nIF State = 1 AND Sealed THEN State := 2; END_IF;\nIF State = 2 AND NOT Box THEN State := 0; END_IF;\nSeal := State = 1; Release := State = 2;",
      alternative:
        "IF State = 0 AND Box THEN State := 1; END_IF;\nIF State = 1 AND Sealed AND NOT Box THEN State := 2; END_IF;\nIF State = 2 AND NOT Box THEN State := 0; END_IF;\nSeal := State = 1; Release := State = 2;",
      repair:
        "CASE State OF\n  0: IF Box THEN State := 1; END_IF;\n  1: IF Sealed THEN State := 2; END_IF;\n  2: IF NOT Box THEN State := 0; END_IF;\nEND_CASE;\nSeal := State = 1; Release := State = 2;",
    },
  },
  {
    id: "arena-priority",
    title: "Late station status",
    level: "Advanced",
    concept:
      "Two tasks release together. The higher-priority task finishes first in this model. A display task reads the status published by the station task.",
    scenario: "Display reflects Ready in the same release on both edges.",
    actual: "The display trails the producer by exactly one release.",
    hypotheses: [
      "The consumer runs before its producer",
      "The task periods differ",
      "The shared bit is reset between releases",
    ],
    cause: 0,
    hints: [
      "Check whether both tasks appear in each trace.",
      "Try a falling edge as well as a rising edge.",
      "Identify the task that must finish before the reader runs.",
    ],
    explanation:
      "The high-priority reader gets the previous publication. Dispatch the producer first for simultaneous releases. Combining old and current levels fixes one edge and delays the other. This model excludes preemption.",
    changes: {
      repair: "Schedule the producer before the display task",
      alternative: "Let the display OR Shared with the fresh input",
    },
    code: {
      incident:
        "// First · display task\nDisplay := Shared;\n// Second · station task\nShared := Ready;",
      alternative:
        "// First · display task\nDisplay := Shared OR Ready;\n// Second · station task\nShared := Ready;",
      repair:
        "// First · station task\nShared := Ready;\n// Second · display task\nDisplay := Shared;",
    },
  },
  {
    id: "arena-handoff",
    title: "Gaps in production reports",
    level: "Advanced",
    concept:
      "A fast task sees one-scan completion pulses. A slow reporter runs after it on scans 1, 5, 9 and so on. Due marks each release. The line guarantees at most one event per reporting interval.",
    scenario:
      "Report each event exactly once at the next eligible release, including a coincident pulse.",
    actual:
      "The fast task sees an event but the production total stays unchanged.",
    hypotheses: [
      "Reports overflows on the first update",
      "The pulse expires before the slow reader runs",
      "The reporter never executes",
    ],
    cause: 1,
    hints: [
      "Compare Pulse and Due in the same column.",
      "Check what survives in Pending on scan 5.",
      "A remembered event needs a defined consumption point.",
    ],
    explanation:
      "Copying the latest level erases a short event. Hold Pending until the reporter consumes it and then clear it. A sticky flag without acknowledgment produces duplicate reports. Multiple events per interval would need a counter or queue.",
    changes: {
      alternative: "Latch every pulse and leave the latch set",
      repair: "Hold each event until the slow task consumes it",
    },
    code: {
      incident:
        "// Fast task\nPending := Pulse;\n// Slow task on release\nIF Pending THEN Reports := Reports + 1; END_IF;",
      alternative:
        "// Fast task\nPending := Pending OR Pulse;\n// Slow task on release\nIF Pending THEN Reports := Reports + 1; END_IF;",
      repair:
        "// Fast task\nPending := Pending OR Pulse;\n// Slow task on release\nIF Pending THEN\n    Reports := Reports + 1;\n    Pending := FALSE;\nEND_IF;",
    },
  },
  {
    id: "arena-catalog",
    reference: siemens + docs.strict,
    title: "A blocked package restore",
    level: "Advanced",
    concept:
      "An AX 2610.2.0 checkout contains a timer reference and a fixed S7 catalog. The package manager stops before compilation. Simulate a restore and inspect the constraint and lock state.",
    scenario:
      "Resolve the catalog-compatible timer, produce a current lock and permit an immutable restore.",
    actual:
      "Normal installation cannot find a compatible version. There is no current lock.",
    hypotheses: [
      "The build target is missing",
      "The timer namespace is not imported",
      "The fixed manifest request conflicts with the catalog pin",
    ],
    cause: 2,
    hints: [
      "Read the last stage of apax install.",
      "Compare the requested version with 11.0.232.",
      "An immutable restore needs a valid lock. It cannot change a requirement.",
    ],
    explanation:
      "The direct timer pin of 11.0.205 cannot intersect the fixed 11.0.232 catalog entry. Applying the catalog with apax install --catalog aligns matching requests and restores the packages. Review and commit the regenerated lock before CI.",
    changes: {
      repair: "Apply the catalog locally, then verify the lock",
      alternative: "Force immutable installation on this checkout",
    },
  },
  {
    id: "arena-config",
    reference: siemens + docs.target,
    title: "The rejected build target",
    level: "Advanced",
    concept:
      "A team moved its PLC application to AX Make 1.2.1 in S7 catalog 2610.2.0. Package installation succeeds but validation rejects the build.",
    scenario:
      "Build an S7 artifact under out/Build/s7/ with the Build configuration.",
    actual:
      "Validation stops before compilation. No software artifact appears.",
    hypotheses: [
      "The compiler lacks a local library",
      "The project carries an unsupported legacy target",
      "The target PLC is offline",
    ],
    cause: 1,
    hints: [
      "Run a restore and compare the build trace again.",
      "Inspect Targets in make.yml.",
      "AX Make supports s7, llvm and wasm. Check whether a legacy manifest key is also allowed.",
    ],
    explanation:
      "AX Make rejects 1500 as a compilation target and rejects a top-level targets key in apax.yml. Put s7 under Targets in make.yml and leave the old key out of the manifest. The build is independent of PLC availability.",
    changes: {
      alternative: "Use s7 but keep the legacy targets key in apax.yml",
      repair: "Use s7 in make.yml and omit top-level manifest targets",
    },
  },
];

export function projectExcerpt(workspace: Workspace) {
  const files = project(workspace);
  const keys =
    workspace.scenario === "conflict" ? ["manifest"] : ["make", "manifest"];
  return keys
    .map((key) => {
      const file = files.find((entry) => entry.id === key)!;
      return "# " + file.path + "\n" + file.text;
    })
    .join("\n\n");
}

// Show the evidence from the AX model without its guided repair instructions.
export function checkpoint(run: Run, index: number) {
  const stage = run.stages[index];
  if (run.blocked && index === run.stages.length - 1) {
    switch (stage.title) {
      case "No overlap":
        return "Strict resolution stopped at the timer library. Compare the manifest request and catalog pin.";
      case "Lock mismatch":
        return "Immutable restore could not read a current apax-lock.json.";
      case "Lab prerequisite":
        return "This checkout has no installed packages.";
      case "Validate":
        return run.workspace.issue === "target"
          ? "AX Make rejected a value under Targets in make.yml. Compilation did not start."
          : "AX Make rejected a top-level key in apax.yml. Compilation did not start.";
    }
  }
  if (stage.title === "Follow edges") {
    const release = snapshot(run.workspace);
    return (
      release.timer +
      " resolves to " +
      release.timerVersion +
      " in this checkout."
    );
  }
  return stage.detail;
}
