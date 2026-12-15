import { useState } from "react";
import { ListFilter, X } from "lucide-react";
import type { Registry } from "../../content/axopen";
import {
  coverage,
  levels,
  readReview,
  type Level,
  type Review,
  type Readings,
} from "../../content/axopen/coverage";
import { studyLessons } from "../../content/axopen/lessons";

interface Props {
  registry: Registry;
  readings: Readings;
  select: (id: string) => void;
  report?: Review;
  update: (r?: Review) => void;
}
type Filter = Level | "all" | "flagged";
export function Coverage({
  registry,
  readings,
  select,
  report,
  update,
}: Props) {
  const [filter, setFilter] = useState<Filter>();
  const [query, search] = useState("");
  const [topic, choose] = useState("");
  const [invalid, warn] = useState(false);
  const flags = new Set(report?.affected.map((a) => a.component));
  const entries = registry.components;
  const relevant = entries.filter(
    (c) =>
      (filter === "all" ||
        (filter === "flagged" ? flags.has(c.id) : coverage(c) === filter)) &&
      (!topic || c.stage === topic) &&
      c.id.toLowerCase().includes(query.trim().toLowerCase()),
  );
  function open(next?: Filter) {
    setFilter(next === filter ? undefined : next);
    search("");
    choose("");
  }
  async function load(file: File) {
    try {
      const review = readReview(await file.text(), registry);
      update(review);
      warn(false);
      search("");
      choose("");
      setFilter("flagged");
    } catch {
      warn(true);
    }
  }
  return (
    <div
      role="region"
      className="lab-panel axo-coverage"
      aria-label="Coverage dashboard"
    >
      <div className="panel-title">
        Component coverage
        <button
          className="lab-button"
          onClick={() => open(filter ? undefined : "all")}
          aria-expanded={!!filter}
        >
          <ListFilter /> {filter ? "Hide coverage" : "Browse coverage"}
        </button>
      </div>
      <div className="axo-categories">
        {(Object.keys(levels) as Level[]).map((k) => (
          <button key={k} aria-pressed={filter === k} onClick={() => open(k)}>
            <strong>{entries.filter((c) => coverage(c) === k).length}</strong>
            {levels[k]}
          </button>
        ))}
      </div>
      {report && (
        <div className="axo-review">
          <button
            className="lab-button"
            onClick={() => open("flagged")}
            aria-pressed={filter === "flagged"}
          >
            Review {report.affected.length} declarations
          </button>
          <span>
            {studyLessons.filter((l) => flags.has(l.component)).length} lessons
            flagged · {report.changed.length} files changed ·{" "}
            {report.target.slice(0, 10)}
          </span>
          <button
            className="lab-button"
            onClick={() => {
              update();
              open();
              warn(false);
            }}
          >
            Clear review
          </button>
          {report.unmapped.length > 0 && (
            <details>
              <summary>Needs mapping · {report.unmapped.length} files</summary>
              {report.unmapped.map((path) => (
                <p key={path}>{path}</p>
              ))}
            </details>
          )}
        </div>
      )}
      {filter && (
        <div className="axo-browser">
          <p>
            Each declaration appears once. Interactive lessons include
            simulations and reconstruction. Walkthroughs use pinned ST.
            References include {Object.keys(readings.references).length} short
            readings and supporting declarations. Empty classes and the library
            template have no lesson.
          </p>
          <div className="axo-filters">
            <input
              aria-label="Find component"
              value={query}
              onChange={(e) => search(e.target.value)}
              placeholder="Find component or namespace"
            />
            <select
              aria-label="Filter coverage by topic"
              value={topic}
              onChange={(e) => choose(e.target.value)}
            >
              <option value="">All topics</option>
              {registry.roadmap.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
            <button className="lab-button" onClick={() => open()}>
              <X /> Close list
            </button>
          </div>
          <p role="status">
            {filter === "all"
              ? "All declarations"
              : filter === "flagged"
                ? "Flagged for review"
                : levels[filter]}{" "}
            · {relevant.length} results
          </p>
          <div
            className="axo-matches"
            role="group"
            aria-label="Coverage results"
          >
            {relevant.map((c) => (
              <button
                key={c.id}
                onClick={() => {
                  select(c.id);
                  open();
                }}
              >
                <span>
                  <b>{c.name}</b> {c.id.slice(0, -c.name.length - 1)}
                </span>
                <small>
                  {flags.has(c.id) ? "Review · " : ""}
                  {readings.references[c.id]
                    ? "Short reference"
                    : levels[coverage(c)]}
                </small>
              </button>
            ))}
          </div>
          <details>
            <summary>Compare upstream revisions</summary>
            <p>
              Import a JSON report from{" "}
              <code>npm run --silent axopen:review -- CHECKOUT CANDIDATE</code>.
              Flags last until you clear them or leave AXOpen Lab. The verified
              source and progress stay unchanged.
            </p>
            <label>
              Review report{" "}
              <input
                type="file"
                accept=".json,application/json"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void load(file);
                  e.target.value = "";
                }}
              />
            </label>
            {invalid && (
              <p role="alert">
                Cannot read this report. Use a valid comparison from the
                displayed pin.
              </p>
            )}
          </details>
        </div>
      )}
    </div>
  );
}

export function ReviewNotice({ report, id }: { report?: Review; id: string }) {
  const row = report?.affected.find((a) => a.component === id);
  if (!report || !row) return null;
  return (
    <div role="note" className="axo-review" aria-label="Upstream review">
      <strong>Review required · {report.target.slice(0, 10)}</strong>{" "}
      {row.reasons.join(" · ")}. Lessons still use {report.base.slice(0, 10)}.
    </div>
  );
}
