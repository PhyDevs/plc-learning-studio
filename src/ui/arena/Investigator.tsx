import { useState } from "react";
import { History, Play, RotateCcw, TerminalSquare } from "lucide-react";
import { Playback, useController } from "../runtime/Playback";
import { incidents, type Variant } from "../../simulation/arena";
import {
  commands,
  execute,
  type Command,
  type Run,
} from "../../simulation/ax/workspace";
import { axWatch } from "../../simulation/arenaAx";
import { checkpoint, projectExcerpt } from "../../content/arena";
import { Editor, Watch } from "../runtime/Inspector";
import { Trace } from "../runtime/Trace";

interface ScanProps {
  id: string;
  code: string;
  variant: Variant;
  probe: number;
}

export function ScanInspector({ id, code, variant, probe }: ScanProps) {
  const incident = incidents[id];
  const [program] = useState(() => incident.program(variant));
  const controller = useController(program, incident.probes[probe].commands);
  const { plc, frame, toggle, inspect, reset } = controller;
  return (
    <>
      <div className="lab-panel transport">
        <Playback controller={controller} />
        <div className="cycle-select">
          <button className="lab-button" onClick={() => reset(true)}>
            <History />
            Replay
          </button>
        </div>
        <code className="ml-auto">
          #{plc.cycle} · next at {plc.elapsed} ms
        </code>
      </div>
      <div className="inspectors">
        <Editor code={code} field={plc.field} toggle={toggle} />
        <Watch frame={frame} program={program} />
      </div>
      <Trace
        program={program}
        history={plc.history}
        signals={incident.signals}
        selected={frame}
        inspect={inspect}
      />
      <p className="model-note">
        Replay loads the recorded inputs. Reset clears memory for manual steps.
        Switches affect the next live scan. The ST excerpts have predefined
        TypeScript equivalents.
      </p>
    </>
  );
}

export function ProjectInspector({ sample }: { sample: Run }) {
  const [run, setRun] = useState(sample);
  const [command, setCommand] = useState<Command>(sample.command ?? "install");
  const [selected, pick] = useState<number>();
  const stage = selected ?? run.stages.length - 1;
  const actions: Command[] = ["install", "frozen", "tree", "make"];
  if (sample.command === "align") actions.push("align");
  return (
    <>
      <div className="inspectors">
        <div className="lab-panel editor-panel">
          <div className="panel-title">Project excerpts · 2610.2.0</div>
          <pre tabIndex={0}>{projectExcerpt(run.workspace)}</pre>
        </div>
        <div className="lab-panel watch-panel">
          <div className="panel-title">Workspace watch</div>
          <table aria-label="Workspace watch">
            <tbody>
              {Object.entries(axWatch(run.workspace)).map(([key, value]) => (
                <tr key={key}>
                  <th scope="row">{key}</th>
                  <td>{value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="lab-panel arena-project">
        <div className="panel-title">
          <TerminalSquare />
          Simulated terminal
        </div>
        <div className="transport">
          <label className="cycle-select">
            Command
            <select
              value={command}
              onChange={(e) => setCommand(e.target.value as Command)}
            >
              {actions.map((key) => (
                <option key={key} value={key}>
                  {commands[key]}
                </option>
              ))}
            </select>
          </label>
          <button
            className="lab-button run"
            onClick={() => {
              pick(undefined);
              setRun(execute(run.workspace, command));
            }}
          >
            <Play />
            Run
          </button>
          <button
            className="lab-button"
            onClick={() => {
              pick(undefined);
              setRun(sample);
              setCommand(sample.command ?? "install");
            }}
          >
            <RotateCcw />
            Reset
          </button>
        </div>
        <div className="panel-title">
          Execution trace · {run.command && commands[run.command]}
          <span>{run.blocked ? "Stopped" : "Complete"}</span>
        </div>
        <div className="transport">
          {run.stages.map((s, i) => (
            <button
              className="lab-button"
              key={i}
              aria-pressed={i === stage}
              onClick={() => pick(i)}
            >
              {i + 1}. {s.title}
            </button>
          ))}
        </div>
        <p>{checkpoint(run, stage)}</p>
      </div>
    </>
  );
}
