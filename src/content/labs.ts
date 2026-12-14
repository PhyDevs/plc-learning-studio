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
];
export const lessons = labs.flatMap((l) => l.lessons);
