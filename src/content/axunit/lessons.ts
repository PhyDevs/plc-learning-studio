import type { Lesson } from "../../model";
import { suiteParameters, type SuiteId } from "../../simulation/axunit";
import type { unitDocs } from "./docs";

export interface UnitLesson extends Lesson {
  id: SuiteId;
  control: string;
  options: number[];
  initial: number;
  fault: string;
  failure: string;
  detail: string;
  sources: [string, keyof typeof unitDocs][];
}

export const unitLessons: UnitLesson[] = [
  {
    id: "unit",
    title: "Test a sequence of scans",
    concept:
      "A carton can occupy the printer beam for several scans. The label request must pulse once. Each test calls the same function block instance repeatedly and checks Print after each call.",
    scenario:
      "Predict which input must repeat to expose a duplicate label. Inject the defect and run SinglePulse, then run the suite. Find the first scan where a second label would print.",
    explanation:
      "A single high sample cannot distinguish an edge from a level. The second high sample can. Creating a fresh block for every call would also lose the previous beam level.",
    control: "Extra high scans",
    options: suiteParameters["unit"],
    initial: 1,
    fault: "Copy the beam level",
    failure:
      "Print stayed high with the carton still present. The block copied Beam and ignored Last. Test at least two consecutive high samples to detect duplicate labels.",
    detail:
      "AxUnit-ST discovers tests in test/ alongside src/. At least one .st file in src/ must contain a namespace. Every test class must be in a namespace. A {TestFixture} class holds the instance, and {Test} marks a public test method. Each fixture here owns its own block. Equal takes the actual value first. When an assertion fails, later assertions in that test are skipped.",
    sources: [
      ["Project layout", "layout"],
      ["Test pragma", "test"],
      ["Test fixtures", "fixture"],
      ["Assert behavior", "assert"],
      ["Function blocks", "fb"],
    ],
  },
  {
    id: "unit-boundary",
    title: "Assert the exact limit",
    concept:
      "A fill station reports IsFull at or above its setpoint. Probe one millimetre below, exactly at and one above the limit with a single parameterized test function.",
    scenario:
      "Change the fill limit. Inspect the generated arguments and predict the only case that should fail. Inject a strict comparison and run the suite.",
    explanation:
      "A low and a high sample can both pass with the wrong comparator. An equality case protects the transition itself. The expected flag comes from the process requirement.",
    control: "Fill limit (mm)",
    options: suiteParameters["unit-boundary"],
    initial: 100,
    fault: "Use > instead of >=",
    failure:
      "The fill level equals the setpoint. A strict comparison delays the IsFull signal until the next millimetre.",
    detail:
      "Each {Test(...)} pragma runs the public function separately. Assign every VAR_INPUT in each pragma. These labels describe the three rows in the explorer. Equal and NotEqual support BOOL, while ordering assertions require a supported type such as INT. Assert.InRange supports REAL and LREAL with a tolerance.",
    sources: [
      ["Parameterized tests", "params"],
      ["Variable sections", "restrictions"],
      ["Equal arguments", "equal"],
      ["Assertion types", "types"],
    ],
  },
  {
    id: "unit-fixture",
    title: "Isolate the fixture",
    concept:
      "A packing counter belongs to one test fixture. It must keep its count between calls inside a test, yet begin each test empty.",
    scenario:
      "Inject the defect. Run B_StartEmpty alone, then run the suite. Inspect the count left by A_CountBatch. Restore per-test setup and repeat.",
    explanation:
      "AxUnit-ST orders tests by fully qualified name. A shared fixture member can carry state between methods. The reset belongs in {TestSetup}, even when one-off setup makes a single case pass.",
    control: "Parts in batch",
    options: suiteParameters["unit-fixture"],
    initial: 3,
    fault: "Reset once per fixture",
    failure:
      "An earlier test left parts in the shared counter. FixtureSetup ran only before the first method. Run this case alone to confirm the order dependency.",
    detail:
      "{FixtureSetup} and {FixtureTearDown} bracket the fixture. {TestSetup} and {TestTearDown} bracket each test. Initializers must be public, with at most one per kind per class. Keep assertions in tests. Here the Clear call is part of initialization and appears separately in the trace.",
    sources: [
      ["Initialization", "init"],
      ["Initializer restrictions", "initLimits"],
      ["Fixture state", "fixture"],
      ["Execution order", "layout"],
    ],
  },
  {
    id: "unit-dwell",
    title: "Control cyclic time",
    concept:
      "An inspection station needs 30 ms of uninterrupted presence. A purpose-built block takes an explicit sample interval. The first high sample starts at zero elapsed time.",
    scenario:
      "Inject the defect and run at 10 ms. Before repeating at 20 ms, predict whether a call will land on the deadline. Identify the first qualifying sample at each cadence.",
    explanation:
      "At 10 ms a sample lands exactly on 30 ms. At 20 ms the first qualifying sample arrives at 40 ms, where both comparisons agree. Passing at one cadence leaves a boundary untested.",
    control: "Scan interval (ms)",
    options: suiteParameters["unit-dwell"],
    initial: 10,
    fault: "Reject equality at 30 ms",
    failure:
      "The assertion reached exactly 30 ms, but the strict comparison demanded more time. The part should already qualify.",
    detail:
      "Calling a block repeatedly in a test does not guarantee a task period or advance a real clock by a chosen amount. This example passes DeltaMs to a custom block, assuming a constant interval. The browser graph uses that same interval. No real timer or sleep is involved.",
    sources: [
      ["Function block state", "fb"],
      ["Test fixtures", "fixture"],
      ["Asserting a sequence", "assert"],
    ],
  },
  {
    id: "unit-mock",
    title: "Mock a scale reading",
    concept:
      "A checkweigher rejects packs above 100 g. Replace the nominal scale function inside each test, then verify the unmocked reading at the limit.",
    scenario:
      "Change the mass offset. Compare the heavy and light mocks with C_DefaultReading. Inject the defect and run all three tests.",
    explanation:
      "A and B install independent replacements. C has no mock and reads the nominal 100 g. It catches an inclusive rejection rule that the off-limit samples miss. In the browser trace, Mocked indicates a substituted reading and Mass records the value of ReadMass().",
    control: "Mass offset (g)",
    options: suiteParameters["unit-mock"],
    initial: 5,
    fault: "Reject nominal weight",
    failure:
      "This case has no replacement. The 100 g reading is valid, yet the comparison rejects equality. A mock from the preceding test must not leak into this one.",
    detail:
      "For 10.0.142, add the development dependency with apax add @ax-as/axunit-mocking -D. Register Mock inside {Test} or {TestSetup}. AxUnit clears mocks before each test. It can replace functions, methods or whole function blocks. For an object-oriented FB, its individual methods cannot be mocked.",
    sources: [
      ["Installation", "install"],
      ["Mock a function", "mockExample"],
      ["Mock lifetime", "mockScope"],
      ["Limitations", "limits"],
    ],
  },
  {
    id: "unit-regression",
    title: "Reproduce a field regression",
    concept:
      "A tray feeder stays energized after a switch to manual mode. Convert the field sequence into a regression test that fails on the old implementation.",
    scenario:
      "Inject the old logic. Run ManualStart, then LeaveAutoOccupied. Restore the corrected logic and rerun the suite with a longer automatic phase.",
    explanation:
      "A cold manual start never sets Feed. Switching out of automatic mode exercises a different history with identical final inputs. Preserve this minimal counterexample alongside normal-operation checks.",
    control: "Automatic scans",
    options: suiteParameters["unit-regression"],
    initial: 2,
    fault: "Skip the manual write",
    failure:
      "The block did not assign Feed when Auto dropped. Its output retained the last automatic value. Keep the transition in the test and assign the command every scan.",
    detail:
      "Each fixture models a fresh controller instance. Calls within a method share that instance. A regression test should first reproduce the observed failure, then pass after the change without weakening the assertion.",
    sources: [
      ["Function block state", "fb"],
      ["Fixtures", "fixture"],
      ["Assertions", "assert"],
    ],
  },
  {
    id: "unit-ci",
    title: "Gate a build with regression tests",
    concept:
      "A sealing station must spend at least one scan in seal (1) before release (2). The build job checks normal operation, idle behavior and feedback still high at arrival.",
    scenario:
      "Inject the defect and run NormalTransfer. Then run the suite to evaluate the simulated CI gate. Inspect FeedbackAlreadyHigh and restore the one-transition implementation.",
    explanation:
      "Separate IF statements can read a state just written earlier in the same scan. A single CASE evaluates the entry state once. The normal case misses the shortcut that the recorded arrival exposes.",
    control: "Seal scans",
    options: suiteParameters["unit-ci"],
    initial: 2,
    fault: "Allow chained transitions",
    failure:
      "The arrival scan went straight from idle to release. Two transitions consumed the same sample. The regression gate must stop this change.",
    detail:
      "AxUnit-ST 10.x requires make.yml and uses AX Make. The default engine is LLVM. The 2610 workflow uses CLI options or named scripts in place of legacy APAX_TEST_ARGS. An authenticated CI job restores locked packages, builds, then runs tests. A category filter selects fixtures. Treat any nonzero exit as a failed job, including infrastructure errors.",
    sources: [
      ["Build job", "job"],
      ["Make migration", "migration"],
      ["Test engine", "engine"],
      ["Category filters", "filter"],
      ["Exit codes", "exit"],
      ["Assertion failures", "failed"],
      ["CI checks", "ci"],
    ],
  },
  {
    id: "unit-axopen",
    title: "Test an AXOpen reconstruction",
    concept:
      "Exercise a small studio block inspired by one AXOpen design decision. Run the same calls against its final and intermediate implementations.",
    scenario:
      "Select a component, inject the intermediate design and run all three tests. Inspect the first mismatching call in case C.",
    explanation:
      "The first two cases cover the normal path and the first repair. The third exposes a separate lifecycle boundary. A fresh block per test prevents one trace from hiding another.",
    control: "Reconstruction",
    options: suiteParameters["unit-axopen"],
    initial: 3,
    fault: "Use the intermediate implementation",
    failure: "Case C exposes the remaining lifecycle defect.",
    detail:
      "These uncompiled teaching fixtures use the studio’s AxUnit-ST 10.x conventions. Each case has a private instance and an assertion after each call. They do not execute the upstream AXOpen tests or establish toolchain compatibility with the pinned project.",
    sources: [
      ["Test fixtures", "fixture"],
      ["Assert behavior", "assert"],
      ["Function blocks", "fb"],
    ],
  },
];
