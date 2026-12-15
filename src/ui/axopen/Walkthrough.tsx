import { useProgress } from "../../store";
import { observations } from "../../content/axopen/observations";
import { PredictionField } from "../PredictionCheck";
import { useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import {
  sourceURL,
  type Declaration,
  type Registry,
} from "../../content/axopen";
import type { Readings, Passage } from "../../content/axopen/coverage";
import { StructuredText } from "../runtime/Inspector";

export function STReading({
  passage,
  registry,
  title,
}: {
  passage: Passage;
  registry: Registry;
  title: string;
}) {
  const { first, last, path, code } = passage;
  const lines = code
    .replaceAll("\t", "    ")
    .split("\n")
    .map((line) =>
      line.trimStart().startsWith("{#ix-") ? "" : line.trimEnd(),
    );
  const indent = Math.min(
    ...lines.filter((l) => l.trim()).map((l) => l.search(/\S/)),
  );
  return (
    <div className="axo-study">
      <div className="editor-panel lab-panel">
        <div className="axo-citation">
          <span>
            {path.includes("/ctrl/test/")
              ? "ST fixture"
              : path.includes("/showcase/")
                ? "Showcase"
                : "PLC source"}
          </span>
          <a
            href={sourceURL(registry, path, first) + "-L" + last}
            title={path}
            target="_blank"
            rel="noreferrer"
          >
            {path.split("/").at(-1)} · L{first}–{last}
          </a>
        </div>
        <StructuredText
          code={lines.map((l) => l.slice(indent)).join("\n")}
          firstLine={first}
          label={title}
        />
      </div>
    </div>
  );
}

export function Walkthrough({
  id,
  registry,
  item,
  readings,
  explore,
}: {
  registry: Registry;
  id: string;
  item: Declaration;
  readings: Readings;
  explore: (id: string) => void;
}) {
  const [step, choose] = useState(0);
  const pages = readings.chapters[item.id];
  const current = pages[step];
  return (
    <div className="axo-study">
      <div className="axo-stats">
        <button className="lab-button" onClick={() => explore(item.id)}>
          <ArrowLeft /> Component explorer
        </button>
        <strong>
          Source walkthrough · {registry.upstream.commit.slice(0, 10)}
        </strong>
        <span>Static ST reading · No execution</span>
      </div>
      <div className="lab-panel axo-inspect">
        <div className="axo-links" role="group" aria-label="Source passages">
          {pages.map((p, i) => (
            <button
              key={p.title}
              onClick={() => choose(i)}
              aria-pressed={i === step}
            >
              {i + 1} · {p.title}
            </button>
          ))}
        </div>
        <EvidenceCheck id={id} current={current} />
        <h2>{current.title}</h2>
        <p>{current.note}</p>
        <STReading
          passage={current}
          registry={registry}
          title={current.title}
        />
        <div className="axo-paging">
          <button
            className="lab-button"
            disabled={!step}
            onClick={() => choose(step - 1)}
          >
            <ArrowLeft /> Previous passage
          </button>
          <span>
            {step + 1} / {pages.length}
          </span>
          <button
            className="lab-button"
            disabled={step === pages.length - 1}
            onClick={() => choose(step + 1)}
          >
            Next passage <ArrowRight />
          </button>
        </div>
        <div className="axo-links">
          Inspect the declaration
          <button onClick={() => explore(item.id)}>
            {item.methods.length} declared methods · {item.examples.length}{" "}
            showcase files · {item.tests.length} fixture files
          </button>
        </div>
        {item.dependencies.length > 0 && (
          <div className="axo-links">
            PLC dependencies
            {item.dependencies.map((id) => (
              <button key={id} onClick={() => explore(id)} title={id}>
                {id.split(".").at(-1)}
              </button>
            ))}
          </div>
        )}
        <p className="axo-step-note">
          Explanations interpret the pinned source. Non-PLC annotations are
          hidden. Examples and fixture files show references. Upstream tests
          were not run.
        </p>
      </div>
    </div>
  );
}

function EvidenceCheck({
  id,
  current,
}: {
  id: string;
  current: Passage & { title: string };
}) {
  const task = observations[id];
  const [prediction, set] = useState("");
  const [attempt, feedback] = useState<{
    matched: boolean;
    located: boolean;
    passage: string;
  }>();
  return (
    <details className="skill-check">
      <summary>Trace a case in the source</summary>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const matched =
            typeof task.expected === "number"
              ? Number(prediction) === task.expected
              : String(task.expected) === prediction;
          const line = current.code.split("\n")[task.line - current.first];
          const located =
            task.passage === current.title && !!line?.includes(task.statement);
          feedback({ matched, located, passage: current.title });
          useProgress.getState().record(id, matched && located);
        }}
      >
        <p>{task.question}</p>
        <p>
          Select the passage above that contains the operation. Submit your
          prediction for this paper trace of the pinned ST.
        </p>
        <div className="check-inputs">
          <PredictionField
            name="Predicted result"
            bit={typeof task.expected === "boolean"}
            value={prediction}
            change={(v) => {
              set(v);
              feedback(undefined);
            }}
          />
          <button className="lab-button run">Check evidence</button>
        </div>
        {attempt?.passage === current.title && (
          <div className="check-feedback" aria-live="polite">
            <strong>
              {attempt.located
                ? attempt.matched
                  ? "Prediction and source match"
                  : "Source located · revisit the result"
                : "Find the supporting passage"}
            </strong>
            <p>
              {attempt.located
                ? "L" + task.line + " · " + task.reason
                : "Review the branch that directly determines the requested value. Select another passage above and check again."}
            </p>
          </div>
        )}
      </form>
    </details>
  );
}
