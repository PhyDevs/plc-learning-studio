import { PathNavigation } from "./pathNavigation";
import { ArrowRight, BookOpen, Check, Route } from "lucide-react";
import { useContext, useState } from "react";
import { byLesson, path, stages } from "../content/path";
import { lessons } from "../content/labs";
import {
  covered,
  exerciseCount,
  hasExercise,
  recommend,
  type ProgressRecord,
} from "../learning";
import { useProgress } from "../store";
import type { Lesson } from "../model";
import type { Navigation } from "./LabIntro";
import "./learning.css";

function status(p: ProgressRecord, id: string) {
  if (p.demonstrated.includes(id)) return "Demonstrated";
  if (p.practiced.includes(id))
    return p.read.includes(id) ? "Read · Practiced" : "Practiced";
  if (p.read.includes(id)) return "Read";
  return "New";
}

export function LearningPath({ go }: { go: (index: number) => void }) {
  const p = useProgress();
  const next = recommend(p);
  const [open, toggle] = useState(false);
  return (
    <div className="learning-path">
      <button
        className="path-toggle"
        aria-expanded={open}
        onClick={() => toggle(!open)}
      >
        <Route /> Learning path <span>{stages.length} stages</span>
        <span className="ml-auto">{open ? "Hide path" : "Show path"}</span>
      </button>
      <div className="path-stats">
        <span>
          <b>{p.read.length}</b> / {path.length} read
        </span>
        <span>
          <b>{p.practiced.length}</b> / {exerciseCount} practiced
        </span>
        <span>
          <b>{p.demonstrated.length}</b> / {exerciseCount} demonstrated
        </span>
      </div>
      {open && (
        <div className="stages">
          <p>
            Follow the prerequisites across modules or open any lesson. Mark
            reading yourself. Submitting a prediction, completing a workflow
            step, running a test or validating a diagnosis records practice.
            Pass the lesson check to demonstrate that specific skill. Reading or
            demonstrating advances the path. Unfinished checks return for
            practice.
          </p>
          {stages.map(({ title, outcome, steps }, i) => (
            <details key={title} open={next?.step.stage === i}>
              <summary>
                <b>{String(i + 1).padStart(2, "0")}</b> {title}
                <span>
                  {steps.filter((s) => covered(p, s.lesson.id)).length} /{" "}
                  {steps.length}
                </span>
              </summary>
              <p>{outcome}</p>
              {steps.map(({ lesson, module }) => (
                <button
                  key={lesson.id}
                  onClick={() => go(lessons.indexOf(lesson))}
                  aria-current={
                    next?.step.lesson === lesson ? "step" : undefined
                  }
                >
                  <span>{module}</span>
                  {lesson.title}
                  <span>{status(p, lesson.id)}</span>
                </button>
              ))}
            </details>
          ))}
        </div>
      )}
    </div>
  );
}

export function ReadingButton({ id }: { id: string }) {
  const { read, toggleRead } = useProgress();
  const checked = read.includes(id);
  return (
    <button
      className="lab-button"
      aria-pressed={checked}
      onClick={() => toggleRead(id)}
    >
      {checked ? <Check /> : <BookOpen />}
      {checked ? "Read · Undo" : "Mark read"}
    </button>
  );
}

type Props = Navigation & { lesson: Lesson };
export function Connections({ lesson, navigate }: Props) {
  const p = useProgress();
  const step = byLesson.get(lesson.id)!;
  const { related, requires, stage, design } = step;
  function link(id: string) {
    const target = byLesson.get(id)!;
    return (
      <button
        key={id}
        onClick={() =>
          navigate(lessons.indexOf(target.lesson) - lessons.indexOf(lesson))
        }
      >
        {target.module} · {target.lesson.title} <ArrowRight />
      </button>
    );
  }
  return (
    <details className="connections">
      <summary>
        <span>Learning path · Stage {stage + 1}</span>
        <span>Design &amp; connections</span>
        {hasExercise(lesson.id) && (
          <span className="evidence" aria-live="polite">
            {p.practiced.includes(lesson.id) ? "Practiced" : "Practice pending"}
            {p.demonstrated.includes(lesson.id) && " · Demonstrated"}
          </span>
        )}
      </summary>
      <div>
        <small>{stages[stage].title}</small>
        <strong>Design it yourself · Instructor guidance</strong>
        <p>{design}</p>
        {lesson.id === "axopen-roadmap" && (
          <p className="mt-2">
            Only this orientation can be marked read here. Exploring a
            declaration earns no exercise credit.
          </p>
        )}
        {lesson.id.startsWith("axopen-") &&
          !lesson.id.startsWith("axopen-read-") &&
          hasExercise(lesson.id) && (
            <p className="mt-2">
              In Simulation, use Predict &amp; replay to check both
              observations. Then open Reconstruct and compare the first failed
              call across the three designs.
            </p>
          )}
        {!!requires.length && (
          <div>
            <strong>Prerequisites</strong>
            {requires.map(link)}
          </div>
        )}
        {!!related.length && (
          <div>
            <strong>Related work</strong>
            {related.map(link)}
          </div>
        )}
        <NextStep lesson={lesson} />
      </div>
    </details>
  );
}

export function NextStep({ lesson }: { lesson: Lesson }) {
  const { follow } = useContext(PathNavigation);
  const next = recommend(useProgress(), lesson.id);
  if (!next) return null;
  const { step, reason } = next;
  return (
    <div className="path-next">
      <span>
        {reason} · {step.module}
      </span>
      <button onClick={() => follow(lessons.indexOf(step.lesson))}>
        {step.lesson.title} <ArrowRight />
      </button>
    </div>
  );
}
