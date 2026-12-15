import { runtimePredictions } from "../../content/predictions";
import { PredictionCheck } from "../PredictionCheck";
import { docs, siemens } from "../../content/ax/docs";
import { historyLimit } from "../../simulation/runtime";
import { History } from "lucide-react";
import { useController, Playback } from "./Playback";
import { runtimeLessons, type RuntimeLesson } from "../../content/runtime";
import { programs } from "../../simulation/programs";
import { LabIntro } from "../LabIntro";
import { Editor, Watch } from "./Inspector";
import { Trace } from "./Trace";
import "./runtime.css";

interface LabProps {
  lesson: RuntimeLesson;
  navigate: (offset: number) => void;
}

export function RuntimeLab({ lesson, navigate }: LabProps) {
  const controller = useController(programs[lesson.id], lesson.example);
  const {
    plc,
    program,
    playing,
    frame,
    example,
    step,
    reset,
    toggle: flip,
    inspect,
  } = controller;
  return (
    <div className="interactive-lab runtime-lab">
      <LabIntro
        list={runtimeLessons}
        lesson={lesson}
        label="Choose runtime lesson"
        first
        navigate={navigate}
      />
      <PredictionCheck
        id={lesson.id}
        trial={runtimePredictions[lesson.id]}
        controller={controller}
      />
      <div className="transport lab-panel">
        <Playback controller={controller} />
        {program.retained && (
          <button className="lab-button" onClick={() => step(true)}>
            <History />
            Warm restart
          </button>
        )}
        <div className="status-group">
          <span className={playing ? "playing" : ""}>
            <span className="dot" />
            {playing ? "Running" : example ? "Paused example" : "Paused"}
          </span>
          <code>
            #{plc.cycle} · next at {plc.elapsed} ms
          </code>
        </div>
      </div>
      <div className="inspectors">
        <Editor code={lesson.st} field={plc.field} toggle={flip} />
        <Watch frame={frame} program={program} />
      </div>
      <Trace
        program={program}
        history={plc.history}
        signals={lesson.signals}
        selected={frame}
        inspect={inspect}
      />
      <div className="model-note">
        <button onClick={() => reset(true)}>
          <History />
          Load example
        </button>
        <p>
          Playback runs at 2 scans/s. Inspect any of the last {historyLimit}{" "}
          scans. Input changes and steps continue from the latest scan.
        </p>
      </div>
      <p className="runtime-foot">
        These IEC-style Structured Text excerpts run as predefined TypeScript
        models. No compiler or controller is connected.
        {lesson.axTimer && (
          <>
            {" "}
            This model checks expiry on invocation at elapsed time ≥ PT. The
            exact boundary is a lab convention. Siemens System.Timer uses signal
            and duration (LTIME).{" "}
            <a
              className="underline"
              href={siemens + docs[lesson.axTimer]}
              target="_blank"
              rel="noreferrer"
            >
              See the AX {lesson.axTimer} documentation
            </a>
            .
          </>
        )}
      </p>
    </div>
  );
}
