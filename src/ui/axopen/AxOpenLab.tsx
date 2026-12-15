import { lazy, Suspense, useEffect, useRef, useState } from "react";
import {
  BookOpen,
  Braces,
  Download,
  ExternalLink,
  GitCommitHorizontal,
  Network,
} from "lucide-react";
import {
  sourceURL,
  type Declaration,
  type Registry,
} from "../../content/axopen";
import { LabIntro, type Navigation } from "../LabIntro";
import registryURL from "../../../docs/axopen-components.json?url";
import licenseURL from "../../../docs/AXOPEN_LICENSE.txt?url&no-inline";
import { Coverage, ReviewNotice } from "./Coverage";
import { Walkthrough, STReading } from "./Walkthrough";
import {
  coverage,
  levels,
  type Readings,
  type Review,
} from "../../content/axopen/coverage";
import readingsURL from "../../content/axopen/readings.json?url";
import {
  axopenLessons,
  practiceLessons,
  studyLessons,
  sourceLessons,
} from "../../content/axopen/lessons";
import type { Lesson } from "../../model";
import { covered } from "../../learning";
import { useProgress } from "../../store";
import "./axopen.css";

const Practice = lazy(() => import("./Practice"));

function Evidence({
  registry,
  title,
  paths,
  anchors,
  empty,
}: {
  registry: Registry;
  title: string;
  paths: string[];
  anchors?: Record<string, number>;
  empty: string;
}) {
  return (
    <details>
      <summary>
        {title} <span>{paths.length}</span>
      </summary>
      {paths.length === 0 ? (
        <p>{empty}</p>
      ) : (
        <ul>
          {paths.map((p) => (
            <li key={p}>
              <a
                href={sourceURL(registry, p, anchors?.[p])}
                target="_blank"
                rel="noreferrer"
              >
                {p}
              </a>
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}

function Api({ registry, item }: { registry: Registry; item: Declaration }) {
  return (
    <details>
      <summary>
        Declared API{" "}
        <span>
          {item.methods.length} methods · {item.fields.length} fields
        </span>
      </summary>
      <p>
        Public members declared here and interface signatures. Follow the base
        declaration for inherited members.
      </p>
      <ul className="axo-code">
        {item.parameters?.map((v) => (
          <li key={v}>{v}</li>
        ))}
        {item.methods.map((m) => (
          <li key={m.line}>
            <a
              href={sourceURL(registry, item.source, m.line)}
              target="_blank"
              rel="noreferrer"
            >
              {m.declaration}
            </a>
            {m.parameters.map((p) => (
              <div key={p}>{p}</div>
            ))}
          </li>
        ))}
        {item.fields.map((field) => (
          <li key={field}>{field}</li>
        ))}
        {item.members?.map((member) => (
          <li key={member}>{member}</li>
        ))}
      </ul>
    </details>
  );
}

function Explorer({
  registry,
  initial,
  readings,
  report,
  update,
  study,
}: {
  registry: Registry;
  initial?: string;
  readings: Readings;
  report?: Review;
  update: (r?: Review) => void;
  study: (lesson: Lesson) => void;
}) {
  const { roadmap, libraries, components, upstream } = registry;
  const [selected, select] = useState(initial ?? roadmap[0].focus[0]);
  const picker = useRef<HTMLSelectElement>(null);
  const lesson = studyLessons.find((l) => l.component === selected);
  const progress = useProgress();
  const item = components.find((c) => c.id === selected)!;
  const stage = roadmap.find((s) => s.id === item.stage)!;
  const library = libraries[item.library];
  const byId = new Map(components.map((c) => [c.id, c]));
  const focus = stage.focus.map((id) => byId.get(id)!);
  const others = components
    .filter((c) => c.stage === stage.id && !stage.focus.includes(c.id))
    .sort((a, b) => a.name.localeCompare(b.name));
  // The namespace comes last so narrow controls still distinguish device versions.
  const option = (c: Declaration) => {
    const parts = c.id.split(".").slice(0, -1);
    const version = parts.at(-1)?.startsWith("v_") ? parts.pop() : undefined;
    return (
      <option key={c.id} value={c.id} title={c.id}>
        {[
          c.name,
          version,
          parts.join("."),
          studyLessons.some((l) => l.component === c.id) && "Lesson",
        ]
          .filter(Boolean)
          .join(" · ")}
      </option>
    );
  };
  const level = coverage(item);
  const passage = readings.references[selected];
  const consumers = components.filter((c) => c.dependencies.includes(selected));
  const scaffold = library.tests.filter((t) => t.kind === "scaffold");
  return (
    <>
      <div className="axo-stats">
        <a
          target="_blank"
          rel="noreferrer"
          href={upstream.repository + "/tree/" + upstream.commit}
        >
          <GitCommitHorizontal />
          Inxton/AXOpen · {upstream.commit.slice(0, 10)}
        </a>
        <span>
          {Object.keys(libraries).length} libraries · {components.length} ST
          declarations
        </span>
        <a href={registryURL} download="axopen-components.json">
          <Download />
          Registry JSON
        </a>
      </div>
      <Coverage
        registry={registry}
        readings={readings}
        report={report}
        update={update}
        select={(id) => {
          select(id);
          requestAnimationFrame(() => {
            picker.current?.focus();
            picker.current?.scrollIntoView({ block: "center" });
          });
        }}
      />
      <div className="axo-grid">
        <div className="lab-panel axo-path">
          <div className="panel-title">
            <Network />
            AXOpen roadmap
          </div>
          <div role="group" aria-label="Roadmap topics">
            {roadmap.map((s, i) => (
              <button
                key={s.id}
                aria-pressed={s === stage}
                onClick={() => select(s.focus[0])}
              >
                <span>{String(i + 1).padStart(2, "0")}</span>
                {s.title}
              </button>
            ))}
          </div>
          <select
            aria-label="Roadmap topic"
            value={stage.id}
            onChange={(e) =>
              select(roadmap.find((s) => s.id === e.target.value)!.focus[0])
            }
          >
            {roadmap.map((s, i) => (
              <option key={s.id} value={s.id}>
                {i + 1}. {s.title}
              </option>
            ))}
          </select>
        </div>
        <div className="lab-panel axo-details">
          <div className="panel-title">
            <BookOpen />
            {stage.title}
          </div>
          <div className="axo-inspect">
            <p>{stage.objective}</p>
            <div className="axo-links">
              Study first
              {stage.prerequisites.length === 0
                ? " · PLC scan cycles and ST interfaces"
                : stage.prerequisites.map((key) => {
                    const before = roadmap.find((s) => s.id === key)!;
                    return (
                      <button key={key} onClick={() => select(before.focus[0])}>
                        {before.title}
                      </button>
                    );
                  })}
            </div>
            <label className="axo-select">
              ST declaration
              <select
                ref={picker}
                value={selected}
                onChange={(e) => select(e.target.value)}
              >
                <optgroup label="Start here">{focus.map(option)}</optgroup>
                {others.length > 0 && (
                  <optgroup label="Related declarations">
                    {others.map(option)}
                  </optgroup>
                )}
              </select>
            </label>
            <article key={item.id}>
              <div className="axo-heading">
                <Braces />
                <strong>{item.name}</strong>
                <a
                  target="_blank"
                  rel="noreferrer"
                  href={sourceURL(registry, item.source, item.line)}
                >
                  View source <ExternalLink />
                </a>
              </div>
              <ReviewNotice id={selected} report={report} />
              {lesson ? (
                <>
                  <span className="axo-reference">
                    {level === "interactive"
                      ? "Interactive lesson"
                      : "Source walkthrough"}
                  </span>{" "}
                  <button
                    className="lab-button next"
                    onClick={() => study(lesson)}
                  >
                    <BookOpen />
                    {covered(progress, lesson.id) ? "Review" : "Open"}{" "}
                    {item.name} lesson
                  </button>
                </>
              ) : (
                <span className="axo-reference">{levels[level]}</span>
              )}
              <p>{item.responsibility}</p>
              {passage && (
                <div className="axo-note">
                  <strong>Reading the source</strong>
                  <p>{passage.note}</p>
                  <details>
                    <summary>
                      Inspect pinned ST · L{passage.first}–{passage.last}
                    </summary>
                    <STReading
                      registry={registry}
                      title={item.name + " reference"}
                      passage={passage}
                    />
                    <p>
                      Non-PLC annotations are hidden. Source links retain the
                      original text.
                    </p>
                  </details>
                </div>
              )}
              {level === "gap" && (
                <p>
                  No study is assigned to this{" "}
                  {item.library === "template.axolibrary"
                    ? "upstream template"
                    : "empty declaration"}
                  . Only the inventory is available.
                </p>
              )}
              <code className="axo-signature">{item.declaration}</code>
              <div className="axo-links">
                ST dependencies
                {item.dependencies.length === 0
                  ? " · None indexed"
                  : item.dependencies.map((id) => (
                      <button key={id} title={id} onClick={() => select(id)}>
                        {byId.get(id)!.name}
                      </button>
                    ))}
              </div>
              <Api registry={registry} item={item} />
              {consumers.length > 0 && (
                <details>
                  <summary>
                    Referenced by{" "}
                    <span>{consumers.length} PLC declarations</span>
                  </summary>
                  <div className="axo-links">
                    {consumers.map((c) => (
                      <button key={c.id} onClick={() => select(c.id)}>
                        {c.id}
                      </button>
                    ))}
                  </div>
                </details>
              )}
              <Evidence
                registry={registry}
                title="Documentation"
                paths={item.documentation}
                empty="No dedicated page indexed. See the declaration and its source comments."
              />
              <Evidence
                registry={registry}
                title="ST example references"
                paths={item.examples}
                anchors={readings.anchors[item.id]}
                empty="No direct reference indexed in the ST showcase."
              />
              <Evidence
                registry={registry}
                title="ST test references"
                paths={item.tests}
                anchors={readings.anchors[item.id]}
                empty="No direct reference in an indexed assertion fixture. Indirect coverage may exist."
              />
              <details>
                <summary>PLC library</summary>
                <p>
                  <a
                    href={sourceURL(registry, library.manifest)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {library.package}
                  </a>
                </p>
                <p>{library.problem}</p>
                <p>Direct package dependencies</p>
                {Object.entries(library.dependencies).map(([name, v]) => (
                  <div className="axo-code" key={name}>
                    {name} · {v}
                  </div>
                ))}
                {scaffold.length > 0 && (
                  <p>
                    The reference count excludes {scaffold.length} scaffold{" "}
                    {scaffold.length === 1 ? "fixture" : "fixtures"}.
                  </p>
                )}
              </details>
            </article>
          </div>
        </div>
      </div>
    </>
  );
}

export function AxOpenLab({
  lesson,
  navigate,
  review,
}: Navigation & { lesson: Lesson; review: (parameter: number) => void }) {
  const [returnTo, setReturnTo] = useState<string>();
  const detail = practiceLessons.find((l) => l.id === lesson.id);
  const source = sourceLessons.find((l) => l.id === lesson.id);
  const [report, update] = useState<Review>();
  const offset = axopenLessons.indexOf(lesson);
  function study(target: Lesson) {
    navigate(axopenLessons.indexOf(target) - offset);
  }
  const [bundle, setData] = useState<
    { data: Registry; readings: Readings } | "failed"
  >();

  function explore(id: string) {
    setReturnTo(id);
    navigate(-offset);
  }
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    Promise.all(
      [registryURL, readingsURL].map((url) =>
        fetch(url, { signal: controller.signal }).then((response) => {
          if (!response.ok) throw new Error("Missing registry");
          return response.json();
        }),
      ),
    )
      .then(([registry, readings]) => {
        if (registry.upstream.commit !== readings.commit)
          throw new Error("Mixed revisions");
        if (!controller.signal.aborted) setData({ data: registry, readings });
      })
      .catch(() => {
        if (!controller.signal.aborted) setData("failed");
      });
    return () => controller.abort();
  }, [attempt]);
  return (
    <div className="interactive-lab axo-lab">
      <LabIntro
        key={lesson.id}
        list={axopenLessons}
        lesson={lesson}
        label="Choose AXOpen lesson"
        navigate={navigate}
        last
      />
      {bundle === "failed" ? (
        <div role="alert">
          Could not load the component registry.
          <button
            className="lab-button"
            onClick={() => {
              setData(undefined);
              retry((n) => n + 1);
            }}
          >
            Retry
          </button>
        </div>
      ) : bundle ? (
        <>
          {(detail || source) && (
            <ReviewNotice report={report} id={(detail ?? source)!.component} />
          )}
          {source ? (
            <Walkthrough
              id={lesson.id}
              key={lesson.id}
              registry={bundle.data}
              readings={bundle.readings}
              item={bundle.data.components.find(
                (c) => c.id === source.component,
              )!}
              explore={explore}
            />
          ) : detail ? (
            <Suspense fallback={<p role="status">Loading component lesson…</p>}>
              <Practice
                review={review}
                key={lesson.id}
                registry={bundle.data}
                component={detail.component}
                study={study}
                returnToExplorer={() => explore(detail.component)}
              />
            </Suspense>
          ) : (
            <Explorer
              registry={bundle.data}
              readings={bundle.readings}
              report={report}
              update={update}
              initial={returnTo}
              study={study}
            />
          )}
          <p className="axo-credit">
            {detail
              ? "Educational TypeScript models only. No ST compilation, PLC execution or hardware connection."
              : "A reference only shows where code uses a declaration. Upstream tests were not run."}{" "}
            {bundle.data.upstream.copyright} ·{" "}
            <a href={licenseURL} target="_blank" rel="noreferrer">
              {bundle.data.upstream.license} license
            </a>
          </p>
        </>
      ) : (
        <p role="status">Loading ST declarations…</p>
      )}
    </div>
  );
}
