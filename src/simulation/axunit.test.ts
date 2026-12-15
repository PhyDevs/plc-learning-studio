import { describe, expect, it } from "vitest";
import { unitLessons } from "../content/axunit/lessons";
import { unitDocs } from "../content/axunit/docs";
import {
  implementation,
  literal,
  observationLine,
  testSource,
} from "../content/axunit/source";
import { planSuite, runTests } from "./axunit";

describe.each(unitLessons)("$title", (lesson) => {
  it("runs every offered setting on fresh controllers with matching test listings", () => {
    for (const input of lesson.options) {
      const suite = planSuite(lesson.id, input, false);
      const run = runTests(suite);
      expect(run).toEqual(runTests(suite));
      expect(run.results).toHaveLength(3);
      // The boundary exercise uses three invocations of one parameterized function.
      if (suite.id !== "unit-boundary") {
        const names = run.results.map((r) => r.name);
        expect(names).toEqual([...names].sort());
      }
      expect(testSource(suite).match(/\{Test(?:\(|\})/g)).toHaveLength(
        suite.tests.length,
      );
      for (const [index, result] of run.results.entries()) {
        const test = suite.tests[index];
        const code = testSource(suite, test);
        expect(result.failure).toBeUndefined();
        expect(result.frames.length).toEqual(
          test.calls.length + Number(result.setup),
        );
        // The pre-reset value in TestSetup depends on the preceding test.
        // Every invocation after initialization must be identical.
        const [alone] = runTests(suite, test.name).results;
        expect(alone.failure).toBeUndefined();
        expect(alone.frames.slice(Number(alone.setup))).toEqual(
          result.frames.slice(Number(result.setup)),
        );
        expect(code).toContain("USING AxUnit.Assert;");
        expect(code).toContain("{Test");
        expect(implementation(suite)).toContain("NAMESPACE Packing");
        for (const [i, call] of test.calls.entries()) {
          const frame = result.frames[i + Number(result.setup)];
          expect(frame.values[suite.output]).toBe(call.expected);
          expect(frame.inputs).toEqual(call.inputs);
          for (const tag of suite.signals)
            expect({ ...frame.inputs, ...frame.values }).toHaveProperty(tag);
          const line = observationLine(code, suite, test, i);
          expect(code.split("\n")[line]).toContain(literal(call.expected));
        }
      }
    }
  });
  it("only fails the cases that expose the injected defect at each setting", () => {
    for (const n of lesson.options) {
      const expected = {
        unit: ["HeldCarton", "TwoCartons"],
        "unit-boundary": ["AtLimit"],
        "unit-fixture": ["B_StartEmpty", "C_FirstPart"],
        // A 20 or 25 ms sampling interval skips equality at 30 ms.
        "unit-dwell": 30 % n === 0 ? ["FirstDueSample"] : [],
        "unit-mock": ["C_DefaultReading"],
        "unit-regression": ["LeaveAutoOccupied"],
        "unit-ci": ["FeedbackAlreadyHigh"],
        "unit-axopen": [
          [
            "C_Retry",
            "C_Reentry",
            "C_Held",
            "C_Latch",
            "C_Configure",
            "C_Disabled",
            "C_Reset",
            "C_AckActive",
            "C_Mask",
            "C_Error",
          ][n - 1],
        ],
      }[lesson.id];
      const suite = planSuite(lesson.id, n, true);
      expect(suite.tests).toEqual(planSuite(lesson.id, n, false).tests);
      const failures = runTests(suite).results.filter(
        (r) => r.failure !== undefined,
      );
      expect(
        failures.map((r) => r.name),
        `parameter ${n}`,
      ).toEqual(expected);
    }
  });
  it("has a detectable default defect without changing the assertions", () => {
    const baseline = planSuite(lesson.id, lesson.initial, false);
    const injected = planSuite(lesson.id, lesson.initial, true);
    expect(injected.tests).toEqual(baseline.tests);
    const results = runTests(injected).results;
    expect(results.some((r) => r.failure !== undefined)).toBe(true);
    expect(results.some((r) => r.failure === undefined)).toBe(true);
    if (lesson.id !== "unit-fixture")
      expect(implementation(injected)).not.toEqual(implementation(baseline));
    else
      expect(testSource(injected, injected.tests[0])).toContain(
        "{FixtureSetup}",
      );
    expect(
      lesson.sources.some(([, key]) =>
        unitDocs[key].includes("/axunit-docs/10.0.142/"),
      ),
    ).toBe(true);
  });
});

it("stops a failed case at the first discrepancy and still runs the next test", () => {
  const suite = planSuite("unit", 3, true);
  const [held, pulse] = runTests(suite).results;
  expect(held.failure).toBe(2);
  expect(held.frames.map((f) => f.values.Print)).toEqual([false, true, true]);
  expect(suite.tests[0].calls).toHaveLength(6);
  expect(pulse.failure).toBeUndefined();
  expect(pulse.frames.map((f) => f.values.Print)).toEqual([false, true, false]);
});

it("uses three parameterized boundary rows with an independent equality case", () => {
  const suite = planSuite("unit-boundary", 150, true);
  const code = testSource(suite, suite.tests[1]);
  expect(implementation(suite)).toContain("IsFull := Level > Setpoint");
  expect(runTests(suite).results[1].frames[0].values).toEqual({
    Level: 150,
    Setpoint: 150,
    IsFull: false,
  });
  expect(code).toContain("{Test(mm := 150, want := TRUE)}");
  expect(code.match(/\{Test\(/g)).toHaveLength(3);
  expect(runTests(suite).results.map((r) => r.failure)).toEqual([
    undefined,
    0,
    undefined,
  ]);
});

it("demonstrates the suite-only failure of a fixture-scoped reset", () => {
  const suite = planSuite("unit-fixture", 4, true);
  const together = runTests(suite).results;
  expect(together.map((r) => r.setup)).toEqual([true, false, false]);
  expect(together[1].frames[0].values.Total).toBe(4);
  expect(together[1].failure).toBe(0);
  const alone = runTests(suite, "B_StartEmpty").results[0];
  expect(alone.failure).toBeUndefined();
  expect(alone.frames.map((f) => f.values.Total)).toEqual([0, 0]);
  const restored = runTests(planSuite("unit-fixture", 4, false));
  const reset = restored.results[1].frames[0];
  expect(reset.steps).toEqual(["Start at 4", "Reset instance"]);
  expect(reset.values.Total).toBe(0);
  expect(
    restored.results.every((r) => r.setup && r.failure === undefined),
  ).toBe(true);
});

it("detects a strict dwell comparator only when a scan lands on the preset", () => {
  const exact = runTests(planSuite("unit-dwell", 10, true), "FirstDueSample")
    .results[0];
  expect(exact.frames.map((f) => f.at)).toEqual([0, 10, 20, 30]);
  expect(exact.frames.at(-1)?.values.Accepted).toBe(false);
  expect(exact.failure).toBe(3);
  const missed = runTests(planSuite("unit-dwell", 20, true), "FirstDueSample")
    .results[0];
  expect(missed.frames.map((f) => f.values.Elapsed)).toEqual([0, 20, 40]);
  expect(missed.failure).toBeUndefined();
  const gap = runTests(planSuite("unit-dwell", 10, false)).results[2];
  expect(gap.frames.map((f) => f.values.Elapsed)).toEqual([0, 10, 20, 0, 0]);
});

it("scopes scale replacements to individual methods", () => {
  const suite = planSuite("unit-mock", 25, false);
  const results = runTests(suite).results;
  expect(implementation(suite)).toContain("RejectLoad := ReadMass() > 100");
  expect(results.map((r) => r.frames[0].values)).toEqual([
    { Mocked: true, Mass: 125, RejectLoad: true },
    { Mocked: true, Mass: 75, RejectLoad: false },
    { Mocked: false, Mass: 100, RejectLoad: false },
  ]);
  expect(testSource(suite, suite.tests[0])).toContain("Mock(NAME_OF(ReadMass)");
  expect(testSource(suite, suite.tests[2])).not.toContain("Mock(");
});

it("distinguishes identical final field images reached through different histories", () => {
  const [, switchMode, manual] = runTests(
    planSuite("unit-regression", 3, true),
  ).results;
  expect(manual.frames.at(-1)?.inputs).toEqual(
    switchMode.frames.at(-1)?.inputs,
  );
  expect(manual.frames.at(-1)?.values.Feed).toBe(false);
  expect(switchMode.frames.at(-1)?.values.Feed).toBe(true);
  expect(switchMode.failure).toBe(3);
});

it("models a completed CI job only for a full regression run", () => {
  const suite = planSuite("unit-ci", 2, true);
  expect(runTests(suite, "NormalTransfer").exitCode).toBeUndefined();
  expect(runTests(suite).exitCode).toBe(255);
  expect(
    runTests(suite, "FeedbackAlreadyHigh").results[0].frames.at(-1)?.values
      .State,
  ).toBe(2);
  expect(runTests(planSuite("unit-ci", 2, false)).exitCode).toBe(0);
});
