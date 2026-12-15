import { exercises, type Revision } from "../content/axopen/rebuild";
import { reconstruction } from "./axopen/rebuild";
import { stations } from "./stations";
import {
  createRuntime,
  type Frame,
  type Inputs,
  type Program,
  type Runtime,
} from "./runtime";

// One scripted call is one observation in the existing scan engine. No ST is
// parsed. Expectations are specified independently of the program under test.
// Bound generated sequences to the supported examples and the trace window.
const counts = [1, 2, 3, 4];
export const suiteParameters = {
  unit: counts,
  "unit-boundary": [50, 100, 150, 200],
  "unit-fixture": counts,
  "unit-dwell": [5, 10, 15, 20, 25],
  "unit-mock": [1, 5, 10, 25],
  "unit-regression": counts,
  "unit-ci": counts,
  "unit-axopen": exercises.map((_, i) => i + 1),
};
export type SuiteId = keyof typeof suiteParameters;

export interface Invocation {
  inputs: Inputs;
  expected: number | boolean;
}

export interface TestCase {
  name: string;
  calls: Invocation[];
  // A scalar argument or mock return. The PLC engine's field image is boolean.
  value?: number;
}

export interface Suite {
  revision?: Revision;
  id: SuiteId;
  parameter: number;
  defect: boolean;
  period: number;
  tests: TestCase[];
  output: string;
  signals: string[];
  program: (test: TestCase) => Program;
}

function repeat<T>(length: number, entry: T): T[] {
  return Array.from({ length }, () => entry);
}

export function planSuite(
  id: SuiteId,
  parameter: number,
  defect: boolean,
): Suite {
  if (!suiteParameters[id].includes(parameter))
    throw new RangeError(`Unsupported parameter for ${id}`);
  const base = { id, parameter, defect, period: 10 };
  switch (id) {
    case "unit-axopen":
      return reconstruction(parameter, defect ? 1 : 2);
    case "unit": {
      const idle = { inputs: { Beam: false }, expected: false };
      const rise = { inputs: { Beam: true }, expected: true };
      const high = { inputs: { Beam: true }, expected: false };
      const edge = stations.printer;
      return {
        ...base,
        output: "Print",
        signals: edge.signals,
        program: () => edge.program(defect ? "alternative" : "repair"),
        tests: [
          {
            name: "HeldCarton",
            calls: [idle, rise, ...repeat(parameter, high), idle],
          },
          { name: "SinglePulse", calls: [idle, rise, idle] },
          {
            name: "TwoCartons",
            calls: [rise, idle, rise, ...repeat(parameter, high)],
          },
        ],
      };
    }
    case "unit-boundary": {
      const limit = parameter;
      return {
        ...base,
        output: "IsFull",
        signals: ["Level", "Setpoint", "IsFull"],
        program: ({ value }) => ({
          inputs: {},
          initial: { Level: 0, Setpoint: limit, IsFull: false },
          outputs: ["IsFull"],
          execute() {
            const Level = value!;
            const IsFull = defect ? Level > limit : Level >= limit;
            return {
              values: { Level, Setpoint: limit, IsFull },
              steps: [`${Level} ${defect ? ">" : ">="} ${limit}`],
            };
          },
        }),
        tests: [
          {
            name: "BelowLimit",
            value: limit - 1,
            calls: [{ inputs: {}, expected: false }],
          },
          {
            name: "AtLimit",
            value: limit,
            calls: [{ inputs: {}, expected: true }],
          },
          {
            name: "AboveLimit",
            value: limit + 1,
            calls: [{ inputs: {}, expected: true }],
          },
        ],
      };
    }
    case "unit-fixture": {
      const count = (n: number) =>
        Array.from({ length: n }, (_, i) => ({
          inputs: { Clear: false, Part: true },
          expected: i + 1,
        }));
      return {
        ...base,
        output: "Total",
        signals: ["Clear", "Part", "Total"],
        program: () => ({
          inputs: { Clear: false, Part: false },
          initial: { Total: 0 },
          outputs: ["Total"],
          execute({ inputs: { Clear, Part }, previous }) {
            const before = Number(previous.values.Total);
            const Total = Clear ? 0 : before + Number(Part);
            return {
              values: { Total },
              steps: [
                `Start at ${before}`,
                Clear ? "Reset instance" : Part ? "Count part" : "Hold total",
              ],
            };
          },
        }),
        tests: [
          { name: "A_CountBatch", calls: count(parameter) },
          {
            name: "B_StartEmpty",
            calls: [{ inputs: { Clear: false, Part: false }, expected: 0 }],
          },
          { name: "C_FirstPart", calls: count(1) },
        ],
      };
    }
    case "unit-dwell": {
      // The contract is elapsed time at sample start. The implementation
      // accumulates a supplied sample interval instead of reading a clock.
      const due = Math.ceil(30 / parameter);
      const present = Array.from({ length: due + 1 }, (_, i) => ({
        inputs: { Present: true },
        expected: i === due,
      }));
      return {
        ...base,
        period: parameter,
        output: "Accepted",
        signals: ["Present", "Elapsed", "Accepted"],
        program: () => ({
          inputs: { Present: false },
          initial: { WasPresent: false, Elapsed: 0, Accepted: false },
          outputs: ["Accepted"],
          execute({ inputs: { Present }, previous: { values: m } }) {
            let Elapsed = Number(m.Elapsed);
            if (!Present || !m.WasPresent) Elapsed = 0;
            else if (Elapsed <= 30) Elapsed += parameter;
            const Accepted = defect ? Elapsed > 30 : Elapsed >= 30;
            return {
              values: { WasPresent: Present, Elapsed, Accepted },
              steps: [
                `Elapsed = ${Elapsed} ms`,
                defect ? "Test > 30" : "Test >= 30",
              ],
            };
          },
        }),
        tests: [
          { name: "BeforePreset", calls: present.slice(0, -1) },
          { name: "FirstDueSample", calls: present },
          {
            name: "InterruptedDwell",
            calls: [
              ...present.slice(0, -1),
              { inputs: { Present: false }, expected: false },
              present[0],
            ],
          },
        ],
      };
    }
    case "unit-mock": {
      return {
        ...base,
        output: "RejectLoad",
        signals: ["Mocked", "Mass", "RejectLoad"],
        program: ({ value }) => ({
          inputs: {},
          initial: { Mocked: false, Mass: 100, RejectLoad: false },
          outputs: ["RejectLoad"],
          execute() {
            const Mass = value ?? 100;
            const RejectLoad = defect ? Mass >= 100 : Mass > 100;
            return {
              values: { Mocked: value !== undefined, Mass, RejectLoad },
              steps: [
                value === undefined ? "ReadMass()" : "Mock ReadMass()",
                `${Mass} g ${defect ? ">=" : ">"} 100 g`,
              ],
            };
          },
        }),
        tests: [
          {
            name: "A_HeavyPack",
            value: 100 + parameter,
            calls: [{ inputs: {}, expected: true }],
          },
          {
            name: "B_LightPack",
            value: 100 - parameter,
            calls: [{ inputs: {}, expected: false }],
          },
          {
            name: "C_DefaultReading",
            calls: [{ inputs: {}, expected: false }],
          },
        ],
      };
    }
    case "unit-regression": {
      const feed = stations.feeder;
      const running = repeat(parameter, {
        inputs: { Auto: true, Tray: true },
        expected: true,
      });
      const manual = { inputs: { Auto: false, Tray: true }, expected: false };
      return {
        ...base,
        output: "Feed",
        signals: feed.signals,
        program: () => feed.program(defect ? "incident" : "repair"),
        tests: [
          { name: "AutomaticFeed", calls: running },
          { name: "LeaveAutoOccupied", calls: [...running, manual] },
          { name: "ManualStart", calls: [manual] },
        ],
      };
    }
    case "unit-ci": {
      const line = stations.sealer;
      const arrive = { inputs: { Box: true, Sealed: false }, expected: 1 };
      const ready = { inputs: { Box: true, Sealed: true }, expected: 2 };
      const idle = { inputs: { Box: false, Sealed: false }, expected: 0 };
      return {
        ...base,
        output: "State",
        signals: line.signals,
        program: () => line.program(defect ? "incident" : "repair"),
        tests: [
          {
            name: "FeedbackAlreadyHigh",
            calls: [idle, { ...ready, expected: 1 }, ready],
          },
          {
            name: "NormalTransfer",
            calls: [...repeat(parameter, arrive), ready, idle],
          },
          { name: "StationIdle", calls: repeat(parameter, idle) },
        ],
      };
    }
  }
}

export interface TestResult {
  name: string;
  frames: readonly Frame[];
  setup: boolean;
  failure?: number; // Index in the test's calls, excluding initialization.
}
export interface TestRun {
  results: TestResult[];
  // Only an entire CI suite models a pipeline decision.
  exitCode?: 0 | 255;
}

export function runTests(suite: Suite, selected?: string): TestRun {
  const results: TestResult[] = [];
  let fixture: Runtime | undefined;
  for (const test of suite.tests) {
    if (selected !== undefined && selected !== test.name) continue;
    const runtime = createRuntime(suite.program(test));
    let state = runtime.initial();
    // Only the isolation exercise shares a fixture member between methods.
    // Start a new observation window for every test, retaining the FB memory.
    const shared = suite.id === "unit-fixture";
    if (shared && fixture) state = { ...state, memory: fixture.memory };
    const setup = shared && (!suite.defect || !fixture);
    if (setup)
      state = runtime.step(state, {
        duration: suite.period,
        changes: { Clear: true, Part: false },
      });
    let failure: number | undefined;
    for (const [i, call] of test.calls.entries()) {
      state = runtime.step(state, {
        duration: suite.period,
        changes: call.inputs,
      });
      if (state.memory.values[suite.output] !== call.expected) {
        failure = i;
        break;
      }
    }
    if (shared) fixture = state;
    results.push({ name: test.name, frames: state.history, setup, failure });
  }
  if (!results.length) throw new RangeError("Unknown test case");
  const exitCode =
    suite.id === "unit-ci" && selected === undefined
      ? results.every((r) => r.failure === undefined)
        ? 0
        : 255
      : undefined;
  return { results, exitCode };
}
