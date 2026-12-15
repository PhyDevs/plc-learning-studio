import { axopenLessons } from "./axopen/lessons";
import { unitLessons } from "./axunit/lessons";
import { arena } from "./arena";
import { axLessons } from "./ax/lessons";
import { runtimeLessons } from "./runtime";
import type { Lab } from "../model";
export const labs: Lab[] = [
  {
    name: "PLC Runtime Lab",
    summary:
      "Simulate PLC scans, timers, task scheduling and stateful control.",
    lessons: runtimeLessons,
  },
  {
    name: "SIMATIC AX Lab",
    summary:
      "Explore Apax, migrate to AX Make and trace a simulated deployment.",
    lessons: axLessons,
  },
  {
    name: "Debugging Arena",
    summary:
      "Reproduce industrial faults, inspect traces and test repairs against multiple cases.",
    lessons: arena,
  },
  {
    name: "AxUnit Lab",
    summary:
      "Run simulated AxUnit tests, isolate function blocks and catch regressions across scans.",
    lessons: unitLessons,
  },
  {
    name: "AXOpen Lab",
    summary:
      "Simulate ten components, reconstruct their behavior and follow 22 more ST walkthroughs.",
    lessons: axopenLessons,
  },
];
export const lessons = labs.flatMap((l) => l.lessons);

// An open-ended workspace, deliberately outside the graded lesson catalogue.
export const cellModule = {
  name: "Virtual Production Cell",
  summary:
    "Run a production line, tune servo drives, coordinate axes and diagnose commissioning faults.",
};
