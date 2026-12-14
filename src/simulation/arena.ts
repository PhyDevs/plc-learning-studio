import type { Program, Inputs, Values, Command } from "./runtime";
import { runExample } from "./runtime";
import { idleTimer, tickTimer } from "./timer";
import { detectEdges, exchangeStatus } from "./scan";

export type Variant = "incident" | "alternative" | "repair";
export interface Check {
  name: string;
  passed: boolean;
  details: string;
}
interface Probe {
  name: string;
  commands: Command[];
  expected: Values;
}
interface Incident {
  program: (variant: Variant) => Program;
  signals: string[];
  probes: Probe[];
}

// Every probe boots a fresh controller. Its inputs are changes, so omitted
// field signals retain their previous levels, just as in the runtime lab.
function probe(
  name: string,
  changes: Inputs[],
  expected: Values,
  duration = 10,
): Probe {
  return {
    name,
    commands: changes.map((changes) => ({ duration, changes })),
    expected,
  };
}
export const incidents: Record<string, Incident> = {
  "arena-feed": {
    program: (v) => ({
      inputs: { Auto: true, Tray: false },
      initial: { Feed: false },
      outputs: ["Feed"],
      execute({ inputs: { Auto, Tray }, previous }) {
        let Feed = Boolean(previous.values.Feed);
        let step = "No write";
        if (v === "repair") {
          Feed = Auto && Tray;
          step = "Assign both conditions";
        } else if (v === "alternative" || Auto) {
          Feed = Tray;
          step = "Copy sensor";
        }
        return { values: { Feed }, steps: [step, "Feed = " + Feed] };
      },
    }),
    signals: ["Auto", "Tray", "Feed"],
    probes: [
      probe(
        "Leave auto with a tray",
        [{}, { Tray: true }, {}, { Auto: false }],
        { Feed: false },
      ),
      probe("Manual arrival", [{ Auto: false }, { Tray: true }], {
        Feed: false,
      }),
      probe("Normal arrival", [{ Tray: true }], { Feed: true }),
      probe("Clear sensor in auto", [{ Tray: true }, { Tray: false }], {
        Feed: false,
      }),
    ],
  },
  "arena-order": {
    program: (v) => ({
      inputs: { Call: false, Blocked: false },
      initial: { First: false, Send: false },
      outputs: ["Send"],
      execute({ inputs: { Call, Blocked }, previous }) {
        if (v === "alternative") {
          const Send = Call && (!Blocked || Boolean(previous.values.Send));
          return {
            values: { First: Call, Send },
            steps: ["First = " + Call, "Send = " + Send],
          };
        }
        let Send = Call;
        const steps = ["Send = " + Send];
        function inhibit() {
          if (Blocked) {
            Send = false;
            steps.push("Send = false");
          }
        }
        if (v === "incident") inhibit();
        const First = Send;
        steps.push("First = " + First);
        if (v === "incident") {
          Send = Call;
          steps.push("Send = " + Send);
        } else inhibit();
        return { values: { First, Send }, steps };
      },
    }),
    signals: ["Call", "Blocked", "First", "Send"],
    probes: [
      probe("Occupied destination", [{}, { Call: true }, { Blocked: true }], {
        Send: false,
      }),
      probe("No call while occupied", [{ Blocked: true }], { Send: false }),
      probe(
        "Release while called",
        [{ Blocked: true, Call: true }, { Blocked: false }],
        { Send: true },
      ),
    ],
  },
  "arena-life": {
    program: (v) => ({
      inputs: { Reject: false, NewLot: false },
      initial: { Count: 0, Divert: false },
      outputs: ["Divert"],
      execute({ inputs: { Reject, NewLot }, previous }) {
        const clear = v === "incident" || (v === "repair" && NewLot);
        const Count =
          (clear ? 0 : Number(previous.values.Count)) + Number(Reject);
        return {
          values: { Count, Divert: Count >= 3 },
          steps: [
            clear ? "Initialize Count" : "Keep Count",
            "Count = " + Count,
          ],
        };
      },
    }),
    signals: ["Reject", "NewLot", "Count", "Divert"],
    probes: [
      probe(
        "Third rejected item",
        [
          { Reject: true },
          { Reject: false },
          { Reject: true },
          { Reject: false },
          { Reject: true },
        ],
        { Count: 3, Divert: true },
      ),
      probe(
        "First item of next lot",
        [{ Reject: true }, { Reject: false }, { Reject: true, NewLot: true }],
        { Count: 1, Divert: false },
      ),
      probe("Quiet scans", [{ Reject: true }, { Reject: false }, {}], {
        Count: 1,
      }),
    ],
  },
  "arena-edge": {
    program: (v) => ({
      inputs: { Beam: false },
      initial: { Last: false, Print: false },
      outputs: ["Print"],
      execute({ inputs: { Beam }, previous }) {
        const last = v === "incident" ? Beam : Boolean(previous.values.Last);
        const Print =
          v === "alternative" ? Beam : detectEdges(last, Beam).rising;
        const store = "Last = " + Beam;
        const evaluate =
          v === "alternative" ? "Copy Beam" : "Compare with " + last;
        const write = "Print = " + Print;
        return {
          values: { Last: Beam, Print },
          steps:
            v === "incident"
              ? [store, evaluate, write]
              : [evaluate, write, store],
        };
      },
    }),
    signals: ["Beam", "Print", "Last"],
    probes: [
      probe("Leading edge", [{}, { Beam: true }], { Print: true }),
      probe("Held carton", [{ Beam: true }, {}], { Print: false }),
      probe("New carton", [{ Beam: true }, { Beam: false }, { Beam: true }], {
        Print: true,
      }),
      probe("Trailing edge", [{ Beam: true }, { Beam: false }], {
        Print: false,
      }),
    ],
  },
  "arena-ton": {
    program: (v) => ({
      inputs: { Present: false },
      initial: { Called: false, ET: 0, Q: false, Accept: false },
      outputs: ["Accept"],
      execute({ inputs: { Present }, previous, at }) {
        const Called = v === "repair" || Present;
        const old = previous.timer ?? idleTimer;
        const timer = Called ? tickTimer("TON", old, Present, at, 30) : old;
        const Accept = timer.q && (v !== "alternative" || Present);
        return {
          timer,
          values: { Called, ET: timer.et, Q: timer.q, Accept },
          steps: [Called ? "Call TON" : "Skip TON", "ET = " + timer.et + " ms"],
        };
      },
    }),
    signals: ["Present", "Called", "ET", "Q", "Accept"],
    probes: [
      probe(
        "Part leaves",
        [{ Present: true }, {}, {}, {}, { Present: false }],
        { Accept: false },
      ),
      probe(
        "Replacement needs its own dwell",
        [{ Present: true }, {}, {}, {}, { Present: false }, { Present: true }],
        { Accept: false, ET: 0 },
      ),
      probe("Just below preset", [{ Present: true }, {}, {}], {
        Accept: false,
        ET: 20,
      }),
      probe(
        "At preset",
        [{ Present: true }, {}, {}],
        { Accept: true, ET: 30 },
        15,
      ),
    ],
  },
  "arena-instance": {
    program: (v) => ({
      inputs: { A: false, B: false },
      initial: { LastA: false, LastB: false, HitA: false, HitB: false },
      outputs: ["HitA", "HitB"],
      execute({ inputs: { A, B }, previous: { values: m } }) {
        const shared = v !== "repair";
        const reverse = v === "alternative";
        const a = shared ? (reverse ? B : Boolean(m.LastB)) : Boolean(m.LastA);
        const b = shared ? (reverse ? Boolean(m.LastA) : A) : Boolean(m.LastB);
        const HitA = detectEdges(a, A).rising,
          HitB = detectEdges(b, B).rising;
        return {
          values: { LastA: A, LastB: B, HitA, HitB },
          steps: reverse
            ? ["B saw " + b, "A saw " + a]
            : ["A saw " + a, "B saw " + b],
        };
      },
    }),
    signals: ["A", "B", "HitA", "HitB"],
    probes: [
      probe("A held, B idle", [{ A: true }, {}, {}], {
        HitA: false,
        HitB: false,
      }),
      probe("B held, A idle", [{ B: true }, {}, {}], {
        HitA: false,
        HitB: false,
      }),
      probe("Simultaneous arrivals", [{}, { A: true, B: true }], {
        HitA: true,
        HitB: true,
      }),
      probe("B joins A", [{ A: true }, { B: true }], {
        HitA: false,
        HitB: true,
      }),
    ],
  },
  "arena-shared": {
    program: (v) => ({
      inputs: { FaultA: false, FaultB: false, AckA: false, AckB: false },
      initial: { LatchedA: false, LatchedB: false, Beacon: false },
      outputs: ["Beacon"],
      execute({ inputs: i, previous: { values: m } }) {
        let LatchedA = i.FaultA || (Boolean(m.LatchedA) && !i.AckA);
        let LatchedB = i.FaultB || (Boolean(m.LatchedB) && !i.AckB);
        if (v === "incident") LatchedB = i.FaultB || (LatchedA && !i.AckB);
        if (v === "alternative") LatchedA = i.FaultA || (LatchedB && !i.AckA);
        const Beacon =
          v === "incident"
            ? LatchedB
            : v === "alternative"
              ? LatchedA
              : LatchedA || LatchedB;
        const writes = ["A writes " + LatchedA, "B writes " + LatchedB];
        if (v === "alternative") writes.reverse();
        // A shared flag has one value at scan end, visible to both callers.
        if (v !== "repair") {
          LatchedA = Beacon;
          LatchedB = Beacon;
        }
        return {
          values: { LatchedA, LatchedB, Beacon },
          steps: [...writes, "Beacon = " + Beacon],
        };
      },
    }),
    signals: ["FaultA", "FaultB", "AckA", "AckB", "Beacon"],
    probes: [
      probe(
        "B acknowledges while A waits",
        [{ FaultA: true }, { FaultA: false }, { AckB: true }],
        { Beacon: true },
      ),
      probe(
        "A acknowledges while B waits",
        [{ FaultB: true }, { FaultB: false }, { AckA: true }],
        { Beacon: true },
      ),
      probe(
        "Both owners clear",
        [
          { FaultA: true, FaultB: true },
          { FaultA: false, FaultB: false, AckB: true },
          { AckA: true },
        ],
        { Beacon: false },
      ),
      probe(
        "Active fault dominates",
        [{ FaultA: true, AckA: true, AckB: true }],
        { Beacon: true },
      ),
    ],
  },
  "arena-state": {
    program: (v) => ({
      inputs: { Box: false, Sealed: false },
      initial: { State: 0, Seal: false, Release: false },
      outputs: ["Seal", "Release"],
      execute({ inputs: { Box, Sealed }, previous }) {
        const before = Number(previous.values.State);
        let State = before;
        const steps = ["Enter " + before];
        if (State === 0 && Box) {
          State = 1;
          steps.push("Start seal");
        }
        if (
          (v === "repair" ? before : State) === 1 &&
          Sealed &&
          (v !== "alternative" || !Box)
        ) {
          State = 2;
          steps.push("Release");
        }
        if ((v === "repair" ? before : State) === 2 && !Box) {
          State = 0;
          steps.push("Idle");
        }
        return {
          values: { State, Seal: State === 1, Release: State === 2 },
          steps,
        };
      },
    }),
    signals: ["Box", "Sealed", "State", "Seal", "Release"],
    probes: [
      probe("Feedback high at arrival", [{}, { Box: true, Sealed: true }], {
        State: 1,
        Seal: true,
        Release: false,
      }),
      probe("Feedback on following scan", [{ Box: true }, { Sealed: true }], {
        State: 2,
        Release: true,
      }),
      probe(
        "Empty station",
        [{ Box: true }, { Sealed: true }, { Box: false }],
        { State: 0 },
      ),
    ],
  },
  "arena-priority": {
    program: (v) => ({
      inputs: { Ready: false },
      initial: { Shared: false, Display: false },
      outputs: ["Display"],
      execute({ inputs: { Ready }, previous }) {
        const { shared, sample, steps } = exchangeStatus(
          Boolean(previous.values.Shared),
          Ready,
          v !== "repair",
        );
        const Display = v === "alternative" ? sample || Ready : sample;
        if (v === "alternative") steps.splice(1, 0, "Display = " + Display);
        return { values: { Shared: shared, Display }, steps };
      },
    }),
    signals: ["Ready", "Shared", "Display"],
    probes: [
      probe("Ready becomes true", [{}, { Ready: true }], { Display: true }),
      probe("Ready becomes false", [{ Ready: true }, {}, { Ready: false }], {
        Display: false,
      }),
      probe("Stable signal", [{ Ready: true }, {}], { Display: true }),
    ],
  },
  "arena-handoff": {
    program: (v) => ({
      inputs: { Pulse: false },
      initial: { Pending: false, Due: false, Reports: 0 },
      outputs: ["Reports"],
      execute({ inputs: { Pulse }, cycle, previous: { values: m } }) {
        const Due = (cycle - 1) % 4 === 0;
        let Pending = Pulse || (v !== "incident" && Boolean(m.Pending));
        let Reports = Number(m.Reports);
        const steps = ["Capture " + Pending];
        if (Due && Pending) {
          Reports++;
          steps.push("Report");
          if (v === "repair") {
            Pending = false;
            steps.push("Clear Pending");
          }
        } else steps.push(Due ? "No event" : "Reader idle");
        return { values: { Pending, Due, Reports }, steps };
      },
    }),
    signals: ["Pulse", "Pending", "Due", "Reports"],
    probes: [
      probe(
        "Between releases",
        [{}, { Pulse: true }, { Pulse: false }, {}, {}],
        { Reports: 1 },
      ),
      probe(
        "Next idle release",
        [{}, { Pulse: true }, { Pulse: false }, {}, {}, {}, {}, {}, {}],
        { Reports: 1 },
      ),
      probe("Pulse on release", [{ Pulse: true }], { Reports: 1 }),
      probe(
        "Two intervals",
        [
          { Pulse: true },
          { Pulse: false },
          { Pulse: true },
          { Pulse: false },
          {},
        ],
        { Reports: 2 },
      ),
    ],
  },
};

export function verify(id: string, variant: Variant): Check[] {
  const challenge = incidents[id];
  return challenge.probes.map(({ name, commands, expected }) => {
    const { memory } = runExample(challenge.program(variant), commands);
    const mismatches = Object.entries(expected).filter(
      ([key, value]) => memory.values[key] !== value,
    );
    return {
      name,
      passed: mismatches.length === 0,
      details: mismatches
        .map(
          ([key, value]) =>
            key + " expected " + value + ", saw " + memory.values[key],
        )
        .join(" · "),
    };
  });
}
