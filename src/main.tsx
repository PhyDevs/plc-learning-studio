import { PathNavigation } from "./ui/pathNavigation";
import { axopenLessons } from "./content/axopen/lessons";
import { lazy, Suspense } from "react";
import { AxOpenLab } from "./ui/axopen/AxOpenLab";
import { unitLessons } from "./content/axunit/lessons";
import { arena } from "./content/arena";
import { Arena } from "./ui/arena/Arena";
import { axLessons } from "./content/ax/lessons";
import { createRoot } from "react-dom/client";
import { useEffect, useRef, useState } from "react";
import {
  Factory,
  Cpu,
  Network,
  LayoutDashboard,
  TerminalSquare,
  Bug,
  FlaskConical,
  Sun,
  Moon,
  ArrowRight,
  ChevronRight,
  Check,
  BookOpen,
  Activity,
  PanelLeft,
  X,
} from "lucide-react";
import { LearningPath, NextStep } from "./ui/LearningPath";
import { covered, recommend } from "./learning";
import { useProgress } from "./store";
import { labs, lessons, cellModule } from "./content/labs";
import { Controller } from "./ui/Controller";
import "./style.css";
import { runtimeLessons } from "./content/runtime";
import { RuntimeLab } from "./ui/runtime/RuntimeLab";
import { AxLab } from "./ui/ax/AxLab";
import { UnitLab } from "./ui/axunit/UnitLab";

const CellWorkspace = lazy(() => import("./ui/cell/CellWorkspace"));
const cellIndex = -2;
const icons = [Cpu, TerminalSquare, Bug, FlaskConical, Network];
const colors = ["#27d3ed", "#ad90ff", "#ffae62", "#43dca2", "#79aaff"];
function App() {
  const progress = useProgress();
  const { light, toggleTheme, sessionOnly } = progress;
  const [review, setReview] = useState<number>();
  const [following, setFollowing] = useState(false);
  const [index, setIndex] = useState(-1);
  const [open, setOpen] = useState(false);
  const cell = index === cellIndex;
  const lesson = lessons[index];
  const runtimeLesson = runtimeLessons.find((l) => l === lesson);
  const axLesson = axLessons.find((l) => l === lesson);
  const challenge = arena.find((c) => c === lesson);
  const unitLesson = unitLessons.find((l) => l === lesson);
  const axopenLesson = axopenLessons.find((l) => l === lesson);
  const interactive = lesson;
  const navLabel = axopenLesson
    ? "AXOpen lessons"
    : challenge
      ? "Challenges"
      : runtimeLesson
        ? "Runtime lessons"
        : unitLesson
          ? "AxUnit lessons"
          : "AX lessons";
  const pickerChanged = useRef(false);
  const section = useRef<HTMLElement>(null);
  useEffect(() => {
    if (pickerChanged.current)
      section.current
        ?.querySelector<HTMLSelectElement>(".lesson-picker select")
        ?.focus({ preventScroll: true });
    pickerChanged.current = false;
  }, [index]);
  const currentLesson = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLButtonElement>(null);
  const dashboard = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  useEffect(() => {
    if (open) (currentLesson.current ?? dashboard.current)?.focus();
    else if (wasOpen.current) menu.current?.focus({ preventScroll: true });
    wasOpen.current = open;
  }, [open]);
  useEffect(() => {
    const mobile = window.matchMedia("(max-width: 1050px)");
    function close() {
      setOpen(false);
    }
    mobile.addEventListener("change", close);
    return () => mobile.removeEventListener("change", close);
  }, []);
  useEffect(() => {
    currentLesson.current?.scrollIntoView({ block: "nearest" });
  }, [interactive, open]);
  const lab = labs.find((l) => l.lessons.includes(lesson));
  const count = lessons.filter((l) => covered(progress, l.id)).length;
  const percent = Math.round((count / lessons.length) * 100);
  const suggestion = recommend(progress);
  const next = suggestion ? lessons.indexOf(suggestion.step.lesson) : -1;
  const started = count > 0 || progress.practiced.length > 0;
  function follow(i: number) {
    go(i, undefined, true);
  }
  function go(i: number, preset?: number, onPath = false) {
    setFollowing(onPath);
    setReview(preset);
    pickerChanged.current =
      i !== index && !!document.activeElement?.matches(".lesson-picker select");
    setIndex(i);
    setOpen(false);
    window.scrollTo(0, 0);
  }
  return (
    <div
      className={light ? "light" : ""}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) setOpen(false);
      }}
    >
      {open && (
        <div
          className="overlay"
          aria-hidden="true"
          onClick={() => setOpen(false)}
        />
      )}
      <aside
        id="studio-navigation"
        className={`${open ? "show" : ""} ${interactive ? "lab-sidebar" : ""}`}
      >
        <div className="brand">
          <Activity size={33} />
          PLC Learning Studio
          {open && (
            <button
              className="close-menu"
              aria-label="Close navigation"
              onClick={() => setOpen(false)}
            >
              <X />
            </button>
          )}
        </div>
        <button
          ref={dashboard}
          className={!lesson && !cell ? "selected" : ""}
          onClick={() => go(-1)}
        >
          <LayoutDashboard />
          Dashboard
        </button>
        <small>Modules</small>
        {labs.map((l, i) => {
          const Icon = icons[i];
          return (
            <button
              key={l.name}
              className={lab === l ? "selected" : ""}
              onClick={() => go(lessons.indexOf(l.lessons[0]))}
            >
              <Icon color={colors[i]} />
              {l.name}
            </button>
          );
        })}
        <button
          className={cell ? "selected" : ""}
          onClick={() => go(cellIndex)}
        >
          <Factory color="#48caba" />
          {cellModule.name}
        </button>
        {interactive && (
          <nav aria-label={navLabel}>
            <small>{navLabel}</small>
            {lab!.lessons.map((l, i) => (
              <button
                key={l.id}
                ref={interactive === l ? currentLesson : undefined}
                aria-current={interactive === l ? "step" : undefined}
                onClick={() => go(lessons.indexOf(l))}
              >
                {covered(progress, l.id) ? (
                  <Check />
                ) : (
                  <span>{String(i + 1).padStart(2, "0")}</span>
                )}
                {l.title}
              </button>
            ))}
          </nav>
        )}
        <div className="mt-auto p-3">
          <div className="flex justify-between font-medium">
            Path coverage <b>{percent}%</b>
          </div>
          <progress
            aria-label="Overall progress"
            max={lessons.length}
            value={count}
          />
          <p>
            {count} of {lessons.length} read or demonstrated
            <br />
            Checks passed · {progress.demonstrated.length}
          </p>
        </div>
      </aside>
      <main inert={open}>
        <header>
          <button
            className="menu"
            ref={menu}
            aria-controls="studio-navigation"
            aria-expanded={open}
            aria-label="Toggle navigation"
            onClick={() => setOpen(!open)}
          >
            <PanelLeft />
          </button>
          Workspace <ChevronRight />
          <strong>{cell ? cellModule.name : (lab?.name ?? "Dashboard")}</strong>
          <button
            className="ml-auto"
            onClick={toggleTheme}
            aria-label="Toggle theme"
          >
            {light ? <Moon /> : <Sun />}
          </button>
        </header>
        {sessionOnly && (
          <p role="status" className="storage-note">
            Browser storage is unavailable. Changes to progress and theme will
            be lost on reload.
          </p>
        )}
        <PathNavigation.Provider value={{ following, follow }}>
          <section
            ref={section}
            key={axopenLesson ? "axopen" : index}
            className={interactive || cell ? "lab-workspace" : undefined}
          >
            {cell ? (
              <Suspense
                fallback={<p role="status">Loading production cell…</p>}
              >
                <CellWorkspace
                  openLesson={(id) =>
                    go(lessons.findIndex((item) => item.id === id))
                  }
                />
              </Suspense>
            ) : !lesson ? (
              <>
                <h1>Dashboard</h1>
                <div className="hero">
                  <Controller />
                  <div className="relative">
                    <small>
                      <span className="dot" />
                      {next < 0
                        ? "All read or demonstrated"
                        : started
                          ? suggestion?.reason === "Practice next"
                            ? "Practice next"
                            : "Continue learning"
                          : "Start here"}
                    </small>
                    <h2>
                      {
                        labs.find((l) =>
                          l.lessons.includes(lessons[Math.max(next, 0)]),
                        )?.name
                      }
                    </h2>
                    <p>{lessons[Math.max(next, 0)].title}</p>
                    <button
                      className="primary"
                      onClick={() => follow(Math.max(next, 0))}
                    >
                      {next < 0
                        ? "Review lessons"
                        : started
                          ? "Continue lesson"
                          : "Start lesson"}
                      <ArrowRight />
                    </button>
                  </div>
                </div>
                <LearningPath go={follow} />
                <h3>
                  Learning modules{" "}
                  <span>{String(labs.length + 1).padStart(2, "0")}</span>
                </h3>
                <div className="grid gap-4 md:grid-cols-2">
                  {labs.map((l, i) => {
                    const Icon = icons[i],
                      n = l.lessons.filter((t) =>
                        covered(progress, t.id),
                      ).length;
                    return (
                      <button
                        key={l.name}
                        className="card"
                        onClick={() => go(lessons.indexOf(l.lessons[0]))}
                      >
                        <div className="flex items-center gap-4">
                          <i
                            style={{
                              color: colors[i],
                              background: colors[i] + "19",
                            }}
                          >
                            <Icon />
                          </i>
                          <div>
                            <small>Module 0{i + 1}</small>
                            <h4>{l.name}</h4>
                          </div>
                          <ArrowRight className="ml-auto" />
                        </div>
                        <p>{l.summary}</p>
                        <div className="flex items-center gap-2 text-xs">
                          <BookOpen />
                          {n} / {l.lessons.length} covered
                          <progress
                            aria-label={l.name + " progress"}
                            value={n}
                            max={l.lessons.length}
                          />
                        </div>
                      </button>
                    );
                  })}
                  <button className="card" onClick={() => go(cellIndex)}>
                    <div className="flex items-center gap-4">
                      <i style={{ color: "#48caba", background: "#48caba19" }}>
                        <Factory />
                      </i>
                      <div>
                        <small>Module 06</small>
                        <h4>{cellModule.name}</h4>
                      </div>
                      <ArrowRight className="ml-auto" />
                    </div>
                    <p>{cellModule.summary}</p>
                    <div className="flex items-center gap-2 text-xs">
                      <Activity /> Open practice · No graded checks
                    </div>
                  </button>
                </div>
              </>
            ) : challenge ? (
              <Arena
                challenge={challenge}
                navigate={(offset) => go(index + offset)}
              />
            ) : axLesson ? (
              <AxLab
                lesson={axLesson}
                navigate={(offset) => go(index + offset)}
              />
            ) : runtimeLesson ? (
              <RuntimeLab
                lesson={runtimeLesson}
                navigate={(offset) => go(index + offset)}
              />
            ) : unitLesson ? (
              <UnitLab
                preset={review}
                lesson={unitLesson}
                navigate={(offset) => go(index + offset)}
              />
            ) : axopenLesson ? (
              <AxOpenLab
                review={(preset) =>
                  go(
                    lessons.findIndex((l) => l.id === "unit-axopen"),
                    preset,
                  )
                }
                lesson={axopenLesson}
                navigate={(offset) =>
                  go(index + offset === lessons.length ? -1 : index + offset)
                }
              />
            ) : null}
            {lesson && <NextStep lesson={lesson} />}
          </section>
        </PathNavigation.Provider>
      </main>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
