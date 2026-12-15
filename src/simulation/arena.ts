import type { Program, Inputs, Values, Command } from "./runtime";
import { runExample } from "./runtime";
import { idleTimer, tickTimer } from "./timer";
import { detectEdges, exchangeStatus } from "./scan";

import { stations, type Variant } from "./stations";
export type { Variant } from "./stations";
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
    ...stations.feeder,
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
    ...stations.printer,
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
    program: (v) => {
      const separate = v === "repair";
      const initial: Values = separate
        ? { LastA: false, LastB: false, HitA: false, HitB: false }
        : { Last: false, HitA: false, HitB: false };
      return {
        inputs: { A: false, B: false },
        initial,
        outputs: ["HitA", "HitB"],
        execute({ inputs, previous }) {
          const values = { ...previous.values };
          const steps: string[] = [];
          function call(lane: "A" | "B") {
            const key = separate ? "Last" + lane : "Last";
            const last = Boolean(values[key]);
            values["Hit" + lane] = detectEdges(last, inputs[lane]).rising;
            values[key] = inputs[lane];
            steps.push(`${lane} saw ${last}, stored ${inputs[lane]}`);
          }
          if (v === "alternative") {
            call("B");
            call("A");
          } else {
            call("A");
            call("B");
          }
          return { values, steps };
        },
      };
    },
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
    program: (v) => {
      const separate = v === "repair";
      const initial: Values = separate
        ? { LatchedA: false, LatchedB: false, Beacon: false }
        : { Alarm: false, Beacon: false };
      return {
        inputs: { FaultA: false, FaultB: false, AckA: false, AckB: false },
        initial,
        outputs: ["Beacon"],
        execute({ inputs, previous }) {
          const values = { ...previous.values };
          const steps: string[] = [];
          function update(cell: "A" | "B") {
            const key = separate ? "Latched" + cell : "Alarm";
            values[key] =
              inputs["Fault" + cell] ||
              (Boolean(values[key]) && !inputs["Ack" + cell]);
            steps.push(`${cell} writes ${key} = ${values[key]}`);
          }
          if (v === "alternative") {
            update("B");
            update("A");
          } else {
            update("A");
            update("B");
          }
          values.Beacon = separate
            ? values.LatchedA || values.LatchedB
            : values.Alarm;
          steps.push("Beacon = " + values.Beacon);
          return { values, steps };
        },
      };
    },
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
    ...stations.sealer,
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
      execute({ inputs: { Pulse }, scanSinceStart, previous: { values: m } }) {
        const Due = (scanSinceStart - 1) % 4 === 0;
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
