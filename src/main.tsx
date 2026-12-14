import { unitLessons } from "./content/axunit/lessons";
import { arena } from "./content/arena";
import { Arena } from "./ui/arena/Arena";
import { axLessons } from "./content/ax/lessons";
import { createRoot } from "react-dom/client";
import { useEffect, useRef, useState } from "react";
import {
  Cpu,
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
import { useProgress } from "./store";
import { labs, lessons } from "./content/labs";
import { Controller } from "./ui/Controller";
import "./style.css";
import { runtimeLessons } from "./content/runtime";
import { RuntimeLab } from "./ui/runtime/RuntimeLab";
import { AxLab } from "./ui/ax/AxLab";
import { UnitLab } from "./ui/axunit/UnitLab";

const icons = [Cpu, TerminalSquare, Bug, FlaskConical];
const colors = ["#27d3ed", "#ad90ff", "#ffae62", "#43dca2"];
function App() {
  const { light, completed, toggleTheme, sessionOnly } = useProgress();
  const [index, setIndex] = useState(-1);
  const [open, setOpen] = useState(false);
  const lesson = lessons[index];
  const runtimeLesson = runtimeLessons.find((l) => l === lesson);
  const axLesson = axLessons.find((l) => l === lesson);
  const challenge = arena.find((c) => c === lesson);
  const unitLesson = unitLessons.find((l) => l === lesson);
  const interactive = runtimeLesson ?? axLesson ?? challenge ?? unitLesson;
  const navLabel = challenge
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
  const count = lessons.filter((l) => completed.includes(l.id)).length;
  const percent = Math.round((count / lessons.length) * 100);
  const next = lessons.findIndex((l) => !completed.includes(l.id));
  function go(i: number) {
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
          className={!lesson ? "selected" : ""}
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
                {completed.includes(l.id) ? (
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
            Overall progress <b>{percent}%</b>
          </div>
          <progress
            aria-label="Overall progress"
            max={lessons.length}
            value={count}
          />
          <p>
            {count} of {lessons.length} lessons complete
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
          <strong>{lab?.name ?? "Dashboard"}</strong>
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
        <section
          ref={section}
          key={index}
          className={interactive ? "lab-workspace" : undefined}
        >
          {!lesson ? (
            <>
              <h1>Dashboard</h1>
              <div className="hero">
                <Controller />
                <div className="relative">
                  <small>
                    <span className="dot" />
                    {next < 0
                      ? "All lessons complete"
                      : count
                        ? "Continue learning"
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
                    onClick={() => go(Math.max(next, 0))}
                  >
                    {next < 0
                      ? "Review lessons"
                      : count
                        ? "Continue lesson"
                        : "Start lesson"}
                    <ArrowRight />
                  </button>
                </div>
              </div>
              <h3>
                Learning modules <span>04</span>
              </h3>
              <div className="grid gap-4 md:grid-cols-2">
                {labs.map((l, i) => {
                  const Icon = icons[i],
                    n = l.lessons.filter((t) =>
                      completed.includes(t.id),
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
                        {n} / {l.lessons.length} complete
                        <progress
                          aria-label={l.name + " progress"}
                          value={n}
                          max={l.lessons.length}
                        />
                      </div>
                    </button>
                  );
                })}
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
              lesson={unitLesson}
              navigate={(offset) =>
                go(index + offset === lessons.length ? -1 : index + offset)
              }
            />
          ) : null}
        </section>
      </main>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
