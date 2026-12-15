import {
  commandRig,
  fixture,
  running,
  stepRig,
  type Station,
  type Rig,
  type Stroke,
} from "./systems";
import type { Command } from "./motion";

export type Pair<T> = [T, T];
export interface Trial {
  stations: Pair<Station>;
  history: { time: number; stations: Pair<Station> }[];
  ms: number;
  cycle: number;
  settledMs: number;
}
export function ready(rigs: Pair<Rig>): Trial {
  const stations: Pair<Station> = [fixture(rigs[0]), fixture(rigs[1])];
  return {
    stations,
    history: [{ time: 0, stations }],
    ms: 0,
    cycle: 0,
    settledMs: 0,
  };
}
export function canMove(s: Station) {
  return s.motor.enabled && s.motor.homed && !s.motor.fault && !running(s);
}
// Both rigs receive the same stroke in metres. Only the rotary fixture
// translates that request to radians. Configuration changes re-fixture both.
export function issue(
  s: Trial,
  rigs: Pair<Rig>,
  stroke: Stroke,
  command: Command,
): Trial {
  function apply(i: 0 | 1) {
    const a = s.stations[i];
    if (command === "MC_Stop" && !running(a)) return a;
    if (command === "MC_MoveAbsolute" && !canMove(a)) return a;
    return commandRig(a, rigs[i], stroke, command);
  }
  const stations: Pair<Station> = [apply(0), apply(1)];
  if (command === "MC_Stop") return { ...s, stations, settledMs: 0 };
  return { ...s, stations, settledMs: 0, history: [{ time: s.ms, stations }] };
}
export function tick(s: Trial, rigs: Pair<Rig>, duration: number): Trial {
  const stations: Pair<Station> = [
    stepRig(s.stations[0], rigs[0], duration),
    stepRig(s.stations[1], rigs[1], duration),
  ];
  const ms = s.ms + duration;
  const settledMs = stations.some(running) ? 0 : s.settledMs + duration;
  return {
    stations,
    ms,
    cycle: s.cycle + 1,
    history: [...s.history.slice(-1599), { time: ms, stations }],
    settledMs,
  };
}
