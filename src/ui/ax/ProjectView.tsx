import { useState } from "react";
import {
  Boxes,
  Braces,
  ChevronDown,
  ChevronRight,
  CodeXml,
  FileText,
  Folder,
  FolderOpen,
  GitFork,
  Package,
  Settings2,
} from "lucide-react";
import { project, type Entry, type FileId } from "../../content/ax/project";
import {
  snapshot,
  timerRequest,
  type Workspace,
} from "../../simulation/ax/workspace";

function FileButton({
  entry,
  active,
  open,
}: {
  entry: Entry;
  active: boolean;
  open: () => void;
}) {
  const Icon = entry.path.endsWith("/")
    ? Folder
    : entry.path.endsWith(".st")
      ? CodeXml
      : entry.id === "lock"
        ? Braces
        : FileText;
  return (
    <button aria-pressed={active} onClick={open}>
      <Icon />
      {entry.path.endsWith(".st") || entry.id === "device"
        ? entry.path.split("/")[1]
        : entry.path}
    </button>
  );
}

function Listing({ entry }: { entry: Entry }) {
  const summary = entry.path.endsWith("/") || entry.id === "lock";
  return (
    <div className="ax-listing">
      <div className="panel-title">
        <CodeXml />
        {entry.path}
        <span>{summary ? "Summary" : "Excerpt"}</span>
      </div>
      <pre tabIndex={0} aria-label={entry.path + " contents"} key={entry.id}>
        {entry.text.split("\n").map((line, i) => (
          <div key={i}>
            <span aria-hidden="true">{i + 1}</span>
            {line
              .split(/(\b[A-Z_]{2,}\b|"[^"]+"|[\w.]+(?=:)|\^?\d+\.\d+\.\d+)/g)
              .map((token, j) =>
                j % 2 ? (
                  <span
                    key={j}
                    className={
                      /^[\d^"]/.test(token)
                        ? "ax-string"
                        : /^[A-Z_]+$/.test(token)
                          ? "ax-keyword"
                          : "ax-key"
                    }
                  >
                    {token}
                  </span>
                ) : (
                  token
                ),
              )}
          </div>
        ))}
      </pre>
      <p>{entry.note}</p>
    </div>
  );
}

export function useProjectExplorer(workspace: Workspace, initial: FileId) {
  const entries = project(workspace);
  const [file, select] = useState(initial);
  const [closed, setClosed] = useState<string[]>([]);
  function open(id: FileId) {
    select(id);
    // A repair or a test run can select a file without a click in the tree.
    const path = entries.find((entry) => entry.id === id)?.path;
    setClosed((folders) =>
      folders.filter((folder) => !path?.startsWith(folder + "/")),
    );
  }
  return { entries, file, open, closed, setClosed };
}

export function ProjectView({
  entries,
  file,
  open,
  closed,
  setClosed,
}: ReturnType<typeof useProjectExplorer>) {
  const selected = entries.find((entry) => entry.id === file) ?? entries[0];
  function row(e: Entry) {
    return (
      <FileButton
        key={e.id}
        entry={e}
        active={e === selected}
        open={() => open(e.id)}
      />
    );
  }
  return (
    <div className="lab-panel ax-project">
      <div className="ax-files">
        <div className="panel-title">
          <FolderOpen />
          Explorer
        </div>
        <div className="ax-tree">
          <strong>
            <Boxes />
            myapp
          </strong>
          {entries
            .filter((e) => e.id === "manifest" || e.id === "make")
            .map(row)}
          {["src", "test", "hwc"].map((folder) => {
            const children = entries.filter((e) =>
              e.path.startsWith(folder + "/"),
            );
            if (!children.length) return null;
            const hidden = closed.includes(folder);
            return (
              <div key={folder}>
                <button
                  aria-expanded={!hidden}
                  onClick={() =>
                    setClosed(
                      hidden
                        ? closed.filter((item) => item !== folder)
                        : [...closed, folder],
                    )
                  }
                >
                  {hidden ? <ChevronRight /> : <ChevronDown />}
                  <Folder />
                  {folder}
                </button>
                {!hidden && (
                  <div className="ax-nested">{children.map(row)}</div>
                )}
              </div>
            );
          })}
          {entries
            .filter((e) => e.id === "lock" || e.path.endsWith("/"))
            .map(row)}
        </div>
      </div>
      <Listing entry={selected} />
    </div>
  );
}

export function Graph({ workspace: w }: { workspace: Workspace }) {
  const [focus, setFocus] = useState("app");
  const c = snapshot(w);
  const old = w.scenario === "legacy";
  const issue = w.issue === "pin";
  const nodes = [
    {
      id: "app",
      label: "myapp",
      value: "1.0.0",
      detail:
        "Root application. Solid branches show package relationships. A dashed branch indicates catalog policy. Select a node for details.",
    },
    {
      id: "catalog",
      label: "Catalog",
      value: w.catalog ? c.version : "Absent",
      detail: w.catalog
        ? `${c.catalog} aligns the SDK and library versions. It does not install every catalog entry.`
        : "No catalog applied. Package requirements still exist independently.",
    },
    {
      id: "sdk",
      label: "SDK",
      value: w.installed ? c.version : "^" + c.version,
      detail: `${c.sdk} is a development dependency. Requested ^${c.version}. ${w.installed ? "Installed" : "Snapshot candidate"} ${c.version}.`,
    },
    {
      id: "timer",
      label: "Timer",
      value: !w.timer
        ? "Missing"
        : issue
          ? "Conflict"
          : w.installed
            ? c.timerVersion
            : timerRequest(w),
      detail: !w.timer
        ? "The source references a library missing from the manifest."
        : `${c.timer}. Manifest request ${timerRequest(w)}. ${w.catalog ? "Catalog pin " + c.timerVersion + "." : ""} ${issue ? "The exact versions cannot intersect." : w.installed ? "Resolved " + c.timerVersion + "." : "Awaiting install."}`,
    },
    {
      id: "tool",
      label: old ? "Apax Build" : "AX Make",
      value: w.installed ? c.builderVersion : "Pending",
      detail: `${c.builder} ${c.builderVersion} ${old ? "is explicitly listed in this legacy manifest." : "is supplied through the SDK."} ${w.installed ? "Installed." : "Awaiting install."}`,
    },
  ];
  return (
    <div className="lab-panel ax-graph">
      <div className="panel-title">
        <GitFork />
        Dependency graph<span>{w.installed ? "Installed" : "Requests"}</span>
      </div>
      <div className="ax-map">
        <svg
          viewBox="0 0 300 210"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {w.catalog && <path d="M150 40V69H52V96" strokeDasharray="4 4" />}
          <path d={w.timer ? "M150 40V96M150 69H248V96" : "M150 40V96"} />
          <path d={old ? "M150 69H100V174H140" : "M150 115V174"} />
        </svg>
        {nodes.map((n) => (
          <button
            key={n.id}
            data-node={n.id}
            data-warning={n.id === "timer" && (issue || !w.timer)}
            aria-pressed={focus === n.id}
            onClick={() => setFocus(n.id)}
          >
            {n.id === "app" ? (
              <Package />
            ) : n.id === "tool" ? (
              <Settings2 />
            ) : null}
            <div>
              {n.label}
              <code>{n.value}</code>
            </div>
          </button>
        ))}
      </div>
      <p aria-live="polite">{nodes.find((n) => n.id === focus)?.detail}</p>
    </div>
  );
}
