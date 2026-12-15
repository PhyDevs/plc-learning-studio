import { systems, type System } from "../systems";
import { arrangements, type Machine } from "../group/config";
import type { Outputs } from "../io";

export type Asset = "line" | System | Machine;
export function individual(id: Asset): id is System {
  return systems.some((key) => key === id);
}
export function coordinated(id: Asset): id is Machine {
  return Object.hasOwn(arrangements, id);
}
export const assets: Asset[] = [
  "line",
  ...systems,
  ...(Object.keys(arrangements) as Machine[]),
];
export const faults = {
  electrical: [
    "supply",
    "disconnected",
    "wire",
    "polarity",
    "npn",
    "nc",
    "map",
    "relay",
    "scale",
    "protection",
  ],
  pneumatic: [
    "lowAir",
    "leak",
    "ports",
    "blocked",
    "stopper",
    "weight",
    "restrict",
    "noEnd",
    "stuck",
    "timeout",
    "extended",
  ],
  software: [
    "order",
    "skip",
    "duplicate",
    "timer",
    "stale",
    "edge",
    "state",
    "retained",
    "conflict",
    "interlock",
    "arbitration",
    "startup",
    "recovery",
    "task",
    "sequence",
  ],
  network: ["delayed", "missing", "freeze", "dropout", "offline", "exchange"],
  drive: [
    "rotation",
    "reverse",
    "counts",
    "scaling",
    "ratio",
    "lead",
    "disabled",
    "brake",
    "search",
    "switch",
    "travel",
    "soft",
    "following",
    "torque",
    "current",
    "ramp",
    "gains",
    "resonance",
    "lash",
    "drag",
    "mass",
    "jam",
    "heat",
    "noise",
    "feedback",
    "latency",
    "regen",
  ],
  group: [
    "imbalance",
    "unequal",
    "bias",
    "gearRatio",
    "sync",
    "phase",
    "rise",
    "contour",
    "weak",
    "trip",
    "offset",
    "match",
    "diameter",
    "compensation",
    "unstable",
  ],
} as const;
export type Family = keyof typeof faults;
export type Fault = (typeof faults)[Family][number];
export function family(f: Fault) {
  return (Object.keys(faults) as Family[]).find((k) =>
    faults[k].some((d) => d === f),
  )!;
}
const specific: Record<string, Asset[]> = {
  lead: ["screw"],
  brake: ["lift"],
  search: ["screw", "belt", "rack", "conveyor"],
  switch: ["screw", "belt", "rack", "conveyor"],
  lash: ["screw", "belt", "rack", "conveyor"],
  resonance: ["screw", "belt", "rack", "conveyor"],
  ratio: ["screw", "belt", "rack", "lift", "conveyor"],
  imbalance: ["gantry"],
  unequal: ["gantry"],
  bias: ["gantry"],
  gearRatio: ["gear"],
  sync: ["gear"],
  phase: ["cam"],
  rise: ["cam"],
  contour: ["xy", "xyz"],
  weak: ["xy", "xyz", "gantry"],
  trip: Object.keys(arrangements) as Machine[],
  offset: ["tracking"],
  match: ["saw"],
  diameter: ["web"],
  compensation: ["web"],
  unstable: ["web"],
};
export function applicable(id: Asset) {
  return Object.values(faults)
    .flat()
    .filter(
      (f) =>
        specific[f]?.includes(id) ??
        (individual(id)
          ? family(f) === "drive"
          : id === "line" && !["drive", "group"].includes(family(f))),
    );
}
export type Signal = number | boolean | string;
export type Watch = Record<string, Signal>;
export interface Settings {
  fault: Fault | null;
  after: number;
  on: number;
  every: number;
  network: number;
  force: Partial<
    Record<"AtTransfer" | "OutLimit" | "AtCamera" | "InLimit", boolean>
  >;
  jog: keyof Outputs;
  travel: number;
  member: number;
  speed: number;
  gain: number;
  limit: number;
  air: number;
  flow: number;
}
export function settings(fault: Fault | null): Settings {
  return {
    fault,
    after: 0,
    on: 0,
    every: 0,
    network: 20,
    force: {},
    jog: "Extend",
    travel: 0.5,
    member: 0,
    speed: 1,
    gain: 24,
    limit: 8,
    air: 450000,
    flow: 0.0004,
  };
}
export function injected(s: Settings, cycle: number) {
  const n = cycle - s.after;
  return n >= 0 && (!s.on || (s.every ? n % s.every : n) < s.on)
    ? s.fault
    : null;
}
export type Mode =
  | "Idle"
  | "Manual"
  | "Automatic"
  | "Stopping"
  | "Complete"
  | "Tripped";
export type Request =
  | "Start"
  | "Manual"
  | "Stop"
  | "Enable"
  | "Home"
  | "Warm start";
export interface Context {
  settings: Settings;
  fault: Fault | null;
  request?: Request;
  mode: Mode;
  ms: number;
  cycle: number;
  time: number;
}
export interface Observation {
  watch: Watch;
  issues: string[];
  complete: boolean;
  failed: boolean;
  halted: boolean;
  events: { at: number; text: string }[];
}
export type Point<T> = { plant: T } & Observation;
export function reading<T>(plant: T, watch: Watch): Point<T> {
  return {
    plant,
    watch,
    issues: [],
    complete: false,
    failed: false,
    halted: false,
    events: [],
  };
}
