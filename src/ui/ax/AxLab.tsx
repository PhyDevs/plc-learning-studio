import { advance, workflows, projectEvidence } from "../../content/checkpoints";
import { useProgress } from "../../store";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  BookMarked,
  Check,
  ChevronRight,
  ExternalLink,
  GitBranch,
  ListTree,
  Play,
  RotateCcw,
  TerminalSquare,
  Wrench,
  X,
} from "lucide-react";
import { LabIntro, type Navigation } from "../LabIntro";
import {
  axLessons,
  legacySources,
  type AxLesson,
} from "../../content/ax/lessons";
import { docs, siemens } from "../../content/ax/docs";
import {
  changeSealLogic,
  commands,
  execute,
  parseCommand,
  repair,
  repairs,
  snapshot,
  start,
  type Command,
  type Run,
  type Workspace,
} from "../../simulation/ax/workspace";
import { Graph, ProjectView, useProjectExplorer } from "./ProjectView";
import "./ax.css";

function Checkpoints({ run }: { run?: Run }) {
  const [picked, pick] = useState<number>();
  const stages = run?.stages ?? [];
  const active = picked ?? stages.length - 1;
  return (
    <div className="ax-steps">
      <div className="panel-title">
        <ListTree />
        Execution trace
        <span>{run ? (run.blocked ? "Stopped" : "Complete") : "Ready"}</span>
      </div>
      {run ? (
        <>
          <div className="ax-stages">
            {stages.map((s, i) => (
              <button
                key={i}
                aria-pressed={i === active}
                onClick={() => pick(i)}
                data-error={run.blocked && i === stages.length - 1}
              >
                {run.blocked && i === stages.length - 1 ? <X /> : <Check />}
                {s.title}
              </button>
            ))}
          </div>
          <p>{stages[active].detail}</p>
        </>
      ) : (
        <p>
          Run a command, then select a checkpoint to inspect its inputs and
          effects. A failed check stops the trace.
        </p>
      )}
    </div>
  );
}

function Pipeline({ w }: { w: Workspace }) {
  const stages =
    w.scenario === "pipeline"
      ? [
          ["Locked restore", w.immutable],
          ["Build", w.built],
          ["Test", w.tested],
        ]
      : [
          ["Hardware compiled", w.hardware !== "source"],
          ["Hardware loaded", w.hardware === "loaded"],
          ["Software built", w.built],
          ["Transferred", w.deployed],
        ];
  return (
    <div className="ax-pipeline">
      {stages.map(([label, ready]) => (
        <span key={String(label)} data-ready={ready}>
          {ready ? <Check /> : <ChevronRight />}
          {label}
        </span>
      ))}
    </div>
  );
}

function suggestNext(run: Run, command: Command, actions: Command[]): Command {
  const { workspace, blocked } = run;
  if (workspace.scenario === "pipeline") {
    if (command === "install") return "frozen";
    if (command === "frozen") return blocked ? "install" : "make";
    if (blocked) return workspace.immutable ? "make" : "frozen";
  }
  if (command === "addTimer") return "make";
  if (
    blocked &&
    workspace.issue &&
    workspace.issue !== "pin" &&
    command !== "build"
  )
    return command;
  return actions[actions.indexOf(command) + 1] ?? actions[0];
}

function Workbench({ lesson, legacy }: { lesson: AxLesson; legacy: boolean }) {
  const scenario = legacy ? "legacy" : lesson.setup;
  const [w, setWorkspace] = useState(() => start(scenario));
  const explorer = useProjectExplorer(w, legacy ? "manifest" : lesson.file);
  const { open } = explorer;
  const actions: Command[] = legacy ? ["build", "install"] : lesson.actions;
  const [line, setLine] = useState<string>(commands[actions[0]]);
  const [checkpoint, reached] = useState(0);
  const goals = workflows[lesson.setup];
  const proof = projectEvidence[lesson.setup];
  const [submitted, setSubmitted] = useState<string>();
  const selected =
    explorer.entries.find((e) => e.id === explorer.file) ?? explorer.entries[0];
  const [history, setHistory] = useState<Run[]>([]);
  const [runNumber, setRunNumber] = useState(0);
  const [repaired, setRepaired] = useState(false);
  const last = history.at(-1);
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [last]);
  const c = snapshot(w);
  const fix = w.issue && w.issue !== "pin" ? repairs[w.issue] : null;
  const sources = legacy ? legacySources : lesson.sources;
  function submit(command: Command | null) {
    const run = execute(w, command);
    if (!legacy && command) {
      const next = advance(lesson.setup, checkpoint, run);
      reached(next);
      if (next > checkpoint) useProgress.getState().record(lesson.id, false);
      setSubmitted(undefined);
    }
    setWorkspace(run.workspace);
    setHistory([...history.slice(-5), run]);
    setRunNumber(runNumber + 1);
    setRepaired(false);
    if (command === null) setLine("");
    else {
      setLine(commands[suggestNext(run, command, actions)]);
      if (command === "tree" && !run.blocked) open("lock");
      if (command === "test" && run.stages.at(-1)?.title === "Test")
        open("tests");
      if (
        command === "addTimer" ||
        command === "align" ||
        command === "addCatalog"
      )
        open("manifest");
    }
  }
  function applyFix() {
    setWorkspace(repair(w));
    open(lesson.file);
    setRepaired(true);
    setLine(w.issue === "user" ? commands.hwCompile : commands.make);
  }
  return (
    <>
      <div className="ax-summary">
        <span>
          <GitBranch />
          {legacy ? "2510 comparison" : "2610 exercise"} · {c.version}
        </span>
        <span>Apax {c.apax}</span>
        <span data-ok={w.installed}>
          {w.installed
            ? "Installed"
            : w.lock === "stale"
              ? "Stale lock"
              : "Awaiting install"}
        </span>
      </div>
      {(scenario === "pipeline" || scenario === "deployment") && (
        <Pipeline w={w} />
      )}
      {scenario === "pipeline" && (
        <button
          className="lab-button ax-defect"
          role="switch"
          aria-checked={w.chainedTransitions}
          onClick={() => {
            setSubmitted(undefined);
            setWorkspace(changeSealLogic(w));
            setHistory([]);
            open("sealer");
            setLine(w.immutable ? commands.make : commands.frozen);
          }}
        >
          <span className="input-track" /> Inject chained transitions
        </button>
      )}
      <div className="ax-grid">
        <ProjectView {...explorer} />
        <Graph workspace={w} />
      </div>
      {!legacy && (
        <div className="exercise-goal" aria-live="polite">
          <b>
            Workflow · {checkpoint} / {goals.length}
          </b>{" "}
          {checkpoint < goals.length ? (
            <>
              {goals[checkpoint].instruction}
              <span> Follow in order. Reset to reproduce a skipped fault.</span>
            </>
          ) : !proof.valid(w) ? (
            "Project state changed. Restore the last successful outcome to check the evidence."
          ) : (
            <>
              {proof.prompt} Select the entry in the explorer above.
              <div className="check-inputs">
                <button
                  className="lab-button"
                  onClick={() => {
                    setSubmitted(selected.id);
                    useProgress
                      .getState()
                      .record(lesson.id, selected.id === proof.file);
                  }}
                >
                  Check project evidence
                </button>
                <span>{selected.path}</span>
              </div>
              {submitted === selected.id && (
                <p className="mt-2">
                  {submitted === proof.file
                    ? proof.explanation
                    : "This entry does not show the requested evidence. Compare the source, package records and generated outputs."}
                </p>
              )}
            </>
          )}
        </div>
      )}
      <div className="ax-console-grid">
        <div className="lab-panel ax-terminal">
          <div className="panel-title">
            <TerminalSquare />
            Simulated terminal<span>Local model</span>
          </div>
          <div
            ref={log}
            className="ax-log"
            role="log"
            aria-label="Simulation history"
          >
            {!history.length && (
              <p>
                No shell, registry or PLC connection. Use a suggestion or enter
                a supported command.
              </p>
            )}
            {history.map((run, i) => (
              <div key={i} data-error={run.blocked}>
                <code>
                  ❯ {run.command ? commands[run.command] : "Unsupported input"}
                </code>
                <p>{run.stages.at(-1)?.detail}</p>
              </div>
            ))}
          </div>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              submit(parseCommand(line));
            }}
          >
            <ChevronRight />
            <input
              aria-label="Simulated command"
              autoComplete="off"
              spellCheck={false}
              value={line}
              onChange={(event) => setLine(event.target.value)}
            />
            <button className="lab-button run" disabled={!line.trim()}>
              <Play />
              Run
            </button>
          </form>
          <div className="ax-suggestions">
            {actions.map((key) => (
              <button
                key={key}
                onClick={() => submit(key)}
                title={"Simulate " + commands[key]}
              >
                {commands[key]}
              </button>
            ))}
          </div>
        </div>
        <div className="lab-panel ax-execution">
          <Checkpoints run={last} key={runNumber} />
          {fix && (
            <button className="lab-button" onClick={applyFix}>
              <Wrench />
              {fix}
            </button>
          )}
          {repaired && (
            <div role="status">
              Exercise updated. Run again to check the change.
            </div>
          )}
        </div>
      </div>
      <div className="ax-docs">
        <strong>
          <BookMarked />
          Siemens documentation
        </strong>
        {sources.map(([label, key]) => (
          <a
            target="_blank"
            rel="noopener noreferrer"
            key={key}
            href={siemens + docs[key]}
          >
            {label}
            <ExternalLink />
          </a>
        ))}
      </div>
    </>
  );
}

export function AxLab({ lesson, navigate }: Navigation & { lesson: AxLesson }) {
  const [legacy, setLegacy] = useState(false);
  const [revision, reset] = useState(0);
  const [comparison, resetComparison] = useState(0);
  return (
    <div className="interactive-lab ax-lab">
      <LabIntro
        lesson={lesson}
        list={axLessons}
        label="Choose AX lesson"
        navigate={navigate}
      />
      <div className="ax-workspace">
        <div className="ax-actions">
          <button onClick={() => setLegacy(!legacy)}>
            {legacy ? "Return to 2610" : "Compare 2510"}
            <ArrowRight />
          </button>
          <button
            onClick={() =>
              legacy ? resetComparison(comparison + 1) : reset(revision + 1)
            }
          >
            <RotateCcw />
            Reset
          </button>
        </div>
        {legacy && (
          <p className="ax-compare">
            Separate 2510.3.0 snapshot. Compare @ax/sdk and the explicit Apax
            Build dependency with the 2610 SDK. Run apax build to see how this
            version reads targets from apax.yml.
          </p>
        )}
        <div hidden={legacy}>
          <Workbench key={revision} lesson={lesson} legacy={false} />
        </div>
        {legacy && (
          <Workbench key={"old" + comparison} lesson={lesson} legacy />
        )}
      </div>
      <p className="ax-disclaimer">
        Educational simulation with selected packages and explanatory
        checkpoints. Commands never leave this browser. No compiler, AxUnit
        process or PLC is connected.
      </p>
    </div>
  );
}
