import { componentPredictions } from "../../content/predictions";
import { PredictionCheck } from "../PredictionCheck";
import { transitions } from "../../content/axopen/transitions";
import { useState } from "react";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Boxes,
  ChevronRight,
  ExternalLink,
  History,
  ListTree,
  TestTubes,
} from "lucide-react";
import { sourceURL, type Registry } from "../../content/axopen";
import {
  componentLessons,
  practiceLessons,
  type ComponentLesson,
  type PracticeId,
} from "../../content/axopen/lessons";
import { experiments } from "../../content/axopen/experiments";
import { exercises, type Revision } from "../../content/axopen/rebuild";
import {
  implementation,
  testSource,
  observationLine,
} from "../../content/axunit/source";
import { benches } from "../../simulation/axopen/programs";
import { reconstruction } from "../../simulation/axopen/rebuild";
import { runTests } from "../../simulation/axunit";
import { Assertions } from "../axunit/UnitLab";
import { Playback, useController } from "../runtime/Playback";
import { StructuredText, Watch } from "../runtime/Inspector";
import { Trace } from "../runtime/Trace";
import LessonPanel from "./LessonPanel";
import "./practice.css";

type View = "Source lesson" | "Simulation" | "Reconstruct";
type Controller = ReturnType<typeof useController>;
interface Props {
  registry: Registry;
  component: PracticeId;
  study: (lesson: ComponentLesson) => void;
  review: (parameter: number) => void;
  returnToExplorer: () => void;
}

export default function Practice(props: Props) {
  const { registry, component, returnToExplorer, review } = props;
  const guide = componentLessons.find((l) => l.component === component);
  const item = registry.components.find((c) => c.id === component)!;
  const parameter = exercises.findIndex((e) => e.component === item.name) + 1;
  const experiment = experiments[component];
  const [view, setView] = useState<View>(
    guide ? "Source lesson" : "Simulation",
  );
  const controller = useController(
    benches[component],
    experiment.example,
    true,
  );
  const [revision, setRevision] = useState<Revision>(0);
  function open(next: View) {
    if (controller.playing) controller.playPause();
    setView(next);
  }
  return (
    <>
      <div className="axo-modes" role="group" aria-label="Component activities">
        {guide && (
          <button
            aria-pressed={view === "Source lesson"}
            onClick={() => open("Source lesson")}
          >
            <BookOpen />
            Source lesson
          </button>
        )}
        <button
          aria-pressed={view === "Simulation"}
          onClick={() => open("Simulation")}
        >
          <Activity />
          Simulation
        </button>
        <button
          aria-pressed={view === "Reconstruct"}
          onClick={() => open("Reconstruct")}
        >
          <Boxes />
          Reconstruct
        </button>
      </div>
      {view === "Source lesson" && guide ? (
        <LessonPanel {...props} component={guide.component} />
      ) : (
        <div className="axo-practice">
          <div className="axo-stats">
            <button className="lab-button" onClick={returnToExplorer}>
              <ArrowLeft /> Component explorer
            </button>
            <strong>Browser simulation · Simplified ST behavior</strong>
            <span>No PLC or hardware. Educational use only.</span>
          </div>
          {view === "Simulation" ? (
            <Simulator component={component} controller={controller} />
          ) : (
            <Rebuild
              key={revision}
              parameter={parameter}
              revision={revision}
              change={setRevision}
              review={() => review(parameter)}
            />
          )}
          <div className="axo-evidence">
            <strong>Pinned ST · {registry.upstream.commit.slice(0, 10)}</strong>
            {experiment.evidence.map(([label, first, last, path]) => (
              <a
                key={label}
                href={
                  sourceURL(registry, path ?? item.source, first) + "-L" + last
                }
                target="_blank"
                rel="noreferrer"
              >
                {label} · L{first}–{last} <ExternalLink />
              </a>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

function Simulator({
  component,
  controller,
}: {
  component: PracticeId;
  controller: Controller;
}) {
  const { plc, frame, step, inspect, reset, toggle, playing } = controller;
  const program = benches[component];
  const { prompt, limits } = experiments[component];
  const { methods, faults } = program;
  const levels = Object.keys(program.inputs).filter(
    (k) => !methods.includes(k) && !faults.includes(k),
  );
  function switches(label: string, keys: string[]) {
    if (!keys.length) return null;
    return (
      <div className="field-bar" role="group" aria-label={label}>
        <strong>{label}</strong>
        {keys.map((key) => (
          <button
            key={key}
            role="switch"
            aria-checked={plc.field[key]}
            onClick={() => toggle(key)}
          >
            <span className="input-track" />
            {key}
          </button>
        ))}
      </div>
    );
  }
  return (
    <>
      <p className="axo-prompt">{prompt}</p>
      <PredictionCheck
        id={practiceLessons.find((l) => l.component === component)!.id}
        trial={componentPredictions[component]}
        controller={controller}
      />
      <div className="transport lab-panel">
        <Playback controller={controller} />
        <button className="lab-button" onClick={() => reset(true)}>
          <History />
          Load example
        </button>
        <div className="status-group">
          <span>{playing ? "Playing · 2 scans/s" : "Paused"}</span>
          <code>
            #{plc.cycle} · {plc.elapsed} ms
          </code>
        </div>
      </div>
      <div className="axo-instruments">
        <div className="lab-panel">
          <div className="panel-title">
            <Boxes />
            Invoke for one scan
          </div>
          <div className="axo-methods">
            {methods.map((method) => (
              <button
                key={method}
                className="lab-button"
                onClick={() => step(false, { [method]: true })}
              >
                {method}
              </button>
            ))}
          </div>
          <p className="axo-hint">
            A button advances one scan and pauses. Switches persist until
            changed. Step continues from the latest scan.
          </p>
          {switches("Live inputs", levels)}
          {switches("Inject faults", faults)}
          <div className="axo-states">
            <strong>
              <ListTree />
              State path {frame && "· Scan " + frame.cycle}
            </strong>
            {frame ? (
              <ol aria-label="Observed state transitions">
                {frame.states?.map((s, i) => (
                  <li
                    key={i}
                    data-alert={
                      s === "Error" ||
                      s === "Step error" ||
                      s === "Sensor conflict"
                    }
                  >
                    {i > 0 && <ChevronRight />}
                    <span>{s}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p>Step or invoke a method to see its state transitions.</p>
            )}
            <details className="axo-map">
              <summary>State diagram · selected transitions</summary>
              {transitions[component].map(([from, condition, to]) => (
                <div key={from + condition}>
                  <span>{from}</span>
                  <small>
                    {condition}
                    <ArrowRight />
                  </small>
                  <span>{to}</span>
                </div>
              ))}
            </details>
          </div>
        </div>
        <Watch frame={frame} program={program} labels={program.labels} />
      </div>
      <Trace
        program={program}
        history={plc.history}
        signals={program.outputs}
        selected={frame}
        inspect={inspect}
        sampleLabel={
          frame
            ? Object.keys(frame.inputs)
                .filter((key) => frame.inputs[key])
                .join(" · ") || "All low"
            : undefined
        }
      />
      <p className="axo-limits">
        <b>Model boundaries</b> {limits}
      </p>
    </>
  );
}

const revisions = ["Naive block", "First repair", "Final design"] as const;
function Rebuild({
  parameter,
  revision,
  change,
  review,
}: {
  parameter: number;
  revision: Revision;
  change: (n: Revision) => void;
  review: () => void;
}) {
  const exercise = exercises[parameter - 1];
  const suite = reconstruction(parameter, revision);
  const { results } = runTests(suite);
  const failed = results.filter((r) => r.failure !== undefined);
  const [index, select] = useState(() =>
    Math.max(
      0,
      results.findIndex((r) => r.failure !== undefined),
    ),
  );
  const [cycle, inspect] = useState<number>();
  const result = results[index],
    test = suite.tests[index];
  const frame =
    result.frames.find((f) => f.cycle === cycle) ?? result.frames.at(-1)!;
  const code = testSource(suite, test);
  return (
    <div className="axo-rebuild unit-lab">
      <p className="axo-prompt">{exercise.goal}</p>
      <p className="axo-hint">
        Each revision reruns the same three cases on fresh instances. Inspect
        the first mismatch before applying a repair. Studio ST examples are
        uncompiled.
      </p>
      <div
        className="axo-links"
        role="group"
        aria-label="Reconstruction revisions"
      >
        {revisions.map((label, i) => (
          <button
            key={label}
            aria-pressed={revision === i}
            onClick={() => change(i as Revision)}
          >
            {i + 1} · {label}
          </button>
        ))}
        <strong role="status">
          {results.length - failed.length} passed · {failed.length} failed
        </strong>
      </div>
      <div className="axo-comparison">
        <div className="editor-panel lab-panel">
          <div className="panel-title">
            <Boxes />
            {revisions[revision]}
            <span>Studio ST</span>
          </div>
          <StructuredText
            label="Reconstruction block"
            code={implementation(suite)}
          />
        </div>
        <div>
          <div
            className="axo-links"
            role="group"
            aria-label="Reconstruction cases"
          >
            {results.map((r, i) => (
              <button
                key={r.name}
                aria-pressed={i === index}
                onClick={() => {
                  select(i);
                  inspect(undefined);
                }}
              >
                {r.name} · {r.failure === undefined ? "Pass" : "Fail"}
              </button>
            ))}
          </div>
          <Assertions
            suite={suite}
            test={test}
            result={result}
            selected={frame.cycle}
            inspect={inspect}
            failure={exercise.guidance[revision]}
          />
        </div>
      </div>
      {result.failure === undefined && (
        <p className="axo-prompt">{exercise.guidance[revision]}</p>
      )}
      <div className="axo-links">
        {revision < 2 && (
          <button
            className="lab-button"
            onClick={() => change(revision === 0 ? 1 : 2)}
          >
            Apply next repair <ArrowRight />
          </button>
        )}
        <button className="lab-button" onClick={review}>
          <TestTubes />
          Compare in AxUnit Lab
        </button>
        <span>
          Opens the final block. Inject the first repair there to reproduce case
          C.
        </span>
      </div>
      <div className="editor-panel lab-panel unit-code">
        <div className="panel-title">
          <TestTubes />
          AxUnit-ST example<span>Uncompiled</span>
        </div>
        <StructuredText
          code={code}
          label="Reconstruction test"
          activeLine={observationLine(code, suite, test, frame.cycle - 1)}
        />
      </div>
    </div>
  );
}
