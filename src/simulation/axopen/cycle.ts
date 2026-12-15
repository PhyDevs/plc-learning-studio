import type { Inputs, Program, Values } from "../runtime";

// The only mutable data is the working copy for this invocation.
export interface Cycle {
  v: Record<string, number | boolean>;
  i: Inputs;
  count: number;
  at: number;
  log: (event: string) => void;
  visit: (state: string) => void;
}

export interface Bench extends Program {
  methods: string[];
  faults: string[];
  labels: Record<string, Record<number, string>>;
}

interface Definition {
  methods: string[];
  faults: string[];
  levels?: Inputs;
  initial: Values;
  labels?: Bench["labels"];
  outputs: string[];
  main: (cycle: Cycle) => void;
}

// AxoContext.st 32–50. The PLC scan clock belongs to createRuntime. Only
// context.Run advances the open/close counters seen by nested objects.
export function cyclic({
  methods,
  faults,
  levels,
  initial,
  outputs,
  labels = {},
  main,
}: Definition): Bench {
  const impulses = Object.fromEntries(methods.map((k) => [k, false]));
  return {
    methods,
    faults,
    labels,
    outputs,
    inputs: {
      ...impulses,
      ...levels,
      ...Object.fromEntries(faults.map((k) => [k, false])),
    },
    initial: { ...initial, OpenCount: 0, ClosedCount: 0 },
    execute({ previous, inputs: i, at }) {
      const v: Cycle["v"] = { ...previous.values };
      const steps: string[] = [],
        states: string[] = [];
      const log = (s: string) => steps.push(s);
      const visit = (s: string) => {
        if (states.at(-1) !== s) states.push(s);
      };
      const runs = i.SkipRun ? 0 : i.DoubleRun ? 2 : 1;
      if (!runs) {
        log("Run omitted · context unchanged");
        visit("No call");
      }
      for (let n = 0; n < runs; n++) {
        const count = Number(v.OpenCount) + 1;
        v.OpenCount = count;
        log("Open #" + count);
        main({ v, i, at, count, log, visit });
        v.ClosedCount = Number(v.ClosedCount) + 1;
        log("Close #" + v.ClosedCount);
      }
      return { values: v, steps, states, field: { ...i, ...impulses } };
    },
  };
}

export const context = cyclic({
  methods: ["Run"],
  faults: ["SkipRun", "DoubleRun", "SkipChild"],
  initial: { MainCalls: 0, ClosedInMain: 0, LastVisit: 0, Gap: false },
  outputs: ["OpenCount", "ClosedCount", "Gap"],
  main({ v, i, count, log, visit }) {
    visit("Open " + count);
    visit("Main");
    v.MainCalls = Number(v.MainCalls) + 1;
    v.ClosedInMain = v.ClosedCount;
    v.Gap = false;
    if (!i.SkipChild) {
      v.Gap = !!v.LastVisit && Number(v.LastVisit) + 1 !== count;
      v.LastVisit = count;
    }
    log("Main sees " + count + " open / " + v.ClosedCount + " closed");
    log(
      i.SkipChild
        ? "Child omitted"
        : v.Gap
          ? "Child detects visit gap"
          : "Child visited",
    );
    visit("Close " + count);
  },
});

export const object = cyclic({
  methods: ["Run", "AggregateMessage"],
  levels: { UseStationB: false },
  faults: ["NullParent", "DoubleChildRun"],
  initial: {
    Parent: 0,
    Bound: false,
    SharedContext: false,
    MsgCnt: 0,
    Pending: 0,
    StationA: 0,
    StationB: 0,
    ErrorState: 0,
  },
  labels: { Parent: { 0: "Unbound", 1: "Station A", 2: "Station B" } },
  outputs: ["Parent", "MsgCnt", "SharedContext"],
  main({ v, i, log, visit }) {
    visit("Context");
    log("InitializeRootObject · A and B share one context");
    v.StationA = v.Parent === 1 ? v.Pending : 0;
    v.StationB = v.Parent === 2 ? v.Pending : 0;
    for (let n = 0; n < (i.DoubleChildRun ? 2 : 1); n++) {
      // AxoObject.Initialize snapshots and clears even before the early return.
      v.MsgCnt = v.Pending;
      v.Pending = 0;
      log("Child.Run publishes " + v.MsgCnt);
      if (v.Bound) {
        log("Binding already cached");
        continue;
      }
      if (i.NullParent) {
        v.ErrorState = 20;
        log("NULL parent · error 20");
        continue;
      }
      v.Parent = i.UseStationB ? 2 : 1;
      v.Bound = true;
      v.SharedContext = true;
      log("Cache parent and parent.GetContext()");
    }
    visit(
      v.Parent === 1 ? "Station A" : v.Parent === 2 ? "Station B" : "Unbound",
    );
    visit(v.Bound ? "Child attached" : "Fallback context");

    if (i.AggregateMessage && v.Bound) {
      v.Pending = 1;
      log("AggregateMessage(1) forwarded to cached parent");
    } else if (i.AggregateMessage) log("No attached reporter");
  },
});
