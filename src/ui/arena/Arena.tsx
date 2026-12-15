import { usePathControls } from "../pathNavigation";
import { useEffect, useState, useRef } from "react";
import {
  ArrowRight,
  Bug,
  Check,
  ChevronDown,
  ChevronLeft,
  Lightbulb,
  FlaskConical,
} from "lucide-react";
import { arena, projectExcerpt, type Investigation } from "../../content/arena";
import {
  incidents,
  verify,
  type Variant,
  type Check as Outcome,
} from "../../simulation/arena";
import { verifyAx } from "../../simulation/arenaAx";
import { Connections, ReadingButton } from "../LearningPath";
import { useProgress } from "../../store";
import { ScanInspector, ProjectInspector } from "./Investigator";
import "./arena.css";

type Patch = Exclude<Variant, "incident">;
interface Attempt {
  hypothesis: number;
  fix: Patch;
  results: Outcome[];
}
interface Props {
  challenge: Investigation;
  navigate: (offset: number) => void;
}
export function Arena({ challenge: c, navigate }: Props) {
  const { demonstrated, record } = useProgress();
  const index = arena.indexOf(c);
  const path = usePathControls(c);
  const solved = demonstrated.includes(c.id);
  const [hints, showHints] = useState(0);
  const [hypothesis, choose] = useState<number>();
  const [fix, change] = useState<Patch>();
  const [attempt, setAttempt] = useState<Attempt>();
  const [trial, showTrial] = useState(false);
  const [solution, reveal] = useState(false);
  const variant = trial && attempt ? attempt.fix : "incident";
  const feedback = useRef<HTMLDivElement>(null);
  const correction = useRef<HTMLDivElement>(null);
  useEffect(() => {
    feedback.current?.scrollIntoView({ block: "nearest" });
  }, [attempt]);
  useEffect(() => {
    correction.current?.scrollIntoView({ block: "nearest" });
  }, [solution]);
  const picker = useRef<HTMLSelectElement>(null);
  const [probe, chooseProbe] = useState(0);
  const [revision, replay] = useState(0);
  const checks = c.code ? undefined : verifyAx(c.id, variant);
  const cases = checks ?? incidents[c.id].probes;
  const sessionKey = [variant, probe, revision].join("-");
  function inspectTrial(index: number) {
    showTrial(true);
    chooseProbe(index);
    replay((n) => n + 1);
    picker.current?.focus({ preventScroll: true });
    picker.current?.scrollIntoView({ block: "start" });
  }
  const passed = attempt?.results.every((r) => r.passed);
  const diagnosed = attempt?.hypothesis === c.cause;
  function validate() {
    if (!fix || hypothesis === undefined) return;
    const results = c.code ? verify(c.id, fix) : verifyAx(c.id, fix);
    const failure = results.findIndex((r) => !r.passed);
    if (failure >= 0) chooseProbe(failure);
    replay((n) => n + 1);
    setAttempt({ hypothesis, fix, results });
    showTrial(true);
    record(c.id, hypothesis === c.cause && results.every((r) => r.passed));
  }
  return (
    <div className="interactive-lab arena">
      <div className="lesson-top">
        <div className="lesson-heading">
          <label className="lesson-picker">
            <Bug />
            Incident {String(index + 1).padStart(2, "0")} / {arena.length} ·{" "}
            {c.level}
            <ChevronDown />
            <select
              aria-label="Choose challenge"
              value={index}
              onChange={(event) => navigate(Number(event.target.value) - index)}
            >
              {arena.map((l, i) => (
                <option value={i} key={l.id}>
                  {i + 1}. {l.title}
                  {demonstrated.includes(l.id) ? " ✓" : ""}
                </option>
              ))}
            </select>
          </label>
          <h1>{c.title}</h1>
        </div>
        <div className="lesson-actions">
          <ReadingButton id={c.id} />
          {solved && (
            <strong>
              <Check />
              Solved
            </strong>
          )}
          <button
            className="lab-button"
            aria-label={
              path
                ? "Previous lesson"
                : index
                  ? "Previous challenge"
                  : "Previous lesson in SIMATIC AX Lab"
            }
            onClick={path?.previous ?? (() => navigate(-1))}
          >
            <ChevronLeft />
          </button>
          <button
            className="lab-button next"
            onClick={path?.next ?? (() => navigate(1))}
          >
            {path?.label ??
              (index === arena.length - 1 ? "AxUnit Lab" : "Next challenge")}
            <ArrowRight />
          </button>
        </div>
      </div>
      <p className="lesson-concept">{c.concept}</p>
      <Connections lesson={c} navigate={navigate} />
      <div className="arena-brief">
        <div>
          <small>Expected behavior</small>
          {c.scenario}
        </div>
        <div>
          <small>Reported behavior</small>
          {c.actual}
        </div>
      </div>
      <div className="arena-toolbar">
        <strong>
          {variant === "incident"
            ? "Original implementation"
            : "Trial implementation"}
        </strong>
        <label className="cycle-select">
          Case
          <select
            ref={picker}
            aria-label="Recorded case"
            value={probe}
            onChange={(e) => chooseProbe(Number(e.target.value))}
          >
            {cases.map((p, i) => (
              <option value={i} key={p.name}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        {attempt && (
          <button className="lab-button" onClick={() => showTrial(!trial)}>
            {trial ? "Inspect original" : "Inspect trial"}
          </button>
        )}
        <button
          className="lab-button ml-auto"
          onClick={() => showHints(hints + 1)}
          disabled={hints >= c.hints.length}
        >
          <Lightbulb />
          Hint {hints} / {c.hints.length}
        </button>
      </div>
      {!!hints && (
        <ol className="arena-hints">
          {c.hints.slice(0, hints).map((text) => (
            <li key={text}>{text}</li>
          ))}
        </ol>
      )}
      {c.code ? (
        <ScanInspector
          key={sessionKey}
          id={c.id}
          code={c.code[variant]}
          variant={variant}
          probe={probe}
        />
      ) : (
        <ProjectInspector key={sessionKey} sample={checks![probe].run} />
      )}
      <div className="lab-panel arena-investigation">
        <div className="panel-title">
          <FlaskConical />
          Test a diagnosis
        </div>
        <div className="arena-options">
          <fieldset>
            <legend>1 · Working hypothesis</legend>
            {c.hypotheses.map((text, i) => (
              <label key={text}>
                <input
                  type="radio"
                  name="hypothesis"
                  checked={i === hypothesis}
                  onChange={() => choose(i)}
                />
                {text}
              </label>
            ))}
          </fieldset>
          <fieldset>
            <legend>2 · Controlled change</legend>
            {(Object.keys(c.changes) as Patch[]).map((key) => (
              <label key={key}>
                <input
                  type="radio"
                  name="patch"
                  checked={fix === key}
                  onChange={() => change(key)}
                />
                {c.changes[key]}
              </label>
            ))}
          </fieldset>
        </div>
        <div className="arena-toolbar">
          <button
            className="lab-button run"
            onClick={validate}
            disabled={hypothesis === undefined || !fix}
          >
            <FlaskConical />
            Validate change
          </button>
          <p>
            Identify the cause and pass every check. Validation replays recorded
            cases independently of your manual inputs.
          </p>
        </div>
        {attempt && (
          <div ref={feedback} className="arena-feedback" role="status">
            <strong>
              {passed && diagnosed
                ? "Incident resolved"
                : passed
                  ? "Checks passed. Reconsider the cause."
                  : "One or more checks failed."}
            </strong>
            <p>
              Last trial · {c.hypotheses[attempt.hypothesis]} ·{" "}
              {c.changes[attempt.fix]}
            </p>
            {attempt.results.map((r, i) => (
              <div key={r.name} data-pass={r.passed}>
                <span>
                  <b>{r.passed ? "PASS" : "FAIL"}</b> {r.name}
                  {!r.passed ? " — " + r.details : ""}
                </span>
                <button
                  aria-label={"Inspect " + r.name}
                  onClick={() => inspectTrial(i)}
                >
                  Inspect <ArrowRight />
                </button>
              </div>
            ))}
            {passed && diagnosed && (
              <button
                className="lab-button next mt-3"
                onClick={path?.next ?? (() => navigate(1))}
              >
                Continue to{" "}
                {path?.title ?? arena[index + 1]?.title ?? "AxUnit Lab"}
                <ArrowRight />
              </button>
            )}
          </div>
        )}
      </div>
      <button
        aria-expanded={solution}
        className="arena-reveal"
        onClick={() => reveal(!solution)}
      >
        {solution ? "Hide solution" : "Reveal solution"}
        <ChevronDown />
      </button>
      {solution && (
        <div ref={correction} className="lab-panel arena-solution">
          <h2 className="text-base mt-0">Root cause</h2>
          <p>{c.explanation}</p>
          <h2 className="text-base mt-0">Corrected implementation</h2>
          <pre tabIndex={0}>
            {c.code?.repair ??
              projectExcerpt(verifyAx(c.id, "repair")[0].run.workspace)}
          </pre>
          {c.reference && (
            <a href={c.reference} target="_blank" rel="noreferrer">
              Siemens documentation ↗
            </a>
          )}
        </div>
      )}
    </div>
  );
}
