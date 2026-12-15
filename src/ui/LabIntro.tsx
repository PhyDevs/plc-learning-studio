import { usePathControls } from "./pathNavigation";
import { Connections, ReadingButton } from "./LearningPath";
import { covered } from "../learning";
import { useState } from "react";
import {
  ArrowRight,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  CircleHelp,
  FlaskConical,
} from "lucide-react";
import { useProgress } from "../store";
import type { Lesson } from "../model";

export interface Navigation {
  navigate: (offset: number) => void;
}
interface Props extends Navigation {
  list: Lesson[];
  lesson: Lesson;
  label: string;
  first?: boolean;
  last?: boolean;
}

export function LabIntro({
  list,
  lesson,
  label,
  first,
  last,
  navigate,
}: Props) {
  const progress = useProgress();
  const index = list.indexOf(lesson);
  const path = usePathControls(lesson);
  const [explain, setExplain] = useState(false);
  return (
    <>
      <div className="lesson-top">
        <div className="lesson-heading">
          <label className="lesson-picker">
            <BookOpen />
            Lesson {String(index + 1).padStart(2, "0")} / {list.length}
            <ChevronDown />
            <select
              aria-label={label}
              value={index}
              onChange={(event) => navigate(Number(event.target.value) - index)}
            >
              {list.map((l, i) => (
                <option value={i} key={l.id}>
                  {i + 1}. {l.title}
                  {covered(progress, l.id) ? " ✓" : ""}
                </option>
              ))}
            </select>
          </label>
          <h1>{lesson.title}</h1>
        </div>
        <div className="lesson-actions">
          <ReadingButton id={lesson.id} />
          <button
            className="lab-button"
            aria-label="Previous lesson"
            disabled={path ? !path.previous : first && index === 0}
            onClick={path?.previous ?? (() => navigate(-1))}
          >
            <ChevronLeft />
          </button>
          <button
            className="lab-button next"
            title={path?.title}
            onClick={path?.next ?? (() => navigate(1))}
          >
            {path?.label ??
              (last && index === list.length - 1 ? "Dashboard" : "Next lesson")}
            <ArrowRight />
          </button>
        </div>
      </div>
      <p className="lesson-concept">{lesson.concept}</p>
      <Connections lesson={lesson} navigate={navigate} />
      <div className="experiment">
        <div>
          <strong>
            <FlaskConical />
            Try it
          </strong>
          <p>{lesson.scenario}</p>
          <button aria-expanded={explain} onClick={() => setExplain(!explain)}>
            <CircleHelp />
            Why?
            <ChevronDown />
          </button>
        </div>
        {explain && <p>{lesson.explanation}</p>}
      </div>
    </>
  );
}
