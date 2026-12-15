import { compareSuite } from "../../content/checkpoints";
import { useProgress } from "../../store";
import { exercises } from "../../content/axopen/rebuild";
import { useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  Circle,
  CircleX,
  CodeXml,
  ExternalLink,
  FileCode2,
  FlaskConical,
  ListChecks,
  Play,
  RotateCcw,
  TestTubes,
  Workflow,
} from "lucide-react";
import { siemens } from "../../content/ax/docs";
import { unitDocs } from "../../content/axunit/docs";
import { unitLessons, type UnitLesson } from "../../content/axunit/lessons";
import {
  implementation,
  observationLine,
  literal,
  stimulus,
  testSource,
} from "../../content/axunit/source";
import {
  planSuite,
  runTests,
  type Suite,
  type TestCase,
  type TestResult,
  type TestRun,
} from "../../simulation/axunit";
import { LabIntro, type Navigation } from "../LabIntro";
import { StructuredText } from "../runtime/Inspector";
import { Trace } from "../runtime/Trace";
import "./unit.css";

function Status({ result }: { result?: TestResult }) {
  if (!result) return <Circle className="unit-idle" aria-label="Not run" />;
  return result.failure === undefined ? (
    <CheckCircle2 className="unit-pass" aria-label="Passed" />
  ) : (
    <CircleX className="unit-fail" aria-label="Failed" />
  );
}

interface AssertionProps {
  suite: Suite;
  test: TestCase;
  result?: TestResult;
  selected?: number;
  inspect: (cycle: number) => void;
  failure: string;
}

export function Assertions({
  suite,
  test,
  result,
  selected,
  inspect,
  failure,
}: AssertionProps) {
  const offset = result?.setup ? 1 : 0;
  const failed = result?.failure;
  const count = result ? result.frames.length - offset : 0;
  return (
    <div className="lab-panel unit-results">
      <div className="panel-title">
        <Status result={result} />
        {test.name}
        <span>
          {count} / {test.calls.length} assertions run
        </span>
      </div>
      {suite.id === "unit-fixture" && result && (
        <p className="unit-setup">
          {result.setup
            ? `${suite.defect ? "FixtureSetup" : "TestSetup"} · Scan 1 clears Total to 0.`
            : "No new setup call. This method inherits the fixture instance."}
        </p>
      )}
      <table aria-label="Assertion results">
        <thead>
          <tr>
            <th>Scan</th>
            <th>Input</th>
            <th>Expected</th>
            <th>Actual</th>
            <th>Result</th>
          </tr>
        </thead>
        <tbody>
          {test.calls.map((call, i) => {
            const frame = result?.frames[i + offset];
            const status = !result
              ? "Ready"
              : !frame
                ? "Skipped"
                : failed === i
                  ? "Fail"
                  : "Pass";
            return (
              <tr key={i} data-selected={!!frame && frame.cycle === selected}>
                <td>
                  {frame ? (
                    <button
                      aria-label={`Inspect scan ${frame.cycle}`}
                      aria-pressed={frame.cycle === selected}
                      onClick={() => inspect(frame.cycle)}
                    >
                      #{frame.cycle}
                    </button>
                  ) : (
                    "—"
                  )}
                </td>
                <td>{stimulus(suite, test, call)}</td>
                <td>{literal(call.expected)}</td>
                <td>{frame ? literal(frame.values[suite.output]) : "—"}</td>
                <td
                  className={
                    failed === i
                      ? "unit-fail"
                      : frame
                        ? "unit-pass"
                        : "unit-idle"
                  }
                >
                  {status}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="unit-verdict" data-failed={failed !== undefined}>
        {failed !== undefined ? (
          <>
            <strong>
              Assertion {failed + 1} failed · {suite.output}
            </strong>
            <p>{failure}</p>
          </>
        ) : !result ? (
          <p>
            Run this case to compare <code>{suite.output}</code> with the
            expected values.
          </p>
        ) : (
          <p>
            <code>{suite.output}</code> matched every assertion in this case.{" "}
            {suite.defect
              ? "The injected defect escaped this test. Try another case or parameter."
              : "Select a scan to inspect its execution."}
          </p>
        )}
      </div>
    </div>
  );
}

function Pipeline({ run }: { run?: TestRun }) {
  const code = run?.exitCode;
  return (
    <div className="lab-panel unit-pipeline">
      <div className="panel-title">
        <Workflow />
        Simulated CI gate
        <span>
          {code === undefined
            ? "Suite required"
            : code === 0
              ? "Pass · 0"
              : "Stop · 255"}
        </span>
      </div>
      <div>
        <code>apax install --immutable</code>
        <code>apax make</code>
        <code>apax test --filter "Category=Regression"</code>
      </div>
      <p>
        {code === undefined
          ? "Run the suite to evaluate the job."
          : code === 0
            ? "All regression cases passed. The job can proceed."
            : "An assertion failed. Block the next stage."}{" "}
        Restore and build are assumed successful. These commands illustrate a
        real job. No process runs here.
      </p>
    </div>
  );
}

interface Props extends Navigation {
  preset?: number;
  lesson: UnitLesson;
}

export function UnitLab({ lesson, navigate, preset }: Props) {
  const initial =
    lesson.id === "unit-axopen" ? (preset ?? lesson.initial) : lesson.initial;
  const [parameter, setParameter] = useState(initial);
  const exercise =
    lesson.id === "unit-axopen" ? exercises[parameter - 1] : undefined;
  const [caught, remember] = useState<number>();
  const [proved, setProved] = useState(false);
  const [defect, setDefect] = useState(false);
  const [index, select] = useState(0);
  const [cycle, inspect] = useState<number>();
  const suite = planSuite(lesson.id, parameter, defect);
  const [run, setRun] = useState<TestRun | undefined>(() => runTests(suite));
  const [example, setExample] = useState(true);
  const test = suite.tests[index];
  const result = run?.results.find((r) => r.name === test.name);
  const frame =
    result?.frames.find((f) => f.cycle === cycle) ?? result?.frames.at(-1);
  const code = testSource(suite, test);
  const activeLine =
    result && frame
      ? observationLine(
          code,
          suite,
          test,
          frame.cycle - 1 - Number(result.setup),
        )
      : undefined;
  const failed =
    run?.results.filter((r) => r.failure !== undefined).length ?? 0;
  const passed = (run?.results.length ?? 0) - failed;

  function choose(i: number) {
    select(i);
    inspect(undefined);
  }
  function configure(value: number, inject: boolean) {
    if (value !== parameter) remember(undefined);
    setProved(false);
    setParameter(value);
    setDefect(inject);
    inspect(undefined);
    setRun(undefined);
    setExample(false);
  }
  function execute(all: boolean) {
    const next = runTests(suite, all ? undefined : test.name);
    const check = compareSuite(suite, next, caught);
    remember(check.caught);
    setProved(check.passed);
    useProgress.getState().record(lesson.id, check.passed);
    const firstFailure = next.results.findIndex((r) => r.failure !== undefined);
    choose(all && firstFailure >= 0 ? firstFailure : index);
    setRun(next);
    setExample(false);
  }
  return (
    <div className="interactive-lab unit-lab">
      <LabIntro
        lesson={lesson}
        list={unitLessons}
        navigate={navigate}
        label="Choose AxUnit lesson"
      />
      <div className="exercise-goal" aria-live="polite">
        <b>Regression check</b>{" "}
        {proved
          ? "Demonstrated. The same parameter exposed the defect and passed the repaired suite."
          : caught === parameter
            ? "Fault reproduced. Turn off the defect and run the entire suite with this same setting."
            : "Predict the first failure. Catch an injected defect, then run the corrected suite at the same setting."}
      </div>
      <div className="lab-panel unit-runner">
        <div className="unit-actions">
          <div className="unit-badge">
            <strong>
              <FlaskConical />
              Browser simulation
            </strong>
            <span>AxUnit-ST 10.0.142 · S7 catalog 2610.2.0</span>
          </div>
          <div className="action-group">
            <button className="lab-button run" onClick={() => execute(false)}>
              <Play />
              Run selected
            </button>
            <button className="lab-button" onClick={() => execute(true)}>
              <ListChecks />
              Run suite
            </button>
            <button
              className="lab-button"
              onClick={() => {
                remember(undefined);
                configure(initial, false);
                choose(0);
              }}
            >
              <RotateCcw />
              Reset
            </button>
          </div>
        </div>
        <div className="unit-summary">
          <p>
            TypeScript simulates the examples. No ST compiler, AxUnit process or
            PLC is connected.
          </p>
          <span role="status">
            {example
              ? "Example suite"
              : !run
                ? "Ready"
                : run.results.length === 1
                  ? "Selected test"
                  : "Suite"}{" "}
            · <b className="unit-pass">{passed} passed</b> ·{" "}
            <b className={failed ? "unit-fail" : "unit-idle"}>
              {failed} failed
            </b>
          </span>
        </div>
      </div>
      <div className="unit-grid">
        <div className="lab-panel unit-explorer">
          <div className="panel-title">
            <TestTubes />
            Test explorer<span>{suite.tests.length} tests</span>
          </div>
          <div role="group" aria-label="Test cases">
            {suite.tests.map((t, i) => (
              <button
                key={t.name}
                aria-pressed={index === i}
                onClick={() => choose(i)}
              >
                <Status result={run?.results.find((r) => r.name === t.name)} />
                {t.name}
              </button>
            ))}
          </div>
          <div className="unit-options">
            <label className="cycle-select">
              {lesson.control}
              <select
                aria-label={lesson.control}
                value={parameter}
                onChange={(e) => configure(Number(e.target.value), defect)}
              >
                {lesson.options.map((n) => (
                  <option key={n} value={n}>
                    {exercise ? exercises[n - 1].component : n}
                  </option>
                ))}
              </select>
            </label>
            <button
              role="switch"
              aria-checked={defect}
              aria-label="Inject defect"
              onClick={() => configure(parameter, !defect)}
            >
              <span className="input-track" />
              Inject defect
            </button>
            <p>{lesson.fault}</p>
            {exercise && <p>{exercise.goal}</p>}
          </div>
        </div>
        <Assertions
          suite={suite}
          test={test}
          result={result}
          selected={frame?.cycle}
          inspect={inspect}
          failure={
            exercise
              ? lesson.failure + " " + exercise.guidance[1]
              : lesson.failure
          }
        />
      </div>
      {lesson.id === "unit-ci" && <Pipeline run={run} />}
      {frame && result && (
        <Trace
          program={suite.program(test)}
          signals={suite.signals}
          history={result.frames}
          selected={frame}
          inspect={inspect}
          sampleLabel={stimulus(suite, test, frame)}
        />
      )}
      {result && (
        <p className="unit-clock">
          Each call occupies a {suite.period} ms slot in the simulated timeline.
          Real AxUnit calls have no fixed scan interval.
        </p>
      )}
      <div className="unit-code" key={test.name}>
        <div className="lab-panel editor-panel">
          <div className="panel-title">
            <CodeXml />
            Implementation<span>src/ · ST</span>
          </div>
          <StructuredText
            label="Implementation under test"
            code={implementation(suite)}
          />
        </div>
        <div className="lab-panel editor-panel">
          <div className="panel-title">
            <FileCode2 />
            AxUnit-ST test<span>test/ · ST</span>
          </div>
          <StructuredText
            label="AxUnit test code"
            code={code}
            activeLine={activeLine}
          />
        </div>
      </div>
      <div className="lab-panel unit-notes">
        <div className="panel-title">
          <BookOpen />
          Siemens documentation<span>AxUnit-ST 10.0.142</span>
        </div>
        <p>{lesson.detail}</p>
        <div>
          {lesson.sources.map(([label, key]) => (
            <a
              key={key}
              href={siemens + unitDocs[key]}
              target="_blank"
              rel="noreferrer"
            >
              {label}
              <ExternalLink />
            </a>
          ))}
          <a href={siemens + unitDocs.catalog} target="_blank" rel="noreferrer">
            Catalog versions
            <ExternalLink />
          </a>
        </div>
      </div>
    </div>
  );
}
