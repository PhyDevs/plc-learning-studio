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
            #{plc.cycle} · {plc.elapsed} ms elapsed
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
          Playback runs at 2 scans/s. Each trace column shows one scan. Inputs
          affect the next live scan.
        </p>
      </div>
      <p className="runtime-foot">
        Each read-only Structured Text example has a predefined TypeScript
        simulation. No IEC compiler or controller connection is used.
      </p>
    </div>
  );
}
