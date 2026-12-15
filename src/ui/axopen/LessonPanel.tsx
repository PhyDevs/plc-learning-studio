import { useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Braces,
  ExternalLink,
} from "lucide-react";
import { sourceURL, type Registry } from "../../content/axopen";
import {
  componentLessons,
  type ComponentId,
  type ComponentLesson,
} from "../../content/axopen/lessons";
import { guides } from "../../content/axopen/guides";
import type { Guide, Reading } from "../../content/axopen/guide";
import excerpts from "../../content/axopen/excerpts.json";
import { StructuredText } from "../runtime/Inspector";
import { PhaseFlow } from "../PhaseFlow";

const sections = [
  "Purpose",
  "Architecture",
  "Source walkthrough",
  "Usage",
  "Design evolution",
  "Build your own",
] as const;

// Leave the pinned text untouched. Remove only common indentation and
// trailing spaces for the viewer, retaining one display line per source line.
function displayExcerpt(code: string) {
  const lines = code.replaceAll("\t", "    ").split("\n");
  const indent = Math.min(
    ...lines.filter((line) => line.trim()).map((line) => line.search(/\S/)),
  );
  return lines.map((line) => line.slice(indent).trimEnd()).join("\n");
}

function Readings({
  registry,
  readings,
}: {
  registry: Registry;
  readings: Reading[];
}) {
  return readings.map(({ source, title, note }) => {
    const { path, first, last, code } = excerpts.snippets[source];
    const kind = path.includes("/ctrl/test/")
      ? "ST test"
      : path.includes("/showcase/")
        ? "Showcase"
        : "Implementation";
    const url =
      sourceURL(registry, path, first) + (first === last ? "" : "-L" + last);
    return (
      <div key={source} className="axo-reading">
        <h3>{title}</h3>
        <p>{note}</p>
        <div className="editor-panel lab-panel">
          <div className="axo-citation">
            <span>{kind}</span>
            <a href={url} target="_blank" rel="noreferrer" title={path}>
              {path.split("/").at(-1)} · L{first}
              {first !== last && "–" + last} <ExternalLink />
            </a>
          </div>
          <StructuredText
            code={displayExcerpt(code)}
            label={title}
            firstLine={first}
          />
        </div>
      </div>
    );
  });
}

function TeachingCode({
  code,
  label,
  activeLine,
}: {
  code: string;
  label: string;
  activeLine?: number;
}) {
  return (
    <div className="editor-panel lab-panel">
      <div className="axo-citation">{label} · Studio example · Uncompiled</div>
      <StructuredText code={code} label={label} activeLine={activeLine} />
    </div>
  );
}

function Workshop({ build }: { build: Guide["build"] }) {
  const [index, show] = useState(0);
  const step = build.steps[index];
  const code = build.steps
    .slice(0, index + 1)
    .map((s) => s.code)
    .join("\n");
  const firstAddedLine = code.split("\n").length - step.code.split("\n").length;
  return (
    <>
      <p>{build.brief}</p>
      <p className="axo-step-note">
        Each step adds to the block. The highlighted line marks where the
        addition starts.
      </p>
      <div className="axo-links" role="group" aria-label="Implementation steps">
        {build.steps.map((item, i) => (
          <button
            key={item.title}
            onClick={() => show(i)}
            aria-pressed={i === index}
          >
            Step {i + 1}
          </button>
        ))}
      </div>
      <div aria-live="polite">
        <h3>{step.title}</h3>
        <p>{step.decision}</p>
      </div>
      <TeachingCode
        code={code}
        label={
          index === build.steps.length - 1 ? "Complete block" : "Partial block"
        }
        activeLine={firstAddedLine}
      />
      {index < build.steps.length - 1 ? (
        <button className="lab-button next" onClick={() => show(index + 1)}>
          Add next step <ArrowRight />
        </button>
      ) : (
        <>
          <h3>Trace it on paper</h3>
          <p>{build.check}</p>
          <details>
            <summary>Compare your trace</summary>
            <p>{build.result}</p>
          </details>
        </>
      )}
    </>
  );
}

interface Props {
  component: ComponentId;
  registry: Registry;
  study: (lesson: ComponentLesson) => void;
  returnToExplorer: () => void;
}

export default function LessonPanel({
  component,
  registry,
  study,
  returnToExplorer,
}: Props) {
  const [index, setIndex] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const section = sections[index];
  const item = registry.components.find((c) => c.id === component);
  if (!item || registry.upstream.commit !== excerpts.commit) {
    return (
      <div role="alert">
        The lesson and inventory revisions do not match.
        <button className="lab-button" onClick={returnToExplorer}>
          Component explorer
        </button>
      </div>
    );
  }
  const stage = registry.roadmap.find((s) => s.id === item.stage)!;
  const { purpose, architecture, walkthrough, usage, evolution, build } =
    guides[component];
  function changeSection(i: number) {
    setIndex(i);
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: "start" });
  }
  return (
    <>
      <div className="axo-stats">
        <button className="lab-button" onClick={returnToExplorer}>
          <ArrowLeft /> Component explorer
        </button>
        <span>Source study · No ST execution</span>
        <a
          href={sourceURL(registry, item.source, item.line)}
          target="_blank"
          rel="noreferrer"
        >
          <Braces /> {item.source.split("/").at(-1)} ·{" "}
          {excerpts.commit.slice(0, 10)} <ExternalLink />
        </a>
      </div>
      <div className="axo-grid">
        <div className="lab-panel axo-path axo-toc">
          <div className="panel-title">
            <BookOpen />
            Lesson sections
          </div>
          <div role="group" aria-label="Lesson sections">
            {sections.map((name, i) => (
              <button
                key={name}
                onClick={() => changeSection(i)}
                aria-pressed={section === name}
              >
                <span aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
                {name}
              </button>
            ))}
          </div>
        </div>
        <article className="lab-panel axo-study">
          <h2 className="panel-title" ref={heading} tabIndex={-1}>
            {section}
            <span>
              {index + 1} / {sections.length}
            </span>
          </h2>
          <div key={section} className="axo-inspect">
            {section === "Purpose" && (
              <>
                <p>{purpose}</p>
                <PhaseFlow phases={architecture.flow} />
                <h3>What to trace</h3>
                <p>{stage.objective}</p>
                <div className="axo-links">
                  Study first
                  {stage.prerequisites.length === 0
                    ? " · PLC scan cycles and ST interfaces"
                    : stage.prerequisites.map((key) => {
                        const target = registry.roadmap.find(
                          (s) => s.id === key,
                        )!.focus[0];
                        const before = componentLessons.find(
                          (l) => l.component === target,
                        )!;
                        return (
                          <button key={key} onClick={() => study(before)}>
                            {target.split(".").at(-1)}
                          </button>
                        );
                      })}
                </div>
              </>
            )}
            {section === "Architecture" && (
              <>
                <code className="axo-declaration">{item.declaration}</code>
                <p>{architecture.contract}</p>
                {item.documentation.map((path) => (
                  <a
                    className="axo-doc"
                    href={sourceURL(registry, path)}
                    target="_blank"
                    rel="noreferrer"
                    key={path}
                  >
                    Upstream guide · {path.split("/").at(-1)} <ExternalLink />
                  </a>
                ))}
                <h3>State and dependencies</h3>
                <p>{architecture.state}</p>
                <h3>Engineering rationale · Inferred</h3>
                <p>{architecture.rationale}</p>
              </>
            )}
            {section === "Source walkthrough" && (
              <>
                <p>
                  Trace the original ST by method. Each link opens the selected
                  lines at the pinned revision. The notes are the studio’s
                  reading of the implementation.
                </p>
                <Readings registry={registry} readings={walkthrough} />
              </>
            )}
            {section === "Usage" && (
              <>
                <p>{usage.setup}</p>
                <Readings registry={registry} readings={usage.examples} />
                {usage.adaptation && (
                  <>
                    <h3>Adapt the call site</h3>
                    <p>{usage.adaptation.note}</p>
                    <TeachingCode
                      code={usage.adaptation.code}
                      label="Integration sketch"
                    />
                  </>
                )}
                <h3 className="axo-divider">
                  Upstream test evidence · Read only
                </h3>
                <Readings registry={registry} readings={usage.fixtures} />
              </>
            )}
            {section === "Design evolution" && (
              <>
                <TeachingCode label="Naive fragment" code={evolution.naive} />
                <h3>Failure across scans</h3>
                <p>{evolution.failure}</p>
                <h3>AXOpen trade-offs · Engineering interpretation</h3>
                <p>{evolution.tradeoff}</p>
              </>
            )}
            {section === "Build your own" && <Workshop build={build} />}
          </div>
          <div className="axo-paging">
            {index > 0 && (
              <button
                className="lab-button"
                onClick={() => changeSection(index - 1)}
              >
                <ArrowLeft />
                Back
              </button>
            )}
            {index < sections.length - 1 && (
              <button
                className="lab-button next"
                aria-label={"Next section · " + sections[index + 1]}
                onClick={() => changeSection(index + 1)}
              >
                {sections[index + 1]} <ArrowRight />
              </button>
            )}
          </div>
        </article>
      </div>
    </>
  );
}
