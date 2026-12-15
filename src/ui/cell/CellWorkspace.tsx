import { useState, lazy, Suspense } from "react";
import {
  Factory,
  Activity,
  Columns2,
  SlidersHorizontal,
  Waypoints,
  Wrench,
} from "lucide-react";
import { Line } from "./Line";
import { Bench } from "./Bench";
import { Systems, initialPair } from "./Systems";
import { preset, type Rig } from "../../simulation/cell/systems";
import type { Pair } from "../../simulation/cell/comparison";
import type { Tuning } from "../../simulation/cell/motion";
import "./cell.css";

const Commissioning = lazy(() => import("./commission/Commissioning"));
const CoordinationLab = lazy(() => import("./group/CoordinationLab"));
const DriveLab = lazy(() => import("./drive/DriveLab"));

export default function CellWorkspace({
  openLesson,
}: {
  openLesson: (id: string) => void;
}) {
  const [view, choose] = useState<
    "line" | "bench" | "systems" | "drive" | "group" | "commission"
  >("line");
  const [diagnostics, enableDiagnostics] = useState(false);
  const [mounted, mount] = useState(false);
  const [entry, load] = useState(() => ({ id: 0, pair: initialPair() }));
  const [drive, openDrive] = useState<{ key: number; rig?: Rig }>();
  function investigate(rig?: Rig) {
    if (rig || !drive) openDrive({ key: (drive?.key ?? 0) + 1, rig });
    choose("drive");
    window.scrollTo(0, 0);
  }
  function compare(pair: Pair<Rig>) {
    load((old) => ({ id: old.id + 1, pair }));
    choose("systems");
    window.scrollTo(0, 0);
  }
  function fromBench(t: Tuning) {
    const screw = preset("screw"),
      table = preset("table", "servo");
    const a = t.rotary ? table : screw;
    compare([
      {
        ...a,
        load: t.load,
        ratio: t.ratio,
        lead: t.lead,
        rotor: t.rotor,
        friction: t.friction,
        counts: t.counts,
        torqueLimit: t.torqueLimit,
      },
      { ...preset(t.rotary ? "table" : "belt"), load: t.load },
    ]);
  }
  return (
    <div className="vc">
      <div className="vc-heading">
        <div>
          <small>Module 06 · Educational simulation</small>
          <h1>Virtual Production Cell</h1>
        </div>
        <div className="vc-segment">
          <button aria-pressed={view === "line"} onClick={() => choose("line")}>
            <Factory />
            Production line
          </button>
          <button
            aria-pressed={view === "bench"}
            onClick={() => choose("bench")}
          >
            <Activity />
            Motion bench
          </button>
          <button
            aria-pressed={view === "systems"}
            onClick={() => choose("systems")}
          >
            <Columns2 />
            Compare systems
          </button>
          <button aria-pressed={view === "drive"} onClick={() => investigate()}>
            <SlidersHorizontal />
            Drive behavior
          </button>
          <button
            aria-pressed={view === "group"}
            onClick={() => {
              mount(true);
              choose("group");
            }}
          >
            <Waypoints /> Multi-axis motion
          </button>
          <button
            aria-pressed={view === "commission"}
            onClick={() => {
              enableDiagnostics(true);
              choose("commission");
            }}
          >
            <Wrench />
            Commissioning
          </button>
        </div>
      </div>
      <div hidden={view !== "line"}>
        <Line
          active={view === "line"}
          openLesson={openLesson}
          compare={(hz) =>
            compare([
              { ...preset("conveyor"), hz },
              preset("conveyor", "servo"),
            ])
          }
        />
      </div>
      <div hidden={view !== "bench"}>
        <Bench
          active={view === "bench"}
          openLesson={openLesson}
          compare={fromBench}
        />
      </div>
      <div hidden={view !== "systems"}>
        <Systems
          key={entry.id}
          active={view === "systems"}
          initial={entry.pair}
          investigate={investigate}
        />
      </div>
      {drive && (
        <div hidden={view !== "drive"}>
          <Suspense fallback={<p role="status">Loading drive models…</p>}>
            <DriveLab
              key={drive.key}
              active={view === "drive"}
              initial={drive.rig}
              openLesson={openLesson}
            />
          </Suspense>
        </div>
      )}
      {mounted && (
        <div hidden={view !== "group"}>
          <Suspense fallback={<p role="status">Loading axis groups…</p>}>
            <CoordinationLab
              active={view === "group"}
              openLesson={openLesson}
            />
          </Suspense>
        </div>
      )}
      {diagnostics && (
        <div hidden={view !== "commission"}>
          <Suspense fallback={<p role="status">Loading diagnostic tools…</p>}>
            <Commissioning
              active={view === "commission"}
              openLesson={openLesson}
            />
          </Suspense>
        </div>
      )}
      <p className="vc-disclaimer">
        Deterministic teaching models · No PLC, certified motion or safety
        functions. Never use these results for sizing or commissioning.
        Switching views suspends the inactive clocks. Leaving the module clears
        the experiments.
      </p>
    </div>
  );
}
