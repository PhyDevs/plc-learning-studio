import { exercises } from "../axopen/rebuild";
import type { Invocation, Suite, TestCase } from "../../simulation/axunit";
import { stationCode } from "../stations";

export function literal(value: boolean | number) {
  return String(value).toUpperCase();
}

function indent(text: string, spaces = 2) {
  return text.replace(/^(?=.)/gm, " ".repeat(spaces));
}

const blocks = {
  "unit-axopen": "PracticeBlock",
  unit: "LabelPulse",
  "unit-fixture": "PartCounter",
  "unit-dwell": "DwellCheck",
  "unit-regression": "Feeder",
  "unit-ci": "SealStation",
} as const;

export function implementation(suite: Suite): string {
  const { id, defect } = suite;
  const body = () => {
    switch (id) {
      case "unit-axopen": {
        const exercise = exercises[suite.parameter - 1];
        const fields = exercise.variables
          ? "\n  VAR\n" + indent(exercise.variables, 4) + "\n  END_VAR"
          : "";
        return `FUNCTION_BLOCK PUBLIC ${blocks[id]}
  VAR_INPUT ${exercise.inputs.join(", ")} : BOOL; END_VAR
  VAR_OUTPUT ${exercise.output} : BOOL; END_VAR${fields}

${indent(exercise.versions[suite.revision!])}
END_FUNCTION_BLOCK`;
      }
      case "unit-boundary":
        return `FUNCTION PUBLIC IsFull : BOOL
  VAR_INPUT
    Level, Setpoint : INT;
  END_VAR
  IsFull := Level ${defect ? ">" : ">="} Setpoint;
END_FUNCTION`;
      case "unit-mock":
        return `FUNCTION PUBLIC ReadMass : INT
  ReadMass := 100;
END_FUNCTION

FUNCTION PUBLIC RejectLoad : BOOL
  RejectLoad := ReadMass() ${defect ? ">=" : ">"} 100;
END_FUNCTION`;
      case "unit":
        return `FUNCTION_BLOCK PUBLIC ${blocks[id]}
  VAR_INPUT Beam : BOOL; END_VAR
  VAR_OUTPUT Print : BOOL; END_VAR
  VAR Last : BOOL; END_VAR

${indent(stationCode.printer[defect ? "alternative" : "repair"])}
END_FUNCTION_BLOCK`;
      case "unit-fixture":
        return `FUNCTION_BLOCK PUBLIC ${blocks[id]}
  VAR_INPUT Clear, Part : BOOL; END_VAR
  VAR_OUTPUT Total : INT; END_VAR

  IF Clear THEN
    Total := 0;
  ELSIF Part THEN
    Total := Total + 1;
  END_IF;
END_FUNCTION_BLOCK`;
      case "unit-dwell":
        return `FUNCTION_BLOCK PUBLIC ${blocks[id]}
  VAR_INPUT
    Present : BOOL;
    DeltaMs : INT;
  END_VAR
  VAR_OUTPUT Accepted : BOOL; END_VAR
  VAR
    WasPresent : BOOL;
    Elapsed : INT;
  END_VAR

  IF Present AND WasPresent THEN
    IF Elapsed <= 30 THEN
      Elapsed := Elapsed + DeltaMs;
    END_IF;
  ELSE
    Elapsed := 0;
  END_IF;
  WasPresent := Present;
  Accepted := Elapsed ${defect ? ">" : ">="} 30;
END_FUNCTION_BLOCK`;
      case "unit-regression":
        return `FUNCTION_BLOCK PUBLIC ${blocks[id]}
  VAR_INPUT Auto, Tray : BOOL; END_VAR
  VAR_OUTPUT Feed : BOOL; END_VAR

${indent(stationCode.feeder[defect ? "incident" : "repair"])}
END_FUNCTION_BLOCK`;
      case "unit-ci":
        return `FUNCTION_BLOCK PUBLIC ${blocks[id]}
  VAR_INPUT Box, Sealed : BOOL; END_VAR
  VAR_OUTPUT
    State : INT;
    Seal, Release : BOOL;
  END_VAR

${indent(stationCode.sealer[defect ? "incident" : "repair"])}
END_FUNCTION_BLOCK`;
    }
  };
  return `NAMESPACE Packing\n${indent(body())}\nEND_NAMESPACE`;
}

// The dwell block takes a scalar interval as well as a boolean field image.
// Use the same argument list in the ST, assertion table and trace.
function argumentsForCall(suite: Suite, call: Pick<Invocation, "inputs">) {
  return Object.entries(
    suite.id === "unit-dwell"
      ? { ...call.inputs, DeltaMs: suite.period }
      : call.inputs,
  );
}

function callArgs(suite: Suite, call: Invocation) {
  return argumentsForCall(suite, call)
    .map(([name, value]) => `${name} := ${literal(value)}`)
    .join(", ");
}

function method(suite: Suite, test: TestCase) {
  const steps = test.calls
    .map(
      (call) => `  dut(${callArgs(suite, call)});
  Equal(dut.${suite.output}, ${literal(call.expected)});`,
    )
    .join("\n");
  return `{Test}
METHOD PUBLIC ${test.name}
${steps}
END_METHOD`;
}

function testBody(suite: Suite, test: TestCase) {
  const { id } = suite;
  if (id === "unit-boundary") {
    const rows = suite.tests
      .map(
        (t) =>
          `{Test(mm := ${t.value}, want := ${literal(t.calls[0].expected)})}`,
      )
      .join("\n");
    return `${rows}
FUNCTION PUBLIC CheckLevel
  VAR_INPUT
    mm : INT;
    want : BOOL;
  END_VAR
  VAR_TEMP full : BOOL; END_VAR
  full := IsFull(mm, ${suite.parameter});
  Equal(actual := full, expected := want);
END_FUNCTION`;
  }
  if (id === "unit-mock") {
    const fake = "MassFor" + test.name;
    return `{TestFixture}
CLASS PUBLIC ${test.name}Tests
  {Test}
  METHOD PUBLIC ${test.name}
${
  test.value === undefined
    ? ""
    : `    Mock(NAME_OF(ReadMass),
         NAME_OF(${fake}));\n`
}    Equal(RejectLoad(), ${literal(test.calls[0].expected)});
  END_METHOD
END_CLASS${
      test.value === undefined
        ? ""
        : `

FUNCTION ${fake} : INT
  ${fake} := ${test.value};
END_FUNCTION`
    }`;
  }
  if (id === "unit-fixture") {
    return `{TestFixture}
CLASS PUBLIC BatchTests
  VAR dut : PartCounter; END_VAR

  {${suite.defect ? "FixtureSetup" : "TestSetup"}}
  METHOD PUBLIC ClearCounter
    dut(Clear := TRUE, Part := FALSE);
  END_METHOD

${indent(suite.tests.map((t) => method(suite, t)).join("\n\n"))}
END_CLASS`;
  }
  return `{TestFixture}
${id === "unit-ci" ? "{Category(Regression)}\n" : ""}CLASS PUBLIC ${test.name}Tests
  VAR dut : ${blocks[id]}; END_VAR

${indent(method(suite, test))}
END_CLASS`;
}

export function testSource(suite: Suite, test?: TestCase) {
  // The parameterized function and shared fixture each declare all cases
  // in one body. Other exercises use one independent fixture per case.
  const tests = test
    ? [test]
    : suite.id === "unit-boundary" || suite.id === "unit-fixture"
      ? suite.tests.slice(0, 1)
      : suite.tests;
  return `NAMESPACE PackingTests
  USING Packing;
  USING AxUnit.Assert;
${suite.id === "unit-mock" ? "  USING AxUnit.Mocking;\n" : ""}
${indent(tests.map((t) => testBody(suite, t)).join("\n\n"))}
END_NAMESPACE`;
}

export function stimulus(
  suite: Suite,
  test: TestCase,
  call: Pick<Invocation, "inputs">,
) {
  if (suite.id === "unit-boundary")
    return `Level=${test.value} mm · Setpoint=${suite.parameter} mm`;
  if (suite.id === "unit-mock")
    return test.value === undefined
      ? "Nominal · 100 g"
      : `Mock · ${test.value} g`;
  return argumentsForCall(suite, call)
    .map(([name, value]) => `${name}=${Number(value)}`)
    .join(" · ");
}

// Locate the selected observation in our read-only listing for highlighting.
// Execution uses only the typed plan, never the displayed source.
export function observationLine(
  code: string,
  suite: Suite,
  test: TestCase,
  call: number,
) {
  const lines = code.split("\n");
  if (suite.id === "unit-boundary")
    return lines.findIndex((line) =>
      line.includes(`{Test(mm := ${test.value},`),
    );
  if (call < 0)
    return lines.findIndex((line) => line.includes("dut(Clear := TRUE"));
  const start = lines.findIndex(
    (line) => line.trim() === "METHOD PUBLIC " + test.name,
  );
  return lines.flatMap((line, i) =>
    i > start && line.trimStart().startsWith("Equal(") ? [i] : [],
  )[call];
}
