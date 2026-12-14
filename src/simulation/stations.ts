import type { Program } from "./runtime";
import { detectEdges } from "./scan";

export type Variant = "incident" | "alternative" | "repair";
interface Station {
  program(variant: Variant): Program;
  signals: string[];
}

// Controller examples shared by the arena, test runner and AX pipeline.
export const stations = {
  feeder: {
    program: (v) => ({
      inputs: { Auto: true, Tray: false },
      initial: { Feed: false },
      outputs: ["Feed"],
      execute({ inputs: { Auto, Tray }, previous }) {
        let Feed = Boolean(previous.values.Feed);
        let step = "No write";
        if (v === "repair") {
          Feed = Auto && Tray;
          step = "Assign both conditions";
        } else if (v === "alternative" || Auto) {
          Feed = Tray;
          step = "Copy sensor";
        }
        return { values: { Feed }, steps: [step, "Feed = " + Feed] };
      },
    }),
    signals: ["Auto", "Tray", "Feed"],
  },
  sealer: {
    program: (v) => ({
      inputs: { Box: false, Sealed: false },
      initial: { State: 0, Seal: false, Release: false },
      outputs: ["Seal", "Release"],
      execute({ inputs: { Box, Sealed }, previous }) {
        const before = Number(previous.values.State);
        let State = before;
        const steps = ["Enter " + before];
        if (State === 0 && Box) {
          State = 1;
          steps.push("Start seal");
        }
        if (
          (v === "repair" ? before : State) === 1 &&
          Sealed &&
          (v !== "alternative" || !Box)
        ) {
          State = 2;
          steps.push("Release");
        }
        if ((v === "repair" ? before : State) === 2 && !Box) {
          State = 0;
          steps.push("Idle");
        }
        return {
          values: { State, Seal: State === 1, Release: State === 2 },
          steps,
        };
      },
    }),
    signals: ["Box", "Sealed", "State", "Seal", "Release"],
  },
  printer: {
    program: (v) => ({
      inputs: { Beam: false },
      initial: { Last: false, Print: false },
      outputs: ["Print"],
      execute({ inputs: { Beam }, previous }) {
        const last = v === "incident" ? Beam : Boolean(previous.values.Last);
        const Print =
          v === "alternative" ? Beam : detectEdges(last, Beam).rising;
        const store = "Last = " + Beam;
        const evaluate =
          v === "alternative" ? "Copy Beam" : "Compare with " + last;
        const write = "Print = " + Print;
        return {
          values: { Last: Beam, Print },
          steps:
            v === "incident"
              ? [store, evaluate, write]
              : [evaluate, write, store],
        };
      },
    }),
    signals: ["Beam", "Print", "Last"],
  },
} satisfies Record<string, Station>;
